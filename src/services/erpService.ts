import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AlertItem,
  BomIngredient,
  Cheque,
  ConsumedMaterialEntry,
  Customer,
  FinancialAccount,
  FinancialTransaction,
  FinishedGoodsLot,
  OrderStatus,
  Product,
  ProductCosting,
  ProductionBatch,
  PurchaseOrder,
  QcInspection,
  RawMaterial,
  RawMaterialLot,
  SalesInvoice,
  SalesOrder,
  Supplier,
  UnitBudget,
  UserProfile,
} from '../types/erp';
import { daysUntilJalali, generateSafeDocId, getTodayJalali } from '../utils/jalali';

export async function logAudit(
  actor: UserProfile,
  action: 'create' | 'update' | 'status_change' | 'delete' | 'sandbox_seed' | 'sandbox_purge',
  entityCollection: string,
  entityId: string,
  entityLabel: string,
  summary: string,
  isTestData = false
): Promise<void> {
  const id = generateSafeDocId('aud');
  try {
    await setDoc(doc(db, 'audit_logs', id), {
      actorUid: actor.uid,
      actorName: actor.fullName,
      actorRole: actor.role,
      action,
      entityCollection,
      entityId,
      entityLabel: entityLabel.slice(0, 180),
      summary: summary.slice(0, 500),
      jalaliDate: getTodayJalali(),
      isTestData,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `audit_logs/${id}`);
  }
}

export async function createSystemAlert(
  actor: UserProfile,
  payload: Omit<AlertItem, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const id = generateSafeDocId('alt');
  try {
    await setDoc(doc(db, 'alerts', id), {
      ...payload,
      title: payload.title.slice(0, 160),
      message: payload.message.slice(0, 500),
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `alerts/${id}`);
  }
}

export function computeProductCostingValues(
  product: Product,
  rawMaterials: RawMaterial[],
  existingCosting?: Partial<ProductCosting>,
  recentActualBatches?: ProductionBatch[]
) {
  const matMap = new Map(rawMaterials.map((m) => [m.id, m]));
  let rawMaterialCostPerKg = 0;
  let additivesCostPerKg = 0;

  for (const item of product.bomItems || []) {
    const mat = matMap.get(item.rawMaterialId);
    const unitCost = mat?.weightedAvgCostRial ?? 0;
    const costContribution = (item.kgPer100Kg / 100) * unitCost;
    if (item.category === 'additives' || item.category === 'spices') {
      additivesCostPerKg += costContribution;
    } else {
      rawMaterialCostPerKg += costContribution;
    }
  }

  const packWeightKg = Math.max(product.packWeightGrams / 1000, 0.05);
  const packagingCostPerPack = existingCosting?.packagingCostPerPack ?? 120000;
  const packagingCostPerKg = packagingCostPerPack / packWeightKg;
  const directLaborCostPerKg = existingCosting?.directLaborCostPerKg ?? 180000;
  const energyCostPerKg = existingCosting?.energyCostPerKg ?? 95000;
  const overheadCostPerKg = existingCosting?.overheadCostPerKg ?? 140000;
  const transportCostPerKg = existingCosting?.transportCostPerKg ?? 75000;

  const baseDirect = rawMaterialCostPerKg + additivesCostPerKg + packagingCostPerKg + directLaborCostPerKg + energyCostPerKg + overheadCostPerKg;
  const wasteCostPerKg = Math.round(baseDirect * ((product.standardWastePct || 0) / 100));
  const standardCostPerKg = Math.round(baseDirect + wasteCostPerKg + transportCostPerKg);
  const standardCostPerPack = Math.round(standardCostPerKg * packWeightKg);

  // Actual cost per kg derived from actual production batches if available
  let actualCostPerKg = standardCostPerKg;
  if (recentActualBatches && recentActualBatches.length > 0) {
    const valid = recentActualBatches.filter((b) => b.actualKg > 0 && b.consumedMaterials?.length > 0);
    if (valid.length > 0) {
      let totalKg = 0;
      let totalActualRial = 0;
      for (const b of valid) {
        const matTotal = b.consumedMaterials.reduce((acc, m) => acc + (m.totalCostRial || 0), 0);
        const nonMat =
          b.actualKg *
          (packagingCostPerKg + directLaborCostPerKg + energyCostPerKg + overheadCostPerKg + transportCostPerKg);
        const wasteFactor = b.actualKg > 0 ? 1 + (b.wasteKg || 0) / b.actualKg : 1;
        totalKg += b.actualKg;
        totalActualRial += (matTotal + nonMat) * wasteFactor;
      }
      if (totalKg > 0) {
        actualCostPerKg = Math.round(totalActualRial / totalKg);
      }
    }
  }

  const sellingPriceRial = product.sellingPriceRial || 0;
  const suggestedSellingPriceRial = Math.round(standardCostPerKg * 1.25);
  const grossProfitPerKg = Math.round(sellingPriceRial - actualCostPerKg);
  const profitMarginPct = sellingPriceRial > 0 ? Number(((grossProfitPerKg / sellingPriceRial) * 100).toFixed(1)) : 0;

  return {
    rawMaterialCostPerKg: Math.round(rawMaterialCostPerKg),
    additivesCostPerKg: Math.round(additivesCostPerKg),
    packagingCostPerPack: Math.round(packagingCostPerPack),
    directLaborCostPerKg: Math.round(directLaborCostPerKg),
    energyCostPerKg: Math.round(energyCostPerKg),
    overheadCostPerKg: Math.round(overheadCostPerKg),
    wasteCostPerKg,
    transportCostPerKg: Math.round(transportCostPerKg),
    standardCostPerKg,
    standardCostPerPack,
    actualCostPerKg,
    suggestedSellingPriceRial,
    sellingPriceRial,
    grossProfitPerKg,
    profitMarginPct,
  };
}

export async function saveProductAndBom(
  actor: UserProfile,
  input: {
    id?: string;
    code: string;
    name: string;
    group: string;
    packWeightGrams: number;
    packagingType: string;
    standardYieldKg: number;
    standardWastePct: number;
    sellingPriceRial: number;
    bomItems: BomIngredient[];
    bomNotes?: string;
    isTestData?: boolean;
  },
  existingProduct?: Product,
  rawMaterials: RawMaterial[] = [],
  existingCosting?: ProductCosting,
  batches: ProductionBatch[] = []
): Promise<string> {
  const isNew = !existingProduct;
  const productId = existingProduct?.id ?? generateSafeDocId('prd');
  const nextBomVersion = isNew ? 1 : (existingProduct?.activeBomVersion ?? 1) + 1;
  const isTestData = input.isTestData ?? existingProduct?.isTestData ?? false;

  const productDoc = {
    code: input.code.trim().toUpperCase(),
    name: input.name.trim(),
    group: input.group,
    packWeightGrams: Number(input.packWeightGrams),
    packagingType: input.packagingType.trim(),
    standardYieldKg: Number(input.standardYieldKg),
    standardWastePct: Number(input.standardWastePct),
    sellingPriceRial: Number(input.sellingPriceRial),
    activeBomVersion: nextBomVersion,
    bomItems: input.bomItems.slice(0, 30),
    isActive: true,
    isTestData,
  };

  try {
    if (isNew) {
      await setDoc(doc(db, 'products', productId), {
        ...productDoc,
        createdBy: actor.uid,
        createdByName: actor.fullName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      if (actor.role === 'ceo') {
        await updateDoc(doc(db, 'products', productId), {
          name: productDoc.name,
          group: productDoc.group,
          packWeightGrams: productDoc.packWeightGrams,
          packagingType: productDoc.packagingType,
          standardYieldKg: productDoc.standardYieldKg,
          standardWastePct: productDoc.standardWastePct,
          sellingPriceRial: productDoc.sellingPriceRial,
          activeBomVersion: productDoc.activeBomVersion,
          bomItems: productDoc.bomItems,
          isActive: productDoc.isActive,
          updatedAt: serverTimestamp(),
        });
      } else if (actor.role === 'production_lead') {
        await updateDoc(doc(db, 'products', productId), {
          standardYieldKg: productDoc.standardYieldKg,
          standardWastePct: productDoc.standardWastePct,
          activeBomVersion: productDoc.activeBomVersion,
          bomItems: productDoc.bomItems,
          updatedAt: serverTimestamp(),
        });
      } else if (actor.role === 'finance_manager') {
        await updateDoc(doc(db, 'products', productId), {
          sellingPriceRial: productDoc.sellingPriceRial,
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (isNew || actor.role !== 'finance_manager') {
      const bomId = generateSafeDocId('bom');
      await setDoc(doc(db, 'bom_versions', bomId), {
        productId,
        productCode: productDoc.code,
        productName: productDoc.name,
        versionNumber: nextBomVersion,
        effectiveJalaliDate: getTodayJalali(),
        items: productDoc.bomItems,
        notes: (input.bomNotes || (isNew ? 'فرمولاسیون اولیه محصول' : 'بروزرسانی نسخه فرمولاسیون')).slice(0, 500),
        isActive: true,
        isTestData,
        createdBy: actor.uid,
        createdByName: actor.fullName,
        createdAt: serverTimestamp(),
      });
    }

    if (actor.role === 'ceo' || actor.role === 'finance_manager') {
      const fullProduct: Product = {
        ...productDoc,
        id: productId,
        createdBy: existingProduct?.createdBy ?? actor.uid,
        createdByName: existingProduct?.createdByName ?? actor.fullName,
      };
      const prodBatches = batches.filter((b) => b.productId === productId);
      const computed = computeProductCostingValues(fullProduct, rawMaterials, existingCosting, prodBatches);
      await setDoc(doc(db, 'product_costing', productId), {
        productId,
        productCode: productDoc.code,
        productName: productDoc.name,
        ...computed,
        isTestData,
        updatedBy: actor.uid,
        updatedAt: serverTimestamp(),
      });
    }

    await logAudit(
      actor,
      isNew ? 'create' : 'update',
      'products',
      productId,
      `${productDoc.code} — ${productDoc.name}`,
      isNew
        ? `تعریف محصول جدید با نسخه فرمولاسیون ${nextBomVersion}`
        : `بروزرسانی محصول و ثبت نسخه فرمولاسیون ${nextBomVersion}`,
      isTestData
    );
    return productId;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `products/${productId}`);
  }
}

export async function updateCostingParameters(
  actor: UserProfile,
  product: Product,
  rawMaterials: RawMaterial[],
  batches: ProductionBatch[],
  overrides: {
    packagingCostPerPack: number;
    directLaborCostPerKg: number;
    energyCostPerKg: number;
    overheadCostPerKg: number;
    transportCostPerKg: number;
    sellingPriceRial: number;
  }
): Promise<void> {
  const computed = computeProductCostingValues(
    { ...product, sellingPriceRial: overrides.sellingPriceRial },
    rawMaterials,
    overrides,
    batches.filter((b) => b.productId === product.id)
  );
  try {
    await setDoc(doc(db, 'product_costing', product.id), {
      productId: product.id,
      productCode: product.code,
      productName: product.name,
      ...computed,
      isTestData: product.isTestData,
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    if (overrides.sellingPriceRial !== product.sellingPriceRial) {
      await updateDoc(doc(db, 'products', product.id), {
        sellingPriceRial: overrides.sellingPriceRial,
        updatedAt: serverTimestamp(),
      });
    }
    await logAudit(
      actor,
      'update',
      'product_costing',
      product.id,
      `${product.code} — ${product.name}`,
      `بروزرسانی بهای تمام‌شده استاندارد (${computed.standardCostPerKg.toLocaleString('fa-IR')} ریال/کیلو)`,
      product.isTestData
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `product_costing/${product.id}`);
  }
}

export async function createRawMaterial(
  actor: UserProfile,
  input: Omit<RawMaterial, 'id' | 'totalValueRial' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = generateSafeDocId('rm');
  const totalValueRial = Math.round(input.currentQty * input.weightedAvgCostRial);
  try {
    await setDoc(doc(db, 'raw_materials', id), {
      ...input,
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      totalValueRial,
      createdBy: actor.uid,
      createdByName: actor.fullName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'create', 'raw_materials', id, `${input.code} — ${input.name}`, 'تعریف ماده اولیه در انبار', input.isTestData);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `raw_materials/${id}`);
  }
}

export async function receiveRawMaterialLot(
  actor: UserProfile,
  material: RawMaterial,
  input: {
    batchNumber: string;
    qty: number;
    unitCostRial: number;
    entryJalaliDate: string;
    expiryJalaliDate: string;
    supplierId?: string;
    supplierName?: string;
    referenceCode?: string;
    notes?: string;
  },
  allProducts: Product[],
  allMaterials: RawMaterial[],
  allCostings: ProductCosting[],
  allBatches: ProductionBatch[]
): Promise<void> {
  if (input.qty <= 0 || input.unitCostRial < 0) {
    throw new Error('مقدار ورود و قیمت خرید باید معتبر و مثبت باشند.');
  }

  // Exact Weighted Average Cost calculation
  const oldQty = material.currentQty;
  const oldAvg = material.weightedAvgCostRial;
  const newQty = oldQty + input.qty;
  const newWeightedAvg =
    newQty > 0 ? Math.round((oldQty * oldAvg + input.qty * input.unitCostRial) / newQty) : input.unitCostRial;
  const newTotalValue = Math.round(newQty * newWeightedAvg);

  const lotId = generateSafeDocId('rml');
  const movId = generateSafeDocId('mov');

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'raw_material_lots', lotId), {
      rawMaterialId: material.id,
      rawMaterialCode: material.code,
      rawMaterialName: material.name,
      batchNumber: input.batchNumber.trim().toUpperCase(),
      supplierId: input.supplierId || material.supplierId || '',
      supplierName: input.supplierName || material.supplierName || '',
      entryJalaliDate: input.entryJalaliDate,
      expiryJalaliDate: input.expiryJalaliDate,
      initialQty: input.qty,
      remainingQty: input.qty,
      unitCostRial: input.unitCostRial,
      qcStatus: 'pending',
      isTestData: material.isTestData,
      createdBy: actor.uid,
      createdByName: actor.fullName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'raw_materials', material.id), {
      currentQty: newQty,
      weightedAvgCostRial: newWeightedAvg,
      totalValueRial: newTotalValue,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'inventory_movements', movId), {
      warehouseType: 'raw',
      itemId: material.id,
      itemCode: material.code,
      itemName: material.name,
      lotId,
      batchNumber: input.batchNumber.trim().toUpperCase(),
      movementType: 'receipt',
      qtyDelta: input.qty,
      unit: material.unit,
      unitCostRial: input.unitCostRial,
      totalCostRial: Math.round(input.qty * input.unitCostRial),
      referenceType: 'raw_receipt',
      referenceCode: input.referenceCode || input.batchNumber,
      jalaliDate: input.entryJalaliDate,
      notes: (input.notes || 'ورود کالا به انبار مواد اولیه و بروزرسانی میانگین موزون').slice(0, 400),
      isTestData: material.isTestData,
      createdBy: actor.uid,
      createdByName: actor.fullName,
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    // Alert if raw material price jumped > 12%
    if (oldAvg > 0 && (input.unitCostRial - oldAvg) / oldAvg > 0.12) {
      await createSystemAlert(actor, {
        severity: 'warning',
        category: 'price_spike',
        title: `افزایش قیمت غیرعادی ${material.name}`,
        message: `قیمت خرید جدید (${input.unitCostRial.toLocaleString('fa-IR')} ریال) بیش از ۱۲٪ بالاتر از میانگین موزون قبلی (${oldAvg.toLocaleString('fa-IR')} ریال) است.`,
        department: 'واحد مالی و خرید',
        jalaliDate: input.entryJalaliDate,
        status: 'open',
        referenceModule: 'raw_warehouse',
        referenceId: material.id,
        isTestData: material.isTestData,
      });
    }

    // Alert if expiry is within 20 days
    if (daysUntilJalali(input.expiryJalaliDate, input.entryJalaliDate) <= 20) {
      await createSystemAlert(actor, {
        severity: 'warning',
        category: 'expiry_risk',
        title: `نزدیک‌شدن تاریخ انقضا: ${material.name}`,
        message: `بچ ${input.batchNumber} با تاریخ انقضای ${input.expiryJalaliDate} کمتر از ۲۰ روز اعتبار دارد.`,
        department: 'واحد انبار مواد اولیه',
        jalaliDate: input.entryJalaliDate,
        status: 'open',
        referenceModule: 'raw_warehouse',
        referenceId: lotId,
        isTestData: material.isTestData,
      });
    }

    // Cascade weighted-average price update into Product Costing (CEO / Finance only)
    if (actor.role === 'ceo' || actor.role === 'finance_manager') {
      const updatedMaterials = allMaterials.map((m) =>
        m.id === material.id ? { ...m, currentQty: newQty, weightedAvgCostRial: newWeightedAvg, totalValueRial: newTotalValue } : m
      );
      const affectedProducts = allProducts.filter((p) => p.bomItems.some((b) => b.rawMaterialId === material.id));
      for (const prod of affectedProducts) {
        const existingCost = allCostings.find((c) => c.productId === prod.id);
        const computed = computeProductCostingValues(
          prod,
          updatedMaterials,
          existingCost,
          allBatches.filter((b) => b.productId === prod.id)
        );
        await setDoc(doc(db, 'product_costing', prod.id), {
          productId: prod.id,
          productCode: prod.code,
          productName: prod.name,
          ...computed,
          isTestData: prod.isTestData,
          updatedBy: actor.uid,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await logAudit(
      actor,
      'create',
      'raw_material_lots',
      lotId,
      `${material.code} — بچ ${input.batchNumber}`,
      `ورود ${input.qty} ${material.unit} با قیمت ${input.unitCostRial.toLocaleString('fa-IR')} ریال (میانگین موزون جدید: ${newWeightedAvg.toLocaleString('fa-IR')} ریال)`,
      material.isTestData
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `raw_material_lots/${lotId}`);
  }
}

export async function createProductionBatch(
  actor: UserProfile,
  input: {
    batchNumber: string;
    jalaliDate: string;
    expiryJalaliDate: string;
    product: Product;
    order?: SalesOrder;
    plannedKg: number;
    actualKg: number;
    wasteKg: number;
    nonConformingKg: number;
    downtimeMinutes: number;
    downtimeReason?: string;
    workersCount: number;
    notes?: string;
    isTestData?: boolean;
  },
  rawMaterials: RawMaterial[],
  rawLots: RawMaterialLot[],
  existingBatches: ProductionBatch[]
): Promise<string> {
  const cleanBatchNo = input.batchNumber.trim().toUpperCase();
  if (existingBatches.some((b) => b.batchNumber.toUpperCase() === cleanBatchNo)) {
    throw new Error(`شماره بچ ${cleanBatchNo} قبلاً در سیستم ثبت شده است.`);
  }
  if (input.plannedKg <= 0 || input.actualKg < 0) {
    throw new Error('مقدار تولید برنامه‌ریزی‌شده و واقعی باید معتبر باشد.');
  }

  // Compute BOM material requirements & check non-negative stock
  const matMap = new Map(rawMaterials.map((m) => [m.id, m]));
  const consumedMaterials: ConsumedMaterialEntry[] = [];
  const totalInputKg = input.actualKg + input.wasteKg + input.nonConformingKg;

  for (const bom of input.product.bomItems || []) {
    const mat = matMap.get(bom.rawMaterialId);
    if (!mat) continue;
    const reqQty = Number(((totalInputKg * bom.kgPer100Kg) / 100).toFixed(2));
    if (reqQty > mat.currentQty) {
      throw new Error(
        `موجودی ماده اولیه «${mat.name}» کافی نیست (نیاز: ${reqQty}، موجودی فعلی: ${mat.currentQty}). ثبت موجودی منفی مجاز نیست.`
      );
    }
    consumedMaterials.push({
      rawMaterialId: mat.id,
      rawMaterialCode: mat.code,
      rawMaterialName: mat.name,
      qtyKg: reqQty,
      unitCostRial: mat.weightedAvgCostRial,
      totalCostRial: Math.round(reqQty * mat.weightedAvgCostRial),
    });
  }

  const packWeightKg = Math.max(input.product.packWeightGrams / 1000, 0.05);
  const plannedPacks = Math.round(input.plannedKg / packWeightKg);
  const actualPacks = Math.round(input.actualKg / packWeightKg);
  const efficiencyPct = input.plannedKg > 0 ? Number(((input.actualKg / input.plannedKg) * 100).toFixed(1)) : 0;
  const isTestData = input.isTestData ?? input.product.isTestData ?? false;

  const batchId = generateSafeDocId('pb');
  const fgLotId = generateSafeDocId('fgl');

  try {
    const wb = writeBatch(db);
    wb.set(doc(db, 'production_batches', batchId), {
      batchNumber: cleanBatchNo,
      jalaliDate: input.jalaliDate,
      productId: input.product.id,
      productCode: input.product.code,
      productName: input.product.name,
      productGroup: input.product.group,
      bomVersionNumber: input.product.activeBomVersion,
      orderId: input.order?.id || '',
      orderCode: input.order?.orderCode || '',
      plannedKg: input.plannedKg,
      actualKg: input.actualKg,
      plannedPacks,
      actualPacks,
      wasteKg: input.wasteKg,
      nonConformingKg: input.nonConformingKg,
      downtimeMinutes: input.downtimeMinutes,
      downtimeReason: (input.downtimeReason || '').slice(0, 240),
      workersCount: input.workersCount,
      efficiencyPct,
      status: 'qc_pending',
      qcStatus: 'pending',
      consumedMaterials,
      notes: (input.notes || '').slice(0, 500),
      isTestData,
      createdBy: actor.uid,
      createdByName: actor.fullName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Deduct raw materials & FEFO lots
    for (const consumed of consumedMaterials) {
      const mat = matMap.get(consumed.rawMaterialId)!;
      const remaining = Number(Math.max(0, mat.currentQty - consumed.qtyKg).toFixed(2));
      wb.update(doc(db, 'raw_materials', mat.id), {
        currentQty: remaining,
        totalValueRial: Math.round(remaining * mat.weightedAvgCostRial),
        updatedAt: serverTimestamp(),
      });

      // FEFO lot deduction (earliest expiry first)
      let toDeduct = consumed.qtyKg;
      const eligibleLots = rawLots
        .filter((l) => l.rawMaterialId === mat.id && l.remainingQty > 0)
        .sort((a, b) => a.expiryJalaliDate.localeCompare(b.expiryJalaliDate));
      for (const lot of eligibleLots) {
        if (toDeduct <= 0) break;
        const take = Math.min(lot.remainingQty, toDeduct);
        wb.update(doc(db, 'raw_material_lots', lot.id), {
          remainingQty: Number((lot.remainingQty - take).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
        toDeduct = Number((toDeduct - take).toFixed(2));
      }

      const movId = generateSafeDocId('mov');
      wb.set(doc(db, 'inventory_movements', movId), {
        warehouseType: 'raw',
        itemId: mat.id,
        itemCode: mat.code,
        itemName: mat.name,
        batchNumber: cleanBatchNo,
        movementType: 'consumption',
        qtyDelta: -consumed.qtyKg,
        unit: mat.unit,
        unitCostRial: consumed.unitCostRial,
        totalCostRial: consumed.totalCostRial,
        referenceType: 'production_batch',
        referenceCode: cleanBatchNo,
        jalaliDate: input.jalaliDate,
        notes: `مصرف مواد اولیه در تولید بچ ${cleanBatchNo}`,
        isTestData,
        createdBy: actor.uid,
        createdByName: actor.fullName,
        createdAt: serverTimestamp(),
      });
    }

    // Create finished goods lot in pending QC status
    if (input.actualKg > 0) {
      wb.set(doc(db, 'finished_goods_lots', fgLotId), {
        productId: input.product.id,
        productCode: input.product.code,
        productName: input.product.name,
        batchNumber: cleanBatchNo,
        productionBatchId: batchId,
        productionJalaliDate: input.jalaliDate,
        expiryJalaliDate: input.expiryJalaliDate,
        initialKg: input.actualKg,
        remainingKg: input.actualKg,
        initialPacks: actualPacks,
        remainingPacks: actualPacks,
        qcStatus: 'pending',
        status: 'quarantined',
        isTestData,
        createdBy: actor.uid,
        createdByName: actor.fullName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const fgMovId = generateSafeDocId('mov');
      wb.set(doc(db, 'inventory_movements', fgMovId), {
        warehouseType: 'finished',
        itemId: input.product.id,
        itemCode: input.product.code,
        itemName: input.product.name,
        lotId: fgLotId,
        batchNumber: cleanBatchNo,
        movementType: 'production_in',
        qtyDelta: input.actualKg,
        unit: 'kg',
        referenceType: 'production_batch',
        referenceCode: cleanBatchNo,
        jalaliDate: input.jalaliDate,
        notes: `ورود محصول از خط تولید (در انتظار تأیید کنترل کیفیت)`,
        isTestData,
        createdBy: actor.uid,
        createdByName: actor.fullName,
        createdAt: serverTimestamp(),
      });
    }

    if (input.order) {
      wb.update(doc(db, 'sales_orders', input.order.id), {
        status: 'in_production',
        productionBatchId: batchId,
        updatedAt: serverTimestamp(),
      });
    }

    await wb.commit();

    // Automatic alerts for low stock, excess waste, or downtime
    for (const consumed of consumedMaterials) {
      const mat = matMap.get(consumed.rawMaterialId)!;
      const remaining = mat.currentQty - consumed.qtyKg;
      if (remaining <= mat.reorderPoint) {
        await createSystemAlert(actor, {
          severity: remaining <= mat.minQty ? 'critical' : 'warning',
          category: 'low_stock',
          title: `کمبود موجودی ماده اولیه: ${mat.name}`,
          message: `موجودی فعلی (${remaining} ${mat.unit}) به نقطه سفارش (${mat.reorderPoint}) رسیده است.`,
          department: 'واحد انبار مواد اولیه',
          jalaliDate: input.jalaliDate,
          status: 'open',
          referenceModule: 'raw_warehouse',
          referenceId: mat.id,
          isTestData,
        });
      }
    }

    const actualWastePct = totalInputKg > 0 ? (input.wasteKg / totalInputKg) * 100 : 0;
    if (actualWastePct > input.product.standardWastePct + 1) {
      await createSystemAlert(actor, {
        severity: 'warning',
        category: 'high_waste',
        title: `افزایش ضایعات در بچ ${cleanBatchNo}`,
        message: `ضایعات واقعی (${actualWastePct.toFixed(1)}٪) بالاتر از حد استاندارد (${input.product.standardWastePct}٪) ثبت شد.`,
        department: 'واحد تولید',
        jalaliDate: input.jalaliDate,
        status: 'open',
        referenceModule: 'production',
        referenceId: batchId,
        isTestData,
      });
    }

    if (input.downtimeMinutes >= 45) {
      await createSystemAlert(actor, {
        severity: 'warning',
        category: 'downtime',
        title: `توقف خط تولید در بچ ${cleanBatchNo}`,
        message: `مدت توقف ${input.downtimeMinutes} دقیقه به علت: ${input.downtimeReason || 'نامشخص'}`,
        department: 'واحد فنی و تعمیرات',
        jalaliDate: input.jalaliDate,
        status: 'open',
        referenceModule: 'production',
        referenceId: batchId,
        isTestData,
      });
    }

    await logAudit(
      actor,
      'create',
      'production_batches',
      batchId,
      `${cleanBatchNo} — ${input.product.name}`,
      `ثبت تولید ${input.actualKg} کیلوگرم (${actualPacks} بسته) با راندمان ${efficiencyPct}٪`,
      isTestData
    );
    return batchId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `production_batches/${batchId}`);
  }
}

export async function recordQcInspection(
  actor: UserProfile,
  input: Omit<QcInspection, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>,
  linkedFgLots: FinishedGoodsLot[]
): Promise<string> {
  const id = generateSafeDocId('qc');
  try {
    const wb = writeBatch(db);
    wb.set(doc(db, 'qc_inspections', id), {
      ...input,
      createdBy: actor.uid,
      createdByName: actor.fullName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const mappedQcStatus = input.overallResult === 'rejected' ? 'rejected' : 'approved';

    if (input.targetType === 'production_batch') {
      wb.update(doc(db, 'production_batches', input.targetId), {
        qcStatus: mappedQcStatus,
        status: mappedQcStatus === 'approved' ? 'approved' : 'rejected',
        updatedAt: serverTimestamp(),
      });
      const matchingFg = linkedFgLots.find((l) => l.productionBatchId === input.targetId || l.batchNumber === input.batchNumber);
      if (matchingFg) {
        wb.update(doc(db, 'finished_goods_lots', matchingFg.id), {
          qcStatus: mappedQcStatus,
          status: mappedQcStatus === 'approved' ? 'active' : 'quarantined',
          updatedAt: serverTimestamp(),
        });
      }
    } else if (input.targetType === 'raw_lot') {
      wb.update(doc(db, 'raw_material_lots', input.targetId), {
        qcStatus: mappedQcStatus,
        updatedAt: serverTimestamp(),
      });
    } else if (input.targetType === 'fg_lot') {
      wb.update(doc(db, 'finished_goods_lots', input.targetId), {
        qcStatus: mappedQcStatus,
        status: mappedQcStatus === 'approved' ? 'active' : 'quarantined',
        updatedAt: serverTimestamp(),
      });
    }

    await wb.commit();

    if (input.overallResult === 'rejected') {
      await createSystemAlert(actor, {
        severity: 'critical',
        category: 'qc_rejected',
        title: `عدم تأیید کیفیت بچ ${input.batchNumber}`,
        message: `${input.itemName} در آزمایشگاه رد شد. علت: ${input.nonConformityDesc || 'عدم انطباق با حد مجاز'}`,
        department: 'واحد کنترل کیفیت و آزمایشگاه',
        jalaliDate: input.jalaliDate,
        status: 'open',
        referenceModule: 'qc',
        referenceId: id,
        isTestData: input.isTestData,
      });
    }

    await logAudit(
      actor,
      'create',
      'qc_inspections',
      id,
      `${input.inspectionCode} — بچ ${input.batchNumber}`,
      `ثبت نتیجه کنترل کیفیت (${input.overallResult === 'approved' ? 'تأیید' : input.overallResult === 'rejected' ? 'رد' : 'مشروط'})`,
      input.isTestData
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `qc_inspections/${id}`);
  }
}

export async function createCustomer(
  actor: UserProfile,
  input: Omit<Customer, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = generateSafeDocId('cus');
  try {
    await setDoc(doc(db, 'customers', id), {
      ...input,
      createdBy: actor.uid,
      createdByName: actor.fullName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'create', 'customers', id, `${input.code} — ${input.name}`, 'ثبت مشتری جدید', input.isTestData);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `customers/${id}`);
  }
}

export async function createSalesOrder(
  actor: UserProfile,
  input: Omit<SalesOrder, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = generateSafeDocId('ord');
  try {
    await setDoc(doc(db, 'sales_orders', id), {
      ...input,
      createdBy: actor.uid,
      createdByName: actor.fullName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'create', 'sales_orders', id, `${input.orderCode} — ${input.customerName}`, 'ثبت سفارش مشتری', input.isTestData);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `sales_orders/${id}`);
  }
}

export async function updateOrderStatus(
  actor: UserProfile,
  order: SalesOrder,
  nextStatus: OrderStatus,
  extra?: { delayReason?: string; cancelReason?: string; actualDeliveryJalaliDate?: string }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'sales_orders', order.id), {
      status: nextStatus,
      ...(extra?.delayReason !== undefined ? { delayReason: extra.delayReason } : {}),
      ...(extra?.cancelReason !== undefined ? { cancelReason: extra.cancelReason } : {}),
      ...(extra?.actualDeliveryJalaliDate !== undefined ? { actualDeliveryJalaliDate: extra.actualDeliveryJalaliDate } : {}),
      updatedAt: serverTimestamp(),
    });
    await logAudit(
      actor,
      'status_change',
      'sales_orders',
      order.id,
      order.orderCode,
      `تغییر وضعیت سفارش از ${order.status} به ${nextStatus}`,
      order.isTestData
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sales_orders/${order.id}`);
  }
}

export async function createSalesInvoice(
  actor: UserProfile,
  input: Omit<SalesInvoice, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>,
  customer: Customer,
  fgLots: FinishedGoodsLot[],
  existingInvoices: SalesInvoice[]
): Promise<string> {
  const cleanNo = input.invoiceNumber.trim().toUpperCase();
  if (existingInvoices.some((inv) => inv.invoiceNumber.toUpperCase() === cleanNo)) {
    throw new Error(`شماره فاکتور ${cleanNo} تکراری است و قبلاً ثبت شده است.`);
  }

  // Verify QC-approved finished goods stock before dispatch
  const lotUpdates: { lot: FinishedGoodsLot; takeKg: number; takePacks: number }[] = [];
  for (const item of input.items) {
    let needKg = item.qtyKg;
    const approvedLots = fgLots
      .filter((l) => l.productId === item.productId && l.qcStatus === 'approved' && l.status === 'active' && l.remainingKg > 0)
      .sort((a, b) => a.expiryJalaliDate.localeCompare(b.expiryJalaliDate));
    const totalAvail = approvedLots.reduce((acc, l) => acc + l.remainingKg, 0);
    if (totalAvail < needKg) {
      throw new Error(
        `موجودی تأییدشده (کنترل کیفیت) برای «${item.productName}» کافی نیست (نیاز: ${needKg} کیلو، موجودی تأییدشده: ${totalAvail} کیلو).`
      );
    }
    for (const lot of approvedLots) {
      if (needKg <= 0) break;
      const takeKg = Number(Math.min(lot.remainingKg, needKg).toFixed(2));
      const ratio = lot.initialKg > 0 ? takeKg / lot.initialKg : 0;
      const takePacks = Math.min(lot.remainingPacks, Math.round(lot.initialPacks * ratio));
      lotUpdates.push({ lot, takeKg, takePacks });
      needKg = Number((needKg - takeKg).toFixed(2));
    }
  }

  const id = generateSafeDocId('inv');
  try {
    const wb = writeBatch(db);
    wb.set(doc(db, 'sales_invoices', id), {
      ...input,
      invoiceNumber: cleanNo,
      createdBy: actor.uid,
      createdByName: actor.fullName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Update Customer AR balance
    wb.update(doc(db, 'customers', customer.id), {
      balanceRial: Math.round(customer.balanceRial + input.remainingRial),
      updatedAt: serverTimestamp(),
    });

    // Deduct Finished Goods Lots & log movements
    for (const u of lotUpdates) {
      const remKg = Number(Math.max(0, u.lot.remainingKg - u.takeKg).toFixed(2));
      const remPacks = Math.max(0, u.lot.remainingPacks - u.takePacks);
      wb.update(doc(db, 'finished_goods_lots', u.lot.id), {
        remainingKg: remKg,
        remainingPacks: remPacks,
        status: remKg <= 0 ? 'depleted' : 'active',
        updatedAt: serverTimestamp(),
      });

      const movId = generateSafeDocId('mov');
      wb.set(doc(db, 'inventory_movements', movId), {
        warehouseType: 'finished',
        itemId: u.lot.productId,
        itemCode: u.lot.productCode,
        itemName: u.lot.productName,
        lotId: u.lot.id,
        batchNumber: u.lot.batchNumber,
        movementType: 'sales_dispatch',
        qtyDelta: -u.takeKg,
        unit: 'kg',
        referenceType: 'sales_invoice',
        referenceCode: cleanNo,
        jalaliDate: input.jalaliDate,
        notes: `خروج محصول بابت فاکتور فروش ${cleanNo} (${customer.name})`,
        isTestData: input.isTestData,
        createdBy: actor.uid,
        createdByName: actor.fullName,
        createdAt: serverTimestamp(),
      });
    }

    if (input.orderId) {
      wb.update(doc(db, 'sales_orders', input.orderId), {
        status: 'delivered',
        actualDeliveryJalaliDate: input.jalaliDate,
        updatedAt: serverTimestamp(),
      });
    }

    await wb.commit();
    await logAudit(
      actor,
      'create',
      'sales_invoices',
      id,
      `${cleanNo} — ${customer.name}`,
      `صدور فاکتور فروش (${input.paymentType === 'cash' ? 'نقدی' : 'اعتباری'}) به مبلغ خالص ${input.netTotalRial.toLocaleString('fa-IR')} ریال`,
      input.isTestData
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sales_invoices/${id}`);
  }
}

export async function createSupplier(
  actor: UserProfile,
  input: Omit<Supplier, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = generateSafeDocId('sup');
  try {
    await setDoc(doc(db, 'suppliers', id), {
      ...input,
      createdBy: actor.uid,
      createdByName: actor.fullName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'create', 'suppliers', id, `${input.code} — ${input.name}`, 'ثبت تأمین‌کننده جدید', input.isTestData);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `suppliers/${id}`);
  }
}

export async function createPurchaseOrder(
  actor: UserProfile,
  input: Omit<PurchaseOrder, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>,
  supplier: Supplier,
  existingPOs: PurchaseOrder[]
): Promise<string> {
  const cleanNo = input.poNumber.trim().toUpperCase();
  if (existingPOs.some((p) => p.poNumber.toUpperCase() === cleanNo)) {
    throw new Error(`شماره سفارش خرید ${cleanNo} تکراری است.`);
  }
  const id = generateSafeDocId('po');
  try {
    const wb = writeBatch(db);
    wb.set(doc(db, 'purchase_orders', id), {
      ...input,
      poNumber: cleanNo,
      createdBy: actor.uid,
      createdByName: actor.fullName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (input.status === 'received' || input.status === 'invoiced') {
      wb.update(doc(db, 'suppliers', supplier.id), {
        balancePayableRial: Math.round(supplier.balancePayableRial + (input.totalAmountRial - input.paidAmountRial)),
        updatedAt: serverTimestamp(),
      });
    }
    await wb.commit();
    await logAudit(actor, 'create', 'purchase_orders', id, `${cleanNo} — ${supplier.name}`, `ثبت سفارش خرید به مبلغ ${input.totalAmountRial.toLocaleString('fa-IR')} ریال`, input.isTestData);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `purchase_orders/${id}`);
  }
}

export async function receivePurchaseOrderIntoWarehouse(
  actor: UserProfile,
  po: PurchaseOrder,
  supplier: Supplier | undefined,
  rawMaterials: RawMaterial[],
  allProducts: Product[],
  allCostings: ProductCosting[],
  allBatches: ProductionBatch[]
): Promise<void> {
  const today = getTodayJalali();
  try {
    await updateDoc(doc(db, 'purchase_orders', po.id), {
      status: 'received',
      receivedJalaliDate: today,
      updatedAt: serverTimestamp(),
    });
    if (supplier && ['ceo', 'procurement_lead', 'finance_manager'].includes(actor.role)) {
      await updateDoc(doc(db, 'suppliers', supplier.id), {
        balancePayableRial: Math.round(supplier.balancePayableRial + (po.totalAmountRial - po.paidAmountRial)),
        updatedAt: serverTimestamp(),
      });
    }
    for (const item of po.items) {
      const mat = rawMaterials.find((m) => m.id === item.rawMaterialId);
      if (mat) {
        await receiveRawMaterialLot(
          actor,
          mat,
          {
            batchNumber: item.batchNumber || `LOT-${po.poNumber}`,
            qty: item.qty,
            unitCostRial: item.unitPriceRial,
            entryJalaliDate: today,
            expiryJalaliDate: item.expiryJalaliDate,
            supplierId: po.supplierId,
            supplierName: po.supplierName,
            referenceCode: po.poNumber,
            notes: `تحویل از سفارش خرید ${po.poNumber}`,
          },
          allProducts,
          rawMaterials,
          allCostings,
          allBatches
        );
      }
    }
    await logAudit(actor, 'status_change', 'purchase_orders', po.id, po.poNumber, 'تحویل کامل سفارش خرید و ورود به انبار مواد اولیه', po.isTestData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `purchase_orders/${po.id}`);
  }
}

export async function createFinancialAccount(
  actor: UserProfile,
  input: Omit<FinancialAccount, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = generateSafeDocId('acc');
  try {
    await setDoc(doc(db, 'financial_accounts', id), {
      ...input,
      createdBy: actor.uid,
      createdByName: actor.fullName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'create', 'financial_accounts', id, `${input.code} — ${input.name}`, 'ایجاد حساب بانکی/صندوق', input.isTestData);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `financial_accounts/${id}`);
  }
}

export async function postFinancialTransaction(
  actor: UserProfile,
  input: Omit<FinancialTransaction, 'id' | 'createdBy' | 'createdByName' | 'createdAt'>,
  account: FinancialAccount,
  budgets: UnitBudget[],
  existingTransactions: FinancialTransaction[]
): Promise<string> {
  if (input.amountRial <= 0) {
    throw new Error('مبلغ سند مالی باید بزرگ‌تر از صفر باشد.');
  }
  const id = generateSafeDocId('ftx');
  const delta = input.txType === 'receipt' ? input.amountRial : -input.amountRial;

  try {
    const wb = writeBatch(db);
    wb.set(doc(db, 'financial_transactions', id), {
      ...input,
      createdBy: actor.uid,
      createdByName: actor.fullName,
      createdAt: serverTimestamp(),
    });
    wb.update(doc(db, 'financial_accounts', account.id), {
      balanceRial: Math.round(account.balanceRial + delta),
      updatedAt: serverTimestamp(),
    });
    await wb.commit();

    // Check unit budget cap if expense/payment
    if (input.txType === 'expense' || input.txType === 'payment') {
      const monthKey = input.jalaliDate.slice(0, 7).replace('/', '-');
      const unitBudget = budgets.find((b) => b.department === input.department && b.jalaliMonth === monthKey);
      if (unitBudget && unitBudget.expenseCapRial > 0) {
        const spent =
          existingTransactions
            .filter(
              (t) =>
                t.department === input.department &&
                t.jalaliDate.startsWith(input.jalaliDate.slice(0, 7)) &&
                (t.txType === 'expense' || t.txType === 'payment')
            )
            .reduce((acc, t) => acc + t.amountRial, 0) + input.amountRial;
        if (spent > unitBudget.expenseCapRial) {
          await createSystemAlert(actor, {
            severity: 'critical',
            category: 'budget_overrun',
            title: `عبور از سقف بودجه مصوب ${input.department}`,
            message: `هزینه تجمعی ماه (${spent.toLocaleString('fa-IR')} ریال) از سقف بودجه مصوب (${unitBudget.expenseCapRial.toLocaleString('fa-IR')} ریال) عبور کرد.`,
            department: input.department,
            jalaliDate: input.jalaliDate,
            status: 'open',
            referenceModule: 'budgets',
            referenceId: unitBudget.id,
            isTestData: input.isTestData,
          });
        }
      }
    }

    await logAudit(
      actor,
      'create',
      'financial_transactions',
      id,
      `${input.docNumber} — ${input.department}`,
      `ثبت سند ${input.txType === 'receipt' ? 'دریافت' : 'پرداخت/هزینه'} به مبلغ ${input.amountRial.toLocaleString('fa-IR')} ریال`,
      input.isTestData
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `financial_transactions/${id}`);
  }
}

export async function createCheque(
  actor: UserProfile,
  input: Omit<Cheque, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = generateSafeDocId('chq');
  try {
    await setDoc(doc(db, 'cheques', id), {
      ...input,
      createdBy: actor.uid,
      createdByName: actor.fullName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'create', 'cheques', id, input.serialNumber, `ثبت چک ${input.chequeType === 'receivable' ? 'دریافتی' : 'پرداختی'} به مبلغ ${input.amountRial.toLocaleString('fa-IR')} ریال`, input.isTestData);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `cheques/${id}`);
  }
}

export async function updateChequeStatus(
  actor: UserProfile,
  cheque: Cheque,
  status: Cheque['status']
): Promise<void> {
  try {
    await updateDoc(doc(db, 'cheques', cheque.id), {
      status,
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'status_change', 'cheques', cheque.id, cheque.serialNumber, `تغییر وضعیت چک به ${status}`, cheque.isTestData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `cheques/${cheque.id}`);
  }
}

export async function saveUnitBudget(
  actor: UserProfile,
  input: Omit<UnitBudget, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = generateSafeDocId('bdg');
  try {
    await setDoc(doc(db, 'unit_budgets', id), {
      ...input,
      createdBy: actor.uid,
      createdByName: actor.fullName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'create', 'unit_budgets', id, `${input.department} (${input.jalaliMonth})`, 'تعریف بودجه و اهداف ماهانه واحد', input.isTestData);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `unit_budgets/${id}`);
  }
}

export async function updateAlertStatus(actor: UserProfile, alert: AlertItem, status: AlertItem['status']): Promise<void> {
  try {
    await updateDoc(doc(db, 'alerts', alert.id), {
      status,
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'status_change', 'alerts', alert.id, alert.title, `تغییر وضعیت هشدار به ${status}`, alert.isTestData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `alerts/${alert.id}`);
  }
}

export async function upsertRoleInvite(
  actor: UserProfile,
  input: { email: string; fullName: string; role: UserProfile['role']; department: string; isActive: boolean }
): Promise<void> {
  const emailKey = input.email.trim().toLowerCase();
  const ref = doc(db, 'role_invites', emailKey);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        fullName: input.fullName.trim(),
        role: input.role,
        department: input.department,
        isActive: input.isActive,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        email: emailKey,
        fullName: input.fullName.trim(),
        role: input.role,
        department: input.department,
        isActive: input.isActive,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await logAudit(actor, existing.exists() ? 'update' : 'create', 'role_invites', emailKey, `${input.fullName} (${emailKey})`, `تخصیص نقش ${input.role} به کاربر`, false);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `role_invites/${emailKey}`);
  }
}

export async function updateExistingUserProfile(
  actor: UserProfile,
  targetUser: UserProfile,
  patch: { fullName: string; role: UserProfile['role']; department: string; isActive: boolean }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUser.id), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
    await logAudit(
      actor,
      'update',
      'users',
      targetUser.id,
      `${patch.fullName} (${targetUser.email})`,
      `تغییر سطح دسترسی به ${patch.role} / وضعیت: ${patch.isActive ? 'فعال' : 'غیرفعال'}`,
      false
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.id}`);
  }
}

export async function checkCollectionHasTestData(colName: string): Promise<boolean> {
  try {
    const snap = await getDocs(query(collection(db, colName), where('isTestData', '==', true)));
    return !snap.empty;
  } catch {
    return false;
  }
}
