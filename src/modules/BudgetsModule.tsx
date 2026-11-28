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
import { Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { saveUnitBudget } from '../services/erpService';
import { DEPARTMENTS_FA } from '../types/erp';
import {
  exportToExcel,
  formatNumberFa,
  formatPercentFa,
  formatRial,
  getCurrentJalaliMonth,
  toLatinDigits,
  toPersianDigits,
} from '../utils/jalali';
import { EmptyState, ExportActions, PageHeader, SlideDrawer, StatTile, StatusLabel } from '../components/ui/Primitives';

export const BudgetsModule: React.FC = () => {
  const { profile, canViewFinancials } = useAuth();
  const { unitBudgets, financialTransactions, productionBatches, salesInvoices } = useErpData();

  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Budget Form
  const [jalaliMonth, setJalaliMonth] = useState(getCurrentJalaliMonth());
  const [department, setDepartment] = useState(DEPARTMENTS_FA[3]);
  const [productionTargetKg, setProductionTargetKg] = useState(15000);
  const [salesTargetRial, setSalesTargetRial] = useState(0);
  const [expenseCapRial, setExpenseCapRial] = useState(1500000000);
  const [maxWastePct, setMaxWastePct] = useState(2.5);
  const [targetEfficiencyPct, setTargetEfficiencyPct] = useState(95);
  const [collectionsTargetRial, setCollectionsTargetRial] = useState(0);
  const [maxDowntimeMinutes, setMaxDowntimeMinutes] = useState(180);
  const [notes, setNotes] = useState('');

  const availableMonths = useMemo(() => {
    const set = new Set(unitBudgets.map((b) => b.jalaliMonth));
    return Array.from(set).sort().reverse();
  }, [unitBudgets]);

  const evaluatedRows = useMemo(() => {
    return unitBudgets
      .filter((b) => (monthFilter === 'all' ? true : b.jalaliMonth === monthFilter))
      .map((b) => {
        const slashPrefix = b.jalaliMonth.replace('-', '/');
        const actualExpense = financialTransactions
          .filter(
            (t) =>
              t.department === b.department &&
              t.jalaliDate.startsWith(slashPrefix) &&
              (t.txType === 'expense' || t.txType === 'payment')
          )
          .reduce((s, t) => s + t.amountRial, 0);

        const monthBatches = productionBatches.filter((pb) => pb.jalaliDate.startsWith(slashPrefix));
        const actualProdKg = monthBatches.reduce((s, pb) => s + pb.actualKg, 0);
        const totalWasteKg = monthBatches.reduce((s, pb) => s + pb.wasteKg, 0);
        const actualWastePct = actualProdKg + totalWasteKg > 0 ? (totalWasteKg / (actualProdKg + totalWasteKg)) * 100 : 0;
        const avgEfficiency =
          monthBatches.length > 0
            ? monthBatches.reduce((s, pb) => s + pb.efficiencyPct, 0) / monthBatches.length
            : 0;

        const actualSales = salesInvoices
          .filter((inv) => inv.jalaliDate.startsWith(slashPrefix) && inv.status !== 'returned')
          .reduce((s, inv) => s + inv.netTotalRial, 0);

        const expenseUsagePct = b.expenseCapRial > 0 ? (actualExpense / b.expenseCapRial) * 100 : 0;
        const isOverBudget = b.expenseCapRial > 0 && actualExpense > b.expenseCapRial;

        return {
          budget: b,
          actualExpense,
          expenseUsagePct,
          isOverBudget,
          actualProdKg: b.productionTargetKg > 0 ? actualProdKg : 0,
          actualWastePct: b.maxWastePct > 0 ? actualWastePct : 0,
          avgEfficiency: b.productionTargetKg > 0 ? avgEfficiency : 0,
          actualSales: b.salesTargetRial > 0 ? actualSales : 0,
        };
      });
  }, [unitBudgets, monthFilter, financialTransactions, productionBatches, salesInvoices]);

  const totals = useMemo(() => {
    const totalCap = evaluatedRows.reduce((s, r) => s + r.budget.expenseCapRial, 0);
    const totalSpent = evaluatedRows.reduce((s, r) => s + r.actualExpense, 0);
    const overCount = evaluatedRows.filter((r) => r.isOverBudget).length;
    return {
      totalCap,
      totalSpent,
      usagePct: totalCap > 0 ? (totalSpent / totalCap) * 100 : 0,
      overCount,
    };
  }, [evaluatedRows]);

  if (!canViewFinancials) {
    return (
      <EmptyState
        title="دسترسی محدود به مدیریت عامل و مالی"
        description="تعریف بودجه واحدها و گزارش انحراف بودجه صرفاً برای مدیرعامل و مدیر مالی فعال است."
      />
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);
    const cleanMonth = toLatinDigits(jalaliMonth).trim();
    if (!/^\d{4}-\d{2}$/.test(cleanMonth)) {
      setError('فرمت ماه شمسی باید YYYY-MM باشد (مثلاً 1405-10).');
      return;
    }
    setSaving(true);
    try {
      await saveUnitBudget(profile, {
        jalaliMonth: cleanMonth,
        department,
        productionTargetKg: Number(productionTargetKg) || 0,
        salesTargetRial: Number(salesTargetRial) || 0,
        expenseCapRial: Number(expenseCapRial) || 0,
        maxWastePct: Number(maxWastePct) || 0,
        targetEfficiencyPct: Number(targetEfficiencyPct) || 0,
        collectionsTargetRial: Number(collectionsTargetRial) || 0,
        maxDowntimeMinutes: Number(maxDowntimeMinutes) || 0,
        notes: notes.trim(),
        isTestData: false,
      });
      setDrawerOpen(false);
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت بودجه.');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    exportToExcel(
      evaluatedRows.map((r) => ({
        ماه: r.budget.jalaliMonth,
        واحد: r.budget.department,
        'سقف هزینه مصوب (ریال)': r.budget.expenseCapRial,
        'هزینه واقعی (ریال)': r.actualExpense,
        'درصد تحقق بودجه هزینه': `${r.expenseUsagePct.toFixed(1)}%`,
        'هدف تولید (کیلو)': r.budget.productionTargetKg,
        'تولید واقعی (کیلو)': r.actualProdKg,
        'هدف فروش (ریال)': r.budget.salesTargetRial,
        'فروش واقعی (ریال)': r.actualSales,
        'سقف ضایعات مجاز': `${r.budget.maxWastePct}%`,
      })),
      'dara-unit-budgets',
      'بودجه واحدها'
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="بودجه‌ریزی واحدها و تحلیل انحراف عملکرد"
        meta={['مقایسه هدف مصوب با عملکرد واقعی', `${evaluatedRows.length.toLocaleString('fa-IR')} ردیف بودجه`]}
        actions={
          <>
            <ExportActions onExportExcel={handleExport} />
            <button
              type="button"
              onClick={() => {
                setError(null);
                setDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              تعریف بودجه ماهانه واحد
            </button>
          </>
        }
      />

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl px-4 py-3">{error}</div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatTile label="جمع سقف بودجه هزینه‌ای" value={formatRial(totals.totalCap)} />
        <StatTile label="جمع هزینه واقعی ثبت‌شده" value={formatRial(totals.totalSpent)} />
        <StatTile
          label="نرخ مصرف بودجه کل"
          value={formatPercentFa(totals.usagePct)}
          tone={totals.usagePct > 100 ? 'critical' : totals.usagePct > 85 ? 'warning' : 'positive'}
        />
        <StatTile
          label="واحدهای دارای انحراف منفی (عبور از سقف)"
          value={`${totals.overCount.toLocaleString('fa-IR')} واحد`}
          tone={totals.overCount > 0 ? 'critical' : 'positive'}
        />
      </div>

      {/* Month Filter */}
      {availableMonths.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => setMonthFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
              monthFilter === 'all' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            همه دوره‌ها
          </button>
          {availableMonths.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMonthFilter(m)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg tabular-nums cursor-pointer ${
                monthFilter === m ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              {toPersianDigits(m)}
            </button>
          ))}
        </div>
      )}

      {/* Variance Chart */}
      {evaluatedRows.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">
            مقایسه سقف بودجه هزینه‌ای با هزینه واقعی واحدها (میلیون ریال)
          </h2>
          <div className="h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={evaluatedRows.map((r) => ({
                  name: r.budget.department.replace('واحد ', ''),
                  'سقف بودجه': Math.round(r.budget.expenseCapRial / 1_000_000),
                  'هزینه واقعی': Math.round(r.actualExpense / 1_000_000),
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="سقف بودجه" fill="#0F172A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="هزینه واقعی" fill="#BE123C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Budget Evaluation Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {evaluatedRows.length === 0 ? (
          <EmptyState
            title="بودجه‌ای برای واحدها ثبت نشده است"
            description="برای کنترل هزینه‌ها، اهداف تولید، فروش و ضایعات هر واحد، بودجه ماهانه تعریف کنید تا سیستم به‌طور خودکار انحراف‌ها را هشدار دهد."
            actionLabel="تعریف اولین بودجه"
            onAction={() => setDrawerOpen(true)}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">ماه / واحد</th>
                  <th className="py-3 px-4 font-semibold">سقف بودجه هزینه</th>
                  <th className="py-3 px-4 font-semibold">هزینه واقعی</th>
                  <th className="py-3 px-4 font-semibold">درصد مصرف</th>
                  <th className="py-3 px-4 font-semibold">اهداف عملیاتی</th>
                  <th className="py-3 px-4 font-semibold">وضعیت کنترل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {evaluatedRows.map((row) => (
                  <tr key={row.budget.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{row.budget.department}</div>
                      <div className="text-xs text-slate-500 tabular-nums">{toPersianDigits(row.budget.jalaliMonth)}</div>
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-800">{formatRial(row.budget.expenseCapRial)}</td>
                    <td className="py-3 px-4 font-semibold tabular-nums text-slate-900">{formatRial(row.actualExpense)}</td>
                    <td className="py-3 px-4">
                      <div className="w-32">
                        <div className="flex justify-between text-xs tabular-nums mb-1">
                          <span className={row.isOverBudget ? 'text-rose-700 font-bold' : 'text-slate-700'}>
                            {formatPercentFa(row.expenseUsagePct)}
                          </span>
                        </div>
                        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              row.isOverBudget
                                ? 'bg-rose-700'
                                : row.expenseUsagePct > 80
                                  ? 'bg-amber-600'
                                  : 'bg-emerald-600'
                            }`}
                            style={{ width: `${Math.min(100, row.expenseUsagePct)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 space-y-0.5 tabular-nums">
                      {row.budget.productionTargetKg > 0 && (
                        <div>
                          تولید: {formatNumberFa(row.actualProdKg)} / {formatNumberFa(row.budget.productionTargetKg)} کیلو
                        </div>
                      )}
                      {row.budget.salesTargetRial > 0 && (
                        <div>
                          فروش: {formatRial(row.actualSales)} / {formatRial(row.budget.salesTargetRial)}
                        </div>
                      )}
                      {row.budget.maxWastePct > 0 && (
                        <div>
                          ضایعات واقعی: {formatPercentFa(row.actualWastePct)} (مجاز: {formatPercentFa(row.budget.maxWastePct)})
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        tone={row.isOverBudget ? 'danger' : row.expenseUsagePct > 85 ? 'warning' : 'success'}
                        label={row.isOverBudget ? 'انحراف و عبور از سقف' : row.expenseUsagePct > 85 ? 'نزدیک سقف بودجه' : 'در محدوده مجاز'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Drawer: Create Unit Budget */}
      <SlideDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="تعریف بودجه و اهداف عملکردی واحد">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ماه شمسی (YYYY-MM)</label>
              <input
                type="text"
                required
                value={jalaliMonth}
                onChange={(e) => setJalaliMonth(e.target.value)}
                placeholder="1405-10"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-code"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">واحد سازمانی</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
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
            <label className="block text-xs font-medium text-slate-700 mb-1">سقف هزینه مجاز ماهانه (ریال)</label>
            <input
              type="number"
              min={0}
              value={expenseCapRial}
              onChange={(e) => setExpenseCapRial(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">هدف تولید ماهانه (کیلوگرم)</label>
              <input
                type="number"
                min={0}
                value={productionTargetKg}
                onChange={(e) => setProductionTargetKg(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">هدف فروش ماهانه (ریال)</label>
              <input
                type="number"
                min={0}
                value={salesTargetRial}
                onChange={(e) => setSalesTargetRial(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">حداکثر ضایعات (٪)</label>
              <input
                type="number"
                step="0.1"
                min={0}
                value={maxWastePct}
                onChange={(e) => setMaxWastePct(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">راندمان هدف (٪)</label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={targetEfficiencyPct}
                onChange={(e) => setTargetEfficiencyPct(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">سقف توقف (دقیقه)</label>
              <input
                type="number"
                min={0}
                value={maxDowntimeMinutes}
                onChange={(e) => setMaxDowntimeMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">هدف وصول مطالبات (ریال)</label>
            <input
              type="number"
              min={0}
              value={collectionsTargetRial}
              onChange={(e) => setCollectionsTargetRial(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">توضیحات مصوبه بودجه</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 text-sm font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'در حال ثبت...' : 'ذخیره بودجه واحد'}
          </button>
        </form>
      </SlideDrawer>
    </div>
  );
};
