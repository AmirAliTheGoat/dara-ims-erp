import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { createProductionBatch } from '../services/erpService';
import {
  exportToExcel,
  formatJalaliDisplay,
  formatNumberFa,
  formatPercentFa,
  getTodayJalali,
  isValidJalaliDate,
} from '../utils/jalali';
import { EmptyState, ExportActions, PageHeader, SlideDrawer, StatTile, StatusLabel } from '../components/ui/Primitives';

export const ProductionModule: React.FC = () => {
  const { profile } = useAuth();
  const { products, rawMaterials, rawMaterialLots, productionBatches, salesOrders } = useErpData();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [batchNumber, setBatchNumber] = useState('');
  const [jalaliDate, setJalaliDate] = useState(getTodayJalali());
  const [expiryJalaliDate, setExpiryJalaliDate] = useState('1405/11/15');
  const [productId, setProductId] = useState('');
  const [orderId, setOrderId] = useState('');
  const [plannedKg, setPlannedKg] = useState(500);
  const [actualKg, setActualKg] = useState(490);
  const [wasteKg, setWasteKg] = useState(10);
  const [nonConformingKg, setNonConformingKg] = useState(0);
  const [downtimeMinutes, setDowntimeMinutes] = useState(0);
  const [downtimeReason, setDowntimeReason] = useState('');
  const [workersCount, setWorkersCount] = useState(10);
  const [notes, setNotes] = useState('');

  const canCreate = profile && ['ceo', 'production_lead'].includes(profile.role);

  const filtered = useMemo(
    () =>
      productionBatches
        .filter((b) => (statusFilter === 'all' ? true : b.status === statusFilter))
        .sort((a, b) => b.jalaliDate.localeCompare(a.jalaliDate)),
    [productionBatches, statusFilter]
  );

  const selectedProduct = useMemo(() => products.find((p) => p.id === productId), [products, productId]);

  const estimatedConsumption = useMemo(() => {
    if (!selectedProduct) return [];
    const totalInput = actualKg + wasteKg + nonConformingKg;
    return selectedProduct.bomItems.map((b) => {
      const mat = rawMaterials.find((m) => m.id === b.rawMaterialId);
      const req = Number(((totalInput * b.kgPer100Kg) / 100).toFixed(2));
      return {
        name: b.rawMaterialName,
        req,
        avail: mat?.currentQty ?? 0,
        sufficient: (mat?.currentQty ?? 0) >= req,
      };
    });
  }, [selectedProduct, rawMaterials, actualKg, wasteKg, nonConformingKg]);

  const totalActual = useMemo(() => productionBatches.reduce((s, b) => s + b.actualKg, 0), [productionBatches]);
  const totalPlanned = useMemo(() => productionBatches.reduce((s, b) => s + b.plannedKg, 0), [productionBatches]);
  const totalWaste = useMemo(() => productionBatches.reduce((s, b) => s + b.wasteKg, 0), [productionBatches]);
  const totalDowntime = useMemo(() => productionBatches.reduce((s, b) => s + b.downtimeMinutes, 0), [productionBatches]);

  const openDrawer = () => {
    const todayClean = getTodayJalali().replace(/\//g, '');
    const seq = String(productionBatches.length + 1).padStart(2, '0');
    setBatchNumber(`BCH-${todayClean}-${seq}`);
    setJalaliDate(getTodayJalali());
    setProductId(products[0]?.id || '');
    setOrderId('');
    setPlannedKg(products[0]?.standardYieldKg || 500);
    setActualKg(products[0]?.standardYieldKg || 500);
    setWasteKg(8);
    setNonConformingKg(0);
    setDowntimeMinutes(0);
    setDowntimeReason('');
    setWorkersCount(10);
    setNotes('');
    setError(null);
    setDrawerOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !selectedProduct) return;
    setError(null);
    if (!isValidJalaliDate(jalaliDate) || !isValidJalaliDate(expiryJalaliDate)) {
      setError('فرمت تاریخ شمسی باید YYYY/MM/DD باشد (مثال: 1405/10/05).');
      return;
    }
    setSaving(true);
    try {
      await createProductionBatch(
        profile,
        {
          batchNumber,
          jalaliDate,
          expiryJalaliDate,
          product: selectedProduct,
          order: salesOrders.find((o) => o.id === orderId),
          plannedKg,
          actualKg,
          wasteKg,
          nonConformingKg,
          downtimeMinutes,
          downtimeReason,
          workersCount,
          notes,
        },
        rawMaterials,
        rawMaterialLots,
        productionBatches
      );
      setDrawerOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت بچ تولید');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="مدیریت تولید، برنامه‌ریزی و راندمان"
        meta={[
          'شیفت فعال: تک‌شیفت کارخانه دارا',
          'اتصال خودکار به انبار مواد اولیه، انبار محصول نهایی و کنترل کیفیت',
        ]}
        actions={
          <>
            <ExportActions
              onExportExcel={() =>
                exportToExcel(
                  filtered.map((b) => ({
                    شماره_بچ: b.batchNumber,
                    تاریخ: b.jalaliDate,
                    محصول: b.productName,
                    گروه: b.productGroup,
                    برنامه_کیلو: b.plannedKg,
                    واقعی_کیلو: b.actualKg,
                    تعداد_بسته: b.actualPacks,
                    ضایعات_کیلو: b.wasteKg,
                    نامنطبق_کیلو: b.nonConformingKg,
                    راندمان_درصد: b.efficiencyPct,
                    توقف_دقیقه: b.downtimeMinutes,
                    وضعیت_کیفیت: b.qcStatus,
                    ثبت‌کننده: b.createdByName,
                  })),
                  'Dara_Production_Batches',
                  'تولید'
                )
              }
            />
            {canCreate && (
              <button
                type="button"
                onClick={openDrawer}
                disabled={products.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                ثبت تولید روزانه و بچ جدید
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatTile label="کل تولید واقعی" value={`${formatNumberFa(totalActual)} ک‌گ`} subtext={`برنامه: ${formatNumberFa(totalPlanned)} ک‌گ`} />
        <StatTile
          label="راندمان تجمعی"
          value={formatPercentFa(totalPlanned > 0 ? (totalActual / totalPlanned) * 100 : 0)}
          tone={totalPlanned > 0 && totalActual / totalPlanned >= 0.95 ? 'positive' : 'warning'}
        />
        <StatTile label="مجموع ضایعات" value={`${formatNumberFa(totalWaste)} ک‌گ`} />
        <StatTile label="مجموع توقف خطوط" value={`${formatNumberFa(totalDowntime)} دقیقه`} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg w-fit">
        {[
          { key: 'all', label: 'همه بچ‌ها' },
          { key: 'qc_pending', label: 'در انتظار QC' },
          { key: 'approved', label: 'تأییدشده' },
          { key: 'rejected', label: 'ردشده' },
        ].map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setStatusFilter(s.key)}
            className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
              statusFilter === s.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="بچ تولیدی ثبت نشده است"
          description="با ثبت تولید روزانه، شماره بچ اختصاصی تولید شده، مواد اولیه مطابق فرمولاسیون کسر و محصول جهت آزمون آزمایشگاه به انبار قرنطینه ارسال می‌شود."
          actionLabel={canCreate && products.length > 0 ? 'ثبت اولین بچ تولید' : undefined}
          onAction={canCreate && products.length > 0 ? openDrawer : undefined}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">شماره بچ و تاریخ</th>
                <th className="py-3 px-4">محصول</th>
                <th className="py-3 px-4">واقعی / برنامه</th>
                <th className="py-3 px-4">بسته</th>
                <th className="py-3 px-4">ضایعات و نامنطبق</th>
                <th className="py-3 px-4">راندمان</th>
                <th className="py-3 px-4">توقف خط</th>
                <th className="py-3 px-4">وضعیت QC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-code font-semibold text-slate-900">{b.batchNumber}</div>
                    <div className="text-[11px] text-slate-400 tabular-nums">{formatJalaliDisplay(b.jalaliDate)}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{b.productName}</div>
                    <div className="text-[11px] text-slate-400">
                      BOM v{formatNumberFa(b.bomVersionNumber)}
                      {b.orderCode ? ` · سفارش ${b.orderCode}` : ''}
                    </div>
                  </td>
                  <td className="py-3 px-4 tabular-nums">
                    <span className="font-semibold text-slate-900">{formatNumberFa(b.actualKg)}</span>
                    <span className="text-slate-400"> / {formatNumberFa(b.plannedKg)} ک‌گ</span>
                  </td>
                  <td className="py-3 px-4 tabular-nums text-slate-700">{formatNumberFa(b.actualPacks)}</td>
                  <td className="py-3 px-4 tabular-nums text-slate-700">
                    {formatNumberFa(b.wasteKg)} ک‌گ
                    {b.nonConformingKg > 0 && <span className="text-rose-700"> (+{formatNumberFa(b.nonConformingKg)} نامنطبق)</span>}
                  </td>
                  <td className="py-3 px-4 tabular-nums font-medium text-slate-900">{formatPercentFa(b.efficiencyPct)}</td>
                  <td className="py-3 px-4 text-slate-600">
                    <div className="tabular-nums">{formatNumberFa(b.downtimeMinutes)} دقیقه</div>
                    {b.downtimeReason && <div className="text-[11px] text-slate-400 truncate max-w-[160px]">{b.downtimeReason}</div>}
                  </td>
                  <td className="py-3 px-4">
                    <StatusLabel
                      tone={b.qcStatus === 'approved' ? 'success' : b.qcStatus === 'rejected' ? 'danger' : 'warning'}
                      label={b.qcStatus === 'approved' ? 'تأییدشده' : b.qcStatus === 'rejected' ? 'ردشده' : 'در انتظار آزمون'}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Production Batch Drawer */}
      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="ثبت عملیات تولید روزانه و ایجاد شماره بچ"
        subtitle="مصرف مواد اولیه مطابق فرمولاسیون فعال به‌صورت خودکار با کنترل موجودی منفی کسر می‌شود"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">{error}</div>}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">شماره بچ اختصاصی</label>
              <input
                type="text"
                required
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">محصول تولیدی</label>
              <select
                value={productId}
                onChange={(e) => {
                  setProductId(e.target.value);
                  const prod = products.find((p) => p.id === e.target.value);
                  if (prod) {
                    setPlannedKg(prod.standardYieldKg);
                    setActualKg(prod.standardYieldKg);
                  }
                }}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">تاریخ تولید (شمسی)</label>
              <input
                type="text"
                required
                value={jalaliDate}
                onChange={(e) => setJalaliDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">تاریخ انقضای محصول (شمسی)</label>
              <input
                type="text"
                required
                value={expiryJalaliDate}
                onChange={(e) => setExpiryJalaliDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">سفارش مرتبط (اختیاری)</label>
            <select
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="">تولید برای موجودی انبار (بدون سفارش خاص)</option>
              {salesOrders
                .filter((o) => ['confirmed', 'awaiting_production', 'in_production'].includes(o.status))
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderCode} — {o.customerName}
                  </option>
                ))}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">برنامه (ک‌گ)</label>
              <input type="number" min={1} required value={plannedKg} onChange={(e) => setPlannedKg(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">تولید واقعی (ک‌گ)</label>
              <input type="number" min={0} required value={actualKg} onChange={(e) => setActualKg(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ضایعات (ک‌گ)</label>
              <input type="number" min={0} value={wasteKg} onChange={(e) => setWasteKg(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نامنطبق (ک‌گ)</label>
              <input type="number" min={0} value={nonConformingKg} onChange={(e) => setNonConformingKg(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">مدت توقف (دقیقه)</label>
              <input type="number" min={0} value={downtimeMinutes} onChange={(e) => setDowntimeMinutes(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">علت توقف خط</label>
              <input type="text" value={downtimeReason} onChange={(e) => setDowntimeReason(e.target.value)} placeholder="در صورت وجود توقف..." className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">تعداد نیروی انسانی درگیر</label>
              <input type="number" min={1} value={workersCount} onChange={(e) => setWorkersCount(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">توضیحات شیفت</label>
              <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
            </div>
          </div>

          {/* Live BOM Consumption Preview */}
          {estimatedConsumption.length > 0 && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-xs font-semibold text-slate-800 mb-2">پیش‌نمایش کسر خودکار مواد اولیه (کنترل موجودی منفی)</div>
              <div className="space-y-1.5 text-xs">
                {estimatedConsumption.map((c, idx) => (
                  <div key={idx} className="flex items-center justify-between">
                    <span className="text-slate-700">{c.name}</span>
                    <span className={`tabular-nums font-medium ${c.sufficient ? 'text-emerald-700' : 'text-rose-700'}`}>
                      نیاز: {formatNumberFa(c.req)} ک‌گ · موجودی: {formatNumberFa(c.avail)} ک‌گ
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <button type="button" onClick={() => setDrawerOpen(false)} className="px-4 py-2 text-xs text-slate-600 rounded-lg hover:bg-slate-100">
              انصراف
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'در حال ثبت...' : 'ثبت بچ تولید و کسر مواد اولیه'}
            </button>
          </div>
        </form>
      </SlideDrawer>
    </div>
  );
};
