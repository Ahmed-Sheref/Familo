import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CalendarDays, Pencil, Plus, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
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
import { GroupForm } from '../features/groups/GroupForm';
import { AddStudentToRecordForm } from '../features/lesson-register/AddStudentToRecordForm';
import { CycleProgress } from '../features/lesson-register/CycleProgress';
import { useAction, useAll, useList, useSettings } from '../hooks/useData';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';
import { api, send } from '../services/api';
import type { RecordData } from '../types/app-types';
import { date, number, refId } from '../utils/format';
export function Groups()
{
    useLanguage();
    const [search, setSearch] = useState('');
    const [edit, setEdit] = useState<RecordData | null | undefined>();
    const list = useList('groups', { search });
    const memberships = useAll('enrollments', { status: 'active' });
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
                                    {g.subject && <p>{g.subject}</p>}
                                    <div className='group-schedule'>
                                        <CalendarDays size={16} />
                                        {g.schedule || tr('لم يُحدد جدول معتاد')}
                                    </div>
                                    <div className='capacity-label'>
                                        <span>{tr('الطلاب المسجلون')}</span>
                                        <strong>
                                            {number(count)}
                                            {g.capacity != null && ` / ${number(g.capacity)}`}
                                        </strong>
                                    </div>
                                    {g.capacity != null && (
                                        <div className='capacity-track'>
                                            <span
                                                style={
                                                {
                                                    width: `${Math.min((count / g.capacity) * 100, 100)}%`,
                                                }}
                                            />
                                        </div>
                                    )}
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
                            detail={tr('أنشئ مجموعة واختار طلابها في نفس الخطوة.')}
                        />
                    </div>
                )}
            <Pagination page={list.page} meta={list.meta} onChange={list.setPage} />
            {edit !== undefined && <GroupForm group={edit ?? undefined} onClose={() => setEdit(undefined)} />}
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
                subtitle={[
                    g.subject,
                    g.schedule,
                    g.capacity == null ? '' : tr('الحد الأقصى {0} طالب', { 0: number(g.capacity) }),
                ].filter(Boolean).join(' · ')}
                actions={
                    <>
                        <button
                            className={`btn ${members.data?.length ? 'secondary' : 'primary'}`}
                            onClick={() => setAdd(true)}
                        >
                            <Plus size={18} />
                            {tr('إضافة طالب')}
                        </button>
                        <Link
                            className={`btn ${members.data?.length ? 'primary' : 'secondary'}`}
                            to={`/schedule?group=${id}`}
                        >
                            <CalendarDays size={18} />
                            {tr('حجز حصة للمجموعة')}
                        </Link>
                        {g.notebook && (
                            <Link className='btn secondary' to={`/notebooks/group/${id}`}>
                                {tr('عرض سجل الحصص')}
                            </Link>
                        )}
                    </>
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
                                label: tr(g.notebook ? 'تقدم الحصص' : 'رصيد الحصص'),
                                render: (e) =>
                                {
                                    if (e.notebook)
                                    {
                                        const cycles = subscriptions.data?.filter(s =>
                                            refId(s.enrollment) === e._id && s.postpaid
                                        );
                                        const cycle = cycles?.find(s => !s.cycleClosed) ?? cycles?.[0];
                                        return <CycleProgress member={{ ...e, cycle }} />;
                                    }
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
                                        : subscriptions.data?.some(s => refId(s.enrollment) === e._id)
                                        ? <Badge value='expired'>{tr('لا يوجد اشتراك سارٍ')}</Badge>
                                        : <span className='muted'>{tr('جاهز لحجز أول حصة')}</span>;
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
                                        <Link
                                            className='text-link'
                                            to={l.notebook ? `/notebooks/group/${id}` : `/sessions/${l._id}`}
                                        >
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
                                    <Link
                                        className='text-link'
                                        to={a.session?.notebook
                                            ? `/notebooks/group/${id}`
                                            : `/sessions/${refId(a.session)}`}
                                    >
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
            {add && (
                <AddStudentToRecordForm
                    path={`/group/${id}`}
                    excluded={members.data?.map(e => refId(e.student))}
                    onClose={() => setAdd(false)}
                />
            )}
        </>
    );
}
