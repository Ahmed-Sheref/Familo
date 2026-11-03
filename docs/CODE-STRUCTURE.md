# تنظيم كود FAMILO

الكود مقسم حسب مسؤولية كل جزء. أسماء الملفات تشرح محتواها؛ لا يوجد ملف `models/index.ts` يجمع تعريفات النظام كله.

## الخلفية

```text
backend/src/
├── models/
│   ├── student.model.ts                 بيانات الطالب
│   ├── group.model.ts                   المجموعة
│   ├── enrollment.model.ts              اشتراك الطالب في مجموعة أو درس فردي
│   ├── lesson-session.model.ts          موعد الحصة، مدتها وموادها
│   ├── attendance.model.ts              حضور كل طالب
│   ├── subscription.model.ts            دورة الحصص أو الترم
│   ├── invoice.model.ts                 المستحقات
│   ├── payment.model.ts                 الدفعات
│   ├── payment-reversal.model.ts        تصحيح الدفعات
│   ├── attendance-correction.model.ts   تصحيح الحضور
│   ├── lesson-credit-transaction.model.ts  سجل خصم وإضافة الحصص
│   ├── teacher-settings.model.ts       إعدادات المدرس
│   ├── user.model.ts                    حساب الدخول
│   ├── audit-log.model.ts               سجل العمليات
│   ├── model-fields.ts                  الحقول المشتركة
│   ├── create-model.ts                  إنشاء مخطط Mongoose بنفس الإعدادات
│   └── model-registry.ts                قائمة الموديلات للتشغيل والنسخ الاحتياطي
├── routes/
│   ├── api-router.ts                    الدخول وتجميع المسارات المحمية
│   ├── schedule-router.ts               الجدول وتأجيل المواعيد
│   ├── lesson-register-router.ts        سجل الحصص والحضور
│   ├── billing-router.ts                الدفعات والفواتير والدورات
│   ├── reports-router.ts                التقارير وتصديرها
│   ├── students-router.ts               الطلاب والتسجيلات
│   ├── workspace-router.ts              الإعدادات والتنبيهات والنسخ الاحتياطي
│   └── resource-router.ts               قراءة القوائم المشتركة
├── services/
│   ├── lesson-register.service.ts       حفظ الحصة واحتساب الدورة
│   ├── lesson-schedule.service.ts       حجز وتعديل وتأجيل المواعيد
│   ├── weekly-timetable.service.ts      حفظ الجدول الأسبوعي
│   ├── schedule-conflicts.ts            التحقق من تعارض المواعيد
│   ├── lesson-feedback.ts               ملخص عدد الحصص بعد الحفظ
│   ├── attendance-corrections.service.ts  أثر تصحيح الحضور
│   ├── payments.service.ts              تسجيل وتصحيح الدفعات
│   ├── reports.service.ts               أرقام التقارير وفلترتها
│   ├── report-export.ts                 أعمدة التقرير المقروءة
│   ├── csv-export.ts                    إنشاء CSV وحماية خلاياه
│   ├── workspace-access.ts              التحقق من مالك السجلات
│   └── workspace-backups.service.ts     النسخ الاحتياطي والاستعادة
└── validators/
    ├── request-schemas.ts               شروط بيانات الطلبات
    └── lesson-content.ts                شروط المواد المتعددة
```

المسارات تستقبل الطلب وتتحقق من بياناته، والخدمة تنفذ قواعد العمل، والموديل يحدد شكل التخزين. تعريف كل موديل موجود في ملفه؛ `model-registry.ts` يجمع مراجع الموديلات فقط عند تشغيل الخادم أو إنشاء نسخة احتياطية.

أسماء مجموعات MongoDB وواجهات API محفوظة؛ تنظيم ملفات المصدر لا يغيّر هوية السجلات الموجودة.

## الواجهة

```text
frontend/src/
├── pages/
│   ├── Home.tsx                        الرئيسية
│   ├── Schedule.tsx                    جدول الحصص
│   ├── WeeklyPlanner.tsx               إدارة الأسبوع والحفظ المجمع
│   ├── LessonRegister.tsx              قائمة المجموعات والطلاب الفردي
│   ├── LearningRecordDetails.tsx       حصص وحضور المجموعة أو الطالب
│   ├── Revenue.tsx                     حسابات الطلاب والإيرادات
│   ├── Reports.tsx                     صفحة التقارير
│   └── Settings.tsx                    الإعدادات
├── features/
│   ├── schedule/
│   │   ├── WeekAgenda.tsx              عرض الأيام والمواعيد المحفوظة والمقترحة
│   │   ├── WeeklyBookingForm.tsx       إضافة وتعديل المواعيد داخل اليوم
│   │   ├── MonthCalendar.tsx           نظرة شهرية وفتح حصص اليوم
│   │   ├── planner-availability.ts     التعارضات والأوقات المقترحة
│   │   ├── planner-types.ts            أنواع المواعيد وحالة التعديل
│   │   ├── prepare-schedule-target.ts  تجهيز سجل الطالب أو المجموعة
│   │   └── useScheduleTargets.ts       المجموعات والطلاب المتاحون للحجز
│   ├── lesson-register/
│   │   ├── CreateLearningRecordForm.tsx
│   │   ├── AddStudentToRecordForm.tsx
│   │   ├── RecordLessonForm.tsx
│   │   ├── EditBillingRulesForm.tsx
│   │   ├── RecordCyclePaymentForm.tsx
│   │   ├── CycleProgress.tsx
│   │   ├── LessonMark.tsx
│   │   └── useLearningRecords.ts
│   ├── revenue/
│   │   ├── StudentAccountPanel.tsx
│   │   ├── RecordReceiptForm.tsx
│   │   ├── CycleDetails.tsx
│   │   └── account-timeline.ts
│   └── reports/
│       ├── ReportFilters.tsx
│       ├── ReportCharts.tsx
│       ├── report-columns.tsx
│       ├── report-period.ts
│       └── download-report.ts
├── components/
│   ├── SubjectFields.tsx               اختيار مادة أو أكثر
│   └── ScheduleActions.tsx             التأجيل والإلغاء والتعويض
├── types/app-types.ts                  الأنواع المشتركة
└── i18n/translations.ts                تبديل اللغة وترجمة النصوص
```

الصفحة تجمع أجزاء الميزة، والفورم مسؤول عن إدخال البيانات فقط. الرسوم البيانية محملة عند الحاجة، والجدول والتقارير لا يعرضان أرقامًا تجريبية عند خلو الحساب.

## ثوابت العمل المهمة

- الحصة ذات الثلاث مواد تُحسب مرة واحدة. المدة والمواد منفصلتان عن عداد الحصص.
- التأجيل مع موعد بديل يحفظ الحصة المؤجلة والموعد الجديد في معاملة واحدة. التعارض يرجع العملية كلها للخلف.
- إيرادات المجموعة تُحسب من توزيع الدفعات على فواتيرها؛ لا ينسب التقرير الدفعة كلها إلى كل مجموعة.
- البيانات القديمة التي تحتوي مادة واحدة تظل صالحة. `subjects` حقل إضافي اختياري.
- القيمة التقنية للتوقيت السعودي هي `Asia/Riyadh`، والعرض للمدرس هو «السعودية — الرياض».

## تنسيق الكود

ملفات الاختبارات في `backend/tests` واختبارات المتصفح في `tests/browser`. إنشاء بيانات التجربة منفصل في `backend/src/demo-data`، والخدمات الخاصة بالبرنامج في `backend/src/services`.

أربع مسافات لكل مستوى. أقواس الدوال والبلوكات والكائنات متعددة الأسطر في سطر مستقل، مع إبقاء الـimports والتعبيرات الصغيرة مختصرة. منسّق `scripts/format-code.cjs` يكمل تنسيق dprint للكائنات الطويلة ويحافظ على صحة `return` باستخدام الأقواس الدائرية:

```ts
import { Student } from '../models/student.model.js';

export async function findStudent(owner: string, id: string) {
    const student = await Student.findOne({ owner, _id: id });
    if (!student) {
        throw new Error('Student not found');
    }
    return student;
}
```

`npm run format` يطبق الأسلوب، و`npm run format:check` يتحقق منه. إعداداته في `dprint.json` و`.editorconfig`.
