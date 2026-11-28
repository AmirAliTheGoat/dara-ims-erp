import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { recordQcInspection } from '../services/erpService';
import type { QcTestItem } from '../types/erp';
import { exportToExcel, formatJalaliDisplay, formatNumberFa, getTodayJalali } from '../utils/jalali';
import { EmptyState, ExportActions, PageHeader, SlideDrawer, StatTile, StatusLabel } from '../components/ui/Primitives';

const DEFAULT_TESTS: QcTestItem[] = [
  { category: 'microbial', testName: 'شمارش کلی میکروارگانیسم‌ها', standardLimit: '< 10^4', actualResult: '1.5x10^3', unit: 'CFU/g', passed: true },
  { category: 'chemical', testName: 'درصد پروتئین و چربی مجاز', standardLimit: '>= 13%', actualResult: '14.0', unit: '%', passed: true },
  { category: 'physical', testName: 'دمای مرکز پخت و بافت حسی', standardLimit: '72-75 °C', actualResult: '73.2', unit: '°C', passed: true },
];

export const QcLabModule: React.FC = () => {
  const { profile } = useAuth();
  const { qcInspections, productionBatches, rawMaterialLots, finishedGoodsLots } = useErpData();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [stage, setStage] = useState<'incoming_raw' | 'in_process' | 'finished_goods'>('finished_goods');
  const [targetId, setTargetId] = useState('');
  const [sampleCode, setSampleCode] = useState('');
  const [overallResult, setOverallResult] = useState<'approved' | 'rejected' | 'conditional'>('approved');
  const [tests, setTests] = useState<QcTestItem[]>(DEFAULT_TESTS);
  const [nonConformityDesc, setNonConformityDesc] = useState('');
  const [correctiveAction, setCorrectiveAction] = useState('');
  const [preventiveAction, setPreventiveAction] = useState('');

  const canInspect = profile && ['ceo', 'qc_lead'].includes(profile.role);

  const pendingBatches = useMemo(() => productionBatches.filter((b) => b.qcStatus === 'pending'), [productionBatches]);
  const approvedCount = useMemo(() => qcInspections.filter((q) => q.overallResult === 'approved').length, [qcInspections]);
  const rejectedCount = useMemo(() => qcInspections.filter((q) => q.overallResult === 'rejected').length, [qcInspections]);

  const targetOptions = useMemo(() => {
    if (stage === 'incoming_raw') {
      return rawMaterialLots.map((l) => ({
        id: l.id,
        targetType: 'raw_lot' as const,
        batchNumber: l.batchNumber,
        itemName: l.rawMaterialName,
        isTestData: l.isTestData,
      }));
    }
    return productionBatches.map((b) => ({
      id: b.id,
      targetType: 'production_batch' as const,
      batchNumber: b.batchNumber,
      itemName: b.productName,
      isTestData: b.isTestData,
    }));
  }, [stage, rawMaterialLots, productionBatches]);

  const openDrawer = () => {
    setStage('finished_goods');
    const first = productionBatches.find((b) => b.qcStatus === 'pending') || productionBatches[0];
    setTargetId(first?.id || '');
    setSampleCode(`SMP-${getTodayJalali().replace(/\//g, '').slice(4)}-${qcInspections.length + 1}`);
    setOverallResult('approved');
    setTests(DEFAULT_TESTS.map((t) => ({ ...t })));
    setNonConformityDesc('');
    setCorrectiveAction('');
    setPreventiveAction('');
    setDrawerOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const target = targetOptions.find((t) => t.id === targetId);
    if (!target) return;
    setSaving(true);
    try {
      await recordQcInspection(
        profile,
        {
          inspectionCode: `QC-1405-${String(qcInspections.length + 1).padStart(3, '0')}`,
          stage,
          jalaliDate: getTodayJalali(),
          targetType: target.targetType,
          targetId: target.id,
          batchNumber: target.batchNumber,
          itemName: target.itemName,
          sampleCode,
          tests,
          overallResult,
          nonConformityDesc,
          correctiveAction,
          preventiveAction,
          isTestData: target.isTestData,
        },
        finishedGoodsLots
      );
      setDrawerOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="کنترل کیفیت و آزمایشگاه (QC / QA)"
        meta={['آزمون‌های میکروبی، شیمیایی و فیزیکی', 'تأیید یا رد بچ تولید پیش از آزادسازی فروش', 'ثبت عدم انطباق و CAPA']}
        actions={
          <>
            <ExportActions
              onExportExcel={() =>
                exportToExcel(
                  qcInspections.map((q) => ({
                    کد_آزمون: q.inspectionCode,
                    تاریخ: q.jalaliDate,
                    مرحله: q.stage,
                    شماره_بچ: q.batchNumber,
                    نام_قلم: q.itemName,
                    کد_نمونه: q.sampleCode,
                    نتیجه: q.overallResult,
                    عدم_انطباق: q.nonConformityDesc || '',
                  })),
                  'Dara_QC_Inspections',
                  'کنترل کیفیت'
                )
              }
            />
            {canInspect && (
              <button
                type="button"
                onClick={openDrawer}
                disabled={productionBatches.length === 0 && rawMaterialLots.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                ثبت نتیجه آزمون و آزادسازی بچ
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <StatTile label="بچ‌های در انتظار تأیید آزمایشگاه" value={`${formatNumberFa(pendingBatches.length)} بچ`} tone={pendingBatches.length > 0 ? 'warning' : 'positive'} />
        <StatTile label="آزمون‌های تأییدشده" value={`${formatNumberFa(approvedCount)} مورد`} tone="positive" />
        <StatTile label="موارد عدم انطباق / ردشده" value={`${formatNumberFa(rejectedCount)} مورد`} tone={rejectedCount > 0 ? 'critical' : 'default'} />
      </div>

      {qcInspections.length === 0 ? (
        <EmptyState
          title="نتیجه آزمایشگاهی ثبت نشده است"
          description="برای آزادسازی بچ‌های تولیدی در انبار محصول نهایی، نتایج آزمون‌های میکروبی، شیمیایی و فیزیکی را ثبت نمایید."
          actionLabel={canInspect && productionBatches.length > 0 ? 'ثبت اولین آزمون QC' : undefined}
          onAction={canInspect && productionBatches.length > 0 ? openDrawer : undefined}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">کد آزمون و نمونه</th>
                <th className="py-3 px-4">بچ و قلم</th>
                <th className="py-3 px-4">مرحله</th>
                <th className="py-3 px-4">خلاصه آزمون‌ها</th>
                <th className="py-3 px-4">نتیجه نهایی</th>
                <th className="py-3 px-4">اقدام اصلاحی / پیشگیرانه</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {qcInspections.map((q) => (
                <tr key={q.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-code font-semibold text-slate-900">{q.inspectionCode}</div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {formatJalaliDisplay(q.jalaliDate)} · {q.sampleCode}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{q.itemName}</div>
                    <div className="text-[11px] text-slate-400 font-code">{q.batchNumber}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {q.stage === 'incoming_raw' ? 'مواد اولیه ورودی' : q.stage === 'in_process' ? 'حین تولید' : 'محصول نهایی'}
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {q.tests.map((t, i) => (
                      <div key={i} className="text-[11px]">
                        {t.testName}: <span className="font-code font-medium text-slate-900">{t.actualResult} {t.unit}</span> ({t.passed ? 'قبول' : 'مردود'})
                      </div>
                    ))}
                  </td>
                  <td className="py-3 px-4">
                    <StatusLabel
                      tone={q.overallResult === 'approved' ? 'success' : q.overallResult === 'rejected' ? 'danger' : 'warning'}
                      label={q.overallResult === 'approved' ? 'تأیید و آزادسازی' : q.overallResult === 'rejected' ? 'رد بچ (قرنطینه)' : 'مشروط'}
                    />
                  </td>
                  <td className="py-3 px-4 text-slate-500 max-w-xs">
                    {q.nonConformityDesc ? (
                      <div>
                        <div className="text-rose-700 font-medium">{q.nonConformityDesc}</div>
                        {q.correctiveAction && <div className="text-[11px] mt-0.5">اصلاحی: {q.correctiveAction}</div>}
                      </div>
                    ) : (
                      'منطبق با استاندارد'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* QC Inspection Form Drawer */}
      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="ثبت برگ آزمون آزمایشگاه و تصمیم‌گیری بچ"
        subtitle="تأیید این فرم، بچ محصول را در انبار نهایی جهت فروش آزادسازی می‌کند"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">مرحله کنترل کیفیت</label>
              <select
                value={stage}
                onChange={(e) => {
                  const next = e.target.value as typeof stage;
                  setStage(next);
                  setTargetId('');
                }}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="finished_goods">محصول نهایی</option>
                <option value="in_process">حین تولید</option>
                <option value="incoming_raw">مواد اولیه ورودی</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">کد نمونه آزمایشگاه</label>
              <input type="text" required value={sampleCode} onChange={(e) => setSampleCode(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">انتخاب بچ هدف</label>
            <select required value={targetId} onChange={(e) => setTargetId(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
              <option value="">انتخاب کنید...</option>
              {targetOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.batchNumber} — {o.itemName}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-200">
            <div className="text-xs font-semibold text-slate-900">پارامترهای آزمون (حد مجاز و نتیجه واقعی)</div>
            {tests.map((t, idx) => (
              <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between text-xs font-medium text-slate-800">
                  <span>{t.testName}</span>
                  <span className="text-[11px] text-slate-500">حد مجاز: {t.standardLimit}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={t.actualResult}
                    onChange={(e) =>
                      setTests((prev) => prev.map((row, i) => (i === idx ? { ...row, actualResult: e.target.value } : row)))
                    }
                    placeholder="نتیجه واقعی"
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md font-code"
                  />
                  <input
                    type="text"
                    value={t.unit}
                    onChange={(e) =>
                      setTests((prev) => prev.map((row, i) => (i === idx ? { ...row, unit: e.target.value } : row)))
                    }
                    placeholder="واحد"
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                  />
                  <select
                    value={t.passed ? 'yes' : 'no'}
                    onChange={(e) =>
                      setTests((prev) => prev.map((row, i) => (i === idx ? { ...row, passed: e.target.value === 'yes' } : row)))
                    }
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                  >
                    <option value="yes">تأیید</option>
                    <option value="no">عدم انطباق</option>
                  </select>
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">تصمیم نهایی کنترل کیفیت</label>
            <select value={overallResult} onChange={(e) => setOverallResult(e.target.value as typeof overallResult)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white font-semibold">
              <option value="approved">تأیید و آزادسازی بچ</option>
              <option value="conditional">تأیید مشروط</option>
              <option value="rejected">رد بچ (نگهداری در قرنطینه)</option>
            </select>
          </div>

          {overallResult !== 'approved' && (
            <div className="space-y-3 p-3.5 bg-rose-50/50 border border-rose-200 rounded-xl">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">شرح عدم انطباق</label>
                <input type="text" required value={nonConformityDesc} onChange={(e) => setNonConformityDesc(e.target.value)} className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">اقدام اصلاحی (Corrective Action)</label>
                <input type="text" value={correctiveAction} onChange={(e) => setCorrectiveAction(e.target.value)} className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">اقدام پیشگیرانه (Preventive Action)</label>
                <input type="text" value={preventiveAction} onChange={(e) => setPreventiveAction(e.target.value)} className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg" />
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <button type="button" onClick={() => setDrawerOpen(false)} className="px-4 py-2 text-xs text-slate-600 rounded-lg hover:bg-slate-100">
              انصراف
            </button>
            <button type="submit" disabled={saving || !targetId} className="px-5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg disabled:opacity-50 cursor-pointer">
              {saving ? 'در حال ثبت...' : 'ثبت نتیجه و بروزرسانی وضعیت بچ'}
            </button>
          </div>
        </form>
      </SlideDrawer>
    </div>
  );
};
