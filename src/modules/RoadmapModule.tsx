import React from 'react';
import {
  Building2,
  Flame,
  HardHat,
  MessageSquareWarning,
  ShieldAlert,
  TrendingUp,
  Truck,
  UsersRound,
  Wrench,
} from 'lucide-react';
import { PageHeader, StatusLabel } from '../components/ui/Primitives';

interface PlannedModule {
  phase: string;
  title: string;
  department: string;
  icon: React.ComponentType<{ className?: string }>;
  capabilities: string[];
  integrationPoint: string;
}

const PLANNED_MODULES: PlannedModule[] = [
  {
    phase: 'فاز ۵',
    title: 'واحد فنی، ماشین‌آلات و تعمیرات پیشگیرانه (CMMS)',
    department: 'واحد فنی و تعمیرات',
    icon: Wrench,
    capabilities: [
      'شناسنامه کامل دستگاه‌های خط تولید (کاتر، پرکن، دودپز، تونل انجماد، سردخانه‌ها)',
      'برنامه سرویس دوره‌ای (PM)، ثبت خرابی اضطراری و مدیریت انبار قطعات یدکی',
      'محاسبه شاخص MTBF، ساعت کارکرد واقعی و هزینه نگهداری هر دستگاه',
    ],
    integrationPoint: 'متصل به توقفات ثبت‌شده در ماژول تولید و مراکز هزینه در ماژول مالی',
  },
  {
    phase: 'فاز ۵',
    title: 'ترابری، ناوگان یخچالی و لجستیک پخش',
    department: 'واحد ترابری',
    icon: Truck,
    capabilities: [
      'پرونده خودروهای یخچال‌دار، رانندگان، مسیرها و کنترل دمای زنجیره سرد در حمل',
      'ثبت هزینه سوخت، تعمیرات ناوگان، بیمه و معاینه فنی',
      'محاسبه هزینه حمل به ازای هر کیلوگرم محصول تحویلی',
    ],
    integrationPoint: 'متصل به مرحله «ارسال‌شده» در سفارشات و سرفصل هزینه ترابری در مالی',
  },
  {
    phase: 'فاز ۵',
    title: 'منابع انسانی، حضور و غیاب و حقوق محرمانه',
    department: 'مدیریت عامل و مالی (کاملاً محرمانه)',
    icon: UsersRound,
    capabilities: [
      'پرونده پرسنلی، قراردادها، شیفت کاری، اضافه‌کار، مرخصی و ارزیابی عملکرد',
      'محاسبه حقوق، مزایا، بیمه، عیدی و سنوات با تفکیک دستمزد مستقیم و غیرمستقیم',
    ],
    integrationPoint: 'متصل به دستمزد مستقیم در ماژول قیمت تمام‌شده و سرفصل حقوق در دفتر مالی',
  },
  {
    phase: 'فاز ۵',
    title: 'اموال، دارایی‌های ثابت و استهلاک',
    department: 'واحد مالی و اداری',
    icon: Building2,
    capabilities: [
      'پلاک‌کوبی و ثبت تمام ماشین‌آلات، سردخانه‌ها، تجهیزات آزمایشگاه و خودروها',
      'محاسبه استهلاک ماهانه و سالانه و تخصیص خودکار به سربار تولید',
    ],
    integrationPoint: 'متصل به سرفصل سربار کارخانه در محاسبه بهای تمام‌شده',
  },
  {
    phase: 'فاز ۵',
    title: 'پایش انرژی، آب، برق، گاز و دمای سردخانه‌ها',
    department: 'واحد فنی و کنترل کیفیت',
    icon: Flame,
    capabilities: [
      'ثبت روزانه و ماهانه کنتور برق، گاز، آب و سوخت با هشدار مصرف غیرعادی',
      'ثبت لاگ دمای سردخانه‌های بالای صفر و زیر صفر با هشدار لحظه‌ای افت برودت',
    ],
    integrationPoint: 'متصل به هزینه انرژی در بهای تمام‌شده و مرکز هشدارهای مدیریتی',
  },
  {
    phase: 'فاز ۵',
    title: 'ایمنی، بهداشت محیط و استانداردهای غذایی (HSE / HACCP)',
    department: 'واحد کنترل کیفیت و فنی',
    icon: HardHat,
    capabilities: [
      'چک‌لیست روزانه شست‌وشو و گندزدایی (CIP)، بهداشت فردی و ممیزی سالن تولید',
      'ثبت حوادث شغلی، اقدامات اصلاحی و مستندات ممیزی سازمان غذا و دارو',
    ],
    integrationPoint: 'متصل به پرونده بچ‌های تولید و مرکز هشدارها',
  },
  {
    phase: 'فاز ۵',
    title: 'شکایات مشتریان، مرجوعی و اقدامات اصلاحی (CAPA)',
    department: 'واحد فروش و کنترل کیفیت',
    icon: MessageSquareWarning,
    capabilities: [
      'ثبت شکایت مشتری به تفکیک شماره بچ و پیگیری ریشه‌ای تا خط تولید و مواد اولیه',
      'ثبت علت مرجوعی، محاسبه زیان مرجوعی و پیگیری اقدام اصلاحی و پیشگیرانه',
    ],
    integrationPoint: 'متصل به ردیابی انتها به انتهای بچ در انبار محصول نهایی و آزمایشگاه QC',
  },
  {
    phase: 'فاز ۶',
    title: 'پیش‌بینی فروش، نقدینگی و نیاز مواد اولیه (مبتنی بر داده واقعی)',
    department: 'مدیریت عامل و مالی',
    icon: TrendingUp,
    capabilities: [
      'تحلیل روند واقعی فروش ۱۲۰ محصول، فصلی‌بودن تقاضا و پیشنهاد برنامه تولید ماه آینده',
      'پیش‌بینی نیاز خرید مواد اولیه بر اساس فرمولاسیون (BOM) و نقطه سفارش انبار',
      'پیش‌بینی جریان نقدینگی ۳۰ تا ۹۰ روز آینده بر اساس سررسید چک‌ها و مطالبات',
    ],
    integrationPoint: 'فعال‌سازی بر پایه داده‌های واقعی انباشته‌شده از ۱ دی ۱۴۰۵ به بعد',
  },
];

export const RoadmapModule: React.FC = () => {
  return (
    <div className="space-y-6">
      <PageHeader
        title="نقشه توسعه واحدهای فاز ۵ و ۶ (معماری یکپارچه دارا)"
        meta={['فازهای ۱ تا ۴ عملیاتی و فعال', 'آماده توسعه ماژولار روی پایگاه‌داده و RBAC فعلی']}
      />

      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">اصل یکپارچگی بدون جزیره‌سازی داده</h2>
            <p className="text-xs text-slate-600 mt-1 leading-6">
              تمامی ماژول‌های زیر روی همین هسته واحد (کد محصول، شماره بچ، مراکز هزینه، تقویم شمسی و ماتریس ۱۰ نقش امنیتی) اضافه خواهند شد و هیچ داده آزمایشی یا جعلی در آن‌ها نمایش داده نمی‌شود.
            </p>
          </div>
        </div>
        <StatusLabel tone="info" label="آماده استقرار در مرحله بعد" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PLANNED_MODULES.map((mod) => {
          const Icon = mod.icon;
          return (
            <div key={mod.title} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">{mod.title}</h3>
                      <div className="text-[11px] text-slate-500">{mod.department}</div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-rose-700 whitespace-nowrap">{mod.phase}</span>
                </div>

                <ul className="space-y-1.5 text-xs text-slate-600 list-disc pr-4 leading-6">
                  {mod.capabilities.map((cap, idx) => (
                    <li key={idx}>{cap}</li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500">
                <span className="font-semibold text-slate-700">نقطه اتصال یکپارچه: </span>
                {mod.integrationPoint}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
