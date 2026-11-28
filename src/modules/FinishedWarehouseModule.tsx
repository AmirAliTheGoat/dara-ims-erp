import React, { useMemo, useState } from 'react';
import { GitBranch } from 'lucide-react';
import { useErpData } from '../context/ErpDataContext';
import type { FinishedGoodsLot } from '../types/erp';
import { daysUntilJalali, exportToExcel, formatJalaliDisplay, formatNumberFa } from '../utils/jalali';
import { EmptyState, ExportActions, PageHeader, SlideDrawer, StatTile, StatusLabel } from '../components/ui/Primitives';

export const FinishedWarehouseModule: React.FC = () => {
  const { finishedGoodsLots, productionBatches, qcInspections, inventoryMovements } = useErpData();

  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'quarantined' | 'depleted'>('all');
  const [traceLot, setTraceLot] = useState<FinishedGoodsLot | null>(null);

  const filtered = useMemo(
    () =>
      finishedGoodsLots
        .filter((l) => (statusFilter === 'all' ? true : l.status === statusFilter))
        .sort((a, b) => a.expiryJalaliDate.localeCompare(b.expiryJalaliDate)),
    [finishedGoodsLots, statusFilter]
  );

  const totalActiveKg = useMemo(
    () => finishedGoodsLots.filter((l) => l.status === 'active' && l.qcStatus === 'approved').reduce((s, l) => s + l.remainingKg, 0),
    [finishedGoodsLots]
  );
  const totalQuarantinedKg = useMemo(
    () => finishedGoodsLots.filter((l) => l.status === 'quarantined').reduce((s, l) => s + l.remainingKg, 0),
    [finishedGoodsLots]
  );
  const nearExpiryCount = useMemo(
    () => finishedGoodsLots.filter((l) => l.remainingKg > 0 && daysUntilJalali(l.expiryJalaliDate) <= 20).length,
    [finishedGoodsLots]
  );

  const traceDetails = useMemo(() => {
    if (!traceLot) return null;
    const prodBatch = productionBatches.find((b) => b.id === traceLot.productionBatchId || b.batchNumber === traceLot.batchNumber);
    const qcRecords = qcInspections.filter((q) => q.batchNumber === traceLot.batchNumber);
    const moves = inventoryMovements.filter((m) => m.batchNumber === traceLot.batchNumber);
    return { prodBatch, qcRecords, moves };
  }, [traceLot, productionBatches, qcInspections, inventoryMovements]);

  return (
    <div>
      <PageHeader
        title="انبار محصولات نهایی و ردیابی بچ"
        meta={[
          'فقط بچ‌های دارای تأیید کنترل کیفیت مجاز به خروج و فروش هستند',
          'ردیابی کامل از تولید و مصرف مواد اولیه تا فاکتور فروش',
        ]}
        actions={
          <ExportActions
            onExportExcel={() =>
              exportToExcel(
                filtered.map((l) => ({
                  شماره_بچ: l.batchNumber,
                  کد_محصول: l.productCode,
                  نام_محصول: l.productName,
                  تاریخ_تولید: l.productionJalaliDate,
                  تاریخ_انقضا: l.expiryJalaliDate,
                  مانده_کیلوگرم: l.remainingKg,
                  مانده_بسته: l.remainingPacks,
                  وضعیت_کیفیت: l.qcStatus,
                  وضعیت_انبار: l.status,
                })),
                'Dara_Finished_Goods',
                'انبار محصول نهایی'
              )
            }
          />
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <StatTile label="موجودی قابل فروش (تأیید QC)" value={`${formatNumberFa(totalActiveKg)} ک‌گ`} tone="positive" />
        <StatTile label="موجودی در قرنطینه / انتظار QC" value={`${formatNumberFa(totalQuarantinedKg)} ک‌گ`} tone={totalQuarantinedKg > 0 ? 'warning' : 'default'} />
        <StatTile label="بچ‌های نزدیک به انقضا (≤۲۰ روز)" value={`${formatNumberFa(nearExpiryCount)} بچ`} tone={nearExpiryCount > 0 ? 'warning' : 'positive'} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg w-fit">
        {[
          { key: 'all', label: 'همه بچ‌ها' },
          { key: 'active', label: 'قابل فروش (فعال)' },
          { key: 'quarantined', label: 'قرنطینه / انتظار QC' },
          { key: 'depleted', label: 'تخلیه‌شده' },
        ].map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setStatusFilter(f.key as typeof statusFilter)}
            className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
              statusFilter === f.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="موجودی محصول نهایی ثبت نشده است"
          description="با ثبت بچ تولید در واحد تولید، محصول به‌صورت خودکار وارد انبار قرنطینه شده و پس از تأیید آزمایشگاه آماده فروش می‌گردد."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">شماره بچ</th>
                <th className="py-3 px-4">محصول</th>
                <th className="py-3 px-4">تولید / انقضا</th>
                <th className="py-3 px-4">مانده وزنی (ک‌گ)</th>
                <th className="py-3 px-4">مانده بسته‌ای</th>
                <th className="py-3 px-4">وضعیت QC</th>
                <th className="py-3 px-4">وضعیت انبار</th>
                <th className="py-3 px-4 text-left no-print">ردیابی</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((l) => {
                const daysLeft = daysUntilJalali(l.expiryJalaliDate);
                return (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-code font-semibold text-slate-900">{l.batchNumber}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{l.productName}</div>
                      <div className="text-[11px] text-slate-400 font-code">{l.productCode}</div>
                    </td>
                    <td className="py-3 px-4 tabular-nums">
                      <div className="text-slate-700">{formatJalaliDisplay(l.productionJalaliDate)}</div>
                      <div className={`text-[11px] ${daysLeft <= 20 && l.remainingKg > 0 ? 'text-rose-700 font-semibold' : 'text-slate-400'}`}>
                        انقضا: {formatJalaliDisplay(l.expiryJalaliDate)}
                      </div>
                    </td>
                    <td className="py-3 px-4 tabular-nums font-semibold text-slate-900">
                      {formatNumberFa(l.remainingKg)} <span className="text-slate-400 font-normal">/ {formatNumberFa(l.initialKg)}</span>
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-700">{formatNumberFa(l.remainingPacks)} بسته</td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        tone={l.qcStatus === 'approved' ? 'success' : l.qcStatus === 'rejected' ? 'danger' : 'warning'}
                        label={l.qcStatus === 'approved' ? 'تأییدشده' : l.qcStatus === 'rejected' ? 'ردشده' : 'در انتظار'}
                      />
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {l.status === 'active' ? 'آماده فروش' : l.status === 'quarantined' ? 'قرنطینه' : l.status === 'depleted' ? 'تخلیه‌شده' : 'امحا'}
                    </td>
                    <td className="py-3 px-4 text-left no-print">
                      <button
                        type="button"
                        onClick={() => setTraceLot(l)}
                        className="inline-flex items-center gap-1 text-rose-700 hover:text-rose-800 font-medium cursor-pointer whitespace-nowrap"
                      >
                        <GitBranch className="w-3.5 h-3.5" />
                        درخت ردیابی بچ
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Batch Traceability Drawer */}
      <SlideDrawer
        open={Boolean(traceLot)}
        onClose={() => setTraceLot(null)}
        title={`ردیابی سرتاسری بچ ${traceLot?.batchNumber || ''}`}
        subtitle={traceLot?.productName}
      >
        {traceLot && traceDetails && (
          <div className="space-y-5 text-xs">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="font-semibold text-slate-900">۱. اطلاعات تولید و مواد اولیه مصرفی</div>
              {traceDetails.prodBatch ? (
                <>
                  <div className="text-slate-600">
                    تاریخ تولید: {formatJalaliDisplay(traceDetails.prodBatch.jalaliDate)} · نسخه فرمولاسیون: {formatNumberFa(traceDetails.prodBatch.bomVersionNumber)} · راندمان: {formatNumberFa(traceDetails.prodBatch.efficiencyPct)}٪
                  </div>
                  <div className="pt-2 border-t border-slate-200 space-y-1">
                    {traceDetails.prodBatch.consumedMaterials.map((m, i) => (
                      <div key={i} className="flex justify-between text-slate-700">
                        <span>{m.rawMaterialName}</span>
                        <span className="tabular-nums">{formatNumberFa(m.qtyKg)} ک‌گ</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="text-slate-500">اطلاعات بچ تولیدی در دسترس نیست.</div>
              )}
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="font-semibold text-slate-900">۲. سوابق آزمون کنترل کیفیت و آزمایشگاه</div>
              {traceDetails.qcRecords.length === 0 ? (
                <div className="text-slate-500">آزمون آزمایشگاهی برای این بچ ثبت نشده است.</div>
              ) : (
                traceDetails.qcRecords.map((q) => (
                  <div key={q.id} className="pt-2 border-t border-slate-200">
                    <div className="flex justify-between font-medium text-slate-800">
                      <span>{q.inspectionCode} (نمونه {q.sampleCode})</span>
                      <span>{q.overallResult === 'approved' ? 'تأییدشده' : 'ردشده'}</span>
                    </div>
                    <div className="text-slate-500 mt-1">مسئول آزمون: {q.createdByName}</div>
                  </div>
                ))
              )}
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="font-semibold text-slate-900">۳. گردش انبار و خروج بابت فروش</div>
              {traceDetails.moves.length === 0 ? (
                <div className="text-slate-500">گردشی ثبت نشده است.</div>
              ) : (
                traceDetails.moves.map((m) => (
                  <div key={m.id} className="flex justify-between pt-2 border-t border-slate-200 text-slate-700">
                    <span>{m.notes || m.movementType} ({m.referenceCode || '—'})</span>
                    <span className="tabular-nums font-medium">{formatNumberFa(m.qtyDelta)} {m.unit}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </SlideDrawer>
    </div>
  );
};
