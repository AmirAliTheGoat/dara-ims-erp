import React, { useMemo, useState } from 'react';
import { History, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { saveProductAndBom } from '../services/erpService';
import { PRODUCT_GROUPS_FA, type BomIngredient, type Product } from '../types/erp';
import { exportToExcel, formatJalaliDisplay, formatNumberFa, formatPercentFa, formatRial } from '../utils/jalali';
import { EmptyState, ExportActions, PageHeader, SlideDrawer } from '../components/ui/Primitives';

export const ProductsBomModule: React.FC = () => {
  const { profile, canViewFinancials } = useAuth();
  const { products, bomVersions, rawMaterials, productCostings, productionBatches } = useErpData();

  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form State
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [group, setGroup] = useState(PRODUCT_GROUPS_FA[0]);
  const [packWeightGrams, setPackWeightGrams] = useState(500);
  const [packagingType, setPackagingType] = useState('وکیوم پلی‌آمید ۵۰۰ گرمی');
  const [standardYieldKg, setStandardYieldKg] = useState(500);
  const [standardWastePct, setStandardWastePct] = useState(2.5);
  const [sellingPriceRial, setSellingPriceRial] = useState(5500000);
  const [bomNotes, setBomNotes] = useState('');
  const [bomItems, setBomItems] = useState<BomIngredient[]>([]);

  const canEdit = profile && ['ceo', 'finance_manager', 'production_lead'].includes(profile.role);
  const lockCatalogMeta = Boolean(editing && profile?.role !== 'ceo');
  const lockBomFields = Boolean(editing && profile?.role === 'finance_manager');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => (groupFilter === 'all' ? true : p.group === groupFilter))
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q));
  }, [products, search, groupFilter]);

  const openNew = () => {
    setEditing(null);
    const nextNum = String(products.length + 1).padStart(3, '0');
    setCode(`PRD-${nextNum}`);
    setName('');
    setGroup(PRODUCT_GROUPS_FA[0]);
    setPackWeightGrams(500);
    setPackagingType('وکیوم پلی‌آمید');
    setStandardYieldKg(500);
    setStandardWastePct(2.5);
    setSellingPriceRial(0);
    setBomNotes('');
    setBomItems([]);
    setError(null);
    setDrawerOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setCode(p.code);
    setName(p.name);
    setGroup(p.group);
    setPackWeightGrams(p.packWeightGrams);
    setPackagingType(p.packagingType);
    setStandardYieldKg(p.standardYieldKg);
    setStandardWastePct(p.standardWastePct);
    setSellingPriceRial(p.sellingPriceRial);
    setBomNotes('');
    setBomItems([...(p.bomItems || [])]);
    setError(null);
    setDrawerOpen(true);
  };

  const addBomRow = () => {
    const first = rawMaterials[0];
    if (!first) return;
    setBomItems((prev) => [
      ...prev,
      {
        rawMaterialId: first.id,
        rawMaterialCode: first.code,
        rawMaterialName: first.name,
        category: first.category,
        percentage: 10,
        kgPer100Kg: 10,
      },
    ]);
  };

  const updateBomRow = (index: number, materialId: string, pct: number) => {
    const mat = rawMaterials.find((m) => m.id === materialId);
    setBomItems((prev) =>
      prev.map((row, idx) =>
        idx === index
          ? {
              rawMaterialId: mat?.id || row.rawMaterialId,
              rawMaterialCode: mat?.code || row.rawMaterialCode,
              rawMaterialName: mat?.name || row.rawMaterialName,
              category: mat?.category || row.category,
              percentage: pct,
              kgPer100Kg: pct,
            }
          : row
      )
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);
    if (!name.trim() || !code.trim()) {
      setError('کد و نام محصول الزامی است.');
      return;
    }
    setSaving(true);
    try {
      await saveProductAndBom(
        profile,
        {
          code,
          name,
          group,
          packWeightGrams,
          packagingType,
          standardYieldKg,
          standardWastePct,
          sellingPriceRial,
          bomItems,
          bomNotes,
        },
        editing || undefined,
        rawMaterials,
        productCostings.find((c) => c.productId === editing?.id),
        productionBatches
      );
      setDrawerOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ذخیره محصول و فرمولاسیون');
    } finally {
      setSaving(false);
    }
  };

  const productBomHistory = useMemo(
    () =>
      historyProduct
        ? bomVersions
            .filter((b) => b.productId === historyProduct.id)
            .sort((a, b) => b.versionNumber - a.versionNumber)
        : [],
    [bomVersions, historyProduct]
  );

  return (
    <div>
      <PageHeader
        title="بانک اطلاعات محصولات و فرمولاسیون (BOM)"
        meta={[
          `ظرفیت تا ۱۲۰ محصول استاندارد`,
          `ثبت‌شده: ${formatNumberFa(products.length)} محصول`,
          'نسخه‌بندی خودکار فرمولاسیون فعال است',
        ]}
        actions={
          <>
            <ExportActions
              onExportExcel={() =>
                exportToExcel(
                  filtered.map((p) => ({
                    کد: p.code,
                    نام_محصول: p.name,
                    گروه: p.group,
                    وزن_بسته_گرم: p.packWeightGrams,
                    نوع_بسته‌بندی: p.packagingType,
                    تولید_استاندارد_کیلو: p.standardYieldKg,
                    ضایعات_استاندارد_درصد: p.standardWastePct,
                    نسخه_فرمولاسیون: p.activeBomVersion,
                    ...(canViewFinancials ? { قیمت_فروش_ریال: p.sellingPriceRial } : {}),
                  })),
                  'Dara_Products_BOM',
                  'محصولات'
                )
              }
            />
            {canEdit && (
              <button
                type="button"
                onClick={openNew}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                تعریف محصول جدید
              </button>
            )}
          </>
        }
      />

      {/* Search & Group Filter */}
      <div className="mb-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="جست‌وجو بر اساس کد یا نام محصول..."
          className="sm:w-72 px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-rose-700"
        />
        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setGroupFilter('all')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              groupFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            همه گروه‌ها
          </button>
          {PRODUCT_GROUPS_FA.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGroupFilter(g)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                groupFilter === g ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="محصولی یافت نشد"
          description="محصولات کارخانه فرآورده‌های گوشتی دارا را همراه با درصد مصرف مواد اولیه و فرمولاسیون نسخه‌بندی‌شده تعریف کنید."
          actionLabel={canEdit ? 'تعریف اولین محصول' : undefined}
          onAction={canEdit ? openNew : undefined}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">کد</th>
                <th className="py-3 px-4">نام محصول و گروه</th>
                <th className="py-3 px-4">بسته‌بندی</th>
                <th className="py-3 px-4">تولید استاندارد</th>
                <th className="py-3 px-4">ضایعات مجاز</th>
                <th className="py-3 px-4">فرمولاسیون فعال</th>
                {canViewFinancials && <th className="py-3 px-4">قیمت فروش (ک‌گ)</th>}
                <th className="py-3 px-4 text-left no-print">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-code font-medium text-slate-700 whitespace-nowrap">{p.code}</td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{p.group}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    <div>{p.packagingType}</div>
                    <div className="text-[11px] text-slate-400 tabular-nums">{formatNumberFa(p.packWeightGrams)} گرم</div>
                  </td>
                  <td className="py-3 px-4 tabular-nums text-slate-700">{formatNumberFa(p.standardYieldKg)} ک‌گ</td>
                  <td className="py-3 px-4 tabular-nums text-slate-700">{formatPercentFa(p.standardWastePct)}</td>
                  <td className="py-3 px-4 text-slate-600">
                    <div>نسخه {formatNumberFa(p.activeBomVersion)}</div>
                    <div className="text-[11px] text-slate-400">{formatNumberFa(p.bomItems?.length || 0)} قلم ماده اولیه</div>
                  </td>
                  {canViewFinancials && (
                    <td className="py-3 px-4 tabular-nums font-medium text-slate-900">{formatRial(p.sellingPriceRial)}</td>
                  )}
                  <td className="py-3 px-4 text-left whitespace-nowrap no-print">
                    <div className="inline-flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setHistoryProduct(p)}
                        className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                        تاریخچه BOM
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="font-medium text-rose-700 hover:text-rose-800 cursor-pointer"
                        >
                          ویرایش / نسخه جدید
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Product & BOM Editor Drawer */}
      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing ? `ویرایش ${editing.name}` : 'تعریف محصول و فرمولاسیون جدید'}
        subtitle={editing ? `ثبت تغییرات باعث ایجاد نسخه فرمولاسیون ${editing.activeBomVersion + 1} می‌شود.` : 'کد اختصاصی، بسته‌بندی و درصد مصرف مواد اولیه'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">{error}</div>}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">کد محصول</label>
              <input
                type="text"
                required
                disabled={Boolean(editing)}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="PRD-001"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">گروه محصول</label>
              <select
                disabled={lockCatalogMeta}
                value={group}
                onChange={(e) => setGroup(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white disabled:bg-slate-100"
              >
                {PRODUCT_GROUPS_FA.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">نام محصول</label>
            <input
              type="text"
              required
              disabled={lockCatalogMeta}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: سوسیس فرانکفورتر گوشت ۷۰٪ دارا"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg disabled:bg-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">وزن هر بسته (گرم)</label>
              <input
                type="number"
                min={50}
                required
                disabled={lockCatalogMeta}
                value={packWeightGrams}
                onChange={(e) => setPackWeightGrams(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نوع بسته‌بندی</label>
              <input
                type="text"
                required
                disabled={lockCatalogMeta}
                value={packagingType}
                onChange={(e) => setPackagingType(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">تولید استاندارد (ک‌گ)</label>
              <input
                type="number"
                min={1}
                required
                value={standardYieldKg}
                onChange={(e) => setStandardYieldKg(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ضایعات استاندارد (٪)</label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={50}
                required
                value={standardWastePct}
                onChange={(e) => setStandardWastePct(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            {canViewFinancials && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">قیمت فروش هر ک‌گ (ریال)</label>
                <input
                  type="number"
                  min={0}
                  value={sellingPriceRial}
                  onChange={(e) => setSellingPriceRial(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
                />
              </div>
            )}
          </div>

          {/* BOM Ingredient Rows */}
          <div className="pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-900">فرمولاسیون و مواد اولیه مصرفی (در ۱۰۰ کیلوگرم)</span>
              {!lockBomFields && (
                <button
                  type="button"
                  onClick={addBomRow}
                  disabled={rawMaterials.length === 0}
                  className="text-xs font-medium text-rose-700 hover:text-rose-800 disabled:opacity-40 cursor-pointer"
                >
                  + افزودن ماده اولیه
                </button>
              )}
            </div>
            {rawMaterials.length === 0 ? (
              <p className="text-xs text-slate-400">ابتدا در ماژول انبار مواد اولیه، اقلام مصرفی را تعریف کنید.</p>
            ) : bomItems.length === 0 ? (
              <p className="text-xs text-slate-400">هنوز ماده اولیه‌ای به این فرمولاسیون اضافه نشده است.</p>
            ) : (
              <div className="space-y-2">
                {bomItems.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={row.rawMaterialId}
                      onChange={(e) => updateBomRow(idx, e.target.value, row.percentage)}
                      className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      {rawMaterials.map((rm) => (
                        <option key={rm.id} value={rm.id}>
                          {rm.code} — {rm.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={100}
                      value={row.percentage}
                      onChange={(e) => updateBomRow(idx, row.rawMaterialId, Number(e.target.value))}
                      className="w-20 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg tabular-nums"
                      placeholder="درصد"
                    />
                    <span className="text-xs text-slate-500">٪</span>
                    <button
                      type="button"
                      onClick={() => setBomItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 text-slate-400 hover:text-rose-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">توضیحات این نسخه فرمولاسیون</label>
            <input
              type="text"
              value={bomNotes}
              onChange={(e) => setBomNotes(e.target.value)}
              placeholder="دلیل تغییر درصدها یا اصلاح فرمول..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'در حال ذخیره...' : 'ثبت محصول و نسخه فرمولاسیون'}
            </button>
          </div>
        </form>
      </SlideDrawer>

      {/* BOM Version History Drawer */}
      <SlideDrawer
        open={Boolean(historyProduct)}
        onClose={() => setHistoryProduct(null)}
        title={`تاریخچه نسخه‌های فرمولاسیون — ${historyProduct?.name || ''}`}
        subtitle={`کد محصول: ${historyProduct?.code || ''}`}
      >
        {productBomHistory.length === 0 ? (
          <p className="text-xs text-slate-500">تاریخچه‌ای ثبت نشده است.</p>
        ) : (
          <div className="space-y-4">
            {productBomHistory.map((ver) => (
              <div key={ver.id} className="p-4 border border-slate-200 rounded-xl bg-slate-50/50">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                  <span>نسخه {formatNumberFa(ver.versionNumber)}</span>
                  <span className="tabular-nums text-slate-500">{formatJalaliDisplay(ver.effectiveJalaliDate)}</span>
                </div>
                {ver.notes && <p className="mt-1 text-xs text-slate-600">{ver.notes}</p>}
                <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-2.5 text-xs">
                  {ver.items.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between text-slate-700">
                      <span>{item.rawMaterialName}</span>
                      <span className="tabular-nums font-medium">{formatPercentFa(item.percentage)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2.5 text-[11px] text-slate-400">ثبت‌کننده: {ver.createdByName}</div>
              </div>
            ))}
          </div>
        )}
      </SlideDrawer>
    </div>
  );
};
