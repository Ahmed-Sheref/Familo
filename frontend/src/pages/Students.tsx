import { useQuery } from '@tanstack/react-query';
import {
    Archive,
    ArrowRight,
    CalendarCheck2,
    Mail,
    MapPin,
    Pencil,
    Phone,
    Plus,
    UserRound,
    Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
    CreditForm,
    EnrollmentForm,
    MakeupForm,
    StudentForm,
    SubscriptionForm,
} from '../components/DomainForms';
import { StudentFollowUp } from '../components/StudentFollowUp';
import {
    Avatar,
    Badge,
    Empty,
    ErrorState,
    PageHeader,
    Pagination,
    SearchInput,
    Spinner,
    Table,
    Tabs,
} from '../components/UI';
import { useAction, useAll, useList, useSettings } from '../hooks/useData';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';
import { api, send } from '../services/api';
import type { RecordData } from '../types/app-types';
import { date, labels, money, number, refId } from '../utils/format';
export function Students()
{
    useLanguage();
    const [params, setParams] = useSearchParams();
    const [search, setSearch] = useState(params.get('search') ?? '');
    const [status, setStatus] = useState('');
    const [edit, setEdit] = useState<RecordData | null | undefined>(
        params.get('new') === '1' ? null : undefined,
    );
    const list = useList('students', { search, status });
    const { run, busy } = useAction();
    useEffect(() => setSearch(params.get('search') ?? ''), [params]);
    return (
        <>
            <PageHeader
                title={tr('الطلاب')}
                subtitle={tr('لكل طالب قصة تعلّم. احتفظ بكل تفاصيلها هنا.')}
                actions={
                    <button className='btn primary' onClick={() => setEdit(null)}>
                        <Plus size={18} />
                        {tr('إضافة طالب')}
                    </button>
                }
            />
            <div className='panel'>
                <div className='toolbar'>
                    <SearchInput
                        value={search}
                        onChange={(s) =>
                        {
                            setSearch(s);
                            list.setPage(1);
                        }}
                    />
                    <select
                        aria-label={tr('حالة الطالب')}
                        value={status}
                        onChange={(e) =>
                        {
                            setStatus(e.target.value);
                            list.setPage(1);
                        }}
                    >
                        <option value=''>{tr('كل الحالات')}</option>
                        {['active', 'inactive', 'archived'].map((s) => (
                            <option key={s} value={s}>
                                {labels[s]}
                            </option>
                        ))}
                    </select>
                    <span className='toolbar-count'>{number(list.meta?.total ?? 0)} {tr('طالب')}</span>
                </div>
                <Table
                    rows={list.rows}
                    loading={list.isPending}
                    error={list.error}
                    retry={list.refetch}
                    columns={[
                        {
                            label: tr('الطالب'),
                            render: (s) => (
                                <Link className='person-cell' to={`/students/${s._id}`}>
                                    <Avatar name={s.fullName} />
                                    <div>
                                        <strong>{s.fullName}</strong>
                                        <small>{s.email || tr('طالب مسجل')}</small>
                                    </div>
                                </Link>
                            ),
                        },
                        { label: tr('رقم الهاتف'), render: (s) => <span dir='ltr'>{s.phone || '—'}</span> },
                        {
                            label: tr('ولي الأمر'),
                            render: (s) => (
                                <div>
                                    {s.guardianName || '—'}
                                    <small className='cell-small' dir='ltr'>
                                        {s.guardianPhone}
                                    </small>
                                </div>
                            ),
                        },
                        { label: tr('تاريخ التسجيل'), render: (s) => date(s.registrationDate) },
                        { label: tr('الحالة'), render: (s) => <Badge value={s.status} /> },
                        {
                            label: tr('إجراءات'),
                            render: (s) => (
                                <div className='row-actions'>
                                    <button
                                        className='icon-button'
                                        title={tr('تعديل الطالب')}
                                        aria-label={tr('تعديل {0}', { '0': s.fullName })}
                                        onClick={() => setEdit(s)}
                                    >
                                        <Pencil size={16} />
                                    </button>
                                    <button
                                        className='icon-button danger'
                                        title={tr('أرشفة الطالب')}
                                        aria-label={tr('أرشفة {0}', { '0': s.fullName })}
                                        disabled={busy || s.status === 'archived'}
                                        onClick={() =>
                                        {
                                            if (
                                                confirm(
                                                    tr('أرشفة {0}؟ سيبقى سجل الحضور والمدفوعات محفوظاً.',
                                                    {
                                                        '0': s.fullName,
                                                    }),
                                                )
                                            )
                                            {
                                                void run(
                                                    () => send(`/students/${s._id}/archive`, 'POST'),
                                                    tr('تمت أرشفة الطالب'),
                                                );
                                            }
                                        }}
                                    >
                                        <Archive size={16} />
                                    </button>
                                </div>
                            ),
                        },
                    ]}
                />
                <Pagination page={list.page} meta={list.meta} onChange={list.setPage} />
            </div>
            {edit !== undefined && (
                <StudentForm
                    student={edit ?? undefined}
                    onClose={() =>
                    {
                        setEdit(undefined);
                        if (params.has('new'))
                        {
                            params.delete('new');
                            setParams(params);
                        }
                    }}
                />
            )}
        </>
    );
}
export function StudentDetails()
{
    useLanguage();
    const { id } = useParams();
    const [tab, setTab] = useState('overview');
    const [edit, setEdit] = useState(false);
    const [enroll, setEnroll] = useState(false);
    const [subscribe, setSubscribe] = useState(false);
    const [renew, setRenew] = useState<RecordData>();
    const [adjust, setAdjust] = useState<string>();
    const [makeup, setMakeup] = useState<RecordData>();
    const student = useQuery(
        { queryKey: ['students', id], queryFn: async () => (await api<RecordData>(`/students/${id}`)).data },
    );
    const enrollments = useAll('enrollments', { student: id });
    const subscriptions = useAll('subscriptions', { student: id });
    const attendance = useList('attendance', { student: id });
    const payments = useList('payments', { student: id });
    const invoices = useAll('invoices', { student: id });
    const { data: config } = useSettings();
    const { run, busy } = useAction();
    if (student.isPending)
    {
        return <Spinner />;
    }
    if (student.error || !student.data)
    {
        return <ErrorState error={student.error} retry={student.refetch} />;
    }
    const s = student.data;
    return (
        <>
            <Link to='/students' className='back-link'>
                <ArrowRight size={17} />
                {tr('كل الطلاب')}
            </Link>
            <PageHeader
                title={s.fullName}
                subtitle={tr('ملف الطالب · تفاصيله التعليمية والمالية في مكان واحد')}
                actions={
                    <button className='btn secondary' onClick={() => setEdit(true)}>
                        <Pencil size={17} />
                        {tr('تعديل البيانات')}
                    </button>
                }
            />
            <section className='panel profile-header'>
                <Avatar name={s.fullName} large />
                <div>
                    <h2>{s.fullName}</h2>
                    <Badge value={s.status} />
                    <span className='muted'>
                        {tr('مسجل منذ')} {date(s.registrationDate, config?.timezone)}
                    </span>
                </div>
                <div className='profile-contact'>
                    <span>
                        <Phone size={16} />
                        <b dir='ltr'>{s.phone}</b>
                    </span>
                    {s.email && (
                        <span>
                            <Mail size={16} />
                            {s.email}
                        </span>
                    )}
                    {s.address && (
                        <span>
                            <MapPin size={16} />
                            {s.address}
                        </span>
                    )}
                </div>
            </section>
            <StudentFollowUp student={s} zone={config?.timezone} />
            <Tabs
                active={tab}
                onChange={setTab}
                tabs={[
                    { id: 'overview', label: tr('نظرة عامة') },
                    { id: 'subscriptions', label: tr('التسجيل والاشتراكات') },
                    { id: 'attendance', label: tr('الحضور والغياب') },
                    { id: 'payments', label: tr('المدفوعات') },
                    { id: 'notes', label: tr('الملاحظات') },
                ]}
            />
            {tab === 'overview' && (
                <>
                    <div className='stat-grid three'>
                        <div className='stat-card'>
                            <UserRound className='muted' />
                            <span>{tr('تسجيلات نشطة')}</span>
                            <strong className='stat-value'>
                                {number(enrollments.data?.filter((e) => e.status === 'active').length ?? 0)}
                            </strong>
                        </div>
                        <div className='stat-card'>
                            <CalendarCheck2 className='muted' />
                            <span>{tr('اشتراكات سارية')}</span>
                            <strong className='stat-value'>
                                {number(
                                    subscriptions.data?.filter((s) => s.effectiveStatus === 'active').length
                                        ?? 0,
                                )}
                            </strong>
                        </div>
                        <div className='stat-card'>
                            <Wallet className='muted' />
                            <span>{tr('المبالغ المستحقة')}</span>
                            <strong className='stat-value'>
                                {money(
                                    invoices.data?.reduce((sum, i) => sum + i.outstandingAmount, 0),
                                    config?.currency,
                                )}
                            </strong>
                        </div>
                    </div>
                    <div className='panel padded'>
                        <h2>{tr('بيانات ولي الأمر')}</h2>
                        <div className='detail-grid'>
                            <div>
                                <span>{tr('الاسم')}</span>
                                <strong>{s.guardianName || '—'}</strong>
                            </div>
                            <div>
                                <span>{tr('رقم الهاتف')}</span>
                                <strong dir='ltr'>{s.guardianPhone || '—'}</strong>
                            </div>
                            <div>
                                <span>{tr('العنوان')}</span>
                                <strong>{s.address || '—'}</strong>
                            </div>
                        </div>
                    </div>
                </>
            )}
            {tab === 'subscriptions' && (
                <>
                    <section className='panel'>
                        <div className='panel-heading'>
                            <h2>{tr('التسجيل في المواد والمجموعات')}</h2>
                            <button className='btn secondary small' onClick={() => setEnroll(true)}>
                                <Plus size={16} />
                                {tr('تسجيل جديد')}
                            </button>
                        </div>
                        <Table
                            rows={enrollments.data ?? []}
                            loading={enrollments.isPending}
                            error={enrollments.error}
                            columns={[
                                { label: tr('المادة'), render: (e) => e.subject },
                                {
                                    label: tr('المجموعة'),
                                    render: (e) =>
                                        e.group
                                            ? (
                                                <Link className='text-link' to={`/groups/${e.group._id}`}>
                                                    {e.group.name}
                                                </Link>
                                            )
                                            : (
                                                tr('حصة فردية')
                                            ),
                                },
                                { label: tr('الحالة'), render: (e) => <Badge value={e.status} /> },
                                {
                                    label: tr('إجراءات'),
                                    render: (e) => (
                                        <button
                                            className='btn secondary small'
                                            disabled={busy}
                                            onClick={() =>
                                            {
                                                if (
                                                    confirm(
                                                        e.status === 'active'
                                                            ? tr('إيقاف هذا التسجيل؟')
                                                            : tr('إعادة تفعيل هذا التسجيل؟'),
                                                    )
                                                )
                                                {
                                                    void run(() =>
                                                        send(`/enrollments/${e._id}`, 'PUT',
                                                        {
                                                            student: id,
                                                            group: refId(e.group) || undefined,
                                                            subject: e.subject,
                                                            status: e.status === 'active'
                                                                ? 'inactive'
                                                                : 'active',
                                                        })
                                                    );
                                                }
                                            }}
                                        >
                                            {e.status === 'active'
                                                ? tr('إيقاف التسجيل')
                                                : tr('تفعيل التسجيل')}
                                        </button>
                                    ),
                                },
                            ]}
                        />
                    </section>
                    <section className='panel spaced'>
                        <div className='panel-heading'>
                            <h2>{tr('سجل الاشتراكات')}</h2>
                            <button className='btn primary small' onClick={() => setSubscribe(true)}>
                                <Plus size={16} />
                                {tr('اشتراك جديد')}
                            </button>
                        </div>
                        <SubscriptionTable
                            rows={subscriptions.data ?? []}
                            loading={subscriptions.isPending}
                            error={subscriptions.error}
                            onRenew={setRenew}
                            onAdjust={(s) => setAdjust(s._id)}
                        />
                    </section>
                </>
            )}
            {tab === 'attendance' && (
                <section className='panel'>
                    <Table
                        rows={attendance.rows}
                        loading={attendance.isPending}
                        error={attendance.error}
                        columns={[
                            {
                                label: tr('الحصة'),
                                render: (a) => (
                                    <Link className='text-link' to={`/sessions/${refId(a.session)}`}>
                                        {a.session?.title}
                                    </Link>
                                ),
                            },
                            {
                                label: tr('الموعد'),
                                render: (a) => date(a.session?.startsAt, config?.timezone, true),
                            },
                            { label: tr('الحضور'), render: (a) => <Badge value={a.status} /> },
                            { label: tr('خصم حصة'), render: (a) => (a.deduct ? tr('نعم') : tr('لا')) },
                            { label: tr('ملاحظات'), render: (a) => a.notes || '—' },
                            {
                                label: tr('تعويض'),
                                render: (a) =>
                                    ['absent', 'excused'].includes(a.status)
                                        && !a.session?.makeupOf
                                        && a.session?.status === 'completed'
                                        ? (
                                            <button
                                                className='btn secondary small'
                                                onClick={() => setMakeup(a)}
                                            >
                                                {tr('جدولة تعويض')}
                                            </button>
                                        )
                                        : (
                                            '—'
                                        ),
                            },
                        ]}
                    />
                    <Pagination page={attendance.page} meta={attendance.meta} onChange={attendance.setPage} />
                </section>
            )}
            {tab === 'payments' && (
                <>
                    <section className='panel'>
                        <div className='panel-heading'>
                            <h2>{tr('المدفوعات')}</h2>
                            <Link to={`/payments?student=${id}`} className='btn primary small'>
                                {tr('تسجيل دفعة')}
                            </Link>
                        </div>
                        <Table
                            rows={payments.rows}
                            loading={payments.isPending}
                            error={payments.error}
                            columns={[
                                {
                                    label: tr('التاريخ'),
                                    render: (p) => date(p.paymentDate, config?.timezone),
                                },
                                { label: tr('المبلغ'), render: (p) => money(p.amount, config?.currency) },
                                { label: tr('الطريقة'), render: (p) => labels[p.method] },
                                { label: tr('المرجع'), render: (p) => p.reference || '—' },
                            ]}
                        />
                        <Pagination page={payments.page} meta={payments.meta} onChange={payments.setPage} />
                    </section>
                </>
            )}
            {tab === 'notes' && (
                <div className='panel padded'>
                    <div className='panel-heading'>
                        <h2>{tr('ملاحظات الطالب')}</h2>
                        <button className='btn secondary small' onClick={() => setEdit(true)}>
                            {tr('تعديل الملاحظات')}
                        </button>
                    </div>
                    {s.notes
                        ? <p className='notes-text'>{s.notes}</p>
                        : (
                            <Empty
                                text={tr('لا توجد ملاحظات')}
                                detail={tr('أضف ملاحظاتك عن الطالب من تعديل البيانات.')}
                            />
                        )}
                </div>
            )}
            {edit && <StudentForm student={s} onClose={() => setEdit(false)} />}
            {enroll && <EnrollmentForm student={id} onClose={() => setEnroll(false)} />}
            {(subscribe || renew) && (
                <SubscriptionForm
                    previous={renew}
                    student={id}
                    onClose={() =>
                    {
                        setSubscribe(false);
                        setRenew(undefined);
                    }}
                />
            )}
            {adjust && <CreditForm subscription={adjust} onClose={() => setAdjust(undefined)} />}
            {makeup && <MakeupForm attendance={makeup} onClose={() => setMakeup(undefined)} />}
        </>
    );
}
export function SubscriptionTable({
    rows,
    loading,
    error,
    onRenew,
    onAdjust,
}: {
    rows: RecordData[];
    loading?: boolean;
    error?: unknown;
    onRenew: (s: RecordData) => void;
    onAdjust: (s: RecordData) => void;
})
{
    useLanguage();
    const { data: config } = useSettings();
    return (
        <Table
            rows={rows}
            loading={loading}
            error={error}
            columns={[
                {
                    label: tr('الطالب / المادة'),
                    render: (s) => (
                        <div>
                            <Link className='text-link' to={`/students/${refId(s.student)}`}>
                                {s.student?.fullName}
                            </Link>
                            <small className='cell-small'>
                                {s.enrollment?.subject} · {s.enrollment?.group?.name ?? tr('فردي')}
                            </small>
                        </div>
                    ),
                },
                {
                    label: tr('النوع'),
                    render: (s) => (
                        <>
                            {s.postpaid && s.quota !== null ? tr('دورة حصص') : labels[s.type]}
                            <small className='cell-small'>{s.termName}</small>
                        </>
                    ),
                },
                {
                    label: tr('الفترة'),
                    render: (s) => (
                        <div>
                            {date(s.startsAt, config?.timezone)}
                            <small className='cell-small'>
                                {s.postpaid && s.quota !== null && !s.cycleClosed
                                    ? tr('مستمرة حتى اكتمال {0} حصص', { 0: number(s.quota) })
                                    : <>{tr('حتى')} {date(s.endsAt, config?.timezone)}</>}
                            </small>
                        </div>
                    ),
                },
                {
                    label: tr('الرصيد'),
                    render: (s) => (
                        <>
                            <strong
                                className={s.remainingCredits !== null && s.remainingCredits <= 3
                                    ? 'text-warning'
                                    : 'text-teal'}
                            >
                                {s.remainingCredits === null
                                    ? tr('غير محدود')
                                    : tr('{0} حصة', { '0': number(s.remainingCredits) })}
                            </strong>
                            <small className='cell-small'>{number(s.consumedCredits)} {tr('مستهلكة')}</small>
                        </>
                    ),
                },
                { label: tr('السعر'), render: (s) => money(s.price, config?.currency) },
                {
                    label: tr('السداد'),
                    render: (s) => (
                        <div>
                            {s.postpaid && s.quota !== null && !s.cycleClosed
                                ? (
                                    <small>
                                        {tr(
                                            s.paidAmount > 0
                                                ? 'الدفعة محفوظة والحصص مستمرة'
                                                : 'التحصيل بعد اكتمال الحصص',
                                        )}
                                    </small>
                                )
                                : <Badge value={s.paymentStatus} />}
                            <small className='cell-small'>
                                {!(s.postpaid && s.quota !== null && !s.cycleClosed) && (
                                    <>{tr('مستحق')} {money(s.outstandingAmount, config?.currency)}</>
                                )}
                            </small>
                        </div>
                    ),
                },
                {
                    label: tr('الحالة'),
                    render: (s) => (
                        <Badge
                            value={s.postpaid && s.quota !== null
                                ? s.cycleClosed ? 'completed' : 'active'
                                : s.effectiveStatus}
                        />
                    ),
                },
                {
                    label: tr('إجراءات'),
                    render: (s) => (
                        <div className='row-actions'>
                            {s.postpaid
                                ? (
                                    <Link
                                        className='btn secondary small'
                                        to={s.enrollment?.group
                                            ? `/notebooks/group/${refId(s.enrollment.group)}`
                                            : `/notebooks/individual/${refId(s.enrollment)}`}
                                    >
                                        {tr('عرض الحصص')}
                                    </Link>
                                )
                                : (
                                    <>
                                        <button
                                            className='btn secondary small'
                                            onClick={() => onRenew(s)}
                                        >
                                            {tr('تجديد')}
                                        </button>
                                        {s.quota !== null && (
                                            <button
                                                className='icon-button'
                                                title={tr('تعديل الرصيد')}
                                                aria-label={tr('تعديل رصيد الاشتراك')}
                                                onClick={() => onAdjust(s)}
                                            >
                                                <Pencil size={16} />
                                            </button>
                                        )}
                                    </>
                                )}
                        </div>
                    ),
                },
            ]}
        />
    );
}
