import { DateTime } from 'luxon';
import { useAction, useAll, useSettings } from '../hooks/useData';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';
import { send } from '../services/api';
import type { RecordData } from '../types/app-types';
import { date, labels, localInput, money, refId, toISO } from '../utils/format';
import { DEFAULT_TIMEZONE } from '../utils/timezone';
import { type Field, RecordForm } from './RecordForm';
import { ErrorState, Spinner } from './UI';
export const studentFields: Field[] = [
    {
        name: 'fullName',
        label: 'اسم الطالب',
        required: true,
        hint: 'يكفي الاسم الذي تعرف به الطالب، مثل عمر.',
    },
    { name: 'phone', label: 'رقم الهاتف (اختياري)', type: 'tel' },
    { name: 'guardianName', label: 'اسم ولي الأمر', advanced: true },
    { name: 'guardianPhone', label: 'هاتف ولي الأمر', type: 'tel', advanced: true },
    { name: 'email', label: 'البريد الإلكتروني', type: 'email', advanced: true },
    { name: 'address', label: 'العنوان', advanced: true },
    {
        name: 'status',
        advanced: true,
        label: 'الحالة',
        type: 'select',
        required: true,
        options: ['active', 'inactive', 'archived'].map((v) => ({ value: v, label: labels[v] })),
    },
    { name: 'registrationDate', label: 'تاريخ التسجيل', type: 'date', advanced: true },
    { name: 'notes', label: 'ملاحظات', type: 'textarea', advanced: true },
];
export function StudentForm({ student, onClose }: { student?: RecordData; onClose: () => void; })
{
    useLanguage();
    const { run } = useAction();
    const { data: config } = useSettings();
    return (
        <RecordForm
            title={student ? tr('تعديل بيانات الطالب') : tr('إضافة طالب جديد')}
            fields={studentFields}
            defaults={
            {
                ...student,
                status: student?.status ?? 'active',
                registrationDate: DateTime.fromISO(student?.registrationDate ?? new Date().toISOString())
                    .setZone(config?.timezone ?? DEFAULT_TIMEZONE)
                    .toISODate(),
            }}
            onClose={onClose}
            onSave={(v) =>
                run(() =>
                    send(student ? `/students/${student._id}` : '/students', student ? 'PUT' : 'POST',
                    {
                        ...v,
                        registrationDate: v.registrationDate
                            ? toISO(v.registrationDate, config?.timezone)
                            : undefined,
                    })
                )}
        />
    );
}
export function EnrollmentForm({
    student,
    group,
    subject,
    onClose,
}: {
    student?: string;
    group?: string;
    subject?: string;
    onClose: () => void;
})
{
    useLanguage();
    const students = useAll('students', { status: 'active' });
    const groups = useAll('groups', { status: 'active' });
    const { run } = useAction();
    if (students.isPending || groups.isPending)
    {
        return <Spinner />;
    }
    if (students.error || groups.error)
    {
        return <ErrorState error={students.error ?? groups.error} />;
    }
    return (
        <RecordForm
            title={tr('تسجيل الطالب في مادة أو مجموعة')}
            onClose={onClose}
            defaults={{ student, group, subject }}
            fields={[
                {
                    name: 'student',
                    label: tr('الطالب'),
                    type: 'select',
                    required: true,
                    options: students.data?.map((s) => ({ value: s._id, label: s.fullName })),
                },
                {
                    name: 'group',
                    label: tr('المجموعة (اختياري للفردي)'),
                    type: 'select',
                    options: groups.data?.map((g) => ({ value: g._id, label: g.name })),
                },
                { name: 'subject', label: tr('المادة') },
            ]}
            onFieldChange={(name, value, set) =>
            {
                if (name === 'group' && value)
                {
                    set('subject', groups.data?.find((g) => g._id === value)?.subject ?? '');
                }
            }}
            onSave={(v) =>
                run(() =>
                    send('/enrollments', 'POST', { ...v, group: v.group || undefined, status: 'active' })
                )}
        />
    );
}
export function SubscriptionForm({
    previous,
    student,
    onClose,
}: {
    previous?: RecordData;
    student?: string;
    onClose: () => void;
})
{
    useLanguage();
    const enrollments = useAll('enrollments', { status: 'active', student });
    const plans = useAll('subscription-plans', { active: true });
    const { run } = useAction();
    const { data: config } = useSettings();
    if (enrollments.isPending || plans.isPending)
    {
        return <Spinner />;
    }
    if (enrollments.error || plans.error)
    {
        return <ErrorState error={enrollments.error ?? plans.error} />;
    }
    const zone = config?.timezone ?? DEFAULT_TIMEZONE;
    const start = previous
        ? DateTime.fromISO(previous.endsAt).setZone(zone).plus({ days: 1 }).startOf('day')
        : DateTime.now().setZone(zone).startOf('day');
    const fields: Field[] = [
        {
            name: 'enrollment',
            label: tr('تسجيل الطالب'),
            type: 'select',
            required: true,
            full: true,
            options: enrollments.data?.map((e) => (
                {
                    value: e._id,
                    label: `${e.student?.fullName} · ${e.subject} · ${e.group?.name ?? tr('فردي')}`,
                }
            )),
        },
        {
            name: 'plan',
            label: tr('خطة جاهزة (اختياري)'),
            type: 'select',
            options: plans.data?.map((p) => (
                { value: p._id, label: `${p.name} · ${money(p.price, config?.currency)}` }
            )),
        },
        {
            name: 'type',
            label: tr('نوع الاشتراك'),
            type: 'select',
            required: true,
            options: ['monthly', 'term'].map((v) => ({ value: v, label: labels[v] })),
        },
        { name: 'termName', label: tr('اسم الفصل الدراسي'), showWhen: { name: 'type', value: 'term' } },
        {
            name: 'quota',
            label: tr('عدد الحصص'),
            type: 'number',
            min: 1,
            nullable: true,
            hint: tr('اتركه فارغاً للفصل غير المحدود فقط'),
        },
        { name: 'startsAt', label: tr('بداية الاشتراك'), type: 'date', required: true },
        { name: 'endsAt', label: tr('نهاية الاشتراك'), type: 'date', required: true },
        {
            name: 'price',
            label: tr('السعر ({0})', { '0': config?.currency ?? 'SAR' }),
            type: 'number',
            step: '0.01',
            required: true,
        },
        { name: 'discount', label: tr('الخصم'), type: 'number', step: '0.01', advanced: true },
        {
            name: 'dueDate',
            label: tr('تاريخ استحقاق الفاتورة'),
            type: 'date',
            required: true,
            advanced: true,
        },
    ];
    return (
        <RecordForm
            title={previous ? tr('تجديد الاشتراك — فترة جديدة') : tr('اشتراك جديد')}
            fields={fields}
            defaults={
            {
                ...previous,
                enrollment: refId(previous?.enrollment),
                plan: '',
                type: previous?.type ?? 'monthly',
                quota: previous?.quota === null ? '' : (previous?.quota ?? 8),
                price: (previous?.price ?? 0) / 100,
                discount: 0,
                startsAt: start.toISODate(),
                endsAt: start.plus({ months: 1 }).minus({ days: 1 }).toISODate(),
                dueDate: start.toISODate(),
            }}
            onClose={onClose}
            onFieldChange={(name, value, set) =>
            {
                if (name === 'plan')
                {
                    const plan = plans.data?.find((p) => p._id === value);
                    if (plan)
                    {
                        set('type', plan.type);
                        set('quota', plan.quota ?? '');
                        set('price', plan.price / 100);
                        set('endsAt', start.plus({ days: plan.durationDays - 1 }).toISODate());
                    }
                }
            }}
            onSave={(v) =>
                run(() =>
                    send(previous ? `/subscriptions/${previous._id}/renew` : '/subscriptions', 'POST',
                    {
                        ...v,
                        plan: v.plan || undefined,
                        startsAt: toISO(v.startsAt, zone),
                        endsAt: toISO(v.endsAt, zone, true),
                        dueDate: toISO(v.dueDate, zone, true),
                        price: Math.round(v.price * 100),
                        discount: Math.round(v.discount * 100),
                    })
                )}
        />
    );
}
export function SessionForm({ lesson, onClose }: { lesson?: RecordData; onClose: () => void; })
{
    useLanguage();
    const groups = useAll('groups', { status: 'active' });
    const enrollments = useAll('enrollments', { status: 'active' });
    const { run } = useAction();
    const { data: config } = useSettings();
    if (groups.isPending || enrollments.isPending)
    {
        return <Spinner />;
    }
    if (groups.error || enrollments.error)
    {
        return <ErrorState error={groups.error ?? enrollments.error} />;
    }
    const fields: Field[] = [
        { name: 'title', label: tr('عنوان الحصة'), required: true },
        ...(!lesson
            ? ([
                {
                    name: 'type',
                    label: tr('نوع الحصة'),
                    type: 'select',
                    required: true,
                    options: ['individual', 'group'].map((v) => ({ value: v, label: labels[v] })),
                },
                {
                    name: 'enrollment',
                    label: tr('تسجيل الطالب للحصة الفردية'),
                    showWhen: { name: 'type', value: 'individual' },
                    type: 'select',
                    options: enrollments.data?.map((e) => (
                        { value: e._id, label: `${e.student?.fullName} · ${e.subject}` }
                    )),
                },
                {
                    name: 'group',
                    label: tr('المجموعة للحصة الجماعية'),
                    showWhen: { name: 'type', value: 'group' },
                    type: 'select',
                    options: groups.data?.map((g) => ({ value: g._id, label: g.name })),
                },
                { name: 'subject', label: tr('المادة'), required: true },
            ] as Field[])
            : []),
        { name: 'startsAt', label: tr('موعد البداية'), type: 'datetime-local', required: true },
        { name: 'endsAt', label: tr('موعد النهاية'), type: 'datetime-local', required: true },
        ...(!lesson
            ? ([
                {
                    name: 'repeatWeeks',
                    advanced: true,
                    label: tr('عدد الأسابيع المتكررة'),
                    type: 'number',
                    min: 1,
                    max: 52,
                    hint: tr('١ = حصة واحدة، بنفس التوقيت المحلي كل أسبوع'),
                },
                { name: 'trial', label: tr('حصة تجريبية'), type: 'checkbox', advanced: true },
                {
                    name: 'trialChargeable',
                    label: tr('التجربة تستهلك حصة'),
                    type: 'checkbox',
                    advanced: true,
                },
            ] as Field[])
            : []),
        { name: 'notes', label: tr('ملاحظات'), type: 'textarea' },
    ];
    return (
        <RecordForm
            title={lesson ? tr('تعديل موعد الحصة') : tr('إضافة حصة جديدة')}
            onClose={onClose}
            fields={fields}
            defaults={
            {
                ...lesson,
                type: 'individual',
                repeatWeeks: 1,
                trialChargeable: config?.trialChargeable ?? false,
                startsAt: localInput(lesson?.startsAt, config?.timezone),
                endsAt: localInput(
                    lesson?.endsAt ?? DateTime.now().plus({ hours: 1 }).toISO()!,
                    config?.timezone,
                ),
            }}
            onFieldChange={(name, value, set) =>
            {
                if (name === 'enrollment')
                {
                    set('subject', enrollments.data?.find(item => item._id === value)?.subject ?? '');
                }
                if (name === 'group')
                {
                    set('subject', groups.data?.find(item => item._id === value)?.subject ?? '');
                }
            }}
            onSave={(v) =>
            {
                const body: Record<string, any> =
                {
                    ...v,
                    startsAt: toISO(v.startsAt, config?.timezone),
                    endsAt: toISO(v.endsAt, config?.timezone),
                };
                if (!lesson)
                {
                    if (v.type === 'group')
                    {
                        delete body.enrollment;
                    }
                    else
                    {
                        delete body.group;
                    }
                }
                return run(() =>
                    send(lesson ? `/sessions/${lesson._id}` : '/sessions', lesson ? 'PATCH' : 'POST', body)
                );
            }}
        />
    );
}
export function MakeupForm({
    attendance,
    onClose,
}: {
    attendance: RecordData;
    onClose: () => void;
})
{
    useLanguage();
    const { run } = useAction();
    const { data: config } = useSettings();
    return (
        <RecordForm
            title={tr('جدولة حصة تعويضية')}
            onClose={onClose}
            fields={[
                { name: 'startsAt', label: tr('موعد البداية'), type: 'datetime-local', required: true },
                { name: 'endsAt', label: tr('موعد النهاية'), type: 'datetime-local', required: true },
                {
                    name: 'notes',
                    label: tr('ملاحظات'),
                    type: 'textarea',
                    hint: attendance.deduct
                        ? tr('تم خصم الحصة الأصلية؛ التعويض لا يخصم مرة أخرى افتراضياً.')
                        : tr('لم تخصم الحصة الأصلية؛ حضور التعويض يستهلك حصة افتراضياً.'),
                },
            ]}
            defaults={
            {
                startsAt: localInput(undefined, config?.timezone),
                endsAt: localInput(DateTime.now().plus({ hours: 1 }).toISO()!, config?.timezone),
            }}
            onSave={(v) =>
                run(() =>
                    send('/makeup-lessons', 'POST',
                    {
                        ...v,
                        attendance: attendance._id,
                        startsAt: toISO(v.startsAt, config?.timezone),
                        endsAt: toISO(v.endsAt, config?.timezone),
                    })
                )}
        />
    );
}
export function CreditForm({
    subscription,
    onClose,
}: {
    subscription?: string;
    onClose: () => void;
})
{
    useLanguage();
    const subscriptions = useAll('subscriptions');
    const { run } = useAction();
    const { data: config } = useSettings();
    if (subscriptions.isPending)
    {
        return <Spinner />;
    }
    if (subscriptions.error)
    {
        return <ErrorState error={subscriptions.error} />;
    }
    return (
        <RecordForm
            title={tr('تعديل رصيد الحصص')}
            fields={[
                {
                    name: 'subscription',
                    label: tr('الاشتراك'),
                    type: 'select',
                    required: true,
                    full: true,
                    options: subscriptions.data
                        ?.filter((s) => s.quota !== null)
                        .map((s) => (
                            {
                                value: s._id,
                                label: tr('{0} · {1} · {2} · الرصيد {3}',
                                {
                                    '0': s.student?.fullName,
                                    '1': s.enrollment?.subject,
                                    '2': date(s.startsAt, config?.timezone),
                                    '3': s.remainingCredits,
                                }),
                            }
                        )),
                },
                {
                    name: 'credits',
                    label: tr('عدد الحصص'),
                    type: 'number',
                    min: -10000,
                    required: true,
                    hint: tr('موجب للإضافة وسالب للخصم'),
                },
                { name: 'reason', label: tr('سبب التعديل'), required: true },
                {
                    name: 'overrideInsufficient',
                    label: tr('أوافق على الرصيد السالب عند عدم كفاية الحصص'),
                    type: 'checkbox',
                    full: true,
                },
            ]}
            defaults={{ subscription, credits: 1 }}
            onClose={onClose}
            onSave={(v) =>
                run(() =>
                    send('/credit-transactions', 'POST', { ...v, idempotencyKey: crypto.randomUUID() })
                )}
        />
    );
}
