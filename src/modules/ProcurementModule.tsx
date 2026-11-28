import React, { useMemo, useState } from 'react';
import { PackageCheck, Plus, Building2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { createPurchaseOrder, createSupplier, receivePurchaseOrderIntoWarehouse } from '../services/erpService';
import type { PurchaseOrder } from '../types/erp';
import { exportToExcel, formatJalaliDisplay, formatNumberFa, formatRial, getTodayJalali, isValidJalaliDate } from '../utils/jalali';
import { EmptyState, ExportActions, PageHeader, SlideDrawer, StatTile, StatusLabel } from '../components/ui/Primitives';

export const ProcurementModule: React.FC = () => {
  const { profile } = useAuth();
  const { suppliers, purchaseOrders, rawMaterials, products, productCostings, productionBatches } = useErpData();

  const [tab, setTab] = useState<'pos' | 'suppliers'>('pos');
  const [poDrawer, setPoDrawer] = useState(false);
  const [supDrawer, setSupDrawer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Supplier form
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supCategory, setSupCategory] = useState('گوشت قرمز و مرغ');
  const [supContact, setSupContact] = useState('');

  // PO form
  const [poNumber, setPoNumber] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [rawMaterialId, setRawMaterialId] = useState('');
  const [qty, setQty] = useState(200);
  const [unitPriceRial, setUnitPriceRial] = useState(5000000);
  const [jalaliDate, setJalaliDate] = useState(getTodayJalali());
  const [expectedJalaliDate, setExpectedJalaliDate] = useState('1405/10/10');
  const [expiryJalaliDate, setExpiryJalaliDate] = useState('1405/11/20');
  const [paymentTerms, setPaymentTerms] = useState('نقد و چک ۳۰ روزه');

  const canCreate = profile && ['ceo', 'procurement_lead', 'finance_manager'].includes(profile.role);

  const totalPurchases = useMemo(() => purchaseOrders.reduce((s, p) => s + p.totalAmountRial, 0), [purchaseOrders]);
  const totalPayables = useMemo(() => suppliers.reduce((s, sup) => s + Math.max(0, sup.balancePayableRial), 0), [suppliers]);

  const openPoDrawer = () => {
    setPoNumber(`PO-1405-${String(purchaseOrders.length + 1).padStart(3, '0')}`);
    setSupplierId(suppliers[0]?.id || '');
    setRawMaterialId(rawMaterials[0]?.id || '');
    setUnitPriceRial(rawMaterials[0]?.weightedAvgCostRial || 1000000);
    setQty(200);
    setJalaliDate(getTodayJalali());
    setError(null);
    setPoDrawer(true);
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    try {
      await createSupplier(profile, {
        code: `SUP-${String(suppliers.length + 1).padStart(3, '0')}`,
        name: supName,
        contactName: supContact,
        phone: supPhone,
        category: supCategory,
        ratingQuality: 4.5,
        ratingDelivery: 4.5,
        avgDelayDays: 0,
        balancePayableRial: 0,
        isActive: true,
        isTestData: false,
      });
      setSupDrawer(false);
      setSupName('');
      setSupPhone('');
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const sup = suppliers.find((s) => s.id === supplierId);
    const mat = rawMaterials.find((m) => m.id === rawMaterialId);
    if (!sup || !mat) {
      setError('انتخاب تأمین‌کننده و ماده اولیه الزامی است.');
      return;
    }
    if (!isValidJalaliDate(jalaliDate) || !isValidJalaliDate(expectedJalaliDate) || !isValidJalaliDate(expiryJalaliDate)) {
      setError('فرمت تاریخ‌های شمسی باید YYYY/MM/DD باشد.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const lineTotal = Math.round(qty * unitPriceRial);
      await createPurchaseOrder(
        profile,
        {
          poNumber,
          jalaliDate,
          expectedJalaliDate,
          supplierId: sup.id,
          supplierName: sup.name,
          paymentTerms,
          items: [
            {
              rawMaterialId: mat.id,
              rawMaterialCode: mat.code,
              rawMaterialName: mat.name,
              qty,
              unit: mat.unit,
              unitPriceRial,
              lineTotalRial: lineTotal,
              batchNumber: `LOT-${poNumber}`,
              expiryJalaliDate,
            },
          ],
          totalAmountRial: lineTotal,
          paidAmountRial: 0,
          status: 'ordered',
          isTestData: false,
        },
        sup,
        purchaseOrders
      );
      setPoDrawer(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت سفارش خرید');
    } finally {
      setSaving(false);
    }
  };

  const handleReceivePo = async (po: PurchaseOrder) => {
    if (!profile) return;
    setSaving(true);
    try {
      const sup = suppliers.find((s) => s.id === po.supplierId);
      await receivePurchaseOrderIntoWarehouse(profile, po, sup, rawMaterials, products, productCostings, productionBatches);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="خرید، تدارکات و ارزیابی تأمین‌کنندگان"
        meta={['اتصال مستقیم تحویل خرید به انبار مواد اولیه، میانگین موزون و بدهی تأمین‌کنندگان']}
        actions={
          <>
            <ExportActions
              onExportExcel={() =>
                exportToExcel(
                  purchaseOrders.map((p) => ({
                    شماره_خرید: p.poNumber,
                    تاریخ: p.jalaliDate,
                    تأمین‌کننده: p.supplierName,
                    مبلغ_کل_ریال: p.totalAmountRial,
                    وضعیت: p.status,
                  })),
                  'Dara_Procurement',
                  'خرید'
                )
              }
            />
            {canCreate && (
              <>
                <button
                  type="button"
                  onClick={() => setSupDrawer(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  تأمین‌کننده جدید
                </button>
                <button
                  type="button"
                  onClick={openPoDrawer}
                  disabled={suppliers.length === 0 || rawMaterials.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  ثبت سفارش خرید
                </button>
              </>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <StatTile label="مجموع خریدهای ثبت‌شده" value={formatRial(totalPurchases)} />
        <StatTile label="بدهی به تأمین‌کنندگان" value={formatRial(totalPayables)} tone={totalPayables > 0 ? 'warning' : 'default'} />
        <StatTile label="تأمین‌کنندگان فعال" value={`${formatNumberFa(suppliers.length)} شرکت`} />
      </div>

      <div className="mb-4 flex items-center gap-1 bg-slate-100 p-1 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('pos')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'pos' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
        >
          سفارش‌ها و فاکتورهای خرید ({formatNumberFa(purchaseOrders.length)})
        </button>
        <button
          type="button"
          onClick={() => setTab('suppliers')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'suppliers' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
        >
          بانک و ارزیابی تأمین‌کنندگان ({formatNumberFa(suppliers.length)})
        </button>
      </div>

      {tab === 'pos' ? (
        purchaseOrders.length === 0 ? (
          <EmptyState title="سفارش خریدی ثبت نشده است" description="درخواست‌ها و سفارش‌های خرید مواد اولیه را ثبت و پس از دریافت کالا مستقیماً به انبار منتقل کنید." />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">شماره PO</th>
                  <th className="py-3 px-4">تأمین‌کننده و اقلام</th>
                  <th className="py-3 px-4">تاریخ / تحویل</th>
                  <th className="py-3 px-4">مبلغ کل</th>
                  <th className="py-3 px-4">وضعیت</th>
                  <th className="py-3 px-4 text-left no-print">اقدام</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {purchaseOrders.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-code font-semibold text-slate-900">{p.poNumber}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{p.supplierName}</div>
                      <div className="text-[11px] text-slate-400">
                        {p.items.map((it) => `${it.rawMaterialName} (${formatNumberFa(it.qty)} ${it.unit})`).join(' · ')}
                      </div>
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-600">
                      <div>{formatJalaliDisplay(p.jalaliDate)}</div>
                      <div className="text-[11px] text-slate-400">موعد: {formatJalaliDisplay(p.expectedJalaliDate)}</div>
                    </td>
                    <td className="py-3 px-4 tabular-nums font-semibold text-slate-900">{formatRial(p.totalAmountRial)}</td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        tone={p.status === 'received' || p.status === 'invoiced' ? 'success' : p.status === 'cancelled' ? 'danger' : 'warning'}
                        label={p.status === 'received' ? 'تحویل‌شده به انبار' : p.status === 'ordered' ? 'سفارش‌گذاری‌شده' : p.status === 'requested' ? 'درخواست' : p.status}
                      />
                    </td>
                    <td className="py-3 px-4 text-left no-print">
                      {(p.status === 'ordered' || p.status === 'requested') && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleReceivePo(p)}
                          className="inline-flex items-center gap-1 text-rose-700 hover:text-rose-800 font-medium cursor-pointer whitespace-nowrap"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          تحویل و ورود به انبار
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">کد و نام تأمین‌کننده</th>
                <th className="py-3 px-4">حوزه تأمین</th>
                <th className="py-3 px-4">امتیاز کیفیت / تحویل</th>
                <th className="py-3 px-4">میانگین تأخیر</th>
                <th className="py-3 px-4">مانده بدهی</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{s.name}</div>
                    <div className="text-[11px] text-slate-400 font-code">{s.code} · {s.phone}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-600">{s.category}</td>
                  <td className="py-3 px-4 tabular-nums text-slate-700">
                    کیفیت: {formatNumberFa(s.ratingQuality)} / ۵ · تحویل: {formatNumberFa(s.ratingDelivery)} / ۵
                  </td>
                  <td className="py-3 px-4 tabular-nums text-slate-600">{formatNumberFa(s.avgDelayDays)} روز</td>
                  <td className="py-3 px-4 tabular-nums font-semibold text-rose-700">{formatRial(s.balancePayableRial)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create PO Drawer */}
      <SlideDrawer open={poDrawer} onClose={() => setPoDrawer(false)} title="ثبت سفارش خرید مواد اولیه">
        <form onSubmit={handleCreatePo} className="space-y-4">
          {error && <div className="p-3 rounded-lg bg-rose-50 text-xs text-rose-800">{error}</div>}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">شماره سفارش خرید</label>
              <input type="text" required value={poNumber} onChange={(e) => setPoNumber(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">تأمین‌کننده</label>
              <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">ماده اولیه</label>
            <select value={rawMaterialId} onChange={(e) => setRawMaterialId(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white">
              {rawMaterials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} — {m.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">مقدار</label>
              <input type="number" min={1} required value={qty} onChange={(e) => setQty(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">قیمت واحد (ریال)</label>
              <input type="number" min={0} required value={unitPriceRial} onChange={(e) => setUnitPriceRial(Number(e.target.value))} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">تاریخ سفارش</label>
              <input type="text" required value={jalaliDate} onChange={(e) => setJalaliDate(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">موعد تحویل</label>
              <input type="text" required value={expectedJalaliDate} onChange={(e) => setExpectedJalaliDate(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">انقضای کالا</label>
              <input type="text" required value={expiryJalaliDate} onChange={(e) => setExpiryJalaliDate(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">شرایط پرداخت</label>
            <input type="text" required value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
          </div>
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <button type="button" onClick={() => setPoDrawer(false)} className="px-4 py-2 text-xs text-slate-600 rounded-lg hover:bg-slate-100">
              انصراف
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer">
              ثبت سفارش خرید
            </button>
          </div>
        </form>
      </SlideDrawer>

      {/* Supplier Drawer */}
      <SlideDrawer open={supDrawer} onClose={() => setSupDrawer(false)} title="ثبت تأمین‌کننده جدید">
        <form onSubmit={handleCreateSupplier} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">نام تأمین‌کننده / کشتارگاه</label>
            <input type="text" required value={supName} onChange={(e) => setSupName(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">رابط فروش</label>
              <input type="text" value={supContact} onChange={(e) => setSupContact(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">تلفن تماس</label>
              <input type="text" required value={supPhone} onChange={(e) => setSupPhone(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-code" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">حوزه تأمین</label>
            <input type="text" required value={supCategory} onChange={(e) => setSupCategory(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
          </div>
          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
            <button type="button" onClick={() => setSupDrawer(false)} className="px-4 py-2 text-xs text-slate-600 rounded-lg hover:bg-slate-100">
              انصراف
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer">
              ذخیره تأمین‌کننده
            </button>
          </div>
        </form>
      </SlideDrawer>
    </div>
  );
};
