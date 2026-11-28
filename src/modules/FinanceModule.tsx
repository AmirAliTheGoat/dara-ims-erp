import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FilePlus2, Landmark, Plus, ReceiptText } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import {
  createCheque,
  createFinancialAccount,
  postFinancialTransaction,
  updateChequeStatus,
} from '../services/erpService';
import {
  DEPARTMENTS_FA,
  FIN_CATEGORY_LABELS,
  type Cheque,
  type FinancialCategory,
  type FinancialTransaction,
} from '../types/erp';
import {
  daysUntilJalali,
  exportToExcel,
  formatJalaliDisplay,
  formatPercentFa,
  formatRial,
  getTodayJalali,
  isValidJalaliDate,
  toLatinDigits,
} from '../utils/jalali';
import { EmptyState, ExportActions, PageHeader, SlideDrawer, StatTile, StatusLabel } from '../components/ui/Primitives';

type FinanceTab = 'accounts' | 'ledger' | 'cheques' | 'pnl';

const TX_TYPE_LABELS: Record<FinancialTransaction['txType'], string> = {
  receipt: 'دریافت وجه',
  payment: 'پرداخت وجه',
  expense: 'ثبت هزینه',
  transfer: 'انتقال بین حساب',
};

const COST_NATURE_LABELS: Record<FinancialTransaction['costNature'], string> = {
  direct: 'هزینه مستقیم',
  indirect: 'هزینه غیرمستقیم / سربار',
  revenue: 'درآمد عملیاتی',
  neutral: 'خنثی / انتقال',
};

const CHEQUE_STATUS_META: Record<Cheque['status'], { label: string; tone: 'warning' | 'success' | 'danger' | 'neutral' }> = {
  pending: { label: 'در جریان / سررسید نشده', tone: 'warning' },
  cleared: { label: 'پاس‌شده', tone: 'success' },
  bounced: { label: 'برگشتی', tone: 'danger' },
  cancelled: { label: 'ابطال‌شده', tone: 'neutral' },
};

export const FinanceModule: React.FC = () => {
  const { profile, canViewFinancials } = useAuth();
  const {
    financialAccounts,
    financialTransactions,
    cheques,
    unitBudgets,
    salesInvoices,
    customers,
    suppliers,
  } = useErpData();

  const [tab, setTab] = useState<FinanceTab>('ledger');
  const [txTypeFilter, setTxTypeFilter] = useState<'all' | FinancialTransaction['txType']>('all');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [natureFilter, setNatureFilter] = useState<'all' | FinancialTransaction['costNature']>('all');
  const [chequeTypeFilter, setChequeTypeFilter] = useState<'all' | 'receivable' | 'payable'>('all');

  const [accDrawer, setAccDrawer] = useState(false);
  const [txDrawer, setTxDrawer] = useState(false);
  const [chqDrawer, setChqDrawer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Account Form
  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<'bank' | 'cash'>('bank');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [openingBalance, setOpeningBalance] = useState(0);

  // Transaction Form
  const [docNumber, setDocNumber] = useState('');
  const [txDate, setTxDate] = useState(getTodayJalali());
  const [txType, setTxType] = useState<FinancialTransaction['txType']>('expense');
  const [txCategory, setTxCategory] = useState<FinancialCategory>('production_expense');
  const [costNature, setCostNature] = useState<FinancialTransaction['costNature']>('direct');
  const [txDepartment, setTxDepartment] = useState(DEPARTMENTS_FA[3]);
  const [costCenter, setCostCenter] = useState('خط تولید اصلی');
  const [txAccountId, setTxAccountId] = useState('');
  const [txAmount, setTxAmount] = useState(0);
  const [txCounterparty, setTxCounterparty] = useState('');
  const [txRefCode, setTxRefCode] = useState('');
  const [txDescription, setTxDescription] = useState('');

  // Cheque Form
  const [chqSerial, setChqSerial] = useState('');
  const [chqType, setChqType] = useState<'receivable' | 'payable'>('receivable');
  const [chqCounterparty, setChqCounterparty] = useState('');
  const [chqBank, setChqBank] = useState('بانک ملت');
  const [chqAmount, setChqAmount] = useState(0);
  const [chqIssueDate, setChqIssueDate] = useState(getTodayJalali());
  const [chqDueDate, setChqDueDate] = useState('1405/11/01');
  const [chqRefCode, setChqRefCode] = useState('');
  const [chqNotes, setChqNotes] = useState('');

  const summary = useMemo(() => {
    const totalLiquidity = financialAccounts.filter((a) => a.isActive).reduce((s, a) => s + a.balanceRial, 0);
    const totalReceivables = customers.reduce((s, c) => s + Math.max(0, c.balanceRial), 0);
    const totalPayables = suppliers.reduce((s, sup) => s + Math.max(0, sup.balancePayableRial), 0);

    const cashReceipts = financialTransactions
      .filter((t) => t.txType === 'receipt')
      .reduce((s, t) => s + t.amountRial, 0);
    const cashOutflows = financialTransactions
      .filter((t) => t.txType === 'payment' || t.txType === 'expense')
      .reduce((s, t) => s + t.amountRial, 0);

    const invoicedRevenue = salesInvoices
      .filter((inv) => inv.status !== 'returned')
      .reduce((s, inv) => s + inv.netTotalRial, 0);
    const txRevenue = financialTransactions
      .filter((t) => t.costNature === 'revenue')
      .reduce((s, t) => s + t.amountRial, 0);
    const revenue = Math.max(invoicedRevenue, txRevenue);

    const directCosts = financialTransactions
      .filter((t) => (t.txType === 'payment' || t.txType === 'expense') && t.costNature === 'direct')
      .reduce((s, t) => s + t.amountRial, 0);
    const indirectCosts = financialTransactions
      .filter((t) => (t.txType === 'payment' || t.txType === 'expense') && t.costNature === 'indirect')
      .reduce((s, t) => s + t.amountRial, 0);

    const grossProfit = revenue - directCosts;
    const netProfit = grossProfit - indirectCosts;
    const netMarginPct = revenue > 0 ? (netProfit / revenue) * 100 : 0;

    const pendingReceivableCheques = cheques
      .filter((c) => c.chequeType === 'receivable' && c.status === 'pending')
      .reduce((s, c) => s + c.amountRial, 0);
    const pendingPayableCheques = cheques
      .filter((c) => c.chequeType === 'payable' && c.status === 'pending')
      .reduce((s, c) => s + c.amountRial, 0);

    return {
      totalLiquidity,
      totalReceivables,
      totalPayables,
      cashReceipts,
      cashOutflows,
      netCashFlow: cashReceipts - cashOutflows,
      revenue,
      directCosts,
      indirectCosts,
      grossProfit,
      netProfit,
      netMarginPct,
      pendingReceivableCheques,
      pendingPayableCheques,
    };
  }, [financialAccounts, financialTransactions, cheques, salesInvoices, customers, suppliers]);

  const filteredTx = useMemo(() => {
    return [...financialTransactions]
      .filter((t) => (txTypeFilter === 'all' ? true : t.txType === txTypeFilter))
      .filter((t) => (deptFilter === 'all' ? true : t.department === deptFilter))
      .filter((t) => (natureFilter === 'all' ? true : t.costNature === natureFilter))
      .sort((a, b) => b.jalaliDate.localeCompare(a.jalaliDate));
  }, [financialTransactions, txTypeFilter, deptFilter, natureFilter]);

  const filteredCheques = useMemo(() => {
    return [...cheques]
      .filter((c) => (chequeTypeFilter === 'all' ? true : c.chequeType === chequeTypeFilter))
      .sort((a, b) => a.dueJalaliDate.localeCompare(b.dueJalaliDate));
  }, [cheques, chequeTypeFilter]);

  const deptCostBreakdown = useMemo(() => {
    const map = new Map<string, { department: string; direct: number; indirect: number; total: number }>();
    for (const t of financialTransactions) {
      if (t.txType !== 'expense' && t.txType !== 'payment') continue;
      const cur = map.get(t.department) ?? { department: t.department, direct: 0, indirect: 0, total: 0 };
      if (t.costNature === 'direct') cur.direct += t.amountRial;
      else cur.indirect += t.amountRial;
      cur.total += t.amountRial;
      map.set(t.department, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [financialTransactions]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<FinancialCategory, number>();
    for (const t of financialTransactions) {
      if (t.txType !== 'expense' && t.txType !== 'payment') continue;
      map.set(t.category, (map.get(t.category) ?? 0) + t.amountRial);
    }
    return Array.from(map.entries())
      .map(([cat, amount]) => ({
        category: FIN_CATEGORY_LABELS[cat],
        amount,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [financialTransactions]);

  if (!canViewFinancials) {
    return (
      <EmptyState
        title="دسترسی مالی محرمانه"
        description="ماژول مالی، حسابداری، چک‌ها و صورت سود و زیان صرفاً برای مدیرعامل و مدیر مالی مجاز است."
      />
    );
  }

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);
    if (!accCode.trim() || !accName.trim()) {
      setError('کد و عنوان حساب الزامی است.');
      return;
    }
    setSaving(true);
    try {
      await createFinancialAccount(profile, {
        code: accCode.trim().toUpperCase(),
        name: accName.trim(),
        accountType: accType,
        bankName: accType === 'bank' ? bankName.trim() : '',
        accountNumber: accType === 'bank' ? accountNumber.trim() : '',
        balanceRial: Number(openingBalance) || 0,
        isActive: true,
        isTestData: false,
      });
      setAccDrawer(false);
      setAccCode('');
      setAccName('');
      setBankName('');
      setAccountNumber('');
      setOpeningBalance(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ایجاد حساب.');
    } finally {
      setSaving(false);
    }
  };

  const handlePostTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);
    const cleanDate = toLatinDigits(txDate).trim();
    if (!isValidJalaliDate(cleanDate)) {
      setError('تاریخ شمسی سند نامعتبر است (فرمت صحیح: 1405/10/05).');
      return;
    }
    const account = financialAccounts.find((a) => a.id === txAccountId);
    if (!account) {
      setError('انتخاب حساب بانکی یا صندوق الزامی است.');
      return;
    }
    if (!docNumber.trim() || txAmount <= 0 || !txDescription.trim()) {
      setError('شماره سند، مبلغ مثبت و شرح عملیات الزامی هستند.');
      return;
    }

    setSaving(true);
    try {
      await postFinancialTransaction(
        profile,
        {
          docNumber: docNumber.trim().toUpperCase(),
          jalaliDate: cleanDate,
          txType,
          category: txCategory,
          costNature: txType === 'receipt' ? 'revenue' : txType === 'transfer' ? 'neutral' : costNature,
          department: txDepartment,
          costCenter: costCenter.trim() || txDepartment,
          accountId: account.id,
          accountName: account.name,
          amountRial: Math.round(Number(txAmount)),
          counterpartyName: txCounterparty.trim(),
          referenceCode: txRefCode.trim(),
          description: txDescription.trim(),
          isTestData: false,
        },
        account,
        unitBudgets,
        financialTransactions
      );
      setTxDrawer(false);
      setDocNumber('');
      setTxAmount(0);
      setTxCounterparty('');
      setTxRefCode('');
      setTxDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت سند مالی.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCheque = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);
    const issueDate = toLatinDigits(chqIssueDate).trim();
    const dueDate = toLatinDigits(chqDueDate).trim();
    if (!isValidJalaliDate(issueDate) || !isValidJalaliDate(dueDate)) {
      setError('تاریخ صدور یا سررسید چک نامعتبر است.');
      return;
    }
    if (!chqSerial.trim() || !chqCounterparty.trim() || chqAmount <= 0) {
      setError('شماره صیادی/سریال چک، طرف حساب و مبلغ مثبت الزامی هستند.');
      return;
    }
    setSaving(true);
    try {
      await createCheque(profile, {
        serialNumber: chqSerial.trim().toUpperCase(),
        chequeType: chqType,
        counterpartyName: chqCounterparty.trim(),
        bankName: chqBank.trim() || 'بانک ملت',
        amountRial: Math.round(Number(chqAmount)),
        issueJalaliDate: issueDate,
        dueJalaliDate: dueDate,
        status: 'pending',
        referenceCode: chqRefCode.trim(),
        notes: chqNotes.trim(),
        isTestData: false,
      });
      setChqDrawer(false);
      setChqSerial('');
      setChqCounterparty('');
      setChqAmount(0);
      setChqRefCode('');
      setChqNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت چک.');
    } finally {
      setSaving(false);
    }
  };

  const handleChequeTransition = async (cheque: Cheque, nextStatus: Cheque['status']) => {
    if (!profile) return;
    setError(null);
    try {
      await updateChequeStatus(profile, cheque, nextStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بروزرسانی وضعیت چک.');
    }
  };

  const handleExport = () => {
    if (tab === 'cheques') {
      exportToExcel(
        filteredCheques.map((c) => ({
          'شماره سریال/صیادی': c.serialNumber,
          'نوع چک': c.chequeType === 'receivable' ? 'دریافتی' : 'پرداختی',
          'طرف حساب': c.counterpartyName,
          بانک: c.bankName,
          'مبلغ (ریال)': c.amountRial,
          'تاریخ صدور': c.issueJalaliDate,
          'تاریخ سررسید': c.dueJalaliDate,
          وضعیت: CHEQUE_STATUS_META[c.status].label,
          'سند مرجع': c.referenceCode || '',
        })),
        'dara-cheques',
        'دفتر چک‌ها'
      );
      return;
    }
    if (tab === 'pnl') {
      exportToExcel(
        [
          { ردیف: 'درآمد عملیاتی فروش', 'مبلغ (ریال)': summary.revenue },
          { ردیف: 'هزینه‌های مستقیم تولید و مواد اولیه', 'مبلغ (ریال)': -summary.directCosts },
          { ردیف: 'سود ناخالص عملیاتی', 'مبلغ (ریال)': summary.grossProfit },
          { ردیف: 'هزینه‌های غیرمستقیم، اداری، انرژی و حمل', 'مبلغ (ریال)': -summary.indirectCosts },
          { ردیف: 'سود خالص دوره', 'مبلغ (ریال)': summary.netProfit },
          { ردیف: 'ورودی نقدی (دریافت‌ها)', 'مبلغ (ریال)': summary.cashReceipts },
          { ردیف: 'خروجی نقدی (پرداخت‌ها و هزینه‌ها)', 'مبلغ (ریال)': -summary.cashOutflows },
          { ردیف: 'خالص جریان نقدینگی', 'مبلغ (ریال)': summary.netCashFlow },
        ],
        'dara-pnl-cashflow',
        'سود و زیان'
      );
      return;
    }
    exportToExcel(
      filteredTx.map((t) => ({
        'شماره سند': t.docNumber,
        تاریخ: t.jalaliDate,
        نوع: TX_TYPE_LABELS[t.txType],
        سرفصل: FIN_CATEGORY_LABELS[t.category],
        ماهیت: COST_NATURE_LABELS[t.costNature],
        واحد: t.department,
        'مرکز هزینه': t.costCenter,
        حساب: t.accountName,
        'مبلغ (ریال)': t.amountRial,
        'طرف حساب': t.counterpartyName || '',
        شرح: t.description,
      })),
      'dara-financial-ledger',
      'دفتر مالی'
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="مالی، حسابداری صنعتی، چک‌ها و سود و زیان"
        meta={['دسترسی محرمانه مدیریت عامل و مدیر مالی', `${financialAccounts.length.toLocaleString('fa-IR')} حساب فعال`, 'مبنای ریالی']}
        actions={
          <>
            <ExportActions onExportExcel={handleExport} />
            <button
              type="button"
              onClick={() => {
                setError(null);
                setAccDrawer(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            >
              <Landmark className="w-3.5 h-3.5" />
              حساب جدید
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setChqSerial(`CHQ-${Date.now().toString().slice(-6)}`);
                setChqDrawer(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            >
              <ReceiptText className="w-3.5 h-3.5" />
              ثبت چک
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setDocNumber(`FIN-1405-${String(financialTransactions.length + 1).padStart(3, '0')}`);
                if (!txAccountId && financialAccounts[0]) setTxAccountId(financialAccounts[0].id);
                setTxDrawer(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg transition-colors cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              ثبت سند دریافت / هزینه
            </button>
          </>
        }
      />

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl px-4 py-3">{error}</div>
      )}

      {/* Top Financial KPI Band */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatTile
          label="موجودی کل نقد و بانک"
          value={formatRial(summary.totalLiquidity)}
          subtext={`${financialAccounts.length.toLocaleString('fa-IR')} حساب بانکی و صندوق`}
          tone="positive"
        />
        <StatTile
          label="سود خالص دوره (P&L)"
          value={formatRial(summary.netProfit)}
          subtext={`حاشیه سود خالص: ${formatPercentFa(summary.netMarginPct)}`}
          tone={summary.netProfit >= 0 ? 'positive' : 'critical'}
        />
        <StatTile
          label="مطالبات مشتریان و چک دریافتی"
          value={formatRial(summary.totalReceivables)}
          subtext={`چک دریافتی در جریان: ${formatRial(summary.pendingReceivableCheques)}`}
        />
        <StatTile
          label="بدهی تأمین‌کنندگان و چک پرداختی"
          value={formatRial(summary.totalPayables)}
          subtext={`چک پرداختی در جریان: ${formatRial(summary.pendingPayableCheques)}`}
          tone={summary.totalPayables > summary.totalLiquidity ? 'warning' : 'default'}
        />
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 no-print">
        {(
          [
            { key: 'ledger', label: 'دفتر کل دریافت، پرداخت و هزینه‌ها' },
            { key: 'accounts', label: 'حساب‌های بانکی و صندوق' },
            { key: 'cheques', label: 'مدیریت چک‌های دریافتی و پرداختی' },
            { key: 'pnl', label: 'سود و زیان (P&L) و جریان نقدینگی' },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
              tab === item.key
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Accounts */}
      {tab === 'accounts' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {financialAccounts.length === 0 ? (
            <EmptyState
              title="حساب بانکی یا صندوقی ثبت نشده است"
              description="برای ثبت دریافت‌ها و پرداخت‌های کارخانه، ابتدا حساب‌های بانکی و صندوق تنخواه را تعریف نمایید."
              actionLabel="تعریف حساب جدید"
              onAction={() => setAccDrawer(true)}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="py-3 px-4 font-semibold">کد حساب</th>
                    <th className="py-3 px-4 font-semibold">عنوان حساب</th>
                    <th className="py-3 px-4 font-semibold">نوع</th>
                    <th className="py-3 px-4 font-semibold">بانک / شماره حساب</th>
                    <th className="py-3 px-4 font-semibold">مانده فعلی</th>
                    <th className="py-3 px-4 font-semibold">وضعیت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {financialAccounts.map((acc) => (
                    <tr key={acc.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-code text-xs text-slate-700">{acc.code}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">{acc.name}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{acc.accountType === 'bank' ? 'حساب بانکی' : 'صندوق نقد'}</td>
                      <td className="py-3 px-4 text-xs text-slate-600 font-code">
                        {acc.bankName ? `${acc.bankName} — ${acc.accountNumber || '—'}` : 'صندوق داخلی کارخانه'}
                      </td>
                      <td className="py-3 px-4 font-bold tabular-nums text-slate-900">{formatRial(acc.balanceRial)}</td>
                      <td className="py-3 px-4">
                        <StatusLabel tone={acc.isActive ? 'success' : 'neutral'} label={acc.isActive ? 'فعال' : 'غیرفعال'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Ledger */}
      {tab === 'ledger' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3 no-print">
            <select
              value={txTypeFilter}
              onChange={(e) => setTxTypeFilter(e.target.value as 'all' | FinancialTransaction['txType'])}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="all">همه نوع اسناد</option>
              <option value="receipt">دریافت وجه</option>
              <option value="payment">پرداخت وجه</option>
              <option value="expense">ثبت هزینه</option>
              <option value="transfer">انتقال</option>
            </select>
            <select
              value={natureFilter}
              onChange={(e) => setNatureFilter(e.target.value as 'all' | FinancialTransaction['costNature'])}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="all">همه ماهیت‌های هزینه/درآمد</option>
              <option value="direct">هزینه مستقیم</option>
              <option value="indirect">هزینه غیرمستقیم / سربار</option>
              <option value="revenue">درآمد عملیاتی</option>
            </select>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="all">همه واحدهای کارخانه</option>
              {DEPARTMENTS_FA.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <span className="text-xs text-slate-500 mr-auto tabular-nums">
              {filteredTx.length.toLocaleString('fa-IR')} سند مالی
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredTx.length === 0 ? (
              <EmptyState
                title="سند مالی مطابق فیلتر یافت نشد"
                description="اسناد دریافت، پرداخت و هزینه‌های مستقیم و غیرمستقیم واحدها را در این بخش ثبت کنید."
                actionLabel="ثبت اولین سند مالی"
                onAction={() => {
                  if (!txAccountId && financialAccounts[0]) setTxAccountId(financialAccounts[0].id);
                  setTxDrawer(true);
                }}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    <tr>
                      <th className="py-3 px-4 font-semibold">شماره سند</th>
                      <th className="py-3 px-4 font-semibold">تاریخ</th>
                      <th className="py-3 px-4 font-semibold">نوع / ماهیت</th>
                      <th className="py-3 px-4 font-semibold">سرفصل و واحد</th>
                      <th className="py-3 px-4 font-semibold">حساب / طرف حساب</th>
                      <th className="py-3 px-4 font-semibold">شرح</th>
                      <th className="py-3 px-4 font-semibold">مبلغ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTx.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-code text-xs text-slate-700 whitespace-nowrap">{tx.docNumber}</td>
                        <td className="py-3 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {formatJalaliDisplay(tx.jalaliDate)}
                        </td>
                        <td className="py-3 px-4">
                          <StatusLabel
                            tone={tx.txType === 'receipt' ? 'success' : tx.costNature === 'direct' ? 'danger' : 'warning'}
                            label={TX_TYPE_LABELS[tx.txType]}
                          />
                          <div className="text-[11px] text-slate-500 mt-0.5">{COST_NATURE_LABELS[tx.costNature]}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-xs font-medium text-slate-900">{FIN_CATEGORY_LABELS[tx.category]}</div>
                          <div className="text-[11px] text-slate-500">
                            {tx.department} · {tx.costCenter}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-xs text-slate-800">{tx.accountName}</div>
                          {tx.counterpartyName && <div className="text-[11px] text-slate-500">{tx.counterpartyName}</div>}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate" title={tx.description}>
                          {tx.description}
                        </td>
                        <td
                          className={`py-3 px-4 font-bold tabular-nums whitespace-nowrap ${
                            tx.txType === 'receipt' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {tx.txType === 'receipt' ? '+' : '-'} {formatRial(tx.amountRial)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Cheques */}
      {tab === 'cheques' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex items-center gap-2">
              {(
                [
                  { key: 'all', label: 'همه چک‌ها' },
                  { key: 'receivable', label: 'چک‌های دریافتی (مشتریان)' },
                  { key: 'payable', label: 'چک‌های پرداختی (تأمین‌کنندگان)' },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setChequeTypeFilter(f.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    chequeTypeFilter === f.key
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setChqDrawer(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              ثبت چک جدید
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredCheques.length === 0 ? (
              <EmptyState
                title="چکی در سیستم ثبت نشده است"
                description="چک‌های صیادی دریافتی از مشتریان و پرداختی به تأمین‌کنندگان را جهت کنترل سررسید و نقدینگی ثبت نمایید."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    <tr>
                      <th className="py-3 px-4 font-semibold">شماره صیادی / سریال</th>
                      <th className="py-3 px-4 font-semibold">نوع</th>
                      <th className="py-3 px-4 font-semibold">طرف حساب / بانک</th>
                      <th className="py-3 px-4 font-semibold">سررسید</th>
                      <th className="py-3 px-4 font-semibold">مبلغ</th>
                      <th className="py-3 px-4 font-semibold">وضعیت</th>
                      <th className="py-3 px-4 font-semibold no-print">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCheques.map((chq) => {
                      const daysLeft = daysUntilJalali(chq.dueJalaliDate);
                      const statusMeta = CHEQUE_STATUS_META[chq.status];
                      return (
                        <tr key={chq.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-code text-xs text-slate-800">{chq.serialNumber}</td>
                          <td className="py-3 px-4 text-xs font-medium text-slate-700">
                            {chq.chequeType === 'receivable' ? 'دریافتی' : 'پرداختی'}
                          </td>
                          <td className="py-3 px-4">
                            <div className="text-xs font-medium text-slate-900">{chq.counterpartyName}</div>
                            <div className="text-[11px] text-slate-500">{chq.bankName}</div>
                          </td>
                          <td className="py-3 px-4 text-xs tabular-nums">
                            <div className="text-slate-900">{formatJalaliDisplay(chq.dueJalaliDate)}</div>
                            {chq.status === 'pending' && (
                              <div className={`text-[11px] ${daysLeft <= 7 ? 'text-rose-700 font-semibold' : 'text-slate-500'}`}>
                                {daysLeft < 0
                                  ? `${Math.abs(daysLeft).toLocaleString('fa-IR')} روز گذشته از سررسید`
                                  : `${daysLeft.toLocaleString('fa-IR')} روز تا سررسید`}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-bold tabular-nums text-slate-900">{formatRial(chq.amountRial)}</td>
                          <td className="py-3 px-4">
                            <StatusLabel tone={statusMeta.tone} label={statusMeta.label} />
                          </td>
                          <td className="py-3 px-4 no-print">
                            {chq.status === 'pending' ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleChequeTransition(chq, 'cleared')}
                                  className="px-2.5 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md cursor-pointer"
                                >
                                  پاس شد
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleChequeTransition(chq, 'bounced')}
                                  className="px-2.5 py-1 text-[11px] font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md cursor-pointer"
                                >
                                  برگشت خورد
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleChequeTransition(chq, 'cancelled')}
                                  className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                                >
                                  ابطال
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">نهایی‌شده</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: P&L and Cash Flow */}
      {tab === 'pnl' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* P&L Statement */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-200">
                صورت سود و زیان عملیاتی (P&L)
              </h2>
              <div className="mt-4 divide-y divide-slate-100 text-sm">
                <div className="py-3 flex items-center justify-between">
                  <span className="text-slate-700">درآمد کل فروش (خالص فاکتورها و وصولی‌ها)</span>
                  <span className="font-bold tabular-nums text-emerald-700">{formatRial(summary.revenue)}</span>
                </div>
                <div className="py-3 flex items-center justify-between">
                  <span className="text-slate-700">بهای تمام‌شده و هزینه‌های مستقیم (مواد، دستمزد مستقیم)</span>
                  <span className="font-semibold tabular-nums text-rose-700">({formatRial(summary.directCosts)})</span>
                </div>
                <div className="py-3 flex items-center justify-between bg-slate-50 px-3 rounded-lg">
                  <span className="font-semibold text-slate-900">سود ناخالص عملیاتی</span>
                  <span className="font-bold tabular-nums text-slate-900">{formatRial(summary.grossProfit)}</span>
                </div>
                <div className="py-3 flex items-center justify-between">
                  <span className="text-slate-700">هزینه‌های غیرمستقیم، انرژی، ترابری، اداری و سربار</span>
                  <span className="font-semibold tabular-nums text-rose-700">({formatRial(summary.indirectCosts)})</span>
                </div>
                <div className="py-3.5 flex items-center justify-between bg-slate-900 text-white px-4 rounded-lg mt-2">
                  <span className="font-semibold">سود (زیان) خالص دوره</span>
                  <span className="font-bold tabular-nums text-base">{formatRial(summary.netProfit)}</span>
                </div>
              </div>
            </div>

            {/* Cash Flow Summary */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="text-base font-semibold text-slate-900 pb-3 border-b border-slate-200">
                گزارش جریان نقدینگی (Cash Flow)
              </h2>
              <div className="mt-4 divide-y divide-slate-100 text-sm">
                <div className="py-3 flex items-center justify-between">
                  <span className="text-slate-700">کل ورودی نقدی (دریافت از مشتریان و فروش نقدی)</span>
                  <span className="font-bold tabular-nums text-emerald-700">{formatRial(summary.cashReceipts)}</span>
                </div>
                <div className="py-3 flex items-center justify-between">
                  <span className="text-slate-700">کل خروجی نقدی (خرید مواد اولیه، حقوق، هزینه‌ها)</span>
                  <span className="font-semibold tabular-nums text-rose-700">({formatRial(summary.cashOutflows)})</span>
                </div>
                <div className="py-3 flex items-center justify-between bg-slate-50 px-3 rounded-lg">
                  <span className="font-semibold text-slate-900">خالص جریان نقدینگی دوره</span>
                  <span
                    className={`font-bold tabular-nums ${
                      summary.netCashFlow >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {formatRial(summary.netCashFlow)}
                  </span>
                </div>
                <div className="py-3 flex items-center justify-between">
                  <span className="text-slate-700">چک‌های دریافتی در جریان (آینده نزدیک)</span>
                  <span className="font-medium tabular-nums text-slate-900">{formatRial(summary.pendingReceivableCheques)}</span>
                </div>
                <div className="py-3 flex items-center justify-between">
                  <span className="text-slate-700">چک‌های پرداختی در جریان (تعهدات پیش‌رو)</span>
                  <span className="font-medium tabular-nums text-amber-700">{formatRial(summary.pendingPayableCheques)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Department Expense Chart & Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">تفکیک هزینه مستقیم و غیرمستقیم به تفکیک واحد (میلیون ریال)</h3>
              {deptCostBreakdown.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">داده هزینه‌ای برای نمایش نمودار ثبت نشده است.</p>
              ) : (
                <div className="h-64 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={deptCostBreakdown.map((d) => ({
                        name: d.department.replace('واحد ', ''),
                        مستقیم: Math.round(d.direct / 1_000_000),
                        غیرمستقیم: Math.round(d.indirect / 1_000_000),
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="مستقیم" fill="#0F172A" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="غیرمستقیم" fill="#BE123C" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">تفکیک هزینه‌ها بر اساس سرفصل حسابداری</h3>
              {categoryBreakdown.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">سند هزینه‌ای ثبت نشده است.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-sm">
                  {categoryBreakdown.map((row) => (
                    <div key={row.category} className="py-2.5 flex items-center justify-between">
                      <span className="text-slate-700">{row.category}</span>
                      <span className="font-semibold tabular-nums text-slate-900">{formatRial(row.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Drawer: Create Bank / Cash Account */}
      <SlideDrawer open={accDrawer} onClose={() => setAccDrawer(false)} title="تعریف حساب بانکی یا صندوق جدید">
        <form onSubmit={handleCreateAccount} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">کد حساب</label>
              <input
                type="text"
                required
                value={accCode}
                onChange={(e) => setAccCode(e.target.value)}
                placeholder="BNK-03"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-code"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نوع حساب</label>
              <select
                value={accType}
                onChange={(e) => setAccType(e.target.value as 'bank' | 'cash')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="bank">حساب بانکی</option>
                <option value="cash">صندوق نقد / تنخواه</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">عنوان حساب</label>
            <input
              type="text"
              required
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="حساب جاری بانک تجارت"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          {accType === 'bank' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">نام بانک</label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="بانک ملت"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">شماره حساب / شبا</label>
                <input
                  type="text"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-code"
                />
              </div>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">مانده افتتاحیه (ریال)</label>
            <input
              type="number"
              min={0}
              value={openingBalance}
              onChange={(e) => setOpeningBalance(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 text-sm font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'در حال ثبت...' : 'ذخیره حساب'}
          </button>
        </form>
      </SlideDrawer>

      {/* Drawer: Post Financial Transaction */}
      <SlideDrawer
        open={txDrawer}
        onClose={() => setTxDrawer(false)}
        title="ثبت سند دریافت، پرداخت یا هزینه"
        subtitle="مانده حساب انتخابی به‌صورت اتمیک بروزرسانی شده و سقف بودجه واحد بررسی می‌شود."
      >
        <form onSubmit={handlePostTransaction} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">شماره سند</label>
              <input
                type="text"
                required
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-code"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">تاریخ شمسی</label>
              <input
                type="text"
                required
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                placeholder="1405/10/05"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-code"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نوع سند</label>
              <select
                value={txType}
                onChange={(e) => {
                  const next = e.target.value as FinancialTransaction['txType'];
                  setTxType(next);
                  if (next === 'receipt') {
                    setTxCategory('sales_revenue');
                    setCostNature('revenue');
                  } else if (next === 'transfer') {
                    setCostNature('neutral');
                  } else if (costNature === 'revenue' || costNature === 'neutral') {
                    setCostNature('direct');
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="receipt">دریافت وجه</option>
                <option value="payment">پرداخت به تأمین‌کننده/بدهکار</option>
                <option value="expense">ثبت هزینه واحد</option>
                <option value="transfer">انتقال داخلی</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ماهیت هزینه</label>
              <select
                value={costNature}
                disabled={txType === 'receipt' || txType === 'transfer'}
                onChange={(e) => setCostNature(e.target.value as FinancialTransaction['costNature'])}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-100"
              >
                <option value="direct">مستقیم (تولید و مواد)</option>
                <option value="indirect">غیرمستقیم (سربار، اداری، انرژی، حمل)</option>
                <option value="revenue">درآمد عملیاتی</option>
                <option value="neutral">خنثی</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">سرفصل حسابداری</label>
              <select
                value={txCategory}
                onChange={(e) => setTxCategory(e.target.value as FinancialCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {(Object.keys(FIN_CATEGORY_LABELS) as FinancialCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {FIN_CATEGORY_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">واحد مرتبط</label>
              <select
                value={txDepartment}
                onChange={(e) => setTxDepartment(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {DEPARTMENTS_FA.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">حساب بانکی / صندوق</label>
            <select
              required
              value={txAccountId}
              onChange={(e) => setTxAccountId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              <option value="">انتخاب حساب...</option>
              {financialAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} (مانده: {formatRial(a.balanceRial)})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">مبلغ (ریال)</label>
              <input
                type="number"
                required
                min={1}
                value={txAmount}
                onChange={(e) => setTxAmount(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">مرکز هزینه</label>
              <input
                type="text"
                value={costCenter}
                onChange={(e) => setCostCenter(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">طرف حساب (اختیاری)</label>
              <input
                type="text"
                value={txCounterparty}
                onChange={(e) => setTxCounterparty(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">شماره فاکتور/مرجع</label>
              <input
                type="text"
                value={txRefCode}
                onChange={(e) => setTxRefCode(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-code"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">شرح سند</label>
            <textarea
              required
              rows={2}
              value={txDescription}
              onChange={(e) => setTxDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 text-sm font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'در حال ثبت...' : 'ثبت قطعی سند مالی'}
          </button>
        </form>
      </SlideDrawer>

      {/* Drawer: Register Cheque */}
      <SlideDrawer open={chqDrawer} onClose={() => setChqDrawer(false)} title="ثبت چک دریافتی / پرداختی جدید">
        <form onSubmit={handleCreateCheque} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">شماره صیادی / سریال</label>
              <input
                type="text"
                required
                value={chqSerial}
                onChange={(e) => setChqSerial(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-code"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نوع چک</label>
              <select
                value={chqType}
                onChange={(e) => setChqType(e.target.value as 'receivable' | 'payable')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                <option value="receivable">چک دریافتی از مشتری</option>
                <option value="payable">چک پرداختی به تأمین‌کننده</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">طرف حساب</label>
            <input
              type="text"
              required
              value={chqCounterparty}
              onChange={(e) => setChqCounterparty(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نام بانک</label>
              <input
                type="text"
                value={chqBank}
                onChange={(e) => setChqBank(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">مبلغ (ریال)</label>
              <input
                type="number"
                required
                min={1}
                value={chqAmount}
                onChange={(e) => setChqAmount(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">تاریخ صدور</label>
              <input
                type="text"
                required
                value={chqIssueDate}
                onChange={(e) => setChqIssueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-code"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">تاریخ سررسید</label>
              <input
                type="text"
                required
                value={chqDueDate}
                onChange={(e) => setChqDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-code"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">شماره فاکتور / سفارش مرتبط</label>
            <input
              type="text"
              value={chqRefCode}
              onChange={(e) => setChqRefCode(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-code"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">توضیحات</label>
            <textarea
              rows={2}
              value={chqNotes}
              onChange={(e) => setChqNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 text-sm font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'در حال ثبت...' : 'ثبت چک در دفتر'}
          </button>
        </form>
      </SlideDrawer>
    </div>
  );
};
