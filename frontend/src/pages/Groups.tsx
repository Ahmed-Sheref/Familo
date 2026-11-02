import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CalendarDays, Pencil, Plus, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EnrollmentForm } from '../components/DomainForms';
import { type Field, RecordForm } from '../components/RecordForm';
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
import { date, number, refId } from '../utils/format';
const fields: Field[] = [
    { name: 'name', label: 'اسم المجموعة', required: true },
    { name: 'subject', label: 'المادة', required: true },
    { name: 'capacity', label: 'الحد الأقصى للطلاب', type: 'number', min: 1, required: true },
    { name: 'schedule', label: 'الجدول المعتاد', hint: 'مثال: السبت والثلاثاء، الساعة ٥ مساءً' },
    {
        name: 'status',
        label: 'الحالة',
        type: 'select',
        required: true,
        options: [
            { value: 'active', label: 'نشطة' },
            { value: 'inactive', label: 'غير نشطة' },
        ],
    },
    { name: 'description', label: 'وصف المجموعة', type: 'textarea' },
];
export function Groups()
{
    useLanguage();
    const [search, setSearch] = useState('');
    const [edit, setEdit] = useState<RecordData | null | undefined>();
    const list = useList('groups', { search });
    const memberships = useAll('enrollments', { status: 'active' });
    const { run } = useAction();
    return (
        <>
            <PageHeader
                title={tr('المجموعات')}
                subtitle={tr('تعلّم جماعي، ومتابعة مستقلة لكل طالب.')}
                actions={
                    <button className='btn primary' onClick={() => setEdit(null)}>
                        <Plus size={18} />
                        {tr('مجموعة جديدة')}
                    </button>
                }
            />
            <div className='toolbar standalone'>
                <SearchInput
                    value={search}
                    onChange={(v) =>
                    {
                        setSearch(v);
                        list.setPage(1);
                    }}
                    placeholder={tr('ابحث عن مجموعة أو مادة…')}
                />
                <span>{number(list.meta?.total ?? 0)} {tr('مجموعة')}</span>
            </div>
            {list.isPending
                ? <Spinner />
                : list.error
                ? <ErrorState error={list.error} retry={list.refetch} />
                : list.rows.length
                ? (
                    <div className='group-grid'>
                        {list.rows.map((g) =>
                        {
                            const count = memberships.data?.filter((e) => refId(e.group) === g._id).length
                                ?? 0;
                            return (
                                <article className='panel group-card' key={g._id}>
                                    <div className='group-card-top'>
                                        <span className='group-icon'>
                                            <UsersRound size={27} />
                                        </span>
                                        <Badge value={g.status} />
                                        <button
                                            className='icon-button'
                                            title={tr('تعديل المجموعة')}
                                            aria-label={tr('تعديل {0}', { '0': g.name })}
                                            onClick={() => setEdit(g)}
                                        >
                                            <Pencil size={17} />
                                        </button>
                                    </div>
                                    <Link to={`/groups/${g._id}`}>
                                        <h2>{g.name}</h2>
                                    </Link>
                                    <p>{g.subject}</p>
                                    <div className='group-schedule'>
                                        <CalendarDays size={16} />
                                        {g.schedule || tr('لم يُحدد جدول معتاد')}
                                    </div>
                                    <div className='capacity-label'>
                                        <span>{tr('الطلاب المسجلون')}</span>
                                        <strong>
                                            {number(count)} / {number(g.capacity)}
                                        </strong>
                                    </div>
                                    <div className='capacity-track'>
                                        <span
                                            style={{ width: `${Math.min((count / g.capacity) * 100, 100)}%` }}
                                        />
                                    </div>
                                    <Link className='group-footer' to={`/groups/${g._id}`}>
                                        {tr('عرض المجموعة')}
                                        <ArrowLeft size={17} />
                                    </Link>
                                </article>
                            );
                        })}
                    </div>
                )
                : (
                    <div className='panel'>
                        <Empty
                            text={tr('مساحة مجموعاتك جاهزة')}
                            detail={tr('أنشئ أول مجموعة، ثم سجّل الطلاب فيها.')}
                        />
                    </div>
                )}
            <Pagination page={list.page} meta={list.meta} onChange={list.setPage} />
            {edit !== undefined && (
                <RecordForm
                    title={edit ? tr('تعديل المجموعة') : tr('إنشاء مجموعة جديدة')}
                    fields={fields}
                    defaults={{ ...edit, capacity: edit?.capacity ?? 10, status: edit?.status ?? 'active' }}
                    onClose={() => setEdit(undefined)}
                    onSave={(v) =>
                        run(() => send(edit ? `/groups/${edit._id}` : '/groups', edit ? 'PUT' : 'POST', v))}
                />
            )}
        </>
    );
}
export function GroupDetails()
{
    useLanguage();
    const { id } = useParams();
    const [tab, setTab] = useState('members');
    const [add, setAdd] = useState(false);
    const group = useQuery(
        { queryKey: ['groups', id], queryFn: async () => (await api<RecordData>(`/groups/${id}`)).data },
    );
    const members = useAll('enrollments', { group: id, status: 'active' });
    const lessons = useList('sessions', { group: id });
    const subscriptions = useAll('subscriptions');
    const { run, busy } = useAction();
    const { data: config } = useSettings();
    const groupAttendance = useAll('attendance', { group: id });
    if (group.isPending)
    {
        return <Spinner />;
    }
    if (group.error || !group.data)
    {
        return <ErrorState error={group.error} retry={group.refetch} />;
    }
    const g = group.data;
    const enrollmentIds = new Set(members.data?.map((e) => e._id));
    const history = groupAttendance.data?.filter((a) => refId(a.enrollment?.group) === id) ?? [];
    return (
        <>
            <Link to='/groups' className='back-link'>
                <ArrowRight size={17} />
                {tr('كل المجموعات')}
            </Link>
            <PageHeader
                title={g.name}
                subtitle={tr('{0} · {1} · سعة {2} طالب',
                {
                    '0': g.subject,
                    '1': g.schedule || tr('بدون جدول معتاد'),
                    '2': number(g.capacity),
                })}
                actions={
                    <button className='btn primary' onClick={() => setAdd(true)}>
                        <Plus size={18} />
                        {tr('إضافة طالب')}
                    </button>
                }
            />
            {g.description && <div className='info-strip'>{g.description}</div>}
            <Tabs
                tabs={[
                    { id: 'members', label: tr('الطلاب والأرصدة') },
                    { id: 'lessons', label: tr('سجل الحصص') },
                    { id: 'attendance', label: tr('الحضور') },
                ]}
                active={tab}
                onChange={setTab}
            />
            <section className='panel'>
                {tab === 'members' && (
                    <Table
                        rows={members.data ?? []}
                        loading={members.isPending || subscriptions.isPending}
                        error={members.error ?? subscriptions.error}
                        columns={[
                            {
                                label: tr('الطالب'),
                                render: (e) => (
                                    <Link className='person-cell' to={`/students/${refId(e.student)}`}>
                                        <Avatar name={e.student?.fullName ?? ''} />
                                        {e.student?.fullName}
                                    </Link>
                                ),
                            },
                            { label: tr('المادة'), render: (e) => e.subject },
                            {
                                label: tr('رصيد الحصص'),
                                render: (e) =>
                                {
                                    const sub = subscriptions.data?.find(
                                        (s) =>
                                            refId(s.enrollment) === e._id && s.effectiveStatus === 'active',
                                    );
                                    return sub
                                        ? (
                                            <strong className='text-teal'>
                                                {sub.remainingCredits === null
                                                    ? tr('غير محدود')
                                                    : tr('{0} حصة', { '0': number(sub.remainingCredits) })}
                                            </strong>
                                        )
                                        : <Badge value='expired'>{tr('لا يوجد اشتراك سارٍ')}</Badge>;
                                },
                            },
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
                                                    tr('إزالة الطالب من التسجيل النشط في المجموعة؟ سيبقى سجله محفوظاً.'),
                                                )
                                            )
                                            {
                                                void run(() =>
                                                    send(`/enrollments/${e._id}`, 'PUT',
                                                    {
                                                        student: refId(e.student),
                                                        group: id,
                                                        subject: e.subject,
                                                        status: 'inactive',
                                                    })
                                                );
                                            }
                                        }}
                                    >
                                        {tr('إزالة من المجموعة')}
                                    </button>
                                ),
                            },
                        ]}
                    />
                )}
                {tab === 'lessons' && (
                    <>
                        <Table
                            rows={lessons.rows}
                            loading={lessons.isPending}
                            error={lessons.error}
                            columns={[
                                {
                                    label: tr('الحصة'),
                                    render: (l) => (
                                        <Link className='text-link' to={`/sessions/${l._id}`}>
                                            {l.title}
                                        </Link>
                                    ),
                                },
                                {
                                    label: tr('الموعد'),
                                    render: (l) => date(l.startsAt, config?.timezone, true),
                                },
                                { label: tr('الحالة'), render: (l) => <Badge value={l.status} /> },
                            ]}
                        />
                        <Pagination page={lessons.page} meta={lessons.meta} onChange={lessons.setPage} />
                    </>
                )}
                {tab === 'attendance' && (
                    <Table
                        rows={history.filter(
                            (a) =>
                                enrollmentIds.has(refId(a.enrollment)) || refId(a.enrollment?.group) === id,
                        )}
                        loading={groupAttendance.isPending}
                        error={groupAttendance.error}
                        columns={[
                            { label: tr('الطالب'), render: (a) => a.student?.fullName },
                            {
                                label: tr('الحصة'),
                                render: (a) => (
                                    <Link className='text-link' to={`/sessions/${refId(a.session)}`}>
                                        {a.session?.title}
                                    </Link>
                                ),
                            },
                            {
                                label: tr('التاريخ'),
                                render: (a) => date(a.session?.startsAt, config?.timezone),
                            },
                            { label: tr('الحضور'), render: (a) => <Badge value={a.status} /> },
                            { label: tr('خصم حصة'), render: (a) => (a.deduct ? tr('نعم') : tr('لا')) },
                        ]}
                    />
                )}
            </section>
            {add && <EnrollmentForm group={id} subject={g.subject} onClose={() => setAdd(false)} />}
        </>
    );
}
