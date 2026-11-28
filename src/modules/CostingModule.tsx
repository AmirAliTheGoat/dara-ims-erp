import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { SlidersHorizontal } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { computeProductCostingValues, updateCostingParameters } from '../services/erpService';
import type { Product } from '../types/erp';
import { exportToExcel, formatPercentFa, formatRial } from '../utils/jalali';
import { EmptyState, ExportActions, PageHeader, SlideDrawer, StatTile } from '../components/ui/Primitives';

export const CostingModule: React.FC = () => {
  const { profile } = useAuth();
  const { products, rawMaterials, productCostings, productionBatches } = useErpData();

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [packagingCostPerPack, setPackagingCostPerPack] = useState(120000);
  const [directLaborCostPerKg, setDirectLaborCostPerKg] = useState(180000);
  const [energyCostPerKg, setEnergyCostPerKg] = useState(95000);
  const [overheadCostPerKg, setOverheadCostPerKg] = useState(140000);
  const [transportCostPerKg, setTransportCostPerKg] = useState(75000);
  const [sellingPriceRial, setSellingPriceRial] = useState(0);
  const [saving, setSaving] = useState(false);

  // Merge live Weighted-Average calculation with saved confidential rates
  const rows = useMemo(() => {
    return products.map((product) => {
      const saved = productCostings.find((c) => c.productId === product.id);
      const prodBatches = productionBatches.filter((b) => b.productId === product.id);
      const calc = computeProductCostingValues(product, rawMaterials, saved, prodBatches);
      return { product, calc, saved };
    });
  }, [products, rawMaterials, productCostings, productionBatches]);

  const avgMargin = useMemo(() => {
    if (rows.length === 0) return 0;
    return rows.reduce((s, r) => s + r.calc.profitMarginPct, 0) / rows.length;
  }, [rows]);

  const bestMarginRow = useMemo(
    () => [...rows].sort((a, b) => b.calc.profitMarginPct - a.calc.profitMarginPct)[0],
    [rows]
  );

  const avgVarianceRial = useMemo(() => {
    if (rows.length === 0) return 0;
    return rows.reduce((s, r) => s + (r.calc.actualCostPerKg - r.calc.standardCostPerKg), 0) / rows.length;
  }, [rows]);

  const chartData = useMemo(
    () =>
      rows.slice(0, 8).map((r) => ({
        name: r.product.code,
        استاندارد: Math.round(r.calc.standardCostPerKg / 1000),
        واقعی: Math.round(r.calc.actualCostPerKg / 1000),
        فروش: Math.round(r.calc.sellingPriceRial / 1000),
      })),
    [rows]
  );

  const openEditor = (product: Product) => {
    const row = rows.find((r) => r.product.id === product.id);
    setSelectedProduct(product);
    setPackagingCostPerPack(row?.calc.packagingCostPerPack ?? 120000);
    setDirectLaborCostPerKg(row?.calc.directLaborCostPerKg ?? 180000);
    setEnergyCostPerKg(row?.calc.energyCostPerKg ?? 95000);
    setOverheadCostPerKg(row?.calc.overheadCostPerKg ?? 140000);
    setTransportCostPerKg(row?.calc.transportCostPerKg ?? 75000);
    setSellingPriceRial(product.sellingPriceRial);
  };

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !selectedProduct) return;
    setSaving(true);
    try {
      await updateCostingParameters(profile, selectedProduct, rawMaterials, productionBatches, {
        packagingCostPerPack,
        directLaborCostPerKg,
        energyCostPerKg,
        overheadCostPerKg,
        transportCostPerKg,
        sellingPriceRial,
      });
      setSelectedProduct(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="محاسبه قیمت تمام‌شده و سودآوری محصولات"
        meta={[
          'محرمانه: دسترسی انحصاری مدیرعامل و مدیر مالی',
          'روش ارزش‌گذاری: میانگین موزون (Weighted Average)',
          'تفکیک بهای تمام‌شده استاندارد و واقعی',
        ]}
        actions={
          <ExportActions
            onExportExcel={() =>
              exportToExcel(
                rows.map((r) => ({
                  کد_محصول: r.product.code,
                  نام_محصول: r.product.name,
                  مواد_اولیه_کیلو: r.calc.rawMaterialCostPerKg,
                  افزودنی_کیلو: r.calc.additivesCostPerKg,
                  بسته‌بندی_بسته: r.calc.packagingCostPerPack,
                  دستمزد_مستقیم_کیلو: r.calc.directLaborCostPerKg,
                  انرژی_کیلو: r.calc.energyCostPerKg,
                  سربار_کیلو: r.calc.overheadCostPerKg,
                  ضایعات_کیلو: r.calc.wasteCostPerKg,
                  حمل_کیلو: r.calc.transportCostPerKg,
                  بهای_استاندارد_کیلو: r.calc.standardCostPerKg,
                  بهای_استاندارد_بسته: r.calc.standardCostPerPack,
                  بهای_واقعی_کیلو: r.calc.actualCostPerKg,
                  قیمت_فروش_کیلو: r.calc.sellingPriceRial,
                  قیمت_پیشنهادی: r.calc.suggestedSellingPriceRial,
                  سود_ناخالص_کیلو: r.calc.grossProfitPerKg,
                  حاشیه_سود_درصد: r.calc.profitMarginPct,
                })),
                'Dara_Product_Costing',
                'قیمت تمام‌شده'
              )
            }
          />
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          title="محصولی برای محاسبه بهای تمام‌شده وجود ندارد"
          description="پس از ثبت مواد اولیه و فرمولاسیون محصولات، موتور حسابداری صنعتی به‌صورت خودکار قیمت تمام‌شده استاندارد، واقعی و حاشیه سود را استخراج می‌کند."
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatTile
              label="میانگین حاشیه سود محصولات"
              value={formatPercentFa(avgMargin)}
              tone={avgMargin >= 18 ? 'positive' : 'warning'}
              subtext="محاسبه‌شده بر مبنای بهای واقعی"
            />
            <StatTile
              label="پُرسودترین محصول"
              value={bestMarginRow ? formatPercentFa(bestMarginRow.calc.profitMarginPct) : '—'}
              subtext={bestMarginRow ? `${bestMarginRow.product.code} — ${bestMarginRow.product.name}` : '—'}
              tone="positive"
            />
            <StatTile
              label="میانگین انحراف بهای واقعی از استاندارد"
              value={formatRial(avgVarianceRial)}
              subtext="مثبت به معنای هزینه واقعی بالاتر از استاندارد"
              tone={avgVarianceRial > 0 ? 'warning' : 'positive'}
            />
          </div>

          {/* Comparison Chart */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-1">مقایسه بهای تمام‌شده استاندارد، واقعی و قیمت فروش (هزار ریال/کیلوگرم)</h3>
            <p className="text-xs text-slate-500 mb-4">تغییر قیمت خرید مواد اولیه به‌صورت زنده روی این محاسبات اثر می‌گذارد.</p>
            <div className="h-64 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip formatter={(val: unknown) => `${Number(val).toLocaleString('fa-IR')} هزار ریال`} />
                  <Bar dataKey="استاندارد" fill="#475569" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="واقعی" fill="#BE123C" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="فروش" fill="#15803D" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Detailed Costing Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">محصول</th>
                  <th className="py-3 px-4">مواد و افزودنی</th>
                  <th className="py-3 px-4">بهای استاندارد (ک‌گ)</th>
                  <th className="py-3 px-4">بهای هر بسته</th>
                  <th className="py-3 px-4">بهای واقعی (ک‌گ)</th>
                  <th className="py-3 px-4">قیمت فروش / پیشنهادی</th>
                  <th className="py-3 px-4">سود و حاشیه</th>
                  <th className="py-3 px-4 text-left no-print">تنظیم نرخ‌ها</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {rows.map(({ product, calc }) => (
                  <tr key={product.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{product.name}</div>
                      <div className="text-[11px] text-slate-400 font-code">{product.code}</div>
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-700">
                      <div>{formatRial(calc.rawMaterialCostPerKg + calc.additivesCostPerKg)}</div>
                      <div className="text-[11px] text-slate-400">دستمزد+سربار: {formatRial(calc.directLaborCostPerKg + calc.overheadCostPerKg + calc.energyCostPerKg, false)}</div>
                    </td>
                    <td className="py-3 px-4 tabular-nums font-medium text-slate-900">{formatRial(calc.standardCostPerKg)}</td>
                    <td className="py-3 px-4 tabular-nums text-slate-700">{formatRial(calc.standardCostPerPack)}</td>
                    <td className="py-3 px-4 tabular-nums font-medium text-rose-800">{formatRial(calc.actualCostPerKg)}</td>
                    <td className="py-3 px-4 tabular-nums">
                      <div className="font-semibold text-slate-900">{formatRial(calc.sellingPriceRial)}</div>
                      <div className="text-[11px] text-slate-400">پیشنهادی: {formatRial(calc.suggestedSellingPriceRial, false)}</div>
                    </td>
                    <td className="py-3 px-4 tabular-nums">
                      <div className={`font-semibold ${calc.grossProfitPerKg >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {formatRial(calc.grossProfitPerKg)}
                      </div>
                      <div className="text-[11px] text-slate-500">حاشیه: {formatPercentFa(calc.profitMarginPct)}</div>
                    </td>
                    <td className="py-3 px-4 text-left no-print">
                      <button
                        type="button"
                        onClick={() => openEditor(product)}
                        className="inline-flex items-center gap-1 text-rose-700 hover:text-rose-800 font-medium cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        تخصیص هزینه
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Cost Allocation Drawer */}
      <SlideDrawer
        open={Boolean(selectedProduct)}
        onClose={() => setSelectedProduct(null)}
        title={`تخصیص هزینه‌های سربار و نرخ فروش — ${selectedProduct?.name || ''}`}
        subtitle="ارقام به ریال (محاسبه مواد اولیه به‌صورت خودکار از میانگین موزون انبار انجام می‌شود)"
      >
        <form onSubmit={handleSaveRates} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">هزینه بسته‌بندی هر بسته (ریال)</label>
              <input
                type="number"
                min={0}
                value={packagingCostPerPack}
                onChange={(e) => setPackagingCostPerPack(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">دستمزد مستقیم هر ک‌گ (ریال)</label>
              <input
                type="number"
                min={0}
                value={directLaborCostPerKg}
                onChange={(e) => setDirectLaborCostPerKg(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">هزینه انرژی هر ک‌گ (ریال)</label>
              <input
                type="number"
                min={0}
                value={energyCostPerKg}
                onChange={(e) => setEnergyCostPerKg(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">سربار تولید هر ک‌گ (ریال)</label>
              <input
                type="number"
                min={0}
                value={overheadCostPerKg}
                onChange={(e) => setOverheadCostPerKg(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">هزینه حمل قابل تخصیص (ریال)</label>
              <input
                type="number"
                min={0}
                value={transportCostPerKg}
                onChange={(e) => setTransportCostPerKg(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">قیمت فروش مصوب هر ک‌گ (ریال)</label>
              <input
                type="number"
                min={0}
                value={sellingPriceRial}
                onChange={(e) => setSellingPriceRial(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums font-semibold"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <button type="button" onClick={() => setSelectedProduct(null)} className="px-4 py-2 text-xs text-slate-600 rounded-lg hover:bg-slate-100">
              انصراف
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer"
            >
              {saving ? 'در حال محاسبه...' : 'ذخیره و بروزرسانی بهای تمام‌شده'}
            </button>
          </div>
        </form>
      </SlideDrawer>
    </div>
  );
};
