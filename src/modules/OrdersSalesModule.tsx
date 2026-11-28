import React, { useMemo, useState } from 'react';
import { Plus, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { createCustomer, createSalesInvoice, createSalesOrder, updateOrderStatus } from '../services/erpService';
import { ORDER_STATUS_LABELS, type OrderStatus, type SalesOrder } from '../types/erp';
import { exportToExcel, formatJalaliDisplay, formatNumberFa, formatRial, getTodayJalali, isValidJalaliDate } from '../utils/jalali';
import { EmptyState, ExportActions, PageHeader, SlideDrawer, StatTile, StatusLabel } from '../components/ui/Primitives';

const ORDER_FLOW: OrderStatus[] = [
  'registered',
  'confirmed',
  'awaiting_production',
  'in_production',
  'ready_for_delivery',
  'dispatched',
  'delivered',
  'cancelled',
];

export const OrdersSalesModule: React.FC<{ mode: 'orders' | 'sales' }> = ({ mode }) => {
  const { profile } = useAuth();
  const { customers, products, salesOrders, salesInvoices, finishedGoodsLots } = useErpData();

  const [subTab, setSubTab] = useState<'primary' | 'customers'>('primary');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [customerDrawer, setCustomerDrawer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Customer Form
  const [cusName, setCusName] = useState('');
  const [cusContact, setCusContact] = useState('');
  const [cusPhone, setCusPhone] = useState('');
  const [cusCity, setCusCity] = useState('تهران');
  const [cusAddress, setCusAddress] = useState('');
  const [cusCreditLimit, setCusCreditLimit] = useState(10000000000);

  // Order / Invoice Form
  const [docCode, setDocCode] = useState('');
  const [jalaliDate, setJalaliDate] = useState(getTodayJalali());
  const [dueOrExpectedDate, setDueOrExpectedDate] = useState('1405/10/15');
  const [customerId, setCustomerId] = useState('');
  const [linkedOrderId, setLinkedOrderId] = useState('');
  const [productId, setProductId] = useState('');
  const [qtyKg, setQtyKg] = useState(100);
  const [paymentType, setPaymentType] = useState<'cash' | 'credit'>('credit');
  const [discountRial, setDiscountRial] = useState(0);
  const [returnAmountRial, setReturnAmountRial] = useState(0);
  const [paidAmountRial, setPaidAmountRial] = useState(0);
  const [salespersonName, setSalespersonName] = useState('');
  const [commissionPct, setCommissionPct] = useState(1.5);
  const [notes, setNotes] = useState('');

  const canCreateOrder = profile && ['ceo', 'orders_lead', 'sales_lead'].includes(profile.role);
  const canCreateInvoice = profile && ['ceo', 'sales_lead', 'finance_manager'].includes(profile.role);

  const selectedProduct = useMemo(() => products.find((p) => p.id === productId), [products, productId]);
  const lineSubtotal = useMemo(() => Math.round((selectedProduct?.sellingPriceRial || 0) * qtyKg), [selectedProduct, qtyKg]);
  const netTotal = Math.max(0, lineSubtotal - discountRial - returnAmountRial);

  const openPrimaryDrawer = () => {
    const seq = String((mode === 'orders' ? salesOrders.length : salesInvoices.length) + 1).padStart(3, '0');
    setDocCode(mode === 'orders' ? `ORD-1405-${seq}` : `INV-1405-${seq}`);
    setJalaliDate(getTodayJalali());
    setDueOrExpectedDate('1405/10/15');
    setCustomerId(customers[0]?.id || '');
    setLinkedOrderId('');
    setProductId(products[0]?.id || '');
    setQtyKg(100);
    setPaymentType('credit');
    setDiscountRial(0);
    setReturnAmountRial(0);
    setPaidAmountRial(0);
    setSalespersonName(profile?.fullName || '');
    setCommissionPct(1.5);
    setNotes('');
    setError(null);
    setDrawerOpen(true);
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    try {
      await createCustomer(profile, {
        code: `CUS-${String(customers.length + 1).padStart(3, '0')}`,
        name: cusName,
        contactName: cusContact,
        phone: cusPhone,
        city: cusCity,
        address: cusAddress,
        creditLimitRial: cusCreditLimit,
        balanceRial: 0,
        isActive: true,
        isTestData: false,
      });
      setCustomerDrawer(false);
      setCusName('');
      setCusPhone('');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitPrimary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !selectedProduct) return;
    const customer = customers.find((c) => c.id === customerId);
    if (!customer) {
      setError('ابتدا یک مشتری انتخاب یا تعریف کنید.');
      return;
    }
    if (!isValidJalaliDate(jalaliDate) || !isValidJalaliDate(dueOrExpectedDate)) {
      setError('فرمت تاریخ شمسی باید YYYY/MM/DD باشد.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const packWeightKg = Math.max(selectedProduct.packWeightGrams / 1000, 0.05);
      const item = {
        productId: selectedProduct.id,
        productCode: selectedProduct.code,
        productName: selectedProduct.name,
        qtyKg,
        qtyPacks: Math.round(qtyKg / packWeightKg),
        unitPriceRial: selectedProduct.sellingPriceRial,
        lineTotalRial: lineSubtotal,
      };

      if (mode === 'orders') {
        await createSalesOrder(profile, {
          orderCode: docCode,
          jalaliDate,
          expectedDeliveryJalaliDate: dueOrExpectedDate,
          customerId: customer.id,
          customerName: customer.name,
          items: [item],
          totalAmountRial: lineSubtotal,
          status: 'registered',
          notes,
          isTestData: false,
        });
      } else {
        const paid = paymentType === 'cash' ? netTotal : Math.min(paidAmountRial, netTotal);
        const remaining = Math.max(0, netTotal - paid);
        const commissionRial = Math.round((netTotal * commissionPct) / 100);
        const linkedOrd = salesOrders.find((o) => o.id === linkedOrderId);
        await createSalesInvoice(
          profile,
          {
            invoiceNumber: docCode,
            jalaliDate,
            dueJalaliDate: dueOrExpectedDate,
            orderId: linkedOrd?.id || '',
            orderCode: linkedOrd?.orderCode || '',
            customerId: customer.id,
            customerName: customer.name,
            paymentType,
            items: [item],
            subtotalRial: lineSubtotal,
            discountRial,
            returnAmountRial,
            netTotalRial: netTotal,
            paidAmountRial: paid,
            remainingRial: remaining,
            salespersonName,
            commissionPct,
            commissionRial,
            status: returnAmountRial >= lineSubtotal ? 'returned' : remaining === 0 ? 'paid' : paid > 0 ? 'partial' : 'open',
            isTestData: false,
          },
          customer,
          finishedGoodsLots,
          salesInvoices
        );
      }
      setDrawerOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت اطلاعات');
    } finally {
      setSaving(false);
    }
  };

  const handleAdvanceOrder = async (order: SalesOrder, next: OrderStatus) => {
    if (!profile) return;
    await updateOrderStatus(profile, order, next, next === 'delivered' ? { actualDeliveryJalaliDate: getTodayJalali() } : undefined);
  };

  const filteredOrders = useMemo(
    () => salesOrders.filter((o) => (statusFilter === 'all' ? true : o.status === statusFilter)),
    [salesOrders, statusFilter]
  );

  const totalSales = useMemo(() => salesInvoices.reduce((s, i) => s + i.netTotalRial, 0), [salesInvoices]);
  const totalAR = useMemo(() => customers.reduce((s, c) => s + Math.max(0, c.balanceRial), 0), [customers]);
  const totalCommissions = useMemo(() => salesInvoices.reduce((s, i) => s + i.commissionRial, 0), [salesInvoices]);

  return (
    <div>
      <PageHeader
        title={mode === 'orders' ? 'مدیریت سفارشات (چرخه‌ ۸ مرحله‌ای)' : 'فروش، فاکتورها و بانک مشتریان'}
        meta={
          mode === 'orders'
            ? ['ردیابی از ثبت سفارش تا ارجاع به تولید، انبار و تحویل نهایی']
            : ['فروش نقدی و اعتباری', 'کنترل موجودی تأییدشده QC و پورسانت فروشندگان']
        }
        actions={
          <>
            <ExportActions
              onExportExcel={() =>
                mode === 'orders'
                  ? exportToExcel(
                      filteredOrders.map((o) => ({
                        شماره_سفارش: o.orderCode,
                        تاریخ_ثبت: o.jalaliDate,
                        تحویل_موردانتظار: o.expectedDeliveryJalaliDate,
                        مشتری: o.customerName,
                        مبلغ_ریال: o.totalAmountRial,
                        وضعیت: ORDER_STATUS_LABELS[o.status],
                      })),
                      'Dara_Sales_Orders',
                      'سفارشات'
                    )
                  : exportToExcel(
                      salesInvoices.map((i) => ({
                        شماره_فاکتور: i.invoiceNumber,
                        تاریخ: i.jalaliDate,
                        مشتری: i.customerName,
                        نوع: i.paymentType === 'cash' ? 'نقدی' : 'اعتباری',
                        خالص_ریال: i.netTotalRial,
                        دریافتی_ریال: i.paidAmountRial,
                        مانده_ریال: i.remainingRial,
                        پورسانت_ریال: i.commissionRial,
                      })),
                      'Dara_Sales_Invoices',
                      'فروش'
                    )
              }
            />
            {canCreateInvoice && (
              <button
                type="button"
                onClick={() => setCustomerDrawer(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                مشتری جدید
              </button>
            )}
            {((mode === 'orders' && canCreateOrder) || (mode === 'sales' && canCreateInvoice)) && (
              <button
                type="button"
                onClick={openPrimaryDrawer}
                disabled={customers.length === 0 || products.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {mode === 'orders' ? 'ثبت سفارش جدید' : 'صدور فاکتور فروش'}
              </button>
            )}
          </>
        }
      />

      {mode === 'sales' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <StatTile label="کل فروش خالص" value={formatRial(totalSales)} tone="positive" />
          <StatTile label="مانده مطالبات از مشتریان" value={formatRial(totalAR)} tone={totalAR > 0 ? 'warning' : 'default'} />
          <StatTile label="مجموع پورسانت فروشندگان" value={formatRial(totalCommissions)} />
        </div>
      )}

      {mode === 'sales' && (
        <div className="mb-4 flex items-center gap-1 bg-slate-100 p-1 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setSubTab('primary')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              subTab === 'primary' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            فاکتورهای فروش ({formatNumberFa(salesInvoices.length)})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('customers')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              subTab === 'customers' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            بانک مشتریان و مانده حساب ({formatNumberFa(customers.length)})
          </button>
        </div>
      )}

      {mode === 'orders' && (
        <div className="mb-4 flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
              statusFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            همه ({formatNumberFa(salesOrders.length)})
          </button>
          {ORDER_FLOW.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {ORDER_STATUS_LABELS[st]}
            </button>
          ))}
        </div>
      )}

      {/* ORDERS TABLE */}
      {mode === 'orders' &&
        (filteredOrders.length === 0 ? (
          <EmptyState title="سفارشی در این وضعیت وجود ندارد" description="سفارش‌های مشتریان را ثبت کرده و تا تولید، انبار و تحویل پیگیری نمایید." />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">کد سفارش</th>
                  <th className="py-3 px-4">مشتری و اقلام</th>
                  <th className="py-3 px-4">تاریخ ثبت / تحویل</th>
                  <th className="py-3 px-4">مبلغ برآوردی</th>
                  <th className="py-3 px-4">وضعیت فعلی</th>
                  <th className="py-3 px-4 text-left no-print">تغییر مرحله</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-code font-semibold text-slate-900">{o.orderCode}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{o.customerName}</div>
                      <div className="text-[11px] text-slate-400">
                        {o.items.map((it) => `${it.productName} (${formatNumberFa(it.qtyKg)} ک‌گ)`).join(' · ')}
                      </div>
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-600">
                      <div>ثبت: {formatJalaliDisplay(o.jalaliDate)}</div>
                      <div className="text-[11px] text-slate-400">موعد: {formatJalaliDisplay(o.expectedDeliveryJalaliDate)}</div>
                    </td>
                    <td className="py-3 px-4 tabular-nums font-medium text-slate-900">{formatRial(o.totalAmountRial)}</td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        tone={o.status === 'delivered' ? 'success' : o.status === 'cancelled' ? 'danger' : 'info'}
                        label={ORDER_STATUS_LABELS[o.status]}
                      />
                    </td>
                    <td className="py-3 px-4 text-left no-print">
                      {o.status !== 'delivered' && o.status !== 'cancelled' && (
                        <select
                          value={o.status}
                          onChange={(e) => handleAdvanceOrder(o, e.target.value as OrderStatus)}
                          className="px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg"
                        >
                          {ORDER_FLOW.map((st) => (
                            <option key={st} value={st}>
                              {ORDER_STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {/* SALES INVOICES TABLE */}
      {mode === 'sales' &&
        subTab === 'primary' &&
        (salesInvoices.length === 0 ? (
          <EmptyState title="فاکتور فروشی ثبت نشده است" description="فاکتور فروش نقدی و اعتباری با کسر خودکار از بچ‌های تأییدشده انبار محصول نهایی." />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">شماره فاکتور</th>
                  <th className="py-3 px-4">مشتری و نوع فروش</th>
                  <th className="py-3 px-4">تاریخ / سررسید</th>
                  <th className="py-3 px-4">جمع خالص</th>
                  <th className="py-3 px-4">دریافتی / مانده</th>
                  <th className="py-3 px-4">پورسانت</th>
                  <th className="py-3 px-4">وضعیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {salesInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-code font-semibold text-slate-900">{inv.invoiceNumber}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{inv.customerName}</div>
                      <div className="text-[11px] text-slate-400">
                        {inv.paymentType === 'cash' ? 'نقدی' : 'اعتباری'}
                        {inv.salespersonName ? ` · فروشنده: ${inv.salespersonName}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-600">
                      <div>{formatJalaliDisplay(inv.jalaliDate)}</div>
                      <div className="text-[11px] text-slate-400">سررسید: {formatJalaliDisplay(inv.dueJalaliDate)}</div>
                    </td>
                    <td className="py-3 px-4 tabular-nums font-semibold text-slate-900">{formatRial(inv.netTotalRial)}</td>
                    <td className="py-3 px-4 tabular-nums">
                      <div className="text-emerald-700">{formatRial(inv.paidAmountRial)}</div>
                      {inv.remainingRial > 0 && <div className="text-[11px] text-rose-700">مانده: {formatRial(inv.remainingRial, false)}</div>}
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-600">{formatRial(inv.commissionRial)}</td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        tone={inv.status === 'paid' ? 'success' : inv.status === 'returned' ? 'danger' : 'warning'}
                        label={inv.status === 'paid' ? 'تسویه‌شده' : inv.status === 'partial' ? 'تسویه جزئی' : inv.status === 'returned' ? 'مرجوعی' : 'باز'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {/* CUSTOMERS CRM TABLE */}
      {mode === 'sales' && subTab === 'customers' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">کد و نام مشتری</th>
                <th className="py-3 px-4">تماس و شهر</th>
                <th className="py-3 px-4">سقف اعتبار</th>
                <th className="py-3 px-4">مانده مطالبات</th>
                <th className="py-3 px-4">وضعیت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{c.name}</div>
                    <div className="text-[11px] text-slate-400 font-code">{c.code}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    <div>{c.phone}</div>
                    <div className="text-[11px] text-slate-400">{c.city || '—'} · {c.contactName || '—'}</div>
                  </td>
                  <td className="py-3 px-4 tabular-nums text-slate-700">{formatRial(c.creditLimitRial)}</td>
                  <td className={`py-3 px-4 tabular-nums font-semibold ${c.balanceRial > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                    {formatRial(c.balanceRial)}
                  </td>
                  <td className="py-3 px-4">
                    <StatusLabel tone={c.isActive ? 'success' : 'neutral'} label={c.isActive ? 'فعال' : 'غیرفعال'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Order / Invoice Drawer */}
      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={mode === 'orders' ? 'ثبت سفارش جدید مشتری' : 'صدور فاکتور فروش (نقدی / اعتباری)'}
      >
        <form onSubmit={handleSubmitPrimary} className="space-y-4">
          {error && <div className="p-3 rounded-lg bg-rose-50 text-xs text-rose-800">{error}</div>}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{mode === 'orders' ? 'کد سفارش' : 'شماره فاکتور (غیرتکراری)'}</label>
              <input type="text" required value={docCode} onChange={(e) => setDocCode(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">مشتری</label>
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">تاریخ ثبت (شمسی)</label>
              <input type="text" required value={jalaliDate} onChange={(e) => setJalaliDate(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{mode === 'orders' ? 'تاریخ تحویل مورد انتظار' : 'تاریخ سررسید'}</label>
              <input type="text" required value={dueOrExpectedDate} onChange={(e) => setDueOrExpectedDate(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">محصول</label>
              <select value={productId} onChange={(e) => setProductId(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name} ({formatRial(p.sellingPriceRial, false)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">مقدار (ک‌گ)</label>
              <input type="number" min={1} required value={qtyKg} onChange={(e) => setQtyKg(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
            </div>
          </div>

          {mode === 'sales' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">نوع فروش</label>
                  <select value={paymentType} onChange={(e) => setPaymentType(e.target.value as 'cash' | 'credit')} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
                    <option value="credit">اعتباری</option>
                    <option value="cash">نقدی</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">سفارش مرتبط (اختیاری)</label>
                  <select value={linkedOrderId} onChange={(e) => setLinkedOrderId(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
                    <option value="">فروش مستقیم</option>
                    {salesOrders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.orderCode} — {o.customerName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">تخفیف (ریال)</label>
                  <input type="number" min={0} value={discountRial} onChange={(e) => setDiscountRial(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">برگشت از فروش (ریال)</label>
                  <input type="number" min={0} value={returnAmountRial} onChange={(e) => setReturnAmountRial(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">مبلغ دریافتی نقد</label>
                  <input type="number" min={0} disabled={paymentType === 'cash'} value={paymentType === 'cash' ? netTotal : paidAmountRial} onChange={(e) => setPaidAmountRial(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums disabled:bg-slate-100" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">نام فروشنده</label>
                  <input type="text" value={salespersonName} onChange={(e) => setSalespersonName(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">درصد پورسانت (٪)</label>
                  <input type="number" step="0.1" min={0} max={20} value={commissionPct} onChange={(e) => setCommissionPct(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
                </div>
              </div>
            </>
          )}

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-xs">
            <span className="text-slate-600">مبلغ خالص قابل ثبت:</span>
            <span className="font-bold text-slate-900 tabular-nums text-sm">{formatRial(mode === 'orders' ? lineSubtotal : netTotal)}</span>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <button type="button" onClick={() => setDrawerOpen(false)} className="px-4 py-2 text-xs text-slate-600 rounded-lg hover:bg-slate-100">
              انصراف
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer">
              {saving ? 'در حال ثبت...' : mode === 'orders' ? 'ثبت سفارش' : 'صدور فاکتور و خروج از انبار'}
            </button>
          </div>
        </form>
      </SlideDrawer>

      {/* New Customer Drawer */}
      <SlideDrawer open={customerDrawer} onClose={() => setCustomerDrawer(false)} title="ثبت مشتری جدید">
        <form onSubmit={handleCreateCustomer} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">نام مشتری / فروشگاه</label>
            <input type="text" required value={cusName} onChange={(e) => setCusName(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نام رابط</label>
              <input type="text" value={cusContact} onChange={(e) => setCusContact(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">شماره تماس</label>
              <input type="text" required value={cusPhone} onChange={(e) => setCusPhone(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">شهر</label>
              <input type="text" value={cusCity} onChange={(e) => setCusCity(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">سقف اعتبار (ریال)</label>
              <input type="number" min={0} value={cusCreditLimit} onChange={(e) => setCusCreditLimit(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">نشانی</label>
            <input type="text" value={cusAddress} onChange={(e) => setCusAddress(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
          </div>
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <button type="button" onClick={() => setCustomerDrawer(false)} className="px-4 py-2 text-xs text-slate-600 rounded-lg hover:bg-slate-100">
              انصراف
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer">
              ذخیره مشتری
            </button>
          </div>
        </form>
      </SlideDrawer>
    </div>
  );
};
