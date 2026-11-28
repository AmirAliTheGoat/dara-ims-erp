import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Database, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { purgeIsolatedSandboxData, seedIsolatedSandboxData } from '../services/sandboxService';
import type { ModuleKey, TimeframeFilter } from '../types/erp';
import {
  daysUntilJalali,
  exportToExcel,
  formatJalaliDisplay,
  formatNumberFa,
  formatPercentFa,
  formatRial,
  getTodayJalali,
  matchesTimeframe,
} from '../utils/jalali';
import { EmptyState, ExportActions, PageHeader, StatTile, StatusLabel } from '../components/ui/Primitives';

const CHART_COLORS = ['#0F172A', '#BE123C', '#334155', '#0369A1', '#B45309', '#15803D'];

export const ExecutiveDashboard: React.FC<{ onNavigate: (mod: ModuleKey) => void }> = ({ onNavigate }) => {
  const { profile, isCeo } = useAuth();
  const {
    hasTestData,
    products,
    rawMaterials,
    rawMaterialLots,
    finishedGoodsLots,
    productionBatches,
    salesOrders,
    salesInvoices,
    customers,
    suppliers,
    financialAccounts,
    financialTransactions,
    cheques,
    unitBudgets,
    alerts,
    qcInspections,
  } = useErpData();

  const [timeframe, setTimeframe] = useState<TimeframeFilter>('annual');
  const [customStart, setCustomStart] = useState('1405/10/01');
  const [customEnd, setCustomEnd] = useState('1405/12/29');
  const [busySandbox, setBusySandbox] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Reference date: use latest Jalali date present in dataset if ahead of today (e.g. 1405/10/05 sandbox)
  const referenceJalali = useMemo(() => {
    const dates = [
      getTodayJalali(),
      ...financialTransactions.map((t) => t.jalaliDate),
      ...productionBatches.map((b) => b.jalaliDate),
      ...salesInvoices.map((i) => i.jalaliDate),
    ].filter(Boolean);
    return dates.sort().pop() || getTodayJalali();
  }, [financialTransactions, productionBatches, salesInvoices]);

  const filteredTx = useMemo(
    () => financialTransactions.filter((t) => matchesTimeframe(t.jalaliDate, timeframe, customStart, customEnd, referenceJalali)),
    [financialTransactions, timeframe, customStart, customEnd, referenceJalali]
  );
  const filteredBatches = useMemo(
    () => productionBatches.filter((b) => matchesTimeframe(b.jalaliDate, timeframe, customStart, customEnd, referenceJalali)),
    [productionBatches, timeframe, customStart, customEnd, referenceJalali]
  );
  const filteredInvoices = useMemo(
    () => salesInvoices.filter((i) => matchesTimeframe(i.jalaliDate, timeframe, customStart, customEnd, referenceJalali)),
    [salesInvoices, timeframe, customStart, customEnd, referenceJalali]
  );
  const filteredOrders = useMemo(
    () => salesOrders.filter((o) => matchesTimeframe(o.jalaliDate, timeframe, customStart, customEnd, referenceJalali)),
    [salesOrders, timeframe, customStart, customEnd, referenceJalali]
  );

  // 1. Financial KPIs
  const totalRevenue = useMemo(() => {
    const invRev = filteredInvoices.reduce((s, i) => s + i.netTotalRial, 0);
    const txRev = filteredTx.filter((t) => t.txType === 'receipt' && t.category === 'sales_revenue').reduce((s, t) => s + t.amountRial, 0);
    return Math.max(invRev, txRev);
  }, [filteredInvoices, filteredTx]);

  const totalExpenses = useMemo(
    () => filteredTx.filter((t) => t.txType === 'expense' || t.txType === 'payment').reduce((s, t) => s + t.amountRial, 0),
    [filteredTx]
  );
  const netProfit = totalRevenue - totalExpenses;

  const cashBalance = useMemo(
    () => financialAccounts.filter((a) => a.accountType === 'cash').reduce((s, a) => s + a.balanceRial, 0),
    [financialAccounts]
  );
  const bankBalance = useMemo(
    () => financialAccounts.filter((a) => a.accountType === 'bank').reduce((s, a) => s + a.balanceRial, 0),
    [financialAccounts]
  );
  const totalReceivables = useMemo(() => customers.reduce((s, c) => s + Math.max(0, c.balanceRial), 0), [customers]);
  const totalPayables = useMemo(() => suppliers.reduce((s, sup) => s + Math.max(0, sup.balancePayableRial), 0), [suppliers]);
  const pendingRecCheques = useMemo(
    () => cheques.filter((c) => c.chequeType === 'receivable' && c.status === 'pending').reduce((s, c) => s + c.amountRial, 0),
    [cheques]
  );
  const pendingPayCheques = useMemo(
    () => cheques.filter((c) => c.chequeType === 'payable' && c.status === 'pending').reduce((s, c) => s + c.amountRial, 0),
    [cheques]
  );
  const totalBudgetCap = useMemo(() => unitBudgets.reduce((s, b) => s + b.expenseCapRial, 0), [unitBudgets]);

  // 2. Production KPIs
  const totalActualKg = useMemo(() => filteredBatches.reduce((s, b) => s + b.actualKg, 0), [filteredBatches]);
  const totalPlannedKg = useMemo(() => filteredBatches.reduce((s, b) => s + b.plannedKg, 0), [filteredBatches]);
  const totalWasteKg = useMemo(() => filteredBatches.reduce((s, b) => s + b.wasteKg, 0), [filteredBatches]);
  const totalDowntime = useMemo(() => filteredBatches.reduce((s, b) => s + b.downtimeMinutes, 0), [filteredBatches]);
  const avgEfficiency = totalPlannedKg > 0 ? (totalActualKg / totalPlannedKg) * 100 : 0;

  // 3. Sales & Orders KPIs
  const totalSalesRial = useMemo(() => filteredInvoices.reduce((s, i) => s + i.netTotalRial, 0), [filteredInvoices]);
  const totalReturnsRial = useMemo(() => filteredInvoices.reduce((s, i) => s + i.returnAmountRial, 0), [filteredInvoices]);
  const undeliveredOrders = useMemo(
    () => filteredOrders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').length,
    [filteredOrders]
  );
  const overdueInvoicesCount = useMemo(
    () => salesInvoices.filter((i) => i.remainingRial > 0 && daysUntilJalali(i.dueJalaliDate, referenceJalali) < 0).length,
    [salesInvoices, referenceJalali]
  );

  // 4. Inventory KPIs
  const rawInventoryValue = useMemo(() => rawMaterials.reduce((s, m) => s + m.totalValueRial, 0), [rawMaterials]);
  const lowStockCount = useMemo(() => rawMaterials.filter((m) => m.currentQty <= m.reorderPoint).length, [rawMaterials]);
  const fgTotalKg = useMemo(() => finishedGoodsLots.filter((l) => l.status === 'active').reduce((s, l) => s + l.remainingKg, 0), [finishedGoodsLots]);
  const nearExpiryRaw = useMemo(
    () => rawMaterialLots.filter((l) => l.remainingQty > 0 && daysUntilJalali(l.expiryJalaliDate, referenceJalali) <= 20).length,
    [rawMaterialLots, referenceJalali]
  );
  const nearExpiryFg = useMemo(
    () => finishedGoodsLots.filter((l) => l.remainingKg > 0 && daysUntilJalali(l.expiryJalaliDate, referenceJalali) <= 20).length,
    [finishedGoodsLots, referenceJalali]
  );

  // Charts Data
  const productionByGroup = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of filteredBatches) {
      map.set(b.productGroup, (map.get(b.productGroup) || 0) + b.actualKg);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [filteredBatches]);

  const budgetVsActualChart = useMemo(() => {
    const depts = Array.from(new Set([...unitBudgets.map((b) => b.department), ...filteredTx.map((t) => t.department)]));
    return depts.slice(0, 6).map((dept) => {
      const budget = unitBudgets.filter((b) => b.department === dept).reduce((s, b) => s + b.expenseCapRial, 0);
      const actual = filteredTx
        .filter((t) => t.department === dept && (t.txType === 'expense' || t.txType === 'payment'))
        .reduce((s, t) => s + t.amountRial, 0);
      return {
        name: dept.replace('واحد ', ''),
        بودجه: Math.round(budget / 1_000_000),
        واقعی: Math.round(actual / 1_000_000),
      };
    });
  }, [unitBudgets, filteredTx]);

  const openAlerts = useMemo(() => alerts.filter((a) => a.status !== 'resolved').slice(0, 6), [alerts]);
  const pendingQcCount = useMemo(() => productionBatches.filter((b) => b.qcStatus === 'pending').length, [productionBatches]);

  const handleSeedSandbox = async () => {
    if (!profile) return;
    setBusySandbox(true);
    setFeedback(null);
    try {
      await seedIsolatedSandboxData(profile);
      setFeedback('داده‌های آزمایشی ایزوله (Sandbox) با موفقیت بارگذاری شدند. در هر زمان می‌توانید با یک کلیک آن‌ها را پاک کنید.');
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'خطا در بارگذاری داده‌های آزمایشی');
    } finally {
      setBusySandbox(false);
    }
  };

  const handlePurgeSandbox = async () => {
    if (!profile) return;
    setBusySandbox(true);
    setFeedback(null);
    try {
      const count = await purgeIsolatedSandboxData(profile);
      setFeedback(`تعداد ${count.toLocaleString('fa-IR')} رکورد آزمایشی پاک‌سازی شد. پایگاه داده رسمی کاملاً تمیز است.`);
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'خطا در پاک‌سازی داده‌های آزمایشی');
    } finally {
      setBusySandbox(false);
    }
  };

  const handleExportExecutive = () => {
    exportToExcel(
      [
        { شاخص: 'مجموع درآمد (ریال)', مقدار: totalRevenue },
        { شاخص: 'مجموع هزینه‌ها (ریال)', مقدار: totalExpenses },
        { شاخص: 'سود یا زیان خالص (ریال)', مقدار: netProfit },
        { شاخص: 'موجودی نقد و بانک (ریال)', مقدار: cashBalance + bankBalance },
        { شاخص: 'مطالبات از مشتریان (ریال)', مقدار: totalReceivables },
        { شاخص: 'بدهی به تأمین‌کنندگان (ریال)', مقدار: totalPayables },
        { شاخص: 'تولید واقعی دوره (کیلوگرم)', مقدار: totalActualKg },
        { شاخص: 'راندمان تولید (درصد)', مقدار: Number(avgEfficiency.toFixed(1)) },
        { شاخص: 'میزان ضایعات (کیلوگرم)', مقدار: totalWasteKg },
        { شاخص: 'ارزش موجودی مواد اولیه (ریال)', مقدار: rawInventoryValue },
      ],
      `Dara_Executive_Report_${referenceJalali.replace(/\//g, '-')}`,
      'گزارش مدیرعامل'
    );
  };

  const isEmptySystem = products.length === 0 && rawMaterials.length === 0 && financialAccounts.length === 0;

  return (
    <div>
      <PageHeader
        title="داشبورد فرماندهی مدیرعامل"
        meta={[
          'کارخانه فرآورده‌های گوشتی دارا',
          `مرجع بازه: ${formatJalaliDisplay(referenceJalali)}`,
          `تعداد محصولات ثبت‌شده: ${formatNumberFa(products.length)}`,
        ]}
        actions={
          <>
            <ExportActions onExportExcel={handleExportExecutive} />
            {isCeo && !hasTestData && (
              <button
                type="button"
                disabled={busySandbox}
                onClick={handleSeedSandbox}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                {busySandbox ? 'در حال بارگذاری...' : 'بارگذاری داده آزمایشی ایزوله'}
              </button>
            )}
            {isCeo && hasTestData && (
              <button
                type="button"
                disabled={busySandbox}
                onClick={handlePurgeSandbox}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {busySandbox ? 'در حال پاک‌سازی...' : 'پاک‌سازی داده‌های آزمایشی'}
              </button>
            )}
          </>
        }
      />

      {feedback && (
        <div className="mb-5 p-3.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 flex items-center justify-between gap-3">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-700">
            بستن
          </button>
        </div>
      )}

      {/* Timeframe Segmented Filter Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3 no-print">
        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
          {(
            [
              { key: 'daily', label: 'روزانه' },
              { key: 'weekly', label: 'هفتگی' },
              { key: 'monthly', label: 'ماهانه' },
              { key: 'quarterly', label: 'فصلی' },
              { key: 'annual', label: 'سالانه' },
              { key: 'custom', label: 'بازه دلخواه' },
            ] as const
          ).map((tf) => (
            <button
              key={tf.key}
              type="button"
              onClick={() => setTimeframe(tf.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                timeframe === tf.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tf.label}
            </button>
          ))}
        </div>

        {timeframe === 'custom' && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">از تاریخ:</span>
            <input
              type="text"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              placeholder="1405/10/01"
              className="w-28 px-2.5 py-1.5 border border-slate-200 rounded-lg font-code text-xs text-slate-900"
            />
            <span className="text-slate-500">تا:</span>
            <input
              type="text"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              placeholder="1405/12/29"
              className="w-28 px-2.5 py-1.5 border border-slate-200 rounded-lg font-code text-xs text-slate-900"
            />
          </div>
        )}
      </div>

      {isEmptySystem ? (
        <EmptyState
          title="پایگاه داده رسمی کارخانه دارا آماده ثبت اطلاعات از ۱ دی ۱۴۰۵ است"
          description="برای حفظ شفافیت مالی، هیچ داده ساختگی به‌صورت خودکار وارد دفاتر رسمی نشده است. می‌توانید ثبت محصولات و موجودی واقعی را آغاز کنید یا برای بررسی سریع گزارش‌ها، مجموعه آزمایشی ایزوله (قابل حذف با یک کلیک) را بارگذاری نمایید."
          actionLabel={isCeo ? 'بارگذاری داده آزمایشی ایزوله جهت بررسی' : 'شروع ثبت اطلاعات'}
          onAction={isCeo ? handleSeedSandbox : () => onNavigate('products')}
        />
      ) : (
        <div className="space-y-8">
          {/* Band 1: Financial KPIs */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900">شاخص‌های مالی و نقدینگی</h2>
              <button
                type="button"
                onClick={() => onNavigate('finance')}
                className="text-xs font-medium text-rose-700 hover:text-rose-800 cursor-pointer"
              >
                ورود به دفتر کل مالی
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatTile
                label="مجموع درآمد دوره"
                value={formatRial(totalRevenue)}
                subtext={`فروش خالص ${formatNumberFa(filteredInvoices.length)} فاکتور`}
                tone="positive"
                onClick={() => onNavigate('sales')}
              />
              <StatTile
                label="مجموع هزینه‌ها و پرداخت‌ها"
                value={formatRial(totalExpenses)}
                subtext={totalBudgetCap > 0 ? `سقف بودجه مصوب: ${formatRial(totalBudgetCap)}` : 'بدون بودجه مصوب'}
                tone={totalBudgetCap > 0 && totalExpenses > totalBudgetCap ? 'critical' : 'default'}
                onClick={() => onNavigate('finance')}
              />
              <StatTile
                label="سود یا زیان خالص عملیاتی"
                value={formatRial(netProfit)}
                subtext={totalRevenue > 0 ? `حاشیه خالص: ${formatPercentFa((netProfit / totalRevenue) * 100)}` : '—'}
                tone={netProfit >= 0 ? 'positive' : 'critical'}
                onClick={() => onNavigate('costing')}
              />
              <StatTile
                label="موجودی نقد و حساب‌های بانکی"
                value={formatRial(cashBalance + bankBalance)}
                subtext={`بانک: ${formatRial(bankBalance, false)} · صندوق: ${formatRial(cashBalance, false)}`}
                onClick={() => onNavigate('finance')}
              />
              <StatTile
                label="مطالبات از مشتریان"
                value={formatRial(totalReceivables)}
                subtext={overdueInvoicesCount > 0 ? `${formatNumberFa(overdueInvoicesCount)} فاکتور معوق` : 'بدون معوقه سررسیدگذشته'}
                tone={overdueInvoicesCount > 0 ? 'warning' : 'default'}
                onClick={() => onNavigate('sales')}
              />
              <StatTile
                label="بدهی به تأمین‌کنندگان"
                value={formatRial(totalPayables)}
                subtext={`${formatNumberFa(suppliers.length)} تأمین‌کننده فعال`}
                onClick={() => onNavigate('procurement')}
              />
              <StatTile
                label="چک‌های دریافتی در جریان"
                value={formatRial(pendingRecCheques)}
                subtext="در انتظار وصول سررسید"
                onClick={() => onNavigate('finance')}
              />
              <StatTile
                label="چک‌های پرداختی در جریان"
                value={formatRial(pendingPayCheques)}
                subtext="تعهدات پرداختی آتی"
                tone={pendingPayCheques > bankBalance ? 'warning' : 'default'}
                onClick={() => onNavigate('finance')}
              />
            </div>
          </section>

          {/* Band 2: Production, Sales & Inventory KPIs */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">عملکرد تولید</h2>
                <button type="button" onClick={() => onNavigate('production')} className="text-xs text-rose-700 font-medium cursor-pointer">
                  جزئیات تولید
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <StatTile
                  label="تولید واقعی دوره"
                  value={`${formatNumberFa(totalActualKg)} ک‌گ`}
                  subtext={`برنامه: ${formatNumberFa(totalPlannedKg)} ک‌گ`}
                  onClick={() => onNavigate('production')}
                />
                <StatTile
                  label="راندمان تولید"
                  value={formatPercentFa(avgEfficiency)}
                  subtext={`توقف خط: ${formatNumberFa(totalDowntime)} دقیقه`}
                  tone={avgEfficiency >= 95 ? 'positive' : avgEfficiency > 0 ? 'warning' : 'default'}
                  onClick={() => onNavigate('production')}
                />
                <StatTile
                  label="میزان ضایعات"
                  value={`${formatNumberFa(totalWasteKg)} ک‌گ`}
                  subtext={`${formatNumberFa(filteredBatches.length)} بچ تولیدی`}
                  tone={totalWasteKg > 0 && totalActualKg > 0 && totalWasteKg / totalActualKg > 0.03 ? 'warning' : 'default'}
                  onClick={() => onNavigate('production')}
                />
                <StatTile
                  label="کنترل کیفیت (QC)"
                  value={`${formatNumberFa(pendingQcCount)} در انتظار`}
                  subtext={`${formatNumberFa(qcInspections.length)} آزمون ثبت‌شده`}
                  tone={pendingQcCount > 0 ? 'warning' : 'positive'}
                  onClick={() => onNavigate('qc')}
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">فروش و سفارشات</h2>
                <button type="button" onClick={() => onNavigate('orders')} className="text-xs text-rose-700 font-medium cursor-pointer">
                  پیگیری سفارشات
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <StatTile
                  label="فروش خالص دوره"
                  value={formatRial(totalSalesRial)}
                  subtext={`${formatNumberFa(filteredInvoices.length)} فاکتور`}
                  onClick={() => onNavigate('sales')}
                />
                <StatTile
                  label="سفارش‌های تحویل‌نشده"
                  value={`${formatNumberFa(undeliveredOrders)} سفارش`}
                  subtext={`کل سفارش‌ها: ${formatNumberFa(filteredOrders.length)}`}
                  tone={undeliveredOrders > 0 ? 'warning' : 'positive'}
                  onClick={() => onNavigate('orders')}
                />
                <StatTile
                  label="برگشت از فروش"
                  value={formatRial(totalReturnsRial)}
                  subtext="مرجوعی مشتریان"
                  tone={totalReturnsRial > 0 ? 'warning' : 'default'}
                  onClick={() => onNavigate('sales')}
                />
                <StatTile
                  label="مشتریان فعال"
                  value={`${formatNumberFa(customers.filter((c) => c.isActive).length)} مشتری`}
                  subtext="نقدی و اعتباری"
                  onClick={() => onNavigate('sales')}
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">وضعیت انبارها و انقضا</h2>
                <button type="button" onClick={() => onNavigate('raw_warehouse')} className="text-xs text-rose-700 font-medium cursor-pointer">
                  موجودی انبار
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <StatTile
                  label="ارزش مواد اولیه"
                  value={formatRial(rawInventoryValue)}
                  subtext={`${formatNumberFa(rawMaterials.length)} قلم تعریف‌شده`}
                  onClick={() => onNavigate('raw_warehouse')}
                />
                <StatTile
                  label="موجودی محصول نهایی"
                  value={`${formatNumberFa(fgTotalKg)} ک‌گ`}
                  subtext="بچ‌های تأیید و فعال"
                  onClick={() => onNavigate('fg_warehouse')}
                />
                <StatTile
                  label="اقلام کم‌موجودی"
                  value={`${formatNumberFa(lowStockCount)} قلم`}
                  subtext="در نقطه سفارش یا کمتر"
                  tone={lowStockCount > 0 ? 'critical' : 'positive'}
                  onClick={() => onNavigate('raw_warehouse')}
                />
                <StatTile
                  label="نزدیک به انقضا (≤۲۰ روز)"
                  value={`${formatNumberFa(nearExpiryRaw + nearExpiryFg)} بچ`}
                  subtext={`مواد: ${formatNumberFa(nearExpiryRaw)} · محصول: ${formatNumberFa(nearExpiryFg)}`}
                  tone={nearExpiryRaw + nearExpiryFg > 0 ? 'warning' : 'positive'}
                  onClick={() => onNavigate('raw_warehouse')}
                />
              </div>
            </div>
          </section>

          {/* Band 3: Executive Charts */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">مقایسه هزینه واقعی واحدها با بودجه مصوب</h3>
                  <p className="text-xs text-slate-500 mt-0.5">ارقام به میلیون ریال</p>
                </div>
                <button type="button" onClick={() => onNavigate('budgets')} className="text-xs font-medium text-rose-700 cursor-pointer">
                  مدیریت بودجه
                </button>
              </div>
              <div className="h-64 w-full" dir="ltr">
                {budgetVsActualChart.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">داده‌ای برای نمودار بودجه ثبت نشده است.</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={budgetVsActualChart} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip
                        formatter={(val: unknown) => `${Number(val).toLocaleString('fa-IR')} میلیون ریال`}
                        contentStyle={{ borderRadius: 8, borderColor: '#E2E8F0', fontSize: 12 }}
                      />
                      <Bar dataKey="بودجه" fill="#0F172A" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="واقعی" fill="#BE123C" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">ترکیب تولید به تفکیک گروه محصول</h3>
                  <p className="text-xs text-slate-500 mt-0.5">بر حسب کیلوگرم تولید واقعی</p>
                </div>
                <button type="button" onClick={() => onNavigate('production')} className="text-xs font-medium text-rose-700 cursor-pointer">
                  گزارش تولید
                </button>
              </div>
              <div className="h-64 w-full" dir="ltr">
                {productionByGroup.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">تولیدی در این بازه ثبت نشده است.</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={productionByGroup}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={84}
                        paddingAngle={2}
                      >
                        {productionByGroup.map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val: unknown) => `${Number(val).toLocaleString('fa-IR')} کیلوگرم`} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
              {productionByGroup.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600 justify-center">
                  {productionByGroup.map((g, i) => (
                    <span key={g.name} className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                      <span>{g.name}</span>
                      <span className="tabular-nums text-slate-400">({formatNumberFa(g.value)} ک‌گ)</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Band 4: Critical Executive Alerts Panel */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-700" />
                <h3 className="text-sm font-semibold text-slate-900">هشدارهای مدیریتی و عملیاتی باز</h3>
              </div>
              <button type="button" onClick={() => onNavigate('alerts')} className="text-xs font-medium text-rose-700 cursor-pointer">
                مشاهده تمام هشدارها
              </button>
            </div>
            {openAlerts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">هیچ هشدار بحرانی یا باز ثبت نشده است.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {openAlerts.map((al) => (
                  <div key={al.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 hover:bg-slate-50/70">
                    <div>
                      <div className="text-sm font-medium text-slate-900">{al.title}</div>
                      <div className="mt-0.5 text-xs text-slate-500">{al.message}</div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                        <span>{al.department}</span>
                        <span>·</span>
                        <span className="tabular-nums">{formatJalaliDisplay(al.jalaliDate)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <StatusLabel
                        tone={al.severity === 'critical' ? 'danger' : al.severity === 'warning' ? 'warning' : 'info'}
                        label={al.severity === 'critical' ? 'بحرانی' : al.severity === 'warning' ? 'هشدار' : 'اطلاع‌رسانی'}
                      />
                      <button
                        type="button"
                        onClick={() => onNavigate(al.referenceModule as ModuleKey)}
                        className="text-xs font-medium text-slate-700 hover:text-rose-700 cursor-pointer whitespace-nowrap"
                      >
                        بررسی
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
