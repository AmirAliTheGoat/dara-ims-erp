/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErpDataProvider } from './context/ErpDataContext';
import { AdminAuditModule } from './modules/AdminAuditModule';
import { AlertsModule } from './modules/AlertsModule';
import { BudgetsModule } from './modules/BudgetsModule';
import { CostingModule } from './modules/CostingModule';
import { ExecutiveDashboard } from './modules/ExecutiveDashboard';
import { FinanceModule } from './modules/FinanceModule';
import { FinishedWarehouseModule } from './modules/FinishedWarehouseModule';
import { OrdersSalesModule } from './modules/OrdersSalesModule';
import { ProcurementModule } from './modules/ProcurementModule';
import { ProductionModule } from './modules/ProductionModule';
import { ProductsBomModule } from './modules/ProductsBomModule';
import { QcLabModule } from './modules/QcLabModule';
import { RawWarehouseModule } from './modules/RawWarehouseModule';
import { RoadmapModule } from './modules/RoadmapModule';
import { ROLE_DEFINITIONS, type ModuleKey } from './types/erp';

const AuthenticatedWorkspace: React.FC = () => {
  const { profile, loading, canAccessModule } = useAuth();
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');

  useEffect(() => {
    if (!profile) return;
    const defaultMod = ROLE_DEFINITIONS[profile.role].defaultModule;
    setActiveModule((prev) => (ROLE_DEFINITIONS[profile.role].allowedModules.includes(prev) ? prev : defaultMod));
  }, [profile]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center" dir="rtl">
        <div className="w-11 h-11 rounded-xl bg-rose-700 text-white font-bold text-xl flex items-center justify-center mb-4">
          د
        </div>
        <div className="text-sm font-semibold text-slate-900">سیستم مدیریت یکپارچه کارخانه فرآورده‌های گوشتی دارا</div>
        <div className="text-xs text-slate-500 mt-1.5">در حال بررسی هویت، سطح دسترسی و همگام‌سازی داده‌ها...</div>
      </div>
    );
  }

  if (!profile) {
    return <LoginScreen />;
  }

  const safeModule: ModuleKey = canAccessModule(activeModule)
    ? activeModule
    : ROLE_DEFINITIONS[profile.role].defaultModule;

  const renderModule = () => {
    switch (safeModule) {
      case 'dashboard':
        return <ExecutiveDashboard onNavigate={setActiveModule} />;
      case 'products':
        return <ProductsBomModule />;
      case 'costing':
        return <CostingModule />;
      case 'production':
        return <ProductionModule />;
      case 'orders':
        return <OrdersSalesModule mode="orders" />;
      case 'sales':
        return <OrdersSalesModule mode="sales" />;
      case 'raw_warehouse':
        return <RawWarehouseModule />;
      case 'fg_warehouse':
        return <FinishedWarehouseModule />;
      case 'procurement':
        return <ProcurementModule />;
      case 'qc':
        return <QcLabModule />;
      case 'finance':
        return <FinanceModule />;
      case 'budgets':
        return <BudgetsModule />;
      case 'alerts':
        return <AlertsModule onNavigate={setActiveModule} />;
      case 'users':
        return <AdminAuditModule mode="users" />;
      case 'audit':
        return <AdminAuditModule mode="audit" />;
      case 'roadmap':
        return <RoadmapModule />;
      default:
        return <ExecutiveDashboard onNavigate={setActiveModule} />;
    }
  };

  return (
    <ErpDataProvider>
      <AppShell activeModule={safeModule} onSelectModule={setActiveModule}>
        {renderModule()}
      </AppShell>
    </ErpDataProvider>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AuthenticatedWorkspace />
      </AuthProvider>
    </ErrorBoundary>
  );
}
