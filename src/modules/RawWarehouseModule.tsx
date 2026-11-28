import React, { useMemo, useState } from 'react';
import { ArrowDownToLine, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { createRawMaterial, receiveRawMaterialLot } from '../services/erpService';
import {
  RAW_CATEGORY_LABELS,
  UNIT_LABELS,
  type RawMaterial,
  type RawMaterialCategory,
} from '../types/erp';
import {
  daysUntilJalali,
  exportToExcel,
  formatJalaliDisplay,
  formatNumberFa,
  formatRial,
  getTodayJalali,
  isValidJalaliDate,
} from '../utils/jalali';
import { EmptyState, ExportActions, PageHeader, SlideDrawer, StatTile, StatusLabel } from '../components/ui/Primitives';

export const RawWarehouseModule: React.FC = () => {
  const { profile, canViewFinancials } = useAuth();
  const { rawMaterials, rawMaterialLots, inventoryMovements, suppliers, products, productCostings, productionBatches } = useErpData();

  const [tab, setTab] = useState<'items' | 'lots' | 'movements'>('items');
  const [catFilter, setCatFilter] = useState<'all' | RawMaterialCategory>('all');
  const [newDrawer, setNewDrawer] = useState(false);
  const [receiptMat, setReceiptMat] = useState<RawMaterial | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New Material form
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<RawMaterialCategory>('meat');
  const [unit, setUnit] = useState<'kg' | 'pack' | 'unit' | 'liter'>('kg');
  const [minQty, setMinQty] = useState(200);
  const [maxQty, setMaxQty] = useState(2000);
  const [reorderPoint, setReorderPoint] = useState(400);
  const [initialCost, setInitialCost] = useState(0);
  const [supplierId, setSupplierId] = useState('');

  // Receipt form
  const [batchNumber, setBatchNumber] = useState('');
  const [qty, setQty] = useState(100);
  const [unitCostRial, setUnitCostRial] = useState(0);
  const [entryJalaliDate, setEntryJalaliDate] = useState(getTodayJalali());
  const [expiryJalaliDate, setExpiryJalaliDate] = useState('1405/11/15');
  const [notes, setNotes] = useState('');

  const canManage = profile && ['ceo', 'raw_warehouse', 'procurement_lead', 'finance_manager'].includes(profile.role);
  const canReceiveLot = profile && ['ceo', 'raw_warehouse', 'procurement_lead'].includes(profile.role);
  const canSeeRawCosts = Boolean(canViewFinancials || profile?.role === 'raw_warehouse' || profile?.role === 'procurement_lead');

  const filteredItems = useMemo(
    () => rawMaterials.filter((m) => (catFilter === 'all' ? true : m.category === catFilter)),
    [rawMaterials, catFilter]
  );

  const totalValue = useMemo(() => rawMaterials.reduce((s, m) => s + m.totalValueRial, 0), [rawMaterials]);
  const lowStockCount = useMemo(() => rawMaterials.filter((m) => m.currentQty <= m.reorderPoint).length, [rawMaterials]);
  const nearExpiryLots = useMemo(
    () => rawMaterialLots.filter((l) => l.remainingQty > 0 && daysUntilJalali(l.expiryJalaliDate) <= 20),
    [rawMaterialLots]
  );
  const rawMovements = useMemo(
    () => inventoryMovements.filter((m) => m.warehouseType === 'raw').sort((a, b) => b.jalaliDate.localeCompare(a.jalaliDate)),
    [inventoryMovements]
  );

  const openNewMaterial = () => {
    setCode(`RM-MT-${String(rawMaterials.length + 1).padStart(3, '0')}`);
    setName('');
    setCategory('meat');
    setUnit('kg');
    setMinQty(200);
    setMaxQty(2000);
    setReorderPoint(400);
    setInitialCost(0);
    setSupplierId(suppliers[0]?.id || '');
    setError(null);
    setNewDrawer(true);
  };

  const openReceipt = (m: RawMaterial) => {
    setReceiptMat(m);
    setBatchNumber(`LOT-${m.code}-${getTodayJalali().replace(/\//g, '')}`);
    setQty(100);
    setUnitCostRial(m.weightedAvgCostRial);
    setEntryJalaliDate(getTodayJalali());
    setExpiryJalaliDate('1405/11/15');
    setNotes('');
    setError(null);
  };

  const handleCreateMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setError(null);
    try {
      const sup = suppliers.find((s) => s.id === supplierId);
      await createRawMaterial(profile, {
        code,
        name,
        category,
        unit,
        currentQty: 0,
        minQty,
        maxQty,
        reorderPoint,
        weightedAvgCostRial: initialCost,
        supplierId: sup?.id || '',
        supplierName: sup?.name || '',
        isTestData: false,
      });
      setNewDrawer(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت ماده اولیه');
    } finally {
      setSaving(false);
    }
  };

  const handleReceiveLot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !receiptMat) return;
    setError(null);
    if (!isValidJalaliDate(entryJalaliDate) || !isValidJalaliDate(expiryJalaliDate)) {
      setError('فرمت تاریخ ورود و انقضا باید YYYY/MM/DD باشد.');
      return;
    }
    setSaving(true);
    try {
      await receiveRawMaterialLot(
        profile,
        receiptMat,
        {
          batchNumber,
          qty,
          unitCostRial,
          entryJalaliDate,
          expiryJalaliDate,
          notes,
        },
        products,
        rawMaterials,
        productCostings,
        productionBatches
      );
      setReceiptMat(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت ورود کالا');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="انبار مواد اولیه، افزودنی و بسته‌بندی"
        meta={[
          'ارزش‌گذاری: میانگین موزون (Weighted Average)',
          'کنترل نقطه سفارش، شماره بچ و تاریخ انقضا (FEFO)',
        ]}
        actions={
          <>
            <ExportActions
              onExportExcel={() =>
                exportToExcel(
                  filteredItems.map((m) => ({
                    کد: m.code,
                    نام: m.name,
                    دسته: RAW_CATEGORY_LABELS[m.category],
                    واحد: UNIT_LABELS[m.unit],
                    موجودی_فعلی: m.currentQty,
                    نقطه_سفارش: m.reorderPoint,
                    ...(canSeeRawCosts
                      ? {
                          میانگین_موزون_ریال: m.weightedAvgCostRial,
                          ارزش_موجودی_ریال: m.totalValueRial,
                        }
                      : {}),
                  })),
                  'Dara_Raw_Warehouse',
                  'انبار مواد اولیه'
                )
              }
            />
            {canManage && (
              <button
                type="button"
                onClick={openNewMaterial}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                تعریف قلم ماده اولیه
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatTile label="تعداد اقلام مواد اولیه" value={`${formatNumberFa(rawMaterials.length)} قلم`} />
        <StatTile
          label="ارزش ریالی موجودی مواد"
          value={canViewFinancials || profile?.role === 'raw_warehouse' || profile?.role === 'procurement_lead' ? formatRial(totalValue) : 'محرمانه'}
        />
        <StatTile
          label="اقلام در نقطه سفارش یا کمتر"
          value={`${formatNumberFa(lowStockCount)} قلم`}
          tone={lowStockCount > 0 ? 'critical' : 'positive'}
        />
        <StatTile
          label="بچ‌های نزدیک به انقضا (≤۲۰ روز)"
          value={`${formatNumberFa(nearExpiryLots.length)} بچ`}
          tone={nearExpiryLots.length > 0 ? 'warning' : 'positive'}
        />
      </div>

      {/* Tabs & Category Filters */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
          {[
            { key: 'items', label: 'موجودی لحظه‌ای اقلام' },
            { key: 'lots', label: 'بچ‌ها و تاریخ انقضا' },
            { key: 'movements', label: 'کاردکس ورود و خروج' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as typeof tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                tab === t.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'items' && (
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as typeof catFilter)}
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="all">همه دسته‌بندی‌ها</option>
            {Object.entries(RAW_CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        )}
      </div>

      {tab === 'items' && (
        filteredItems.length === 0 ? (
          <EmptyState
            title="ماده اولیه‌ای تعریف نشده است"
            description="گوشت، ادویه، افزودنی، روغن، لفاف، کارتن و لیبل را همراه با نقطه سفارش تعریف کنید."
            actionLabel={canManage ? 'تعریف اولین ماده اولیه' : undefined}
            onAction={canManage ? openNewMaterial : undefined}
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">کد و نام قلم</th>
                  <th className="py-3 px-4">دسته‌بندی</th>
                  <th className="py-3 px-4">موجودی لحظه‌ای</th>
                  <th className="py-3 px-4">حداقل / نقطه سفارش</th>
                  {canSeeRawCosts && <th className="py-3 px-4">میانگین موزون (واحد)</th>}
                  {canSeeRawCosts && <th className="py-3 px-4">ارزش کل</th>}
                  <th className="py-3 px-4">وضعیت</th>
                  {canReceiveLot && <th className="py-3 px-4 text-left no-print">ورود کالا</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredItems.map((m) => {
                  const isCritical = m.currentQty <= m.minQty;
                  const isReorder = m.currentQty <= m.reorderPoint;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{m.name}</div>
                        <div className="text-[11px] text-slate-400 font-code">{m.code}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{RAW_CATEGORY_LABELS[m.category]}</td>
                      <td className="py-3 px-4 tabular-nums font-semibold text-slate-900">
                        {formatNumberFa(m.currentQty)} {UNIT_LABELS[m.unit]}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-slate-500">
                        {formatNumberFa(m.minQty)} / {formatNumberFa(m.reorderPoint)}
                      </td>
                      {canSeeRawCosts && (
                        <td className="py-3 px-4 tabular-nums text-slate-700">{formatRial(m.weightedAvgCostRial)}</td>
                      )}
                      {canSeeRawCosts && (
                        <td className="py-3 px-4 tabular-nums font-medium text-slate-900">{formatRial(m.totalValueRial)}</td>
                      )}
                      <td className="py-3 px-4">
                        <StatusLabel
                          tone={isCritical ? 'danger' : isReorder ? 'warning' : 'success'}
                          label={isCritical ? 'بحرانی' : isReorder ? 'نیاز به سفارش' : 'مناسب'}
                        />
                      </td>
                      {canReceiveLot && (
                        <td className="py-3 px-4 text-left no-print">
                          <button
                            type="button"
                            onClick={() => openReceipt(m)}
                            className="inline-flex items-center gap-1 text-rose-700 hover:text-rose-800 font-medium cursor-pointer whitespace-nowrap"
                          >
                            <ArrowDownToLine className="w-3.5 h-3.5" />
                            ثبت ورود بچ
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      {tab === 'lots' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">شماره بچ</th>
                <th className="py-3 px-4">ماده اولیه</th>
                <th className="py-3 px-4">تأمین‌کننده</th>
                <th className="py-3 px-4">تاریخ ورود / انقضا</th>
                <th className="py-3 px-4">مانده / اولیه</th>
                <th className="py-3 px-4">قیمت خرید</th>
                <th className="py-3 px-4">وضعیت QC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {rawMaterialLots.map((l) => {
                const daysLeft = daysUntilJalali(l.expiryJalaliDate);
                return (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-code font-medium text-slate-900">{l.batchNumber}</td>
                    <td className="py-3 px-4 font-medium text-slate-800">{l.rawMaterialName}</td>
                    <td className="py-3 px-4 text-slate-600">{l.supplierName || '—'}</td>
                    <td className="py-3 px-4 tabular-nums">
                      <div className="text-slate-700">ورود: {formatJalaliDisplay(l.entryJalaliDate)}</div>
                      <div className={`text-[11px] ${daysLeft <= 20 ? 'text-rose-700 font-semibold' : 'text-slate-400'}`}>
                        انقضا: {formatJalaliDisplay(l.expiryJalaliDate)}
                      </div>
                    </td>
                    <td className="py-3 px-4 tabular-nums font-medium text-slate-900">
                      {formatNumberFa(l.remainingQty)} / {formatNumberFa(l.initialQty)}
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-700">{formatRial(l.unitCostRial)}</td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        tone={l.qcStatus === 'approved' ? 'success' : l.qcStatus === 'rejected' ? 'danger' : 'warning'}
                        label={l.qcStatus === 'approved' ? 'تأییدشده' : l.qcStatus === 'rejected' ? 'ردشده' : 'در انتظار آزمون'}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'movements' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">تاریخ</th>
                <th className="py-3 px-4">قلم</th>
                <th className="py-3 px-4">بچ / مرجع</th>
                <th className="py-3 px-4">نوع گردش</th>
                <th className="py-3 px-4">تغییر مقدار</th>
                <th className="py-3 px-4">ثبت‌کننده</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {rawMovements.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 tabular-nums text-slate-600">{formatJalaliDisplay(m.jalaliDate)}</td>
                  <td className="py-3 px-4 font-medium text-slate-900">{m.itemName}</td>
                  <td className="py-3 px-4 font-code text-slate-600">{m.batchNumber}</td>
                  <td className="py-3 px-4 text-slate-600">{m.movementType === 'receipt' ? 'ورود کالا' : m.movementType === 'consumption' ? 'مصرف در تولید' : m.movementType}</td>
                  <td className={`py-3 px-4 tabular-nums font-semibold ${m.qtyDelta >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {m.qtyDelta >= 0 ? '+' : ''}
                    {formatNumberFa(m.qtyDelta)} {m.unit}
                  </td>
                  <td className="py-3 px-4 text-slate-500">{m.createdByName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* New Raw Material Drawer */}
      <SlideDrawer open={newDrawer} onClose={() => setNewDrawer(false)} title="تعریف ماده اولیه جدید">
        <form onSubmit={handleCreateMaterial} className="space-y-4">
          {error && <div className="p-3 rounded-lg bg-rose-50 text-xs text-rose-800">{error}</div>}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">کد قلم</label>
              <input type="text" required value={code} onChange={(e) => setCode(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">دسته‌بندی</label>
              <select value={category} onChange={(e) => setCategory(e.target.value as RawMaterialCategory)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
                {Object.entries(RAW_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">نام ماده اولیه / بسته‌بندی</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">واحد سنجش</label>
              <select value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
                {Object.entries(UNIT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">قیمت مرجع اولیه (ریال)</label>
              <input type="number" min={0} value={initialCost} onChange={(e) => setInitialCost(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">حداقل موجودی</label>
              <input type="number" min={0} value={minQty} onChange={(e) => setMinQty(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نقطه سفارش</label>
              <input type="number" min={0} value={reorderPoint} onChange={(e) => setReorderPoint(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">حداکثر موجودی</label>
              <input type="number" min={0} value={maxQty} onChange={(e) => setMaxQty(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
            </div>
          </div>
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <button type="button" onClick={() => setNewDrawer(false)} className="px-4 py-2 text-xs text-slate-600 rounded-lg hover:bg-slate-100">
              انصراف
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer">
              {saving ? 'در حال ثبت...' : 'ذخیره ماده اولیه'}
            </button>
          </div>
        </form>
      </SlideDrawer>

      {/* Receive Stock Lot Drawer */}
      <SlideDrawer
        open={Boolean(receiptMat)}
        onClose={() => setReceiptMat(null)}
        title={`ثبت ورود بچ جدید — ${receiptMat?.name || ''}`}
        subtitle="قیمت خرید جدید به‌صورت خودکار میانگین موزون انبار و بهای تمام‌شده محصولات مرتبط را بروزرسانی می‌کند"
      >
        <form onSubmit={handleReceiveLot} className="space-y-4">
          {error && <div className="p-3 rounded-lg bg-rose-50 text-xs text-rose-800">{error}</div>}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">شماره بچ ورودی</label>
            <input type="text" required value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">مقدار ورودی ({receiptMat ? UNIT_LABELS[receiptMat.unit] : ''})</label>
              <input type="number" min={0.1} step="0.1" required value={qty} onChange={(e) => setQty(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">قیمت خرید واحد (ریال)</label>
              <input type="number" min={0} required value={unitCostRial} onChange={(e) => setUnitCostRial(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">تاریخ ورود (شمسی)</label>
              <input type="text" required value={entryJalaliDate} onChange={(e) => setEntryJalaliDate(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">تاریخ انقضا (شمسی)</label>
              <input type="text" required value={expiryJalaliDate} onChange={(e) => setExpiryJalaliDate(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">توضیحات</label>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
          </div>
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <button type="button" onClick={() => setReceiptMat(null)} className="px-4 py-2 text-xs text-slate-600 rounded-lg hover:bg-slate-100">
              انصراف
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer">
              {saving ? 'در حال ثبت...' : 'ثبت ورود و بروزرسانی میانگین موزون'}
            </button>
          </div>
        </form>
      </SlideDrawer>
    </div>
  );
};
