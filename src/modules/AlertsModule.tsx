import React, { useMemo, useState } from 'react';
import { ArrowUpLeft, Check, CheckCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { updateAlertStatus } from '../services/erpService';
import type { AlertItem, ModuleKey } from '../types/erp';
import { exportToExcel, formatJalaliDisplay } from '../utils/jalali';
import { EmptyState, ExportActions, PageHeader, StatTile, StatusLabel } from '../components/ui/Primitives';

const VALID_MODULE_KEYS = new Set<ModuleKey>([
  'dashboard',
  'products',
  'costing',
  'production',
  'orders',
  'sales',
  'raw_warehouse',
  'fg_warehouse',
  'procurement',
  'qc',
  'finance',
  'budgets',
  'alerts',
  'users',
  'audit',
  'roadmap',
]);

export const AlertsModule: React.FC<{ onNavigate: (mod: ModuleKey) => void }> = ({ onNavigate }) => {
  const { profile, canAccessModule } = useAuth();
  const { alerts } = useErpData();

  const [severityFilter, setSeverityFilter] = useState<'all' | AlertItem['severity']>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AlertItem['status']>('open');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const open = alerts.filter((a) => a.status === 'open').length;
    const criticalOpen = alerts.filter((a) => a.status === 'open' && a.severity === 'critical').length;
    const acknowledged = alerts.filter((a) => a.status === 'acknowledged').length;
    const resolved = alerts.filter((a) => a.status === 'resolved').length;
    return { open, criticalOpen, acknowledged, resolved };
  }, [alerts]);

  const filtered = useMemo(() => {
    return [...alerts]
      .filter((a) => (severityFilter === 'all' ? true : a.severity === severityFilter))
      .filter((a) => (statusFilter === 'all' ? true : a.status === statusFilter))
      .sort((a, b) => {
        const sevOrder = { critical: 0, warning: 1, info: 2 };
        if (sevOrder[a.severity] !== sevOrder[b.severity]) return sevOrder[a.severity] - sevOrder[b.severity];
        return b.jalaliDate.localeCompare(a.jalaliDate);
      });
  }, [alerts, severityFilter, statusFilter]);

  const handleStatus = async (alert: AlertItem, next: AlertItem['status']) => {
    if (!profile) return;
    setUpdatingId(alert.id);
    try {
      await updateAlertStatus(profile, alert, next);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleExport = () => {
    exportToExcel(
      filtered.map((a) => ({
        سطح: a.severity === 'critical' ? 'بحرانی' : a.severity === 'warning' ? 'هشدار' : 'اطلاع‌رسانی',
        عنوان: a.title,
        توضیح: a.message,
        واحد: a.department,
        تاریخ: a.jalaliDate,
        وضعیت: a.status === 'open' ? 'باز' : a.status === 'acknowledged' ? 'مشاهده‌شده' : 'رفع‌شده',
      })),
      'dara-alerts',
      'هشدارهای مدیریتی'
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="مرکز هشدارهای مدیریتی و عملیاتی"
        meta={['پایش خودکار کمبود موجودی، انقضا، ضایعات، کیفیت و عبور از بودجه']}
        actions={<ExportActions onExportExcel={handleExport} />}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatTile
          label="هشدارهای بحرانی باز"
          value={stats.criticalOpen.toLocaleString('fa-IR')}
          tone={stats.criticalOpen > 0 ? 'critical' : 'positive'}
        />
        <StatTile
          label="کل هشدارهای باز"
          value={stats.open.toLocaleString('fa-IR')}
          tone={stats.open > 0 ? 'warning' : 'positive'}
        />
        <StatTile label="در دست پیگیری (مشاهده‌شده)" value={stats.acknowledged.toLocaleString('fa-IR')} />
        <StatTile label="رفع‌شده و مختومه" value={stats.resolved.toLocaleString('fa-IR')} tone="positive" />
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'open', label: 'باز' },
              { key: 'acknowledged', label: 'در دست پیگیری' },
              { key: 'resolved', label: 'رفع‌شده' },
              { key: 'all', label: 'همه وضعیت‌ها' },
            ] as const
          ).map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setStatusFilter(s.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                statusFilter === s.key ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value as 'all' | AlertItem['severity'])}
          className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
        >
          <option value="all">همه سطوح اهمیت</option>
          <option value="critical">بحرانی</option>
          <option value="warning">هشدار</option>
          <option value="info">اطلاع‌رسانی</option>
        </select>
      </div>

      {/* Alerts List */}
      {filtered.length === 0 ? (
        <EmptyState
          title="هشداری در این فیلتر وجود ندارد"
          description="تمام شاخص‌های تحت پایش در وضعیت عادی قرار دارند یا هشدارها رسیدگی شده‌اند."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {filtered.map((item) => {
            const targetMod = VALID_MODULE_KEYS.has(item.referenceModule as ModuleKey)
              ? (item.referenceModule as ModuleKey)
              : null;
            const canJump = targetMod && canAccessModule(targetMod);
            return (
              <div
                key={item.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusLabel
                      tone={item.severity === 'critical' ? 'danger' : item.severity === 'warning' ? 'warning' : 'info'}
                      label={item.severity === 'critical' ? 'بحرانی' : item.severity === 'warning' ? 'هشدار' : 'اطلاع‌رسانی'}
                    />
                    <span className="text-xs text-slate-400">·</span>
                    <span className="text-xs text-slate-600">{item.department}</span>
                    <span className="text-xs text-slate-400">·</span>
                    <span className="text-xs text-slate-500 tabular-nums">{formatJalaliDisplay(item.jalaliDate)}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                  <p className="text-xs text-slate-600 leading-6">{item.message}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
                  {canJump && (
                    <button
                      type="button"
                      onClick={() => onNavigate(targetMod)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                    >
                      بررسی در ماژول
                      <ArrowUpLeft className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {item.status === 'open' && (
                    <button
                      type="button"
                      disabled={updatingId === item.id}
                      onClick={() => handleStatus(item, 'acknowledged')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-lg cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      مشاهده شد
                    </button>
                  )}
                  {item.status !== 'resolved' && (
                    <button
                      type="button"
                      disabled={updatingId === item.id}
                      onClick={() => handleStatus(item, 'resolved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      رفع شد
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
