import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  Calculator,
  ClipboardList,
  Compass,
  Factory,
  FlaskConical,
  History,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  Search,
  ShoppingBag,
  Target,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useErpData } from '../context/ErpDataContext';
import { ROLE_DEFINITIONS, type ModuleKey } from '../types/erp';
import { getTodayJalaliFullFa } from '../utils/jalali';
import { OfflineIndicator, PWAInstallButton } from './ui/Primitives';

interface NavGroup {
  label: string;
  items: { key: ModuleKey; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'مدیریت کلان',
    items: [
      { key: 'dashboard', label: 'داشبورد مدیرعامل', icon: LayoutDashboard },
      { key: 'alerts', label: 'هشدارهای مدیریتی', icon: AlertTriangle },
    ],
  },
  {
    label: 'محصولات و بهای تمام‌شده',
    items: [
      { key: 'products', label: 'بانک محصولات و فرمولاسیون', icon: ClipboardList },
      { key: 'costing', label: 'قیمت تمام‌شده و سود', icon: Calculator },
    ],
  },
  {
    label: 'عملیات کارخانه',
    items: [
      { key: 'production', label: 'تولید و برنامه‌ریزی', icon: Factory },
      { key: 'orders', label: 'مدیریت سفارشات', icon: Truck },
      { key: 'sales', label: 'فروش و مشتریان', icon: BarChart3 },
      { key: 'raw_warehouse', label: 'انبار مواد اولیه', icon: Boxes },
      { key: 'fg_warehouse', label: 'انبار محصول نهایی', icon: PackageCheck },
      { key: 'procurement', label: 'خرید و تأمین‌کنندگان', icon: ShoppingBag },
      { key: 'qc', label: 'کنترل کیفیت و آزمایشگاه', icon: FlaskConical },
    ],
  },
  {
    label: 'مالی و بودجه',
    items: [
      { key: 'finance', label: 'مالی، حسابداری و چک‌ها', icon: Landmark },
      { key: 'budgets', label: 'بودجه‌ریزی و انحراف', icon: Target },
    ],
  },
  {
    label: 'امنیت و توسعه',
    items: [
      { key: 'users', label: 'مدیریت کاربران و دسترسی', icon: Users },
      { key: 'audit', label: 'تاریخچه و پشتیبان‌گیری', icon: History },
      { key: 'roadmap', label: 'واحدهای فاز ۵ و ۶', icon: Compass },
    ],
  },
];

export const MODULE_LABELS: Record<ModuleKey, string> = NAV_GROUPS.flatMap((g) => g.items).reduce(
  (acc, item) => {
    acc[item.key] = item.label;
    return acc;
  },
  {} as Record<ModuleKey, string>
);

export const AppShell: React.FC<{
  activeModule: ModuleKey;
  onSelectModule: (mod: ModuleKey) => void;
  children: React.ReactNode;
}> = ({ activeModule, onSelectModule, children }) => {
  const { profile, logout, canAccessModule, isCeo } = useAuth();
  const { alerts, hasTestData, dataMode, setDataMode, products, rawMaterials, productionBatches, salesOrders } = useErpData();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openAlertsCount = useMemo(() => alerts.filter((a) => a.status === 'open').length, [alerts]);

  const visibleGroups = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => canAccessModule(item.key)),
      })).filter((g) => g.items.length > 0),
    [canAccessModule]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: { label: string; sub: string; mod: ModuleKey }[] = [];
    products
      .filter((p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((p) => results.push({ label: `${p.code} — ${p.name}`, sub: 'بانک محصولات', mod: 'products' }));
    rawMaterials
      .filter((r) => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((r) => results.push({ label: `${r.code} — ${r.name}`, sub: 'انبار مواد اولیه', mod: 'raw_warehouse' }));
    productionBatches
      .filter((b) => b.batchNumber.toLowerCase().includes(q) || b.productName.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((b) => results.push({ label: `${b.batchNumber} — ${b.productName}`, sub: 'بچ تولید', mod: 'production' }));
    salesOrders
      .filter((o) => o.orderCode.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((o) => results.push({ label: `${o.orderCode} — ${o.customerName}`, sub: 'سفارش مشتری', mod: 'orders' }));
    return results;
  }, [searchQuery, products, rawMaterials, productionBatches, salesOrders]);

  const roleLabel = profile ? ROLE_DEFINITIONS[profile.role].labelFa : '';

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-slate-900 text-slate-200 select-none">
      {/* Brand Zone */}
      <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-rose-700 text-white font-bold text-base flex items-center justify-center shrink-0">
            د
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate">فرآورده‌های گوشتی دارا</div>
            <div className="text-[11px] text-slate-400 truncate">DARA IMS</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-lg"
          aria-label="بستن منو"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {visibleGroups.map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-2 text-[11px] font-medium text-slate-400">{group.label}</div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      onSelectModule(item.key);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-rose-700 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.key === 'alerts' && openAlertsCount > 0 && (
                      <span className="text-xs font-semibold tabular-nums text-amber-300">
                        {openAlertsCount.toLocaleString('fa-IR')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* User Profile Footer */}
      <div className="p-4 border-t border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">{profile?.fullName}</div>
            <div className="text-[11px] text-slate-400 truncate mt-0.5">{roleLabel}</div>
          </div>
          <button
            type="button"
            onClick={logout}
            title="خروج از سامانه"
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex" dir="rtl">
      {/* Desktop Right-Anchored Sidebar */}
      <aside className="hidden lg:block w-[260px] shrink-0 border-l border-slate-800 sticky top-0 h-screen no-print">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[270px] h-full shadow-xl">{renderSidebarContent()}</div>
          <div className="flex-1 bg-slate-900/50" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Bar */}
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -mr-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="باز کردن منو"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="text-slate-400 whitespace-nowrap hidden sm:inline">دارا IMS</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">{MODULE_LABELS[activeModule]}</span>
              <span className="text-slate-300 hidden md:inline">·</span>
              <span className="text-xs text-slate-500 hidden md:inline whitespace-nowrap">{getTodayJalaliFullFa()}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isCeo && hasTestData && (
              <div className="hidden xl:flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg text-xs">
                {(
                  [
                    { key: 'all', label: 'همه داده‌ها' },
                    { key: 'real', label: 'رسمی' },
                    { key: 'sandbox', label: 'آزمایشی' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setDataMode(m.key)}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      dataMode === m.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">جست‌وجوی سریع</span>
            </button>

            <PWAInstallButton />
          </div>
        </header>

        {/* Subtle Sandbox Separation Notice when Test Data is Visible */}
        {hasTestData && dataMode !== 'real' && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2 no-print">
            <span>
              توجه: داده‌های آزمایشی ایزوله (Sandbox) در نمایش فعلی فعال هستند و به‌صورت مستقل از داده‌های رسمی کارخانه برچسب‌گذاری شده‌اند.
            </span>
            {isCeo && (
              <button
                type="button"
                onClick={() => setDataMode('real')}
                className="font-semibold underline hover:text-amber-950 whitespace-nowrap cursor-pointer"
              >
                نمایش فقط داده‌های رسمی
              </button>
            )}
          </div>
        )}

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      {/* Quick Global Search Dialog */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-start justify-center pt-20 p-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-200">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جست‌وجوی کد محصول، شماره بچ، ماده اولیه یا سفارش..."
                className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              {searchQuery.trim() === '' ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  کد محصول (PRD)، شماره بچ (BCH)، ماده اولیه (RM) یا شماره سفارش (ORD) را وارد کنید.
                </div>
              ) : searchResults.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">نتیجه‌ای یافت نشد.</div>
              ) : (
                searchResults.map((res, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      onSelectModule(res.mod);
                      setSearchOpen(false);
                      setSearchQuery('');
                    }}
                    className="w-full px-4 py-3 text-right hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors"
                  >
                    <span className="text-sm font-medium text-slate-900 truncate">{res.label}</span>
                    <span className="text-xs text-slate-500 shrink-0">{res.sub}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
};
