import React, { useMemo, useState } from 'react';
import { Database, Download, ShieldCheck, Trash2, UserCog, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { updateExistingUserProfile, upsertRoleInvite } from '../services/erpService';
import { purgeIsolatedSandboxData, seedIsolatedSandboxData } from '../services/sandboxService';
import {
  DEPARTMENTS_FA,
  ROLE_DEFINITIONS,
  type AuditLog,
  type UserProfile,
  type UserRole,
} from '../types/erp';
import { exportToExcel, formatJalaliDisplay } from '../utils/jalali';
import { EmptyState, ExportActions, PageHeader, SlideDrawer, StatTile, StatusLabel } from '../components/ui/Primitives';

const ACTION_LABELS: Record<AuditLog['action'], string> = {
  create: 'ایجاد رکورد',
  update: 'ویرایش',
  status_change: 'تغییر وضعیت',
  delete: 'حذف',
  sandbox_seed: 'بارگذاری Sandbox',
  sandbox_purge: 'پاک‌سازی Sandbox',
};

const ALL_ROLES = Object.values(ROLE_DEFINITIONS);

export const AdminAuditModule: React.FC<{ mode: 'users' | 'audit' }> = ({ mode }) => {
  const { profile, isCeo, canViewFinancials } = useAuth();
  const data = useErpData();

  const [inviteDrawer, setInviteDrawer] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Invite form
  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invRole, setInvRole] = useState<UserRole>('production_lead');
  const [invDept, setInvDept] = useState(ROLE_DEFINITIONS.production_lead.departmentFa);
  const [invActive, setInvActive] = useState(true);

  // Edit user form
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('production_lead');
  const [editDept, setEditDept] = useState('');
  const [editActive, setEditActive] = useState(true);

  // Audit filters
  const [collectionFilter, setCollectionFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState<'all' | AuditLog['action']>('all');

  const collections = useMemo(() => {
    return Array.from(new Set(data.auditLogs.map((a) => a.entityCollection))).sort();
  }, [data.auditLogs]);

  const filteredLogs = useMemo(() => {
    return [...data.auditLogs]
      .filter((a) => (collectionFilter === 'all' ? true : a.entityCollection === collectionFilter))
      .filter((a) => (actionFilter === 'all' ? true : a.action === actionFilter))
      .sort((a, b) => b.jalaliDate.localeCompare(a.jalaliDate));
  }, [data.auditLogs, collectionFilter, actionFilter]);

  if (mode === 'users' && !isCeo) {
    return (
      <EmptyState
        title="دسترسی انحصاری مدیرعامل"
        description="تعریف کاربران کارخانه و تخصیص ۱۰ نقش سازمانی صرفاً در اختیار مدیرعامل است."
      />
    );
  }

  if (mode === 'audit' && !canViewFinancials) {
    return (
      <EmptyState
        title="دسترسی محدود به مدیریت ارشد"
        description="مشاهده تاریخچه تغییرات غیرقابل حذف (Audit Trail) و پشتیبان‌گیری سامانه برای مدیرعامل و مدیر مالی مجاز است."
      />
    );
  }

  const handleSaveInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);
    setMessage(null);
    const cleanEmail = invEmail.trim().toLowerCase();
    if (!cleanEmail.includes('@') || !invName.trim()) {
      setError('نشانی ایمیل گوگل معتبر و نام کامل کاربر الزامی است.');
      return;
    }
    setSaving(true);
    try {
      await upsertRoleInvite(profile, {
        email: cleanEmail,
        fullName: invName.trim(),
        role: invRole,
        department: invDept,
        isActive: invActive,
      });
      setInviteDrawer(false);
      setInvEmail('');
      setInvName('');
      setMessage(`دسترسی نقش «${ROLE_DEFINITIONS[invRole].labelFa}» برای ${cleanEmail} ثبت شد. پس از اولین ورود با گوگل فعال می‌شود.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت دعوت‌نامه کاربری.');
    } finally {
      setSaving(false);
    }
  };

  const openEditUser = (u: UserProfile) => {
    setError(null);
    setEditingUser(u);
    setEditName(u.fullName);
    setEditRole(u.role);
    setEditDept(u.department);
    setEditActive(u.isActive);
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !editingUser) return;
    setError(null);
    setMessage(null);
    setSaving(true);
    try {
      await updateExistingUserProfile(profile, editingUser, {
        fullName: editName.trim() || editingUser.fullName,
        role: editRole,
        department: editDept,
        isActive: editActive,
      });
      setEditingUser(null);
      setMessage(`پروفایل و سطح دسترسی «${editName}» با موفقیت بروزرسانی شد.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ویرایش کاربر.');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedSandbox = async () => {
    if (!profile) return;
    setError(null);
    setMessage(null);
    setSandboxBusy(true);
    try {
      await seedIsolatedSandboxData(profile);
      setMessage('مجموعه داده آزمایشی ایزوله (Sandbox) با موفقیت بارگذاری شد. تمام رکوردها با برچسب isTestData=true جدا شده‌اند.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری داده‌های آزمایشی.');
    } finally {
      setSandboxBusy(false);
    }
  };

  const handlePurgeSandbox = async () => {
    if (!profile) return;
    setError(null);
    setMessage(null);
    setSandboxBusy(true);
    try {
      const removed = await purgeIsolatedSandboxData(profile);
      setMessage(`تعداد ${removed.toLocaleString('fa-IR')} رکورد آزمایشی پاک‌سازی شد. داده‌های رسمی کارخانه کاملاً حفظ شدند.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در پاک‌سازی داده‌های آزمایشی.');
    } finally {
      setSandboxBusy(false);
    }
  };

  const handleFullJsonBackup = () => {
    const snapshot = {
      exportedAtIso: new Date().toISOString(),
      system: 'DARA IMS',
      dataMode: data.dataMode,
      counts: {
        products: data.products.length,
        rawMaterials: data.rawMaterials.length,
        productionBatches: data.productionBatches.length,
        salesOrders: data.salesOrders.length,
        salesInvoices: data.salesInvoices.length,
        financialTransactions: data.financialTransactions.length,
      },
      collections: {
        products: data.products,
        bomVersions: data.bomVersions,
        productCostings: data.productCostings,
        rawMaterials: data.rawMaterials,
        rawMaterialLots: data.rawMaterialLots,
        finishedGoodsLots: data.finishedGoodsLots,
        inventoryMovements: data.inventoryMovements,
        productionBatches: data.productionBatches,
        qcInspections: data.qcInspections,
        customers: data.customers,
        salesOrders: data.salesOrders,
        salesInvoices: data.salesInvoices,
        suppliers: data.suppliers,
        purchaseOrders: data.purchaseOrders,
        financialAccounts: data.financialAccounts,
        financialTransactions: data.financialTransactions,
        cheques: data.cheques,
        unitBudgets: data.unitBudgets,
        alerts: data.alerts,
        auditLogs: data.auditLogs,
      },
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dara-ims-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (mode === 'users') {
    return (
      <div className="space-y-6">
        <PageHeader
          title="مدیریت کاربران و ماتریس ۱۰ نقش کارخانه"
          meta={[
            'کنترل دسترسی در لایه پایگاه‌داده (RBAC)',
            `${data.users.length.toLocaleString('fa-IR')} کاربر فعال`,
            `${data.roleInvites.length.toLocaleString('fa-IR')} دعوت‌نامه`,
          ]}
          actions={
            <button
              type="button"
              onClick={() => {
                setError(null);
                setInviteDrawer(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              دعوت و تخصیص نقش کاربر جدید
            </button>
          }
        />

        {message && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl px-4 py-3">{message}</div>
        )}
        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl px-4 py-3">{error}</div>
        )}

        {/* Active Users */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">کاربران ثبت‌شده در سامانه</h2>
            <span className="text-xs text-slate-500">تغییر نقش یا غیرفعال‌سازی بلافاصله در قوانین امنیتی اعمال می‌شود</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">نام و نام خانوادگی</th>
                  <th className="py-3 px-4 font-semibold">ایمیل گوگل</th>
                  <th className="py-3 px-4 font-semibold">نقش سازمانی</th>
                  <th className="py-3 px-4 font-semibold">واحد</th>
                  <th className="py-3 px-4 font-semibold">دسترسی مالی</th>
                  <th className="py-3 px-4 font-semibold">وضعیت</th>
                  <th className="py-3 px-4 font-semibold">ویرایش</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.users.map((u) => {
                  const meta = ROLE_DEFINITIONS[u.role];
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-medium text-slate-900">{u.fullName}</td>
                      <td className="py-3 px-4 font-code text-xs text-slate-600">{u.email}</td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-800">{meta?.labelFa ?? u.role}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{u.department}</td>
                      <td className="py-3 px-4">
                        <StatusLabel
                          tone={meta?.canViewFinancials ? 'info' : 'neutral'}
                          label={meta?.canViewFinancials ? 'مجاز (محرمانه)' : 'مسدود'}
                        />
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel tone={u.isActive ? 'success' : 'danger'} label={u.isActive ? 'فعال' : 'غیرفعال'} />
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                        >
                          <UserCog className="w-3.5 h-3.5" />
                          تنظیم نقش
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pre-Assigned Role Invites */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">فهرست دعوت‌نامه‌های تخصیص نقش (پیش از اولین ورود)</h2>
          </div>
          {data.roleInvites.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              هنوز ایمیل پرسنل دیگری دعوت نشده است. از دکمه «دعوت و تخصیص نقش کاربر جدید» برای اضافه کردن ۱۰ نقش کارخانه استفاده کنید.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="py-3 px-4 font-semibold">ایمیل مجاز</th>
                    <th className="py-3 px-4 font-semibold">نام کاربر</th>
                    <th className="py-3 px-4 font-semibold">نقش تعیین‌شده</th>
                    <th className="py-3 px-4 font-semibold">واحد</th>
                    <th className="py-3 px-4 font-semibold">وضعیت دعوت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.roleInvites.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-code text-xs text-slate-800">{inv.email}</td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-900">{inv.fullName}</td>
                      <td className="py-3 px-4 text-xs text-slate-700">{ROLE_DEFINITIONS[inv.role]?.labelFa ?? inv.role}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{inv.department}</td>
                      <td className="py-3 px-4">
                        <StatusLabel tone={inv.isActive ? 'success' : 'neutral'} label={inv.isActive ? 'آماده ورود' : 'غیرفعال'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Role Security Matrix Reference */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <ShieldCheck className="w-4 h-4 text-rose-700" />
            <h3 className="text-sm font-semibold text-slate-900">ماتریس تفکیک محرمانگی نقش‌ها در کارخانه دارا</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {ALL_ROLES.map((r) => (
              <div key={r.key} className="border border-slate-200 rounded-lg p-3 bg-slate-50/50">
                <div className="font-semibold text-slate-900">{r.labelFa}</div>
                <div className="text-slate-500 mt-0.5">{r.departmentFa}</div>
                <div className="mt-2 text-[11px] text-slate-600">
                  مالی و بهای تمام‌شده: <strong>{r.canViewFinancials ? 'مجاز' : 'کاملاً مسدود'}</strong>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Invite Drawer */}
        <SlideDrawer
          open={inviteDrawer}
          onClose={() => setInviteDrawer(false)}
          title="دعوت و تخصیص نقش کاربر جدید"
          subtitle="ایمیل گوگل پرسنل را وارد کنید تا هنگام ورود، دقیقاً نقش تعیین‌شده فعال شود."
        >
          <form onSubmit={handleSaveInvite} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ایمیل گوگل کاربر</label>
              <input
                type="email"
                required
                dir="ltr"
                value={invEmail}
                onChange={(e) => setInvEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-code text-left"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نام و نام خانوادگی</label>
              <input
                type="text"
                required
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نقش سازمانی</label>
              <select
                value={invRole}
                onChange={(e) => {
                  const r = e.target.value as UserRole;
                  setInvRole(r);
                  setInvDept(ROLE_DEFINITIONS[r].departmentFa);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {ALL_ROLES.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.labelFa} ({r.departmentFa})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">واحد محل خدمت</label>
              <select
                value={invDept}
                onChange={(e) => setInvDept(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {DEPARTMENTS_FA.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={invActive}
                onChange={(e) => setInvActive(e.target.checked)}
                className="rounded border-slate-300"
              />
              دعوت‌نامه فعال باشد
            </label>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 text-sm font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'در حال ثبت...' : 'ذخیره دعوت‌نامه و تخصیص نقش'}
            </button>
          </form>
        </SlideDrawer>

        {/* Edit Existing User Drawer */}
        <SlideDrawer
          open={Boolean(editingUser)}
          onClose={() => setEditingUser(null)}
          title="تنظیم نقش و وضعیت کاربر"
          subtitle={editingUser?.email}
        >
          <form onSubmit={handleSaveUserEdit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نام کامل</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">نقش سازمانی</label>
              <select
                value={editRole}
                onChange={(e) => {
                  const r = e.target.value as UserRole;
                  setEditRole(r);
                  setEditDept(ROLE_DEFINITIONS[r].departmentFa);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {ALL_ROLES.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.labelFa}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">واحد سازمانی</label>
              <select
                value={editDept}
                onChange={(e) => setEditDept(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {DEPARTMENTS_FA.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
                className="rounded border-slate-300"
              />
              حساب کاربری فعال باشد
            </label>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 text-sm font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'در حال ذخیره...' : 'اعمال تغییرات دسترسی'}
            </button>
          </form>
        </SlideDrawer>
      </div>
    );
  }

  // Mode: Audit Trail, Backup & Sandbox Management
  return (
    <div className="space-y-6">
      <PageHeader
        title="تاریخچه غیرقابل حذف (Audit Trail)، پشتیبان‌گیری و مدیریت Sandbox"
        meta={['ثبت خودکار تمامی تغییرات عملیاتی و مالی', `${data.auditLogs.length.toLocaleString('fa-IR')} رویداد ثبت‌شده`]}
        actions={
          <>
            <ExportActions
              onExportExcel={() =>
                exportToExcel(
                  filteredLogs.map((l) => ({
                    تاریخ: l.jalaliDate,
                    کاربر: l.actorName,
                    نقش: ROLE_DEFINITIONS[l.actorRole]?.labelFa ?? l.actorRole,
                    عملیات: ACTION_LABELS[l.action],
                    بخش: l.entityCollection,
                    شناسه: l.entityLabel,
                    شرح: l.summary,
                    داده: l.isTestData ? 'آزمایشی' : 'رسمی',
                  })),
                  'dara-audit-logs',
                  'تاریخچه عملیات'
                )
              }
            />
            <button
              type="button"
              onClick={handleFullJsonBackup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              پشتیبان کامل JSON
            </button>
          </>
        }
      />

      {message && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl px-4 py-3">{message}</div>
      )}
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl px-4 py-3">{error}</div>
      )}

      {/* CEO Sandbox Controls */}
      {isCeo && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">محیط آزمایشی ایزوله (Sandbox Data Isolation)</h2>
            <p className="text-xs text-slate-600 mt-1 leading-6">
              برای آموزش پرسنل یا تست گزارش‌ها می‌توانید داده‌های نمونه استاندارد دی ۱۴۰۵ را با برچسب{' '}
              <span className="font-code">isTestData=true</span> بارگذاری کرده و هر زمان با یک کلیک بدون آسیب به داده‌های رسمی پاک‌سازی نمایید.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={sandboxBusy}
              onClick={handleSeedSandbox}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Database className="w-3.5 h-3.5" />
              بارگذاری داده آزمایشی
            </button>
            <button
              type="button"
              disabled={sandboxBusy || !data.hasTestData}
              onClick={handlePurgeSandbox}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              پاک‌سازی کامل داده‌های آزمایشی
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatTile label="کل رویدادهای ثبت‌شده" value={data.auditLogs.length.toLocaleString('fa-IR')} />
        <StatTile
          label="رویدادهای رسمی کارخانه"
          value={data.auditLogs.filter((l) => !l.isTestData).length.toLocaleString('fa-IR')}
          tone="positive"
        />
        <StatTile
          label="وضعیت داده‌های آزمایشی"
          value={data.hasTestData ? 'فعال (ایزوله)' : 'پاک‌سازی شده'}
          tone={data.hasTestData ? 'warning' : 'positive'}
        />
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3 no-print">
        <select
          value={collectionFilter}
          onChange={(e) => setCollectionFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
        >
          <option value="all">همه جداول و ماژول‌ها</option>
          {collections.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value as 'all' | AuditLog['action'])}
          className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
        >
          <option value="all">همه عملیات‌ها</option>
          {(Object.keys(ACTION_LABELS) as AuditLog['action'][]).map((k) => (
            <option key={k} value={k}>
              {ACTION_LABELS[k]}
            </option>
          ))}
        </select>
      </div>

      {/* Audit Logs Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredLogs.length === 0 ? (
          <EmptyState
            title="رویدادی در تاریخچه یافت نشد"
            description="با ثبت هر سند تولید، انبار، فروش، کنترل کیفیت یا مالی، تاریخچه غیرقابل حذف آن در اینجا ثبت می‌شود."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">تاریخ</th>
                  <th className="py-3 px-4 font-semibold">کاربر و نقش</th>
                  <th className="py-3 px-4 font-semibold">عملیات</th>
                  <th className="py-3 px-4 font-semibold">موجودیت / کد</th>
                  <th className="py-3 px-4 font-semibold">شرح رویداد</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatJalaliDisplay(log.jalaliDate)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-medium text-slate-900">{log.actorName}</div>
                      <div className="text-[11px] text-slate-500">
                        {ROLE_DEFINITIONS[log.actorRole]?.labelFa ?? log.actorRole}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        tone={
                          log.action === 'delete' || log.action === 'sandbox_purge'
                            ? 'danger'
                            : log.action === 'status_change'
                              ? 'warning'
                              : 'info'
                        }
                        label={ACTION_LABELS[log.action]}
                      />
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-medium text-slate-900">{log.entityLabel}</div>
                      <div className="text-[11px] font-code text-slate-400">{log.entityCollection}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 leading-5">
                      {log.summary}
                      {log.isTestData && <span className="mr-2 text-[11px] text-amber-700">(آزمایشی)</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
