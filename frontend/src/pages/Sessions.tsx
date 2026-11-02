import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    ArrowRight,
    CalendarDays,
    Check,
    ChevronLeft,
    ChevronRight,
    Clock3,
    List,
    Pencil,
    Plus,
    X,
} from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { DatePicker } from '../components/DatePicker';
import { MakeupForm, SessionForm } from '../components/DomainForms';
import { Avatar, Badge, Empty, ErrorState, PageHeader, Pagination, Spinner, Table } from '../components/UI';
import { useToast } from '../context/ToastContext';
import { useAction, useAll, useList, useSettings } from '../hooks/useData';
import { useLanguage } from '../hooks/useLanguage';
import { getLocale } from '../i18n/translations';
import { t as tr } from '../i18n/translations';
import { api, ApiError, send } from '../services/api';
import type { RecordData } from '../types/app-types';
import { date, labels, number, refId, time } from '../utils/format';
import { DEFAULT_TIMEZONE } from '../utils/timezone';
export function Sessions({ makeup = false }: { makeup?: boolean; })
{
    useLanguage();
    const { data: config } = useSettings();
    const zone = config?.timezone ?? DEFAULT_TIMEZONE;
    const [params, setParams] = useSearchParams();
    const [create, setCreate] = useState(params.get('new') === '1');
    const [view, setView] = useState<'week' | 'day' | 'list'>('week');
    const [selected, setSelected] = useState(DateTime.now().setZone(zone).toISODate()!);
    const [status, setStatus] = useState('');
    const [group, setGroup] = useState('');
    const [student, setStudent] = useState('');
    const groups = useAll('groups');
    const students = useAll('students');
    const start = DateTime.fromISO(selected, { zone }).startOf(view === 'day' ? 'day' : 'week');
    const end = start.endOf(view === 'day' ? 'day' : 'week');
    const filters =
    {
        status,
        group: makeup ? undefined : group,
        student,
        ...(makeup || view === 'list' ? {} : { from: start.toUTC().toISO(), to: end.toUTC().toISO() }),
    };
    const list = useList(makeup ? 'makeup-lessons' : 'sessions', filters);
    const calendar = useAll('sessions', filters, !makeup && view !== 'list');
    const shift = (direction: number) =>
        setSelected(
            DateTime.fromISO(selected)
                .plus(view === 'day' ? { days: direction } : { weeks: direction })
                .toISODate()!,
        );
    return (
        <>
            <PageHeader
                title={makeup ? tr('الحصص التعويضية') : tr('جدول الحصص')}
                subtitle={makeup
                    ? tr('فرصة تعلّم جديدة، دون خصم الحصة مرتين.')
                    : tr('خطّط لأسبوعك، وتابع حضور كل طالب.')}
                actions={!makeup && (
                    <button className='btn primary' onClick={() => setCreate(true)}>
                        <Plus size={18} />
                        {tr('إضافة حصة')}
                    </button>
                )}
            />
            {makeup && (
                <div className='info-strip'>
                    {tr('أنشئ التعويض من سجل غياب الطالب. لإعادة الجدولة، افتح الموعد وعدّل تاريخه. يحسب الخصم الافتراضي وفق قرار الحصة الأصلية.')}
                </div>
            )}
            <section className='panel'>
                <div className='toolbar wrap'>
                    {!makeup && (
                        <div className='segmented'>
                            {(
                                [
                                    { id: 'week', name: tr('أسبوع'), icon: CalendarDays },
                                    { id: 'day', name: tr('يوم'), icon: CalendarDays },
                                    { id: 'list', name: tr('قائمة'), icon: List },
                                ] as const
                            ).map((v) => (
                                <button
                                    className={view === v.id ? 'selected' : ''}
                                    key={v.id}
                                    onClick={() => setView(v.id)}
                                >
                                    <v.icon size={16} />
                                    {v.name}
                                </button>
                            ))}
                        </div>
                    )}
                    {!makeup && view !== 'list' && (
                        <div className='calendar-controls'>
                            <button
                                className='icon-button'
                                aria-label={tr('الفترة السابقة')}
                                onClick={() => shift(-1)}
                            >
                                <ChevronRight size={18} />
                            </button>
                            <DatePicker
                                type='date'
                                aria-label={tr('التاريخ')}
                                value={selected}
                                onChange={value => value && setSelected(value)}
                            />
                            <button
                                className='icon-button'
                                aria-label={tr('الفترة التالية')}
                                onClick={() => shift(1)}
                            >
                                <ChevronLeft size={18} />
                            </button>
                            <button
                                className='btn secondary small'
                                onClick={() => setSelected(DateTime.now().setZone(zone).toISODate()!)}
                            >
                                {tr('اليوم')}
                            </button>
                        </div>
                    )}
                    <select
                        aria-label={tr('حالة الحصة')}
                        value={status}
                        onChange={(e) =>
                        {
                            setStatus(e.target.value);
                            list.setPage(1);
                        }}
                    >
                        <option value=''>{tr('كل الحالات')}</option>
                        {['scheduled', 'completed', 'cancelled'].map((s) => (
                            <option value={s} key={s}>
                                {labels[s]}
                            </option>
                        ))}
                    </select>
                    {!makeup && (
                        <select
                            aria-label={tr('المجموعة')}
                            value={group}
                            onChange={(e) =>
                            {
                                setGroup(e.target.value);
                                list.setPage(1);
                            }}
                        >
                            <option value=''>{tr('كل المجموعات')}</option>
                            {groups.data?.map((g) => (
                                <option value={g._id} key={g._id}>
                                    {g.name}
                                </option>
                            ))}
                        </select>
                    )}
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
                </div>
                {makeup || view === 'list'
                    ? (
                        <>
                            <Table
                                rows={list.rows}
                                loading={list.isPending}
                                error={list.error}
                                retry={list.refetch}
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
                                        label: tr('الطالب / المجموعة'),
                                        render: (l) => l.group?.name ?? l.student?.fullName,
                                    },
                                    { label: tr('المادة'), render: (l) => l.subject },
                                    { label: tr('الموعد'), render: (l) => date(l.startsAt, zone, true) },
                                    {
                                        label: tr('المدة'),
                                        render: (l) =>
                                            tr('{0} دقيقة',
                                            {
                                                '0': number(
                                                    (new Date(l.endsAt).getTime()
                                                        - new Date(l.startsAt).getTime()) / 60000,
                                                ),
                                            }),
                                    },
                                    ...(makeup
                                        ? [
                                            {
                                                label: tr('الحصة الأصلية'),
                                                render: (l: RecordData) => (
                                                    <Link
                                                        className='text-link'
                                                        to={`/sessions/${refId(l.makeupOf?.session)}`}
                                                    >
                                                        {l.makeupOf?.session?.title}
                                                    </Link>
                                                ),
                                            },
                                        ]
                                        : []),
                                    { label: tr('الحالة'), render: (l) => <Badge value={l.status} /> },
                                ]}
                            />
                            <Pagination page={list.page} meta={list.meta} onChange={list.setPage} />
                        </>
                    )
                    : calendar.isPending
                    ? <Spinner />
                    : calendar.error
                    ? <ErrorState error={calendar.error} retry={calendar.refetch} />
                    : (
                        <div className={`week-calendar ${view === 'day' ? 'day-calendar' : ''}`}>
                            {Array.from({ length: view === 'day' ? 1 : 7 }, (_, i) => start.plus({ days: i }))
                                .map(
                                    (day) => (
                                        <div className='calendar-day' key={day.toISODate()}>
                                            <div
                                                className={`calendar-day-heading ${
                                                    day.hasSame(DateTime.now().setZone(zone), 'day')
                                                        ? 'is-today'
                                                        : ''
                                                }`}
                                            >
                                                <span>{day.setLocale(getLocale()).toFormat('cccc')}</span>
                                                <strong>{day.setLocale(getLocale()).toFormat('d')}</strong>
                                                <small>{day.setLocale(getLocale()).toFormat('LLL')}</small>
                                            </div>
                                            <div className='calendar-day-lessons'>
                                                {calendar.data
                                                    ?.filter((l) =>
                                                        DateTime.fromISO(l.startsAt).setZone(zone).hasSame(
                                                            day,
                                                            'day',
                                                        )
                                                    )
                                                    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
                                                    .map((l) => (
                                                        <Link
                                                            to={`/sessions/${l._id}`}
                                                            className={`calendar-lesson ${l.status}`}
                                                            key={l._id}
                                                        >
                                                            <span>{time(l.startsAt, zone)}</span>
                                                            <strong>{l.title}</strong>
                                                            <small>
                                                                {l.group?.name ?? l.student?.fullName}
                                                            </small>
                                                            <Badge value={l.status} />
                                                        </Link>
                                                    ))}
                                                {!calendar.data?.some((l) =>
                                                    DateTime.fromISO(l.startsAt).setZone(zone).hasSame(
                                                        day,
                                                        'day',
                                                    )
                                                ) && (
                                                    <span className='calendar-free'>{tr('مساحة متاحة')}</span>
                                                )}
                                            </div>
                                        </div>
                                    ),
                                )}
                        </div>
                    )}
            </section>
            {create && (
                <SessionForm
                    onClose={() =>
                    {
                        setCreate(false);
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
export function SessionDetails()
{
    useLanguage();
    const { id } = useParams();
    const [edit, setEdit] = useState(false);
    const [makeup, setMakeup] = useState<RecordData>();
    const lesson = useQuery(
        { queryKey: ['sessions', id], queryFn: async () => (await api<RecordData>(`/sessions/${id}`)).data },
    );
    const attendance = useAll('attendance', { session: id });
    const subscriptions = useAll('subscriptions');
    const { run, busy } = useAction();
    const { data: config } = useSettings();
    if (lesson.isPending)
    {
        return <Spinner />;
    }
    if (lesson.error || !lesson.data)
    {
        return <ErrorState error={lesson.error} retry={lesson.refetch} />;
    }
    const l = lesson.data;
    return (
        <>
            <Link className='back-link' to={l.makeupOf ? '/makeup-lessons' : '/sessions'}>
                <ArrowRight size={17} />
                {tr('جدول الحصص')}
            </Link>
            <PageHeader
                title={l.title}
                subtitle={`${l.subject} · ${l.group?.name ?? l.student?.fullName ?? ''}`}
                actions={
                    <>
                        {l.status === 'scheduled' && (
                            <>
                                <button className='btn secondary' onClick={() => setEdit(true)}>
                                    <Pencil size={17} />
                                    {tr('تعديل الموعد')}
                                </button>
                                <button
                                    className='btn primary'
                                    disabled={busy}
                                    onClick={() =>
                                    {
                                        if (confirm(tr('تأكيد إكمال الحصة لبدء تسجيل الحضور؟')))
                                        {
                                            void run(
                                                () =>
                                                    send(`/sessions/${id}`, 'PATCH', { status: 'completed' }),
                                                tr('تم إكمال الحصة. سجّل حضور الطلاب.'),
                                            );
                                        }
                                    }}
                                >
                                    <Check size={18} />
                                    {tr('إكمال الحصة')}
                                </button>
                            </>
                        )}
                        {l.status !== 'cancelled' && (
                            <button
                                className='btn danger-button'
                                disabled={busy}
                                onClick={() =>
                                {
                                    if (
                                        confirm(
                                            tr('إلغاء الحصة؟ سيُرد أي خصم مرتبط بالحصة ويُحفظ سجل التصحيح.'),
                                        )
                                    )
                                    {
                                        void run(
                                            () => send(`/sessions/${id}`, 'PATCH', { status: 'cancelled' }),
                                            tr('تم إلغاء الحصة'),
                                        );
                                    }
                                }}
                            >
                                <X size={17} />
                                {tr('إلغاء الحصة')}
                            </button>
                        )}
                    </>
                }
            />
            <div className='panel lesson-overview'>
                <div>
                    <CalendarDays size={22} />
                    <span>
                        {tr('موعد الحصة')}
                        <strong>{date(l.startsAt, config?.timezone, true)}</strong>
                    </span>
                </div>
                <div>
                    <Clock3 size={22} />
                    <span>
                        {tr('المدة')}
                        <strong>
                            {number((new Date(l.endsAt).getTime() - new Date(l.startsAt).getTime()) / 60000)}
                            {' '}
                            {tr('دقيقة')}
                        </strong>
                    </span>
                </div>
                <div>
                    <span>
                        {tr('النوع')}
                        <strong>
                            {labels[l.type]}
                            {l.makeupOf ? tr(' · تعويضية') : ''}
                            {l.trial ? tr(' · تجريبية') : ''}
                        </strong>
                    </span>
                </div>
                <Badge value={l.status} />
            </div>
            {l.makeupOf && (
                <div className='info-strip'>
                    {tr('تعويض عن')}{' '}
                    <Link to={`/sessions/${refId(l.makeupOf?.session)}`}>{l.makeupOf?.session?.title}</Link>
                    {tr('. يُمنع الخصم المزدوج تلقائياً ما لم تختَر التجاوز يدوياً.')}
                </div>
            )}
            {l.notes && <p className='info-strip notes-text'>{l.notes}</p>}
            <section className='panel'>
                <div className='panel-heading'>
                    <div>
                        <h2>{tr('سجل الحضور')}</h2>
                        <p>{tr('اختر قرار الخصم لكل غياب. يمكن تصحيح السجل في أي وقت.')}</p>
                    </div>
                    <span className='count-pill'>{number(attendance.data?.length ?? 0)} {tr('طالب')}</span>
                </div>
                {l.status === 'scheduled' && (
                    <div className='info-strip'>{tr('أكمل الحصة أولاً لتسجيل حضور الطلاب وخصم الحصص.')}</div>
                )}
                {attendance.isPending || subscriptions.isPending
                    ? <Spinner />
                    : attendance.error || subscriptions.error
                    ? (
                        <ErrorState
                            error={attendance.error ?? subscriptions.error}
                            retry={attendance.refetch}
                        />
                    )
                    : !attendance.data?.length
                    ? <Empty />
                    : (
                        <div className='attendance-rows'>
                            {attendance.data.map((a) => (
                                <AttendanceRow
                                    key={`${a._id}:${a.version}`}
                                    attendance={a}
                                    lesson={l}
                                    subscriptions={subscriptions.data ?? []}
                                    onMakeup={setMakeup}
                                />
                            ))}
                        </div>
                    )}
            </section>
            {edit && <SessionForm lesson={l} onClose={() => setEdit(false)} />}
            {makeup && <MakeupForm attendance={makeup} onClose={() => setMakeup(undefined)} />}
        </>
    );
}
function AttendanceRow({
    attendance: a,
    lesson,
    subscriptions,
    onMakeup,
}: {
    attendance: RecordData;
    lesson: RecordData;
    subscriptions: RecordData[];
    onMakeup: (a: RecordData) => void;
})
{
    useLanguage();
    const [status, setStatus] = useState(a.status === 'pending' ? 'present' : a.status);
    const [deduct, setDeduct] = useState(
        a.deductOverride === null ? '' : a.deductOverride ? 'yes' : 'no',
    );
    const [notes, setNotes] = useState(a.notes ?? '');
    const [busy, setBusy] = useState(false);
    const toast = useToast();
    const client = useQueryClient();
    const sub = subscriptions.find(
        (s) =>
            refId(s.enrollment) === refId(a.enrollment)
            && s.status === 'active'
            && new Date(s.startsAt) <= new Date(lesson.startsAt)
            && new Date(s.endsAt) >= new Date(lesson.startsAt),
    );
    useEffect(() =>
    {
        if (['absent', 'excused'].includes(status) && a.status !== status)
        {
            setDeduct('');
        }
    }, [status, a.status]);
    const save = async () =>
    {
        if (['absent', 'excused'].includes(status) && !deduct)
        {
            toast(tr('اختر صراحةً خصم الحصة أو عدم الخصم لهذا الغياب'), true);
            return;
        }
        const input =
        {
            expectedVersion: a.version,
            status,
            deduct: deduct === '' ? null : deduct === 'yes',
            notes,
            overrideInsufficient: false,
        };
        setBusy(true);
        try
        {
            try
            {
                await send(`/attendance/${a._id}`, 'PUT', input);
            }
            catch (e)
            {
                if (
                    e instanceof ApiError
                    && e.code === 'INSUFFICIENT_CREDITS'
                    && confirm(tr('رصيد الطالب غير كافٍ. هل تؤكد الخصم والسماح برصيد سالب؟'))
                )
                {
                    await send(`/attendance/${a._id}`, 'PUT', { ...input, overrideInsufficient: true });
                }
                else
                {
                    throw e;
                }
            }
            await client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'auth' });
            toast(tr('تم حفظ الحضور وقرار الخصم'));
        }
        catch (e)
        {
            toast((e as Error).message, true);
        }
        finally
        {
            setBusy(false);
        }
    };
    return (
        <div className='attendance-row'>
            <div className='attendance-student'>
                <Link className='person-cell' to={`/students/${refId(a.student)}`}>
                    <Avatar name={a.student?.fullName ?? ''} />
                    <div>
                        <strong>{a.student?.fullName}</strong>
                        <small className={!sub ? 'text-warning' : ''}>
                            {sub
                                ? tr('الرصيد: {0} · {1}',
                                {
                                    '0': sub.remainingCredits === null
                                        ? tr('غير محدود')
                                        : number(sub.remainingCredits),
                                    '1': a.deduct ? tr('تم خصم الحصة') : tr('لم تخصم حصة'),
                                })
                                : tr('لا يوجد اشتراك صالح بتاريخ الحصة')}
                        </small>
                    </div>
                </Link>
                <Badge value={a.status} />
            </div>
            <div className='attendance-fields'>
                <label className='field'>
                    <span>{tr('الحضور')}</span>
                    <select
                        value={status}
                        disabled={lesson.status !== 'completed'}
                        onChange={(e) => setStatus(e.target.value)}
                    >
                        {['present', 'late', 'absent', 'excused'].map((s) => (
                            <option key={s} value={s}>
                                {labels[s]}
                            </option>
                        ))}
                    </select>
                </label>
                <label className='field'>
                    <span>{tr('قرار خصم الحصة')}</span>
                    <select
                        value={deduct}
                        disabled={lesson.status !== 'completed'}
                        onChange={(e) => setDeduct(e.target.value)}
                    >
                        <option value=''>
                            {['absent', 'excused'].includes(status)
                                ? tr('اختر قرار الخصم…')
                                : tr('حسب سياسة الحصة والتعويض')}
                        </option>
                        <option value='yes'>{tr('خصم حصة واحدة')}</option>
                        <option value='no'>{tr('بدون خصم')}</option>
                    </select>
                </label>
                <label className='field attendance-note'>
                    <span>{tr('ملاحظة')}</span>
                    <input
                        aria-label={tr('ملاحظة حضور {0}', { '0': a.student?.fullName })}
                        value={notes}
                        disabled={lesson.status !== 'completed'}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder={tr('ملاحظة على الحضور…')}
                    />
                </label>
                <div className='attendance-buttons'>
                    <button
                        className='btn primary small'
                        disabled={busy || lesson.status !== 'completed'}
                        onClick={save}
                    >
                        <Check size={15} />
                        {tr('حفظ')}
                    </button>
                    {['absent', 'excused'].includes(a.status)
                        && !lesson.makeupOf
                        && lesson.status === 'completed' && (
                        <button
                            className='btn secondary small'
                            onClick={() => onMakeup(a)}
                        >
                            {tr('جدولة تعويض')}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
