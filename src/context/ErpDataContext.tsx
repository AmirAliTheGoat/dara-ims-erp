import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from './AuthContext';
import type {
  AlertItem,
  AuditLog,
  BomVersion,
  Cheque,
  Customer,
  FinancialAccount,
  FinancialTransaction,
  FinishedGoodsLot,
  InventoryMovement,
  Product,
  ProductCosting,
  ProductionBatch,
  PurchaseOrder,
  QcInspection,
  RawMaterial,
  RawMaterialLot,
  RoleInvite,
  SalesInvoice,
  SalesOrder,
  Supplier,
  UnitBudget,
  UserProfile,
} from '../types/erp';

export type DataViewMode = 'all' | 'real' | 'sandbox';

interface ErpDataContextValue {
  loading: boolean;
  dataMode: DataViewMode;
  setDataMode: (mode: DataViewMode) => void;
  hasTestData: boolean;
  products: Product[];
  bomVersions: BomVersion[];
  productCostings: ProductCosting[];
  rawMaterials: RawMaterial[];
  rawMaterialLots: RawMaterialLot[];
  finishedGoodsLots: FinishedGoodsLot[];
  inventoryMovements: InventoryMovement[];
  productionBatches: ProductionBatch[];
  qcInspections: QcInspection[];
  customers: Customer[];
  salesOrders: SalesOrder[];
  salesInvoices: SalesInvoice[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  financialAccounts: FinancialAccount[];
  financialTransactions: FinancialTransaction[];
  cheques: Cheque[];
  unitBudgets: UnitBudget[];
  alerts: AlertItem[];
  auditLogs: AuditLog[];
  users: UserProfile[];
  roleInvites: RoleInvite[];
}

const ErpDataContext = createContext<ErpDataContextValue | null>(null);

function filterByMode<T extends { isTestData?: boolean }>(items: T[], mode: DataViewMode): T[] {
  if (mode === 'all') return items;
  if (mode === 'real') return items.filter((i) => !i.isTestData);
  return items.filter((i) => Boolean(i.isTestData));
}

export const ErpDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile } = useAuth();
  const [dataMode, setDataMode] = useState<DataViewMode>('all');
  const [loading, setLoading] = useState(true);

  const [products, setProducts] = useState<Product[]>([]);
  const [bomVersions, setBomVersions] = useState<BomVersion[]>([]);
  const [productCostings, setProductCostings] = useState<ProductCosting[]>([]);
  const [rawMaterials, setRawMaterials] = useState<RawMaterial[]>([]);
  const [rawMaterialLots, setRawMaterialLots] = useState<RawMaterialLot[]>([]);
  const [finishedGoodsLots, setFinishedGoodsLots] = useState<FinishedGoodsLot[]>([]);
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovement[]>([]);
  const [productionBatches, setProductionBatches] = useState<ProductionBatch[]>([]);
  const [qcInspections, setQcInspections] = useState<QcInspection[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [salesOrders, setSalesOrders] = useState<SalesOrder[]>([]);
  const [salesInvoices, setSalesInvoices] = useState<SalesInvoice[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [financialAccounts, setFinancialAccounts] = useState<FinancialAccount[]>([]);
  const [financialTransactions, setFinancialTransactions] = useState<FinancialTransaction[]>([]);
  const [cheques, setCheques] = useState<Cheque[]>([]);
  const [unitBudgets, setUnitBudgets] = useState<UnitBudget[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [roleInvites, setRoleInvites] = useState<RoleInvite[]>([]);

  useEffect(() => {
    if (!profile) {
      setProducts([]);
      setBomVersions([]);
      setProductCostings([]);
      setRawMaterials([]);
      setRawMaterialLots([]);
      setFinishedGoodsLots([]);
      setInventoryMovements([]);
      setProductionBatches([]);
      setQcInspections([]);
      setCustomers([]);
      setSalesOrders([]);
      setSalesInvoices([]);
      setSuppliers([]);
      setPurchaseOrders([]);
      setFinancialAccounts([]);
      setFinancialTransactions([]);
      setCheques([]);
      setUnitBudgets([]);
      setAlerts([]);
      setAuditLogs([]);
      setUsers([]);
      setRoleInvites([]);
      setLoading(false);
      return;
    }

    const role = profile.role;
    const unsubs: Unsubscribe[] = [];
    setLoading(true);

    const sub = <T,>(colName: string, setter: React.Dispatch<React.SetStateAction<T[]>>) => {
      const u = onSnapshot(
        collection(db, colName),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
          setter(list);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, colName);
        }
      );
      unsubs.push(u);
    };

    // Role-scoped subscriptions strictly mirroring firestore.rules
    sub<Product>('products', setProducts);
    sub<AlertItem>('alerts', setAlerts);

    if (['ceo', 'finance_manager', 'production_lead', 'qc_lead', 'raw_warehouse'].includes(role)) {
      sub<BomVersion>('bom_versions', setBomVersions);
    }
    if (['ceo', 'finance_manager'].includes(role)) {
      sub<ProductCosting>('product_costing', setProductCostings);
      sub<FinancialAccount>('financial_accounts', setFinancialAccounts);
      sub<FinancialTransaction>('financial_transactions', setFinancialTransactions);
      sub<Cheque>('cheques', setCheques);
      sub<UnitBudget>('unit_budgets', setUnitBudgets);
      sub<AuditLog>('audit_logs', setAuditLogs);
    }
    if (role === 'ceo') {
      sub<UserProfile>('users', setUsers);
      sub<RoleInvite>('role_invites', setRoleInvites);
    }
    if (['ceo', 'finance_manager', 'raw_warehouse', 'procurement_lead', 'production_lead', 'qc_lead'].includes(role)) {
      sub<RawMaterial>('raw_materials', setRawMaterials);
      sub<RawMaterialLot>('raw_material_lots', setRawMaterialLots);
    }
    if (['ceo', 'finance_manager', 'fg_warehouse', 'production_lead', 'qc_lead', 'orders_lead', 'sales_lead'].includes(role)) {
      sub<FinishedGoodsLot>('finished_goods_lots', setFinishedGoodsLots);
    }
    if (['ceo', 'finance_manager', 'raw_warehouse', 'fg_warehouse', 'production_lead', 'procurement_lead', 'sales_lead', 'orders_lead'].includes(role)) {
      sub<InventoryMovement>('inventory_movements', setInventoryMovements);
    }
    if (['ceo', 'finance_manager', 'production_lead', 'qc_lead', 'fg_warehouse', 'orders_lead'].includes(role)) {
      sub<ProductionBatch>('production_batches', setProductionBatches);
    }
    if (['ceo', 'qc_lead', 'production_lead', 'raw_warehouse', 'fg_warehouse'].includes(role)) {
      sub<QcInspection>('qc_inspections', setQcInspections);
    }
    if (['ceo', 'finance_manager', 'sales_lead', 'orders_lead'].includes(role)) {
      sub<Customer>('customers', setCustomers);
    }
    if (['ceo', 'finance_manager', 'orders_lead', 'sales_lead', 'production_lead', 'fg_warehouse'].includes(role)) {
      sub<SalesOrder>('sales_orders', setSalesOrders);
    }
    if (['ceo', 'finance_manager', 'sales_lead'].includes(role)) {
      sub<SalesInvoice>('sales_invoices', setSalesInvoices);
    }
    if (['ceo', 'finance_manager', 'procurement_lead', 'raw_warehouse'].includes(role)) {
      sub<Supplier>('suppliers', setSuppliers);
      sub<PurchaseOrder>('purchase_orders', setPurchaseOrders);
    }

    const timer = window.setTimeout(() => setLoading(false), 350);
    return () => {
      window.clearTimeout(timer);
      unsubs.forEach((u) => u());
    };
  }, [profile]);

  const hasTestData = useMemo(
    () =>
      products.some((p) => p.isTestData) ||
      rawMaterials.some((r) => r.isTestData) ||
      productionBatches.some((b) => b.isTestData) ||
      financialTransactions.some((t) => t.isTestData),
    [products, rawMaterials, productionBatches, financialTransactions]
  );

  const value = useMemo<ErpDataContextValue>(
    () => ({
      loading,
      dataMode,
      setDataMode,
      hasTestData,
      products: filterByMode(products, dataMode),
      bomVersions: filterByMode(bomVersions, dataMode),
      productCostings: filterByMode(productCostings, dataMode),
      rawMaterials: filterByMode(rawMaterials, dataMode),
      rawMaterialLots: filterByMode(rawMaterialLots, dataMode),
      finishedGoodsLots: filterByMode(finishedGoodsLots, dataMode),
      inventoryMovements: filterByMode(inventoryMovements, dataMode),
      productionBatches: filterByMode(productionBatches, dataMode),
      qcInspections: filterByMode(qcInspections, dataMode),
      customers: filterByMode(customers, dataMode),
      salesOrders: filterByMode(salesOrders, dataMode),
      salesInvoices: filterByMode(salesInvoices, dataMode),
      suppliers: filterByMode(suppliers, dataMode),
      purchaseOrders: filterByMode(purchaseOrders, dataMode),
      financialAccounts: filterByMode(financialAccounts, dataMode),
      financialTransactions: filterByMode(financialTransactions, dataMode),
      cheques: filterByMode(cheques, dataMode),
      unitBudgets: filterByMode(unitBudgets, dataMode),
      alerts: filterByMode(alerts, dataMode),
      auditLogs,
      users,
      roleInvites,
    }),
    [
      loading,
      dataMode,
      hasTestData,
      products,
      bomVersions,
      productCostings,
      rawMaterials,
      rawMaterialLots,
      finishedGoodsLots,
      inventoryMovements,
      productionBatches,
      qcInspections,
      customers,
      salesOrders,
      salesInvoices,
      suppliers,
      purchaseOrders,
      financialAccounts,
      financialTransactions,
      cheques,
      unitBudgets,
      alerts,
      auditLogs,
      users,
      roleInvites,
    ]
  );

  return <ErpDataContext.Provider value={value}>{children}</ErpDataContext.Provider>;
};

export function useErpData(): ErpDataContextValue {
  const ctx = useContext(ErpDataContext);
  if (!ctx) throw new Error('useErpData must be used inside ErpDataProvider');
  return ctx;
}
