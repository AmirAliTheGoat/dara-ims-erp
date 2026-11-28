import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Printer,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../../hooks/usePWA';

export const PageHeader: React.FC<{
  title: string;
  meta?: string[];
  actions?: React.ReactNode;
}> = ({ title, meta, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 mb-6 border-b border-slate-200">
    <div>
      <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{title}</h1>
      {meta && meta.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          {meta.map((item, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <span aria-hidden="true">·</span>}
              <span>{item}</span>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">{actions}</div>}
  </div>
);

export const StatTile: React.FC<{
  label: string;
  value: string;
  subtext?: string;
  tone?: 'default' | 'positive' | 'warning' | 'critical';
  onClick?: () => void;
}> = ({ label, value, subtext, tone = 'default', onClick }) => {
  const valueTone =
    tone === 'positive'
      ? 'text-emerald-700'
      : tone === 'warning'
        ? 'text-amber-700'
        : tone === 'critical'
          ? 'text-rose-700'
          : 'text-slate-900';

  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`w-full text-right bg-white border border-slate-200 rounded-xl p-4 transition-colors ${
        onClick ? 'hover:border-slate-300 hover:bg-slate-50/70 cursor-pointer focus-visible:outline-2 focus-visible:outline-rose-700' : ''
      }`}
    >
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-2 text-lg sm:text-xl font-bold tabular-nums tracking-tight ${valueTone}`}>{value}</div>
      {subtext && <div className="mt-1 text-xs text-slate-500 tabular-nums truncate">{subtext}</div>}
    </Tag>
  );
};

export const StatusLabel: React.FC<{
  tone: 'success' | 'warning' | 'danger' | 'neutral' | 'info';
  label: string;
}> = ({ tone, label }) => {
  const styles = {
    success: 'text-emerald-700',
    warning: 'text-amber-700',
    danger: 'text-rose-700',
    info: 'text-sky-700',
    neutral: 'text-slate-600',
  }[tone];

  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'warning'
        ? Clock
        : tone === 'danger'
          ? XCircle
          : AlertCircle;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${styles}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="bg-white border border-slate-200 rounded-xl py-12 px-6 text-center">
    <h3 className="text-base font-semibold text-slate-900">{title}</h3>
    <p className="mt-2 text-sm text-slate-500 max-w-md mx-auto leading-6">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-5 inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg transition-colors whitespace-nowrap"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const SlideDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="w-full max-w-xl bg-white h-full border-r border-slate-200 flex flex-col shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
};

export const ExportActions: React.FC<{
  onExportExcel: () => void;
  onPrint?: () => void;
}> = ({ onExportExcel, onPrint }) => (
  <div className="flex items-center gap-2 no-print">
    <button
      type="button"
      onClick={onExportExcel}
      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
    >
      <Download className="w-3.5 h-3.5" />
      خروجی Excel
    </button>
    <button
      type="button"
      onClick={onPrint ?? (() => window.print())}
      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
    >
      <Printer className="w-3.5 h-3.5" />
      چاپ / PDF
    </button>
  </div>
);

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        نصب اپلیکیشن
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          نصب در iOS
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-6 text-right">
              <h3 className="text-base font-semibold text-slate-900">نصب سامانه دارا در آیفون و آیپد</h3>
              <p className="mt-2 text-sm text-slate-600 leading-7">
                ۱. دکمه <strong>Share</strong> را در نوار پایین مرورگر Safari لمس کنید.
                <br />
                ۲. گزینه <strong>Add to Home Screen</strong> را انتخاب نمایید.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full py-2 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                بستن
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-medium text-white shadow-lg no-print">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>حالت آفلاین فعال است — اطلاعات ثبت‌شده پس از اتصال همگام‌سازی می‌شوند.</span>
    </div>
  );
};
