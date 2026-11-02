import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Plus, Settings2, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Backups } from '../components/Backups';
import { CreditForm } from '../components/DomainForms';
import { type Field, RecordForm } from '../components/RecordForm';
import { Badge, Empty, ErrorState, PageHeader, Pagination, Spinner, Table } from '../components/UI';
import { useToast } from '../context/ToastContext';
import { useAction, useAll, useList, useSettings } from '../hooks/useData';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';
import { api, send } from '../services/api';
import type { RecordData } from '../types/app-types';
import { date, labels, number } from '../utils/format';
import { timezoneChoices, timezoneLabel } from '../utils/timezone';
export function Settings()
{
    useLanguage();
    const { data, isPending, error, refetch } = useSettings();
    const [edit, setEdit] = useState(false);
    const [password, setPassword] = useState(false);
    const { run } = useAction();
    const client = useQueryClient();
    const toast = useToast();
    const fields: Field[] = [
        { name: 'businessName', label: tr('اسم مساحة المعلم'), required: true },
        {
            name: 'currency',
            label: tr('رمز العملة'),
            required: true,
            hint: tr('مثل EGP أو SAR. يغيّر العرض ولا يحوّل المبالغ المسجلة.'),
        },
        {
            name: 'timezone',
            label: tr('التوقيت'),
            type: 'select',
            required: true,
            options: [
                ...timezoneChoices.map(choice => ({ value: choice.value, label: tr(choice.label) })),
                ...(data && !timezoneChoices.some(choice => choice.value === data.timezone)
                    ? [{ value: data.timezone, label: timezoneLabel(data.timezone) }]
                    : []),
            ],
        },
        {
            name: 'lowCreditThreshold',
            label: tr('التنبيه عند رصيد حصص أقل من أو يساوي'),
            type: 'number',
            min: 0,
            max: 30,
            required: true,
        },
        {
            name: 'expiryWarningDays',
            label: tr('أيام التنبيه قبل انتهاء الاشتراك'),
            type: 'number',
            min: 0,
            max: 90,
            required: true,
        },
        {
            name: 'carryover',
            label: tr('ترحيل الحصص المتبقية عند التجديد الشهري'),
            type: 'checkbox',
            full: true,
            hint: tr('يُنقل الرصيد كمعاملتين موثقتين عند إنشاء التجديد.'),
        },
        { name: 'trialChargeable', label: tr('خصم حصة للتجربة افتراضياً'), type: 'checkbox', full: true },
    ];
    if (isPending)
    {
        return <Spinner />;
    }
    if (error || !data)
    {
        return <ErrorState error={error} retry={refetch} />;
    }
    return (
        <>
            <PageHeader
                title={tr('إعدادات المساحة')}
                subtitle={tr('اجعل FAMILO يعمل بالطريقة التي تناسب دروسك.')}
            />
            <div className='settings-grid'>
                <section className='panel padded'>
                    <div className='settings-icon'>
                        <Settings2 />
                    </div>
                    <h2>{tr('إعدادات العمل')}</h2>
                    <div className='settings-list'>
                        {[
                            [tr('اسم المساحة'), data.businessName],
                            [tr('العملة'), data.currency],
                            [tr('التوقيت'), timezoneLabel(data.timezone)],
                            [
                                tr('تنبيه انخفاض الحصص'),
                                tr('{0} حصص', { '0': number(data.lowCreditThreshold) }),
                            ],
                            [
                                tr('التنبيه قبل انتهاء الاشتراك'),
                                tr('{0} أيام', { '0': number(data.expiryWarningDays) }),
                            ],
                            [tr('ترحيل الرصيد'), data.carryover ? tr('مفعّل') : tr('متوقف')],
                            [tr('التجربة تستهلك حصة'), data.trialChargeable ? tr('نعم') : tr('لا')],
                        ].map(([label, value]) => (
                            <div key={label}>
                                <span>{label}</span>
                                <strong>{value}</strong>
                            </div>
                        ))}
                    </div>
                    <button className='btn primary' onClick={() => setEdit(true)}>
                        {tr('تعديل الإعدادات')}
                    </button>
                </section>
                <section className='panel padded'>
                    <div className='settings-icon'>
                        <ShieldCheck />
                    </div>
                    <h2>{tr('أمان الحساب')}</h2>
                    <p className='muted'>
                        {tr('تغيير كلمة المرور يُنهي الجلسات المفتوحة ويحتاج تسجيل الدخول مجدداً.')}
                    </p>
                    <button className='btn secondary' onClick={() => setPassword(true)}>
                        {tr('تغيير كلمة المرور')}
                    </button>
                    <div className='security-note'>
                        {tr('يتم حفظ قرارات الحضور وتعديلات الأرصدة والمدفوعات في سجل تدقيق دائم.')}
                    </div>
                </section>
                <Backups />
            </div>
            {edit && (
                <RecordForm
                    title={tr('إعدادات العمل')}
                    fields={fields}
                    defaults={data}
                    onClose={() => setEdit(false)}
                    onSave={(v) => run(() => send('/settings', 'PUT', v))}
                />
            )}
            {password && (
                <RecordForm
                    title={tr('تغيير كلمة المرور')}
                    fields={[
                        {
                            name: 'currentPassword',
                            label: tr('كلمة المرور الحالية'),
                            type: 'password',
                            required: true,
                            full: true,
                        },
                        {
                            name: 'newPassword',
                            label: tr('كلمة المرور الجديدة'),
                            type: 'password',
                            required: true,
                            full: true,
                            hint: tr('٨ أحرف على الأقل، وحتى ٧٢ بايت'),
                        },
                    ]}
                    onClose={() => setPassword(false)}
                    onSave={async (v) =>
                    {
                        try
                        {
                            await send('/auth/change-password', 'POST', v);
                            client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' });
                            client.setQueryData(['auth'], null);
                            toast(tr('تم تغيير كلمة المرور. سجل الدخول مجدداً.'));
                            return true;
                        }
                        catch (e)
                        {
                            toast((e as Error).message, true);
                            return false;
                        }
                    }}
                />
            )}
        </>
    );
}
export function Notifications()
{
    useLanguage();
    const query = useQuery(
        {
            queryKey: ['notifications'],
            queryFn: async () => (await api<RecordData[]>('/notifications')).data,
        },
    );
    const { run, busy } = useAction();
    return (
        <>
            <PageHeader title={tr('التنبيهات')} subtitle={tr('ما يحتاج انتباهك، دون أن يفوتك شيء.')} />
            <section className='panel'>
                {query.isPending
                    ? <Spinner />
                    : query.error
                    ? <ErrorState error={query.error} retry={query.refetch} />
                    : !query.data?.length
                    ? (
                        <Empty
                            text={tr('كل الأمور بخير')}
                            detail={tr('لا توجد تنبيهات حالياً. ستظهر التنبيهات من سجلاتك وإعداداتك.')}
                        />
                    )
                    : (
                        <div className='notification-list'>
                            {query.data.map((n) => (
                                <div className={`notification-row ${n.read ? 'read' : ''}`} key={n._id}>
                                    <span className={`notice-icon ${n.type}`}>
                                        <Bell size={20} />
                                    </span>
                                    <Link to={n.href || '/'}>
                                        <strong>{tr(n.title)}</strong>
                                        <p>{tr(n.message)}</p>
                                        <small>{date(n.createdAt, undefined, true)}</small>
                                    </Link>
                                    <button
                                        className='icon-button'
                                        aria-label={n.read ? tr('تمييز كغير مقروء') : tr('تمييز كمقروء')}
                                        title={n.read ? tr('تمييز كغير مقروء') : tr('تمييز كمقروء')}
                                        disabled={busy}
                                        onClick={() =>
                                            void run(
                                                () =>
                                                    send(`/notifications/${n._id}`, 'PATCH',
                                                    {
                                                        read: !n.read,
                                                    }),
                                                n.read
                                                    ? tr('تم التمييز كغير مقروء')
                                                    : tr('تمت قراءة التنبيه'),
                                            )}
                                    >
                                        <CheckCheck size={20} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
            </section>
        </>
    );
}
export function Credits()
{
    useLanguage();
    const [create, setCreate] = useState(false);
    const [student, setStudent] = useState('');
    const [type, setType] = useState('');
    const list = useList('credit-transactions', { student, type });
    const students = useAll('students');
    const { data: config } = useSettings();
    return (
        <>
            <PageHeader
                title={tr('سجل أرصدة الحصص')}
                subtitle={tr('كل حصة لها سبب. سجل دائم لكل إضافة وخصم وتصحيح.')}
                actions={
                    <button className='btn primary' onClick={() => setCreate(true)}>
                        <Plus size={18} />
                        {tr('تعديل رصيد')}
                    </button>
                }
            />
            <div className='info-strip'>
                {tr('تُحسب الأرصدة من هذا السجل. لا تُحذف المعاملات السابقة؛ تُسجل التصحيحات كمعاملات عكسية.')}
            </div>
            <section className='panel'>
                <div className='toolbar'>
                    <h2>{tr('حركة الحصص')}</h2>
                    <select
                        aria-label={tr('الطالب')}
                        value={student}
                        onChange={(e) =>
                        {
                            setStudent(e.target.value);
                            list.setPage(1);
                        }}
                    >
                        <option value=''>{tr('كل الطلاب')}</option>
                        {students.data?.map((s) => (
                            <option value={s._id} key={s._id}>
                                {s.fullName}
                            </option>
                        ))}
                    </select>
                    <select
                        aria-label={tr('نوع المعاملة')}
                        value={type}
                        onChange={(e) =>
                        {
                            setType(e.target.value);
                            list.setPage(1);
                        }}
                    >
                        <option value=''>{tr('كل الحركات')}</option>
                        {['initial', 'deduction', 'addition', 'manual_deduction', 'reversal', 'adjustment']
                            .map(
                                (t) => (
                                    <option value={t} key={t}>
                                        {labels[t]}
                                    </option>
                                ),
                            )}
                    </select>
                </div>
                <Table
                    rows={list.rows}
                    loading={list.isPending}
                    error={list.error}
                    columns={[
                        { label: tr('الطالب'), render: (t) => t.student?.fullName },
                        {
                            label: tr('المعاملة'),
                            render: (t) => (
                                <Badge value={t.credits >= 0 ? 'active' : 'absent'}>{labels[t.type]}</Badge>
                            ),
                        },
                        {
                            label: tr('الحصص'),
                            render: (t) => (
                                <strong dir='ltr' className={t.credits >= 0 ? 'text-teal' : 'text-warning'}>
                                    {t.credits > 0 ? '+' : ''}
                                    {number(t.credits)}
                                </strong>
                            ),
                        },
                        { label: tr('السبب'), render: (t) => t.description },
                        {
                            label: tr('الحصة المرتبطة'),
                            render: (t) =>
                                t.session
                                    ? (
                                        <Link className='text-link' to={`/sessions/${t.session._id}`}>
                                            {t.session.title}
                                        </Link>
                                    )
                                    : (
                                        '—'
                                    ),
                        },
                        { label: tr('التاريخ'), render: (t) => date(t.createdAt, config?.timezone, true) },
                    ]}
                />
                <Pagination page={list.page} meta={list.meta} onChange={list.setPage} />
            </section>
            {create && <CreditForm onClose={() => setCreate(false)} />}
        </>
    );
}
