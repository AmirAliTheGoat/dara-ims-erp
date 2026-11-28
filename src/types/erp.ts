export type UserRole =
  | 'ceo'
  | 'finance_manager'
  | 'production_lead'
  | 'sales_lead'
  | 'orders_lead'
  | 'procurement_lead'
  | 'raw_warehouse'
  | 'fg_warehouse'
  | 'qc_lead'
  | 'technical_transport';

export type ModuleKey =
  | 'dashboard'
  | 'products'
  | 'costing'
  | 'production'
  | 'orders'
  | 'sales'
  | 'raw_warehouse'
  | 'fg_warehouse'
  | 'procurement'
  | 'qc'
  | 'finance'
  | 'budgets'
  | 'alerts'
  | 'users'
  | 'audit'
  | 'roadmap';

export interface RoleMeta {
  key: UserRole;
  labelFa: string;
  departmentFa: string;
  defaultModule: ModuleKey;
  allowedModules: ModuleKey[];
  canViewFinancials: boolean;
}

export const ROLE_DEFINITIONS: Record<UserRole, RoleMeta> = {
  ceo: {
    key: 'ceo',
    labelFa: 'مدیرعامل',
    departmentFa: 'مدیریت عامل',
    defaultModule: 'dashboard',
    allowedModules: [
      'dashboard',
      'products',
      'costing',
      'production',
      'orders',
      'sales',
      'raw_warehouse',
      'fg_warehouse',
      'procurement',
      'qc',
      'finance',
      'budgets',
      'alerts',
      'users',
      'audit',
      'roadmap',
    ],
    canViewFinancials: true,
  },
  finance_manager: {
    key: 'finance_manager',
    labelFa: 'مدیر مالی',
    departmentFa: 'واحد مالی و خرید',
    defaultModule: 'finance',
    allowedModules: [
      'finance',
      'costing',
      'budgets',
      'sales',
      'procurement',
      'products',
      'raw_warehouse',
      'fg_warehouse',
      'production',
      'alerts',
      'audit',
      'roadmap',
    ],
    canViewFinancials: true,
  },
  production_lead: {
    key: 'production_lead',
    labelFa: 'مسئول تولید',
    departmentFa: 'واحد تولید',
    defaultModule: 'production',
    allowedModules: ['production', 'products', 'orders', 'raw_warehouse', 'fg_warehouse', 'qc', 'alerts'],
    canViewFinancials: false,
  },
  sales_lead: {
    key: 'sales_lead',
    labelFa: 'مسئول فروش',
    departmentFa: 'واحد فروش',
    defaultModule: 'sales',
    allowedModules: ['sales', 'orders', 'products', 'fg_warehouse', 'alerts'],
    canViewFinancials: false,
  },
  orders_lead: {
    key: 'orders_lead',
    labelFa: 'مسئول سفارشات',
    departmentFa: 'واحد سفارشات',
    defaultModule: 'orders',
    allowedModules: ['orders', 'products', 'fg_warehouse', 'production', 'alerts'],
    canViewFinancials: false,
  },
  procurement_lead: {
    key: 'procurement_lead',
    labelFa: 'مسئول خرید',
    departmentFa: 'واحد مالی و خرید',
    defaultModule: 'procurement',
    allowedModules: ['procurement', 'raw_warehouse', 'alerts'],
    canViewFinancials: false,
  },
  raw_warehouse: {
    key: 'raw_warehouse',
    labelFa: 'مسئول انبار مواد اولیه',
    departmentFa: 'واحد انبار مواد اولیه',
    defaultModule: 'raw_warehouse',
    allowedModules: ['raw_warehouse', 'procurement', 'qc', 'alerts'],
    canViewFinancials: false,
  },
  fg_warehouse: {
    key: 'fg_warehouse',
    labelFa: 'مسئول انبار محصول نهایی',
    departmentFa: 'واحد انبار محصولات نهایی',
    defaultModule: 'fg_warehouse',
    allowedModules: ['fg_warehouse', 'orders', 'production', 'qc', 'alerts'],
    canViewFinancials: false,
  },
  qc_lead: {
    key: 'qc_lead',
    labelFa: 'مسئول کنترل کیفیت و آزمایشگاه',
    departmentFa: 'واحد کنترل کیفیت و آزمایشگاه',
    defaultModule: 'qc',
    allowedModules: ['qc', 'production', 'raw_warehouse', 'fg_warehouse', 'products', 'alerts'],
    canViewFinancials: false,
  },
  technical_transport: {
    key: 'technical_transport',
    labelFa: 'مسئول فنی و ترابری',
    departmentFa: 'واحد فنی، تعمیرات و ترابری',
    defaultModule: 'roadmap',
    allowedModules: ['roadmap', 'alerts'],
    canViewFinancials: false,
  },
};

export const BOOTSTRAPPED_CEO_EMAIL = 'morteza.bahari993@gmail.com';

export const DEPARTMENTS_FA = [
  'مدیریت عامل',
  'واحد فنی و تعمیرات',
  'واحد ترابری',
  'واحد تولید',
  'واحد فروش',
  'واحد سفارشات',
  'واحد مالی و خرید',
  'واحد کنترل کیفیت و آزمایشگاه',
  'واحد انبار مواد اولیه',
  'واحد انبار محصولات نهایی',
];

export const PRODUCT_GROUPS_FA = [
  'سوسیس',
  'کالباس',
  'همبرگر و کباب لقمه',
  'فرآورده‌های پخته و ژامبون',
  'ناگت و سوخاری',
  'محصولات ویژه دارا',
];

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  department: string;
  isActive: boolean;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoleInvite {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  department: string;
  isActive: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BomIngredient {
  rawMaterialId: string;
  rawMaterialCode: string;
  rawMaterialName: string;
  category: RawMaterialCategory;
  percentage: number;
  kgPer100Kg: number;
}

export interface Product {
  id: string;
  code: string;
  name: string;
  group: string;
  packWeightGrams: number;
  packagingType: string;
  standardYieldKg: number;
  standardWastePct: number;
  sellingPriceRial: number;
  activeBomVersion: number;
  bomItems: BomIngredient[];
  isActive: boolean;
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BomVersion {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  versionNumber: number;
  effectiveJalaliDate: string;
  items: BomIngredient[];
  notes?: string;
  isActive: boolean;
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
}

export interface ProductCosting {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  rawMaterialCostPerKg: number;
  additivesCostPerKg: number;
  packagingCostPerPack: number;
  directLaborCostPerKg: number;
  energyCostPerKg: number;
  overheadCostPerKg: number;
  wasteCostPerKg: number;
  transportCostPerKg: number;
  standardCostPerKg: number;
  standardCostPerPack: number;
  actualCostPerKg: number;
  suggestedSellingPriceRial: number;
  sellingPriceRial: number;
  grossProfitPerKg: number;
  profitMarginPct: number;
  isTestData: boolean;
  updatedBy: string;
  updatedAt?: unknown;
}

export type RawMaterialCategory =
  | 'meat'
  | 'additives'
  | 'spices'
  | 'oil'
  | 'packaging'
  | 'carton'
  | 'label'
  | 'other';

export const RAW_CATEGORY_LABELS: Record<RawMaterialCategory, string> = {
  meat: 'گوشت و پروتئین',
  additives: 'افزودنی‌های مجاز',
  spices: 'ادویه‌جات',
  oil: 'روغن و چربی',
  packaging: 'لفاف و پوشش',
  carton: 'کارتن و جعبه',
  label: 'لیبل و چاپ',
  other: 'سایر ملزومات',
};

export const UNIT_LABELS: Record<'kg' | 'pack' | 'unit' | 'liter', string> = {
  kg: 'کیلوگرم',
  pack: 'بسته',
  unit: 'عدد',
  liter: 'لیتر',
};

export interface RawMaterial {
  id: string;
  code: string;
  name: string;
  category: RawMaterialCategory;
  unit: 'kg' | 'pack' | 'unit' | 'liter';
  currentQty: number;
  minQty: number;
  maxQty: number;
  reorderPoint: number;
  weightedAvgCostRial: number;
  totalValueRial: number;
  supplierId?: string;
  supplierName?: string;
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RawMaterialLot {
  id: string;
  rawMaterialId: string;
  rawMaterialCode: string;
  rawMaterialName: string;
  batchNumber: string;
  supplierId?: string;
  supplierName?: string;
  entryJalaliDate: string;
  expiryJalaliDate: string;
  initialQty: number;
  remainingQty: number;
  unitCostRial: number;
  qcStatus: 'pending' | 'approved' | 'rejected';
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FinishedGoodsLot {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  batchNumber: string;
  productionBatchId: string;
  productionJalaliDate: string;
  expiryJalaliDate: string;
  initialKg: number;
  remainingKg: number;
  initialPacks: number;
  remainingPacks: number;
  qcStatus: 'pending' | 'approved' | 'rejected';
  status: 'active' | 'depleted' | 'quarantined' | 'disposed';
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryMovement {
  id: string;
  warehouseType: 'raw' | 'finished';
  itemId: string;
  itemCode: string;
  itemName: string;
  lotId?: string;
  batchNumber: string;
  movementType:
    | 'receipt'
    | 'consumption'
    | 'production_in'
    | 'sales_dispatch'
    | 'return_in'
    | 'return_out'
    | 'waste'
    | 'disposal';
  qtyDelta: number;
  unit: string;
  unitCostRial?: number;
  totalCostRial?: number;
  referenceType?: string;
  referenceCode?: string;
  jalaliDate: string;
  notes?: string;
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
}

export interface ConsumedMaterialEntry {
  rawMaterialId: string;
  rawMaterialCode: string;
  rawMaterialName: string;
  qtyKg: number;
  unitCostRial: number;
  totalCostRial: number;
}

export interface ProductionBatch {
  id: string;
  batchNumber: string;
  jalaliDate: string;
  productId: string;
  productCode: string;
  productName: string;
  productGroup: string;
  bomVersionNumber: number;
  orderId?: string;
  orderCode?: string;
  plannedKg: number;
  actualKg: number;
  plannedPacks: number;
  actualPacks: number;
  wasteKg: number;
  nonConformingKg: number;
  downtimeMinutes: number;
  downtimeReason?: string;
  workersCount: number;
  efficiencyPct: number;
  status: 'planned' | 'in_progress' | 'qc_pending' | 'approved' | 'rejected';
  qcStatus: 'pending' | 'approved' | 'rejected';
  consumedMaterials: ConsumedMaterialEntry[];
  notes?: string;
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QcTestItem {
  category: 'microbial' | 'chemical' | 'physical';
  testName: string;
  standardLimit: string;
  actualResult: string;
  unit: string;
  passed: boolean;
}

export interface QcInspection {
  id: string;
  inspectionCode: string;
  stage: 'incoming_raw' | 'in_process' | 'finished_goods';
  jalaliDate: string;
  targetType: 'raw_lot' | 'production_batch' | 'fg_lot';
  targetId: string;
  batchNumber: string;
  itemName: string;
  sampleCode: string;
  tests: QcTestItem[];
  overallResult: 'approved' | 'rejected' | 'conditional';
  nonConformityDesc?: string;
  correctiveAction?: string;
  preventiveAction?: string;
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  contactName?: string;
  phone: string;
  address?: string;
  city?: string;
  creditLimitRial: number;
  balanceRial: number;
  isActive: boolean;
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type OrderStatus =
  | 'registered'
  | 'confirmed'
  | 'awaiting_production'
  | 'in_production'
  | 'ready_for_delivery'
  | 'dispatched'
  | 'delivered'
  | 'cancelled';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  registered: 'ثبت‌شده',
  confirmed: 'تأییدشده',
  awaiting_production: 'در انتظار تولید',
  in_production: 'در حال تولید',
  ready_for_delivery: 'آماده تحویل',
  dispatched: 'ارسال‌شده',
  delivered: 'تحویل‌شده',
  cancelled: 'لغوشده',
};

export interface OrderLineItem {
  productId: string;
  productCode: string;
  productName: string;
  qtyKg: number;
  qtyPacks: number;
  unitPriceRial: number;
  lineTotalRial: number;
  batchNumber?: string;
}

export interface SalesOrder {
  id: string;
  orderCode: string;
  jalaliDate: string;
  expectedDeliveryJalaliDate: string;
  actualDeliveryJalaliDate?: string;
  customerId: string;
  customerName: string;
  items: OrderLineItem[];
  totalAmountRial: number;
  status: OrderStatus;
  delayReason?: string;
  cancelReason?: string;
  productionBatchId?: string;
  notes?: string;
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SalesInvoice {
  id: string;
  invoiceNumber: string;
  jalaliDate: string;
  dueJalaliDate: string;
  orderId?: string;
  orderCode?: string;
  customerId: string;
  customerName: string;
  paymentType: 'cash' | 'credit';
  items: OrderLineItem[];
  subtotalRial: number;
  discountRial: number;
  returnAmountRial: number;
  netTotalRial: number;
  paidAmountRial: number;
  remainingRial: number;
  salespersonName?: string;
  commissionPct: number;
  commissionRial: number;
  status: 'open' | 'partial' | 'paid' | 'returned';
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  contactName?: string;
  phone: string;
  address?: string;
  category: string;
  ratingQuality: number;
  ratingDelivery: number;
  avgDelayDays: number;
  balancePayableRial: number;
  isActive: boolean;
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PurchaseOrderItem {
  rawMaterialId: string;
  rawMaterialCode: string;
  rawMaterialName: string;
  qty: number;
  unit: string;
  unitPriceRial: number;
  lineTotalRial: number;
  batchNumber: string;
  expiryJalaliDate: string;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  jalaliDate: string;
  expectedJalaliDate: string;
  receivedJalaliDate?: string;
  supplierId: string;
  supplierName: string;
  paymentTerms: string;
  items: PurchaseOrderItem[];
  totalAmountRial: number;
  paidAmountRial: number;
  status: 'requested' | 'ordered' | 'received' | 'invoiced' | 'cancelled';
  qualityScore?: number;
  delayDays?: number;
  notes?: string;
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FinancialAccount {
  id: string;
  code: string;
  name: string;
  accountType: 'bank' | 'cash';
  bankName?: string;
  accountNumber?: string;
  balanceRial: number;
  isActive: boolean;
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type FinancialCategory =
  | 'sales_revenue'
  | 'raw_material_purchase'
  | 'production_expense'
  | 'admin_expense'
  | 'transport_expense'
  | 'maintenance_expense'
  | 'payroll'
  | 'energy'
  | 'overhead'
  | 'other';

export const FIN_CATEGORY_LABELS: Record<FinancialCategory, string> = {
  sales_revenue: 'درآمد فروش',
  raw_material_purchase: 'خرید مواد اولیه',
  production_expense: 'هزینه تولید',
  admin_expense: 'هزینه اداری و جاری',
  transport_expense: 'هزینه ترابری و حمل',
  maintenance_expense: 'هزینه تعمیرات و نگهداری',
  payroll: 'حقوق و دستمزد',
  energy: 'هزینه انرژی و تأسیسات',
  overhead: 'سربار کارخانه',
  other: 'سایر هزینه‌ها',
};

export interface FinancialTransaction {
  id: string;
  docNumber: string;
  jalaliDate: string;
  txType: 'receipt' | 'payment' | 'expense' | 'transfer';
  category: FinancialCategory;
  costNature: 'direct' | 'indirect' | 'revenue' | 'neutral';
  department: string;
  costCenter: string;
  accountId: string;
  accountName: string;
  amountRial: number;
  counterpartyName?: string;
  referenceCode?: string;
  description: string;
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
}

export interface Cheque {
  id: string;
  serialNumber: string;
  chequeType: 'receivable' | 'payable';
  counterpartyName: string;
  bankName: string;
  amountRial: number;
  issueJalaliDate: string;
  dueJalaliDate: string;
  status: 'pending' | 'cleared' | 'bounced' | 'cancelled';
  referenceCode?: string;
  notes?: string;
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UnitBudget {
  id: string;
  jalaliMonth: string;
  department: string;
  productionTargetKg: number;
  salesTargetRial: number;
  expenseCapRial: number;
  maxWastePct: number;
  targetEfficiencyPct: number;
  collectionsTargetRial: number;
  maxDowntimeMinutes: number;
  notes?: string;
  isTestData: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AlertItem {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  category: string;
  title: string;
  message: string;
  department: string;
  jalaliDate: string;
  status: 'open' | 'acknowledged' | 'resolved';
  referenceModule: string;
  referenceId?: string;
  isTestData: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: 'create' | 'update' | 'status_change' | 'delete' | 'sandbox_seed' | 'sandbox_purge';
  entityCollection: string;
  entityId: string;
  entityLabel: string;
  summary: string;
  jalaliDate: string;
  isTestData: boolean;
  createdAt?: unknown;
}

export type TimeframeFilter = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual' | 'custom';
