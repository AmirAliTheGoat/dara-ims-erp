import React from 'react';
import { Lock, LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getTodayJalaliFullFa } from '../utils/jalali';

export const LoginScreen: React.FC = () => {
  const { firebaseUser, accessDeniedReason, authError, signInWithGoogle, logout, retryConnection } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row" dir="rtl">
      {/* Right Executive Identity Column */}
      <div className="lg:w-[44%] bg-slate-900 text-white p-8 sm:p-12 lg:p-16 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-lg text-white">
              د
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-white">فرآورده‌های گوشتی دارا</div>
              <div className="text-xs text-slate-400">سیستم مدیریت یکپارچه کارخانه (DARA IMS)</div>
            </div>
          </div>

          <h1 className="mt-14 text-2xl sm:text-3xl font-bold leading-relaxed text-white max-w-md">
            شفافیت کامل در تولید، انبار، فروش، کنترل کیفیت و حسابداری صنعتی
          </h1>
          <p className="mt-4 text-sm text-slate-300 leading-7 max-w-md">
            پلتفرم یکپارچه تصمیم‌گیری مدیرعامل و ثبت عملیات ۹ واحد کارخانه با تفکیک دقیق سطوح دسترسی، محاسبه خودکار بهای تمام‌شده، ردیابی بچ محصول و پشتیبانی از کار آفلاین.
          </p>
        </div>

        <div className="mt-12 pt-6 border-t border-slate-800 grid grid-cols-2 gap-6 text-xs">
          <div>
            <div className="text-slate-400">تاریخ امروز</div>
            <div className="mt-1 font-medium text-slate-200">{getTodayJalaliFullFa()}</div>
          </div>
          <div>
            <div className="text-slate-400">مبدأ رسمی ثبت اطلاعات</div>
            <div className="mt-1 font-medium text-slate-200">۱ دی ۱۴۰۵ · ریال</div>
          </div>
        </div>
      </div>

      {/* Left Sign-In Form Column */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-center gap-2.5 text-slate-900">
            <ShieldCheck className="w-5 h-5 text-rose-700" />
            <h2 className="text-lg font-bold">ورود به سامانه یکپارچه دارا</h2>
          </div>
          <p className="mt-2 text-sm text-slate-500 leading-6">
            برای ورود امن، از حساب گوگل تأییدشده خود استفاده کنید. سطح دسترسی شما به‌صورت خودکار در سطح پایگاه داده اعمال می‌شود.
          </p>

          {authError && (
            <div className="mt-5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 leading-6 space-y-2.5">
              <div>{authError}</div>
              {firebaseUser && (
                <button
                  type="button"
                  onClick={retryConnection}
                  className="inline-flex items-center justify-center px-3 py-1.5 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-md transition-colors cursor-pointer"
                >
                  تلاش مجدد برای اتصال
                </button>
              )}
            </div>
          )}

          {accessDeniedReason ? (
            <div className="mt-6 space-y-4">
              <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-6">
                <div className="font-semibold mb-1 flex items-center gap-1.5">
                  <Lock className="w-4 h-4 shrink-0" />
                  دسترسی مجاز نیست
                </div>
                {accessDeniedReason}
              </div>
              {firebaseUser && (
                <button
                  type="button"
                  onClick={logout}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  خروج و انتخاب حساب کاربری دیگر
                </button>
              )}
            </div>
          ) : (
            <div className="mt-8 space-y-4">
              <button
                type="button"
                onClick={signInWithGoogle}
                className="w-full inline-flex items-center justify-center gap-2.5 py-3 px-4 text-sm font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg transition-colors cursor-pointer"
              >
                ورود امن با حساب گوگل
              </button>
              <div className="pt-4 border-t border-slate-100 text-xs text-slate-500 leading-6">
                اطلاعات مالی، سود و زیان و بهای تمام‌شده صرفاً برای مدیرعامل و مدیر مالی قابل مشاهده است و در سطح سرور از دسترس واحدهای عملیاتی محافظت می‌شود.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
