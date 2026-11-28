import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error?.message || 'خطای غیرمنتظره در سامانه' };
  }

  componentDidCatch(error: Error) {
    console.error('DARA IMS ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'در پردازش یا دریافت اطلاعات خطایی رخ داد.';
      if (this.state.errorMessage.includes('Missing or insufficient permissions') || this.state.errorMessage.includes('permission-denied')) {
        friendly = 'سطح دسترسی حساب کاربری شما اجازه مشاهده یا تغییر این بخش محرمانه را نمی‌دهد.';
      }
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6" dir="rtl">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 text-right">
            <div className="flex items-center gap-3 text-rose-700 mb-3">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-base font-semibold text-slate-900">توقف موقت عملیات</h2>
            </div>
            <p className="text-sm text-slate-600 leading-7 mb-5">{friendly}</p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              بارگذاری مجدد سامانه
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
