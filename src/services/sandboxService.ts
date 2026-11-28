import { collection, doc, getDocs, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { UserProfile } from '../types/erp';
import { logAudit } from './erpService';

const SANDBOX_COLLECTIONS = [
  'products',
  'bom_versions',
  'product_costing',
  'raw_materials',
  'raw_material_lots',
  'finished_goods_lots',
  'inventory_movements',
  'production_batches',
  'qc_inspections',
  'customers',
  'sales_orders',
  'sales_invoices',
  'suppliers',
  'purchase_orders',
  'financial_accounts',
  'financial_transactions',
  'cheques',
  'unit_budgets',
  'alerts',
];

export async function seedIsolatedSandboxData(actor: UserProfile): Promise<void> {
  if (actor.role !== 'ceo') {
    throw new Error('فقط مدیرعامل مجاز به بارگذاری داده‌های آزمایشی ایزوله است.');
  }

  const now = serverTimestamp();
  const base = {
    isTestData: true,
    createdBy: actor.uid,
    createdByName: actor.fullName,
    createdAt: now,
    updatedAt: now,
  };

  try {
    // Clear any prior isolated test records first so re-seeding never triggers updates on immutable collections (e.g. financial_transactions)
    for (const colName of SANDBOX_COLLECTIONS) {
      const existingSnap = await getDocs(query(collection(db, colName), where('isTestData', '==', true)));
      if (existingSnap.empty) continue;
      const clearBatch = writeBatch(db);
      existingSnap.docs.forEach((d) => clearBatch.delete(d.ref));
      await clearBatch.commit();
    }

    const wb = writeBatch(db);

    // 1. Suppliers
    const suppliers = [
      { id: 'sb_sup_1', code: 'SUP-001', name: 'کشتارگاه صنعتی دام‌پرور البرز', contactName: 'حسین مرادی', phone: '026-34512090', address: 'کرج، شهرک صنعتی بهارستان', category: 'گوشت قرمز و مرغ', ratingQuality: 4.7, ratingDelivery: 4.5, avgDelayDays: 0.5, balancePayableRial: 1850000000, isActive: true },
      { id: 'sb_sup_2', code: 'SUP-002', name: 'ادویه و چاشنی طراوت پارس', contactName: 'سارا کرمی', phone: '021-55689012', address: 'تهران، جاده قدیم کرج', category: 'ادویه و افزودنی', ratingQuality: 4.9, ratingDelivery: 4.8, avgDelayDays: 0.2, balancePayableRial: 420000000, isActive: true },
      { id: 'sb_sup_3', code: 'SUP-003', name: 'پوشش و بسته‌بندی سپهر پلیمر', contactName: 'رضا شریفی', phone: '021-44903211', address: 'تهران، شهرک صنعتی شمس‌آباد', category: 'بسته‌بندی و کارتن', ratingQuality: 4.4, ratingDelivery: 4.1, avgDelayDays: 1.5, balancePayableRial: 310000000, isActive: true },
    ];
    for (const { id, ...s } of suppliers) wb.set(doc(db, 'suppliers', id), { ...s, ...base });

    // 2. Raw Materials
    const materials = [
      { id: 'sb_rm_1', code: 'RM-MT-001', name: 'گوشت گوساله ممتاز بدون چربی', category: 'meat', unit: 'kg', currentQty: 1450, minQty: 400, maxQty: 3000, reorderPoint: 600, weightedAvgCostRial: 5400000, totalValueRial: 7830000000, supplierId: 'sb_sup_1', supplierName: 'کشتارگاه صنعتی دام‌پرور البرز' },
      { id: 'sb_rm_2', code: 'RM-MT-002', name: 'سینه مرغ تازه پاک‌شده', category: 'meat', unit: 'kg', currentQty: 1820, minQty: 500, maxQty: 3500, reorderPoint: 750, weightedAvgCostRial: 1950000, totalValueRial: 3549000000, supplierId: 'sb_sup_1', supplierName: 'کشتارگاه صنعتی دام‌پرور البرز' },
      { id: 'sb_rm_3', code: 'RM-SP-001', name: 'میکس ادویه فرانکفورتر و ژامبون', category: 'spices', unit: 'kg', currentQty: 95, minQty: 80, maxQty: 400, reorderPoint: 120, weightedAvgCostRial: 3100000, totalValueRial: 294500000, supplierId: 'sb_sup_2', supplierName: 'ادویه و چاشنی طراوت پارس' },
      { id: 'sb_rm_4', code: 'RM-AD-001', name: 'پلی‌فسفات و نیتریت مجاز خوراکی', category: 'additives', unit: 'kg', currentQty: 160, minQty: 50, maxQty: 300, reorderPoint: 70, weightedAvgCostRial: 2600000, totalValueRial: 416000000, supplierId: 'sb_sup_2', supplierName: 'ادویه و چاشنی طراوت پارس' },
      { id: 'sb_rm_5', code: 'RM-OL-001', name: 'روغن مایع گیاهی خوراکی', category: 'oil', unit: 'kg', currentQty: 640, minQty: 200, maxQty: 1200, reorderPoint: 300, weightedAvgCostRial: 1150000, totalValueRial: 736000000, supplierId: 'sb_sup_2', supplierName: 'ادویه و چاشنی طراوت پارس' },
      { id: 'sb_rm_6', code: 'RM-PK-001', name: 'پوشش پلی‌آمید و لفاف وکیوم', category: 'packaging', unit: 'pack', currentQty: 4200, minQty: 1000, maxQty: 10000, reorderPoint: 1500, weightedAvgCostRial: 95000, totalValueRial: 399000000, supplierId: 'sb_sup_3', supplierName: 'پوشش و بسته‌بندی سپهر پلیمر' },
    ];
    for (const { id, ...m } of materials) wb.set(doc(db, 'raw_materials', id), { ...m, ...base });

    // 3. Raw Material Lots (including 1 near-expiry lot)
    const rawLots = [
      { id: 'sb_rml_1', rawMaterialId: 'sb_rm_1', rawMaterialCode: 'RM-MT-001', rawMaterialName: 'گوشت گوساله ممتاز بدون چربی', batchNumber: 'LOT-MT-14051002', supplierId: 'sb_sup_1', supplierName: 'کشتارگاه صنعتی دام‌پرور البرز', entryJalaliDate: '1405/10/02', expiryJalaliDate: '1405/10/20', initialQty: 1600, remainingQty: 1450, unitCostRial: 5400000, qcStatus: 'approved' },
      { id: 'sb_rml_2', rawMaterialId: 'sb_rm_2', rawMaterialCode: 'RM-MT-002', rawMaterialName: 'سینه مرغ تازه پاک‌شده', batchNumber: 'LOT-CK-14051003', supplierId: 'sb_sup_1', supplierName: 'کشتارگاه صنعتی دام‌پرور البرز', entryJalaliDate: '1405/10/03', expiryJalaliDate: '1405/10/14', initialQty: 2000, remainingQty: 1820, unitCostRial: 1950000, qcStatus: 'approved' },
      { id: 'sb_rml_3', rawMaterialId: 'sb_rm_3', rawMaterialCode: 'RM-SP-001', rawMaterialName: 'میکس ادویه فرانکفورتر و ژامبون', batchNumber: 'LOT-SP-14051001', supplierId: 'sb_sup_2', supplierName: 'ادویه و چاشنی طراوت پارس', entryJalaliDate: '1405/10/01', expiryJalaliDate: '1406/04/01', initialQty: 150, remainingQty: 95, unitCostRial: 3100000, qcStatus: 'approved' },
    ];
    for (const { id, ...l } of rawLots) wb.set(doc(db, 'raw_material_lots', id), { ...l, ...base });

    // 4. Products + BOM Versions + Confidential Costing
    const products = [
      {
        id: 'sb_prd_1',
        code: 'PRD-001',
        name: 'سوسیس فرانکفورتر گوشت ۷۰٪ دارا',
        group: 'سوسیس',
        packWeightGrams: 500,
        packagingType: 'وکیوم پلی‌آمید ۵۰۰ گرمی',
        standardYieldKg: 500,
        standardWastePct: 2.5,
        sellingPriceRial: 6200000,
        activeBomVersion: 2,
        bomItems: [
          { rawMaterialId: 'sb_rm_1', rawMaterialCode: 'RM-MT-001', rawMaterialName: 'گوشت گوساله ممتاز بدون چربی', category: 'meat', percentage: 70, kgPer100Kg: 70 },
          { rawMaterialId: 'sb_rm_5', rawMaterialCode: 'RM-OL-001', rawMaterialName: 'روغن مایع گیاهی خوراکی', category: 'oil', percentage: 12, kgPer100Kg: 12 },
          { rawMaterialId: 'sb_rm_3', rawMaterialCode: 'RM-SP-001', rawMaterialName: 'میکس ادویه فرانکفورتر و ژامبون', category: 'spices', percentage: 4, kgPer100Kg: 4 },
          { rawMaterialId: 'sb_rm_4', rawMaterialCode: 'RM-AD-001', rawMaterialName: 'پلی‌فسفات و نیتریت مجاز خوراکی', category: 'additives', percentage: 2, kgPer100Kg: 2 },
        ],
        isActive: true,
        costing: {
          rawMaterialCostPerKg: 3918000,
          additivesCostPerKg: 176000,
          packagingCostPerPack: 135000,
          directLaborCostPerKg: 210000,
          energyCostPerKg: 110000,
          overheadCostPerKg: 165000,
          wasteCostPerKg: 121225,
          transportCostPerKg: 85000,
          standardCostPerKg: 5055225,
          standardCostPerPack: 2527613,
          actualCostPerKg: 5110000,
          suggestedSellingPriceRial: 6319031,
          sellingPriceRial: 6200000,
          grossProfitPerKg: 1090000,
          profitMarginPct: 17.6,
        },
      },
      {
        id: 'sb_prd_2',
        code: 'PRD-002',
        name: 'کالباس مارتادلا مرغ ۶۰٪ دارا',
        group: 'کالباس',
        packWeightGrams: 1000,
        packagingType: 'رول لمینت ۱ کیلوگرمی',
        standardYieldKg: 600,
        standardWastePct: 2.0,
        sellingPriceRial: 3450000,
        activeBomVersion: 1,
        bomItems: [
          { rawMaterialId: 'sb_rm_2', rawMaterialCode: 'RM-MT-002', rawMaterialName: 'سینه مرغ تازه پاک‌شده', category: 'meat', percentage: 60, kgPer100Kg: 60 },
          { rawMaterialId: 'sb_rm_5', rawMaterialCode: 'RM-OL-001', rawMaterialName: 'روغن مایع گیاهی خوراکی', category: 'oil', percentage: 15, kgPer100Kg: 15 },
          { rawMaterialId: 'sb_rm_3', rawMaterialCode: 'RM-SP-001', rawMaterialName: 'میکس ادویه فرانکفورتر و ژامبون', category: 'spices', percentage: 3.5, kgPer100Kg: 3.5 },
          { rawMaterialId: 'sb_rm_4', rawMaterialCode: 'RM-AD-001', rawMaterialName: 'پلی‌فسفات و نیتریت مجاز خوراکی', category: 'additives', percentage: 1.5, kgPer100Kg: 1.5 },
        ],
        isActive: true,
        costing: {
          rawMaterialCostPerKg: 1342500,
          additivesCostPerKg: 147500,
          packagingCostPerPack: 145000,
          directLaborCostPerKg: 185000,
          energyCostPerKg: 98000,
          overheadCostPerKg: 145000,
          wasteCostPerKg: 41260,
          transportCostPerKg: 75000,
          standardCostPerKg: 2179260,
          standardCostPerPack: 2179260,
          actualCostPerKg: 2215000,
          suggestedSellingPriceRial: 2724075,
          sellingPriceRial: 3450000,
          grossProfitPerKg: 1235000,
          profitMarginPct: 35.8,
        },
      },
      {
        id: 'sb_prd_3',
        code: 'PRD-003',
        name: 'همبرگر ممتاز ۹۰٪ گوشت دارا',
        group: 'همبرگر و کباب لقمه',
        packWeightGrams: 400,
        packagingType: 'جعبه مقوایی ۴ عددی',
        standardYieldKg: 400,
        standardWastePct: 1.8,
        sellingPriceRial: 7400000,
        activeBomVersion: 1,
        bomItems: [
          { rawMaterialId: 'sb_rm_1', rawMaterialCode: 'RM-MT-001', rawMaterialName: 'گوشت گوساله ممتاز بدون چربی', category: 'meat', percentage: 90, kgPer100Kg: 90 },
          { rawMaterialId: 'sb_rm_3', rawMaterialCode: 'RM-SP-001', rawMaterialName: 'میکس ادویه فرانکفورتر و ژامبون', category: 'spices', percentage: 3, kgPer100Kg: 3 },
        ],
        isActive: true,
        costing: {
          rawMaterialCostPerKg: 4860000,
          additivesCostPerKg: 93000,
          packagingCostPerPack: 160000,
          directLaborCostPerKg: 230000,
          energyCostPerKg: 125000,
          overheadCostPerKg: 170000,
          wasteCostPerKg: 105804,
          transportCostPerKg: 90000,
          standardCostPerKg: 6073804,
          standardCostPerPack: 2429522,
          actualCostPerKg: 6120000,
          suggestedSellingPriceRial: 7592255,
          sellingPriceRial: 7400000,
          grossProfitPerKg: 1280000,
          profitMarginPct: 17.3,
        },
      },
      {
        id: 'sb_prd_4',
        code: 'PRD-004',
        name: 'ژامبون گوشت تنوری ۹۰٪ دارا',
        group: 'فرآورده‌های پخته و ژامبون',
        packWeightGrams: 500,
        packagingType: 'اسلایس وکیوم ۵۰۰ گرمی',
        standardYieldKg: 350,
        standardWastePct: 2.2,
        sellingPriceRial: 7850000,
        activeBomVersion: 1,
        bomItems: [
          { rawMaterialId: 'sb_rm_1', rawMaterialCode: 'RM-MT-001', rawMaterialName: 'گوشت گوساله ممتاز بدون چربی', category: 'meat', percentage: 90, kgPer100Kg: 90 },
          { rawMaterialId: 'sb_rm_3', rawMaterialCode: 'RM-SP-001', rawMaterialName: 'میکس ادویه فرانکفورتر و ژامبون', category: 'spices', percentage: 3.5, kgPer100Kg: 3.5 },
          { rawMaterialId: 'sb_rm_4', rawMaterialCode: 'RM-AD-001', rawMaterialName: 'پلی‌فسفات و نیتریت مجاز خوراکی', category: 'additives', percentage: 1.5, kgPer100Kg: 1.5 },
        ],
        isActive: true,
        costing: {
          rawMaterialCostPerKg: 4860000,
          additivesCostPerKg: 147500,
          packagingCostPerPack: 175000,
          directLaborCostPerKg: 250000,
          energyCostPerKg: 140000,
          overheadCostPerKg: 180000,
          wasteCostPerKg: 130405,
          transportCostPerKg: 90000,
          standardCostPerKg: 6147905,
          standardCostPerPack: 3073953,
          actualCostPerKg: 6190000,
          suggestedSellingPriceRial: 7684881,
          sellingPriceRial: 7850000,
          grossProfitPerKg: 1660000,
          profitMarginPct: 21.1,
        },
      },
    ];

    for (const p of products) {
      const { id, costing, ...prodData } = p;
      wb.set(doc(db, 'products', id), { ...prodData, ...base });
      wb.set(doc(db, 'bom_versions', `sb_bom_${p.code}`), {
        productId: id,
        productCode: p.code,
        productName: p.name,
        versionNumber: p.activeBomVersion,
        effectiveJalaliDate: '1405/10/01',
        items: p.bomItems,
        notes: 'نسخه استاندارد مصوب دی ۱۴۰۵',
        isActive: true,
        isTestData: true,
        createdBy: actor.uid,
        createdByName: actor.fullName,
        createdAt: now,
      });
      wb.set(doc(db, 'product_costing', id), {
        productId: id,
        productCode: p.code,
        productName: p.name,
        ...costing,
        isTestData: true,
        updatedBy: actor.uid,
        updatedAt: now,
      });
    }

    // 5. Production Batches & Finished Goods Lots
    const batches = [
      {
        id: 'sb_pb_1',
        batchNumber: 'BCH-14051003-01',
        jalaliDate: '1405/10/03',
        productId: 'sb_prd_1',
        productCode: 'PRD-001',
        productName: 'سوسیس فرانکفورتر گوشت ۷۰٪ دارا',
        productGroup: 'سوسیس',
        bomVersionNumber: 2,
        orderId: 'sb_ord_1',
        orderCode: 'ORD-1405-001',
        plannedKg: 500,
        actualKg: 492,
        plannedPacks: 1000,
        actualPacks: 984,
        wasteKg: 11,
        nonConformingKg: 3,
        downtimeMinutes: 20,
        downtimeReason: 'تنظیم فشار پرکن اتوماتیک',
        workersCount: 12,
        efficiencyPct: 98.4,
        status: 'approved',
        qcStatus: 'approved',
        consumedMaterials: [
          { rawMaterialId: 'sb_rm_1', rawMaterialCode: 'RM-MT-001', rawMaterialName: 'گوشت گوساله ممتاز بدون چربی', qtyKg: 354, unitCostRial: 5400000, totalCostRial: 1911600000 },
          { rawMaterialId: 'sb_rm_5', rawMaterialCode: 'RM-OL-001', rawMaterialName: 'روغن مایع گیاهی خوراکی', qtyKg: 60.7, unitCostRial: 1150000, totalCostRial: 69805000 },
        ],
        notes: 'تولید شیفت صبح با تأیید آزمایشگاه',
      },
      {
        id: 'sb_pb_2',
        batchNumber: 'BCH-14051004-01',
        jalaliDate: '1405/10/04',
        productId: 'sb_prd_2',
        productCode: 'PRD-002',
        productName: 'کالباس مارتادلا مرغ ۶۰٪ دارا',
        productGroup: 'کالباس',
        bomVersionNumber: 1,
        orderId: 'sb_ord_2',
        orderCode: 'ORD-1405-002',
        plannedKg: 600,
        actualKg: 585,
        plannedPacks: 600,
        actualPacks: 585,
        wasteKg: 14,
        nonConformingKg: 4,
        downtimeMinutes: 35,
        downtimeReason: 'شست‌وشو و تعویض تیغه کاتر',
        workersCount: 11,
        efficiencyPct: 97.5,
        status: 'approved',
        qcStatus: 'approved',
        consumedMaterials: [
          { rawMaterialId: 'sb_rm_2', rawMaterialCode: 'RM-MT-002', rawMaterialName: 'سینه مرغ تازه پاک‌شده', qtyKg: 362, unitCostRial: 1950000, totalCostRial: 705900000 },
        ],
        notes: 'راندمان مطابق برنامه',
      },
      {
        id: 'sb_pb_3',
        batchNumber: 'BCH-14051005-01',
        jalaliDate: '1405/10/05',
        productId: 'sb_prd_3',
        productCode: 'PRD-003',
        productName: 'همبرگر ممتاز ۹۰٪ گوشت دارا',
        productGroup: 'همبرگر و کباب لقمه',
        bomVersionNumber: 1,
        orderId: '',
        orderCode: '',
        plannedKg: 400,
        actualKg: 372,
        plannedPacks: 1000,
        actualPacks: 930,
        wasteKg: 16,
        nonConformingKg: 5,
        downtimeMinutes: 60,
        downtimeReason: 'افت برودت تونل انجماد سریع',
        workersCount: 10,
        efficiencyPct: 93.0,
        status: 'qc_pending',
        qcStatus: 'pending',
        consumedMaterials: [
          { rawMaterialId: 'sb_rm_1', rawMaterialCode: 'RM-MT-001', rawMaterialName: 'گوشت گوساله ممتاز بدون چربی', qtyKg: 353, unitCostRial: 5400000, totalCostRial: 1906200000 },
        ],
        notes: 'در انتظار تأیید نهایی آزمون میکروبی',
      },
    ];
    for (const { id, ...b } of batches) wb.set(doc(db, 'production_batches', id), { ...b, ...base });

    const fgLots = [
      { id: 'sb_fgl_1', productId: 'sb_prd_1', productCode: 'PRD-001', productName: 'سوسیس فرانکفورتر گوشت ۷۰٪ دارا', batchNumber: 'BCH-14051003-01', productionBatchId: 'sb_pb_1', productionJalaliDate: '1405/10/03', expiryJalaliDate: '1405/11/18', initialKg: 492, remainingKg: 242, initialPacks: 984, remainingPacks: 484, qcStatus: 'approved', status: 'active' },
      { id: 'sb_fgl_2', productId: 'sb_prd_2', productCode: 'PRD-002', productName: 'کالباس مارتادلا مرغ ۶۰٪ دارا', batchNumber: 'BCH-14051004-01', productionBatchId: 'sb_pb_2', productionJalaliDate: '1405/10/04', expiryJalaliDate: '1405/11/10', initialKg: 585, remainingKg: 385, initialPacks: 585, remainingPacks: 385, qcStatus: 'approved', status: 'active' },
      { id: 'sb_fgl_3', productId: 'sb_prd_3', productCode: 'PRD-003', productName: 'همبرگر ممتاز ۹۰٪ گوشت دارا', batchNumber: 'BCH-14051005-01', productionBatchId: 'sb_pb_3', productionJalaliDate: '1405/10/05', expiryJalaliDate: '1406/01/05', initialKg: 372, remainingKg: 372, initialPacks: 930, remainingPacks: 930, qcStatus: 'pending', status: 'quarantined' },
    ];
    for (const { id, ...fg } of fgLots) wb.set(doc(db, 'finished_goods_lots', id), { ...fg, ...base });

    // 6. QC Inspections
    wb.set(doc(db, 'qc_inspections', 'sb_qc_1'), {
      inspectionCode: 'QC-1405-001',
      stage: 'finished_goods',
      jalaliDate: '1405/10/03',
      targetType: 'production_batch',
      targetId: 'sb_pb_1',
      batchNumber: 'BCH-14051003-01',
      itemName: 'سوسیس فرانکفورتر گوشت ۷۰٪ دارا',
      sampleCode: 'SMP-1003-A',
      tests: [
        { category: 'microbial', testName: 'شمارش کلی میکروارگانیسم‌ها', standardLimit: '< 10^4 CFU/g', actualResult: '1.2x10^3', unit: 'CFU/g', passed: true },
        { category: 'chemical', testName: 'درصد پروتئین خالص', standardLimit: '>= 13%', actualResult: '14.2', unit: '%', passed: true },
        { category: 'physical', testName: 'بافت، رنگ و دمای مرکز پخت', standardLimit: '72-75 °C', actualResult: '73.5', unit: '°C', passed: true },
      ],
      overallResult: 'approved',
      nonConformityDesc: '',
      correctiveAction: '',
      preventiveAction: '',
      ...base,
    });

    // 7. Customers, Orders & Sales Invoices
    const customers = [
      { id: 'sb_cus_1', code: 'CUS-001', name: 'فروشگاه‌های زنجیره‌ای رفاه البرز', contactName: 'مهدی نادری', phone: '026-32241100', address: 'کرج، بلوار طالقانی', city: 'کرج', creditLimitRial: 15000000000, balanceRial: 1450000000, isActive: true },
      { id: 'sb_cus_2', code: 'CUS-002', name: 'پخش پروتئین پایتخت', contactName: 'احمد فلاح', phone: '021-66423100', address: 'تهران، میدان بهمن', city: 'تهران', creditLimitRial: 20000000000, balanceRial: 980000000, isActive: true },
      { id: 'sb_cus_3', code: 'CUS-003', name: 'هایپرمارکت آفتاب قزوین', contactName: 'مریم کاظمی', phone: '028-33351900', address: 'قزوین، خیابان خیام', city: 'قزوین', creditLimitRial: 8000000000, balanceRial: 0, isActive: true },
    ];
    for (const { id, ...c } of customers) wb.set(doc(db, 'customers', id), { ...c, ...base });

    const orders = [
      {
        id: 'sb_ord_1',
        orderCode: 'ORD-1405-001',
        jalaliDate: '1405/10/02',
        expectedDeliveryJalaliDate: '1405/10/04',
        actualDeliveryJalaliDate: '1405/10/04',
        customerId: 'sb_cus_1',
        customerName: 'فروشگاه‌های زنجیره‌ای رفاه البرز',
        items: [{ productId: 'sb_prd_1', productCode: 'PRD-001', productName: 'سوسیس فرانکفورتر گوشت ۷۰٪ دارا', qtyKg: 250, qtyPacks: 500, unitPriceRial: 6200000, lineTotalRial: 1550000000 }],
        totalAmountRial: 1550000000,
        status: 'delivered',
        productionBatchId: 'sb_pb_1',
        notes: 'تحویل با خودروی یخچال‌دار',
      },
      {
        id: 'sb_ord_2',
        orderCode: 'ORD-1405-002',
        jalaliDate: '1405/10/04',
        expectedDeliveryJalaliDate: '1405/10/07',
        customerId: 'sb_cus_2',
        customerName: 'پخش پروتئین پایتخت',
        items: [{ productId: 'sb_prd_2', productCode: 'PRD-002', productName: 'کالباس مارتادلا مرغ ۶۰٪ دارا', qtyKg: 200, qtyPacks: 200, unitPriceRial: 3450000, lineTotalRial: 690000000 }],
        totalAmountRial: 690000000,
        status: 'ready_for_delivery',
        productionBatchId: 'sb_pb_2',
        notes: 'آماده بارگیری',
      },
      {
        id: 'sb_ord_3',
        orderCode: 'ORD-1405-003',
        jalaliDate: '1405/10/05',
        expectedDeliveryJalaliDate: '1405/10/09',
        customerId: 'sb_cus_3',
        customerName: 'هایپرمارکت آفتاب قزوین',
        items: [{ productId: 'sb_prd_4', productCode: 'PRD-004', productName: 'ژامبون گوشت تنوری ۹۰٪ دارا', qtyKg: 150, qtyPacks: 300, unitPriceRial: 7850000, lineTotalRial: 1177500000 }],
        totalAmountRial: 1177500000,
        status: 'awaiting_production',
        notes: 'ارجاع‌شده به واحد تولید',
      },
    ];
    for (const { id, ...o } of orders) wb.set(doc(db, 'sales_orders', id), { ...o, ...base });

    const invoices = [
      {
        id: 'sb_inv_1',
        invoiceNumber: 'INV-1405-001',
        jalaliDate: '1405/10/04',
        dueJalaliDate: '1405/11/04',
        orderId: 'sb_ord_1',
        orderCode: 'ORD-1405-001',
        customerId: 'sb_cus_1',
        customerName: 'فروشگاه‌های زنجیره‌ای رفاه البرز',
        paymentType: 'credit',
        items: [{ productId: 'sb_prd_1', productCode: 'PRD-001', productName: 'سوسیس فرانکفورتر گوشت ۷۰٪ دارا', qtyKg: 250, qtyPacks: 500, unitPriceRial: 6200000, lineTotalRial: 1550000000 }],
        subtotalRial: 1550000000,
        discountRial: 50000000,
        returnAmountRial: 0,
        netTotalRial: 1500000000,
        paidAmountRial: 500000000,
        remainingRial: 1000000000,
        salespersonName: 'سعید محمدی',
        commissionPct: 1.5,
        commissionRial: 22500000,
        status: 'partial',
      },
      {
        id: 'sb_inv_2',
        invoiceNumber: 'INV-1405-002',
        jalaliDate: '1405/10/05',
        dueJalaliDate: '1405/10/05',
        customerId: 'sb_cus_2',
        customerName: 'پخش پروتئین پایتخت',
        paymentType: 'cash',
        items: [{ productId: 'sb_prd_2', productCode: 'PRD-002', productName: 'کالباس مارتادلا مرغ ۶۰٪ دارا', qtyKg: 200, qtyPacks: 200, unitPriceRial: 3450000, lineTotalRial: 690000000 }],
        subtotalRial: 690000000,
        discountRial: 0,
        returnAmountRial: 0,
        netTotalRial: 690000000,
        paidAmountRial: 690000000,
        remainingRial: 0,
        salespersonName: 'سعید محمدی',
        commissionPct: 1.5,
        commissionRial: 10350000,
        status: 'paid',
      },
    ];
    for (const { id, ...inv } of invoices) wb.set(doc(db, 'sales_invoices', id), { ...inv, ...base });

    // 8. Purchase Order
    wb.set(doc(db, 'purchase_orders', 'sb_po_1'), {
      poNumber: 'PO-1405-001',
      jalaliDate: '1405/10/02',
      expectedJalaliDate: '1405/10/03',
      receivedJalaliDate: '1405/10/03',
      supplierId: 'sb_sup_1',
      supplierName: 'کشتارگاه صنعتی دام‌پرور البرز',
      paymentTerms: 'نقد و چک ۳۰ روزه',
      items: [
        { rawMaterialId: 'sb_rm_1', rawMaterialCode: 'RM-MT-001', rawMaterialName: 'گوشت گوساله ممتاز بدون چربی', qty: 400, unit: 'kg', unitPriceRial: 5400000, lineTotalRial: 2160000000, batchNumber: 'LOT-MT-14051002', expiryJalaliDate: '1405/10/20' },
      ],
      totalAmountRial: 2160000000,
      paidAmountRial: 1000000000,
      status: 'received',
      qualityScore: 4.8,
      delayDays: 0,
      notes: 'تحویل در دمای استاندارد یخچالی',
      ...base,
    });

    // 9. Confidential Finance: Accounts, Transactions, Cheques, Budgets
    const accounts = [
      { id: 'sb_acc_1', code: 'BNK-01', name: 'حساب جاری بانک ملت (اصلی شرکت)', accountType: 'bank', bankName: 'بانک ملت', accountNumber: '6104-3378-0091-4420', balanceRial: 12450000000, isActive: true },
      { id: 'sb_acc_2', code: 'BNK-02', name: 'حساب بانک صادرات (فروش و وصول)', accountType: 'bank', bankName: 'بانک صادرات', accountNumber: '6037-6914-8820-1190', balanceRial: 4820000000, isActive: true },
      { id: 'sb_acc_3', code: 'CSH-01', name: 'صندوق تنخواه کارخانه دارا', accountType: 'cash', bankName: '', accountNumber: '', balanceRial: 640000000, isActive: true },
    ];
    for (const { id, ...a } of accounts) wb.set(doc(db, 'financial_accounts', id), { ...a, ...base });

    const transactions = [
      { id: 'sb_ftx_1', docNumber: 'FIN-1405-001', jalaliDate: '1405/10/04', txType: 'receipt', category: 'sales_revenue', costNature: 'revenue', department: 'واحد فروش', costCenter: 'فروش مستقیم', accountId: 'sb_acc_2', accountName: 'حساب بانک صادرات (فروش و وصول)', amountRial: 1500000000, counterpartyName: 'فروشگاه‌های زنجیره‌ای رفاه البرز', referenceCode: 'INV-1405-001', description: 'دریافت بخش نقدی فاکتور فروش' },
      { id: 'sb_ftx_2', docNumber: 'FIN-1405-002', jalaliDate: '1405/10/05', txType: 'receipt', category: 'sales_revenue', costNature: 'revenue', department: 'واحد فروش', costCenter: 'فروش مستقیم', accountId: 'sb_acc_2', accountName: 'حساب بانک صادرات (فروش و وصول)', amountRial: 1890000000, counterpartyName: 'پخش پروتئین پایتخت', referenceCode: 'INV-1405-002', description: 'وصول نقدی فروش کالباس و ژامبون' },
      { id: 'sb_ftx_3', docNumber: 'FIN-1405-003', jalaliDate: '1405/10/03', txType: 'payment', category: 'raw_material_purchase', costNature: 'direct', department: 'واحد انبار مواد اولیه', costCenter: 'تأمین مواد مستقیم', accountId: 'sb_acc_1', accountName: 'حساب جاری بانک ملت (اصلی شرکت)', amountRial: 1000000000, counterpartyName: 'کشتارگاه صنعتی دام‌پرور البرز', referenceCode: 'PO-1405-001', description: 'پیش‌پرداخت خرید گوشت گوساله ممتاز' },
      { id: 'sb_ftx_4', docNumber: 'FIN-1405-004', jalaliDate: '1405/10/05', txType: 'expense', category: 'payroll', costNature: 'direct', department: 'واحد تولید', costCenter: 'دستمزد مستقیم تولید', accountId: 'sb_acc_1', accountName: 'حساب جاری بانک ملت (اصلی شرکت)', amountRial: 620000000, counterpartyName: 'پرسنل خط تولید', referenceCode: 'PAY-1405-10', description: 'علی‌الحساب حقوق و دستمزد شیفت تولید' },
      { id: 'sb_ftx_5', docNumber: 'FIN-1405-005', jalaliDate: '1405/10/05', txType: 'expense', category: 'energy', costNature: 'indirect', department: 'واحد فنی و تعمیرات', costCenter: 'انرژی و سردخانه‌ها', accountId: 'sb_acc_3', accountName: 'صندوق تنخواه کارخانه دارا', amountRial: 145000000, counterpartyName: 'شرکت برق و گاز صنعتی', referenceCode: 'ENG-1405-10', description: 'هزینه برق سردخانه‌ها و بخار تولید' },
      { id: 'sb_ftx_6', docNumber: 'FIN-1405-006', jalaliDate: '1405/10/05', txType: 'expense', category: 'transport_expense', costNature: 'indirect', department: 'واحد ترابری', costCenter: 'پخش و ناوگان', accountId: 'sb_acc_3', accountName: 'صندوق تنخواه کارخانه دارا', amountRial: 98000000, counterpartyName: 'ناوگان پخش یخچالی', referenceCode: 'TRN-1405-10', description: 'سوخت و سرویس دوره‌ای کامیونت‌های یخچال‌دار' },
    ];
    for (const { id, ...t } of transactions) {
      wb.set(doc(db, 'financial_transactions', id), {
        ...t,
        isTestData: true,
        createdBy: actor.uid,
        createdByName: actor.fullName,
        createdAt: now,
      });
    }

    const cheques = [
      { id: 'sb_chq_1', serialNumber: 'CHQ-984512', chequeType: 'receivable', counterpartyName: 'فروشگاه‌های زنجیره‌ای رفاه البرز', bankName: 'بانک ملت', amountRial: 1000000000, issueJalaliDate: '1405/10/04', dueJalaliDate: '1405/11/04', status: 'pending', referenceCode: 'INV-1405-001', notes: 'چک صیادی ثبت‌شده بابت مانده فاکتور' },
      { id: 'sb_chq_2', serialNumber: 'CHQ-772109', chequeType: 'payable', counterpartyName: 'کشتارگاه صنعتی دام‌پرور البرز', bankName: 'بانک ملت', amountRial: 1160000000, issueJalaliDate: '1405/10/03', dueJalaliDate: '1405/11/03', status: 'pending', referenceCode: 'PO-1405-001', notes: 'چک تسویه خرید گوشت گوساله' },
    ];
    for (const { id, ...ch } of cheques) wb.set(doc(db, 'cheques', id), { ...ch, ...base });

    const budgets = [
      { id: 'sb_bdg_1', jalaliMonth: '1405-10', department: 'واحد تولید', productionTargetKg: 15000, salesTargetRial: 0, expenseCapRial: 2400000000, maxWastePct: 2.5, targetEfficiencyPct: 96, collectionsTargetRial: 0, maxDowntimeMinutes: 180, notes: 'هدف تولید و بهره‌وری دی ۱۴۰۵' },
      { id: 'sb_bdg_2', jalaliMonth: '1405-10', department: 'واحد فروش', productionTargetKg: 0, salesTargetRial: 45000000000, expenseCapRial: 650000000, maxWastePct: 0, targetEfficiencyPct: 95, collectionsTargetRial: 38000000000, maxDowntimeMinutes: 0, notes: 'هدف فروش و وصول مطالبات دی ۱۴۰۵' },
      { id: 'sb_bdg_3', jalaliMonth: '1405-10', department: 'واحد فنی و تعمیرات', productionTargetKg: 0, salesTargetRial: 0, expenseCapRial: 480000000, maxWastePct: 0, targetEfficiencyPct: 98, collectionsTargetRial: 0, maxDowntimeMinutes: 120, notes: 'سقف هزینه تعمیرات و انرژی' },
    ];
    for (const { id, ...b } of budgets) wb.set(doc(db, 'unit_budgets', id), { ...b, ...base });

    // 10. Alerts
    const alerts = [
      { id: 'sb_alt_1', severity: 'critical', category: 'low_stock', title: 'کمبود موجودی میکس ادویه فرانکفورتر', message: 'موجودی فعلی (۹۵ کیلوگرم) پایین‌تر از نقطه سفارش (۱۲۰ کیلوگرم) است.', department: 'واحد انبار مواد اولیه', jalaliDate: '1405/10/05', status: 'open', referenceModule: 'raw_warehouse', referenceId: 'sb_rm_3' },
      { id: 'sb_alt_2', severity: 'warning', category: 'expiry_risk', title: 'نزدیک‌شدن تاریخ انقضای سینه مرغ تازه', message: 'بچ LOT-CK-14051003 با تاریخ انقضای ۱۴۰۵/۱۰/۱۴ نیازمند اولویت مصرف است.', department: 'واحد انبار مواد اولیه', jalaliDate: '1405/10/05', status: 'open', referenceModule: 'raw_warehouse', referenceId: 'sb_rml_2' },
      { id: 'sb_alt_3', severity: 'warning', category: 'qc_pending', title: 'بچ همبرگر ممتاز در انتظار تأیید آزمایشگاه', message: 'بچ BCH-14051005-01 به وزن ۳۷۲ کیلوگرم در قرنطینه موقت کنترل کیفیت قرار دارد.', department: 'واحد کنترل کیفیت و آزمایشگاه', jalaliDate: '1405/10/05', status: 'open', referenceModule: 'qc', referenceId: 'sb_pb_3' },
    ];
    for (const { id, ...al } of alerts) {
      wb.set(doc(db, 'alerts', id), {
        ...al,
        isTestData: true,
        createdBy: actor.uid,
        createdAt: now,
        updatedAt: now,
      });
    }

    await wb.commit();
    await logAudit(actor, 'sandbox_seed', 'system', 'sandbox_dataset', 'مجموعه داده آزمایشی ایزوله', 'بارگذاری داده‌های نمونه ایزوله (isTestData=true) جهت آزمایش سامانه', true);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'sandbox_seed');
  }
}

export async function purgeIsolatedSandboxData(actor: UserProfile): Promise<number> {
  if (actor.role !== 'ceo') {
    throw new Error('فقط مدیرعامل مجاز به پاک‌سازی داده‌های آزمایشی است.');
  }
  let deletedCount = 0;
  try {
    for (const colName of SANDBOX_COLLECTIONS) {
      const snap = await getDocs(query(collection(db, colName), where('isTestData', '==', true)));
      if (snap.empty) continue;
      const wb = writeBatch(db);
      snap.docs.forEach((d) => {
        wb.delete(d.ref);
        deletedCount += 1;
      });
      await wb.commit();
    }
    await logAudit(
      actor,
      'sandbox_purge',
      'system',
      'sandbox_dataset',
      'پاک‌سازی داده‌های آزمایشی',
      `تعداد ${deletedCount} رکورد آزمایشی با موفقیت حذف شد؛ داده‌های رسمی کارخانه دست‌نخورده باقی ماندند.`,
      false
    );
    return deletedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'sandbox_purge');
  }
}
