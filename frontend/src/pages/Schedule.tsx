import { useQuery } from '@tanstack/react-query';
import {
    CalendarDays,
    Check,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    CircleX,
    Clock3,
    Pencil,
    Plus,
    Users,
} from 'lucide-react';
import { DateTime } from 'luxon';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DatePicker } from '../components/DatePicker';
import { ScheduleActions } from '../components/ScheduleActions';
import { SubjectFields, subjectValues } from '../components/SubjectFields';
import { Empty, ErrorState, Modal, Spinner } from '../components/UI';
import { useAttendanceFeedback } from '../context/AttendanceFeedbackContext';
import { DEFAULT_BILLING_RULES } from '../features/lesson-register/RecordFields';
import { prepareScheduleTarget } from '../features/schedule/prepare-schedule-target';
import { ScheduleTargetSetup } from '../features/schedule/ScheduleTargetSetup';
import { useScheduleTargets } from '../features/schedule/useScheduleTargets';
import { useAction, useSettings } from '../hooks/useData';
import { useLanguage } from '../hooks/useLanguage';
import { getLocale, t as tr } from '../i18n/translations';
import { api, send } from '../services/api';
import type { RecordData } from '../types/app-types';
import { date, localInput, number, refId, time, toISO } from '../utils/format';
import { DEFAULT_TIMEZONE } from '../utils/timezone';
import { WeeklyPlanner } from './WeeklyPlanner';

export function Schedule()
{
    useLanguage();
    const { data: config } = useSettings();
    const zone = config?.timezone ?? DEFAULT_TIMEZONE;
    const today = DateTime.now().setZone(zone).toISODate()!;
    const [day, setDay] = useState(today);
    const [adding, setAdding] = useState(false);
    const [checking, setChecking] = useState<RecordData>();
    const [editing, setEditing] = useState<RecordData>();
    const [focused, setFocused] = useState<RecordData>();
    const [planning, setPlanning] = useState(false);
    const [view, setView] = useState<'day' | 'week' | 'month'>('day');
    const query = useQuery(
        {
            queryKey: ['notebook-schedule', day, view],
            refetchInterval: 30000,
            queryFn: async () => (await api<RecordData[]>(`/notebook-schedule?day=${day}&view=${view}`)).data,
            enabled: /^\d{4}-\d{2}-\d{2}$/.test(day) && DateTime.fromISO(day).isValid,
        },
    );
    const lessons = query.data?.filter(s => s.notebook) ?? [];
    const legacy = query.data?.filter(s => !s.notebook) ?? [];
    const shift = (direction: number) =>
        setDay(
            DateTime.fromISO(day).plus(
                view === 'month' ? { months: direction } : { days: direction * (view === 'week' ? 7 : 1) },
            ).toISODate()!,
        );
    const selected = DateTime.fromISO(day);
    const weekStart = selected.minus({ days: (selected.weekday + 1) % 7 });
    if (planning)
    {
        return (
            <>
                <WeeklyPlanner
                    day={day}
                    zone={zone}
                    onClose={savedWeek =>
                    {
                        if (savedWeek)
                        {
                            setDay(savedWeek);
                        }
                        setPlanning(false);
                        setView('day');
                    }}
                    onEdit={setEditing}
                />
                {editing && (
                    <ScheduleForm
                        day={day}
                        zone={zone}
                        lesson={editing}
                        onSaved={setDay}
                        onClose={() => setEditing(undefined)}
                    />
                )}
            </>
        );
    }
    return (
        <div className='book-home'>
            <div className='book-page-heading'>
                <div>
                    <h1>{tr('جدول الحصص')}</h1>
                    <p>{tr('سجّل الحضور أو غيّر موعد الحصة من هنا.')}</p>
                </div>
                <div className='book-heading-actions'>
                    <button className='btn primary' onClick={() => setPlanning(true)}>
                        <Pencil size={18} />
                        {tr('تعديل الجدول الأسبوعي')}
                    </button>
                    <button className='btn secondary' onClick={() => setAdding(true)}>
                        <Plus size={20} />
                        {tr('إضافة موعد')}
                    </button>
                </div>
            </div>
            <div className='book-tabs schedule-view-tabs' role='tablist' aria-label={tr('طريقة عرض الجدول')}>
                {(['day', 'week', 'month'] as const).map(item => (
                    <button
                        key={item}
                        role='tab'
                        aria-selected={view === item}
                        onClick={() => setView(item)}
                    >
                        {tr(item === 'day' ? 'يومي' : item === 'week' ? 'أسبوعي' : 'شهري')}
                    </button>
                ))}
            </div>
            <div className='schedule-day-bar'>
                <div className='schedule-day-arrows'>
                    <button
                        aria-label={tr(
                            view === 'day'
                                ? 'اليوم السابق'
                                : view === 'week'
                                ? 'الأسبوع السابق'
                                : 'الشهر السابق',
                        )}
                        onClick={() => shift(-1)}
                    >
                        <ChevronRight size={20} />
                    </button>
                    <strong>
                        {view === 'month'
                            ? selected.setLocale(getLocale()).toFormat('LLLL yyyy')
                            : view === 'week'
                            ? `${weekStart.setLocale(getLocale()).toFormat('d LLL')} — ${
                                weekStart.plus({ days: 6 }).setLocale(getLocale()).toFormat('d LLL yyyy')
                            }`
                            : selected.setLocale(getLocale()).toFormat(
                                getLocale().startsWith('ar') ? 'cccc، d LLLL' : 'cccc, d LLLL',
                            )}
                    </strong>
                    <button
                        aria-label={tr(
                            view === 'day'
                                ? 'اليوم التالي'
                                : view === 'week'
                                ? 'الأسبوع التالي'
                                : 'الشهر التالي',
                        )}
                        onClick={() => shift(1)}
                    >
                        <ChevronLeft size={20} />
                    </button>
                </div>
                <div className='schedule-day-select'>
                    <button className='btn secondary' onClick={() => setDay(today)}>{tr('اليوم')}</button>
                    <DatePicker aria-label={tr('اختار يوم')} value={day} onChange={setDay} />
                </div>
            </div>
            {query.isPending
                ? <Spinner />
                : query.error
                ? <ErrorState error={query.error} retry={query.refetch} />
                : view !== 'day'
                ? (
                    <ScheduleCalendar
                        view={view}
                        day={day}
                        lessons={lessons}
                        zone={zone}
                        onLesson={setFocused}
                        onDay={value =>
                        {
                            setDay(value);
                            setView('day');
                        }}
                    />
                )
                : lessons.length
                ? (
                    <div className='schedule-list'>
                        {lessons.map(lesson =>
                        {
                            const completed = lesson.status === 'completed';
                            return (
                                <article
                                    key={lesson._id}
                                    className={`schedule-card ${completed ? 'is-completed' : ''}`}
                                >
                                    <div className='schedule-time'>
                                        <strong>{time(lesson.startsAt, zone)}</strong>
                                        <span>
                                            {tr('{0} دقيقة',
                                            {
                                                0: number(
                                                    (new Date(lesson.endsAt).getTime()
                                                        - new Date(lesson.startsAt).getTime()) / 60000,
                                                ),
                                            })}
                                        </span>
                                    </div>
                                    <div className='schedule-identity'>
                                        <span className='schedule-kind'>
                                            {lesson.type === 'group'
                                                ? <Users size={16} />
                                                : <CalendarDays size={16} />}
                                            {lesson.type === 'group' ? tr('مجموعة') : tr('طالب فردي')}
                                        </span>
                                        <h2>
                                            {lesson.group?.name ?? lesson.student?.fullName ?? lesson.title}
                                        </h2>
                                        <p>{lesson.subject}</p>
                                    </div>
                                    {lesson.status === 'scheduled'
                                        ? (
                                            <div className='schedule-check'>
                                                <button
                                                    className='btn secondary schedule-edit'
                                                    onClick={() => setEditing(lesson)}
                                                >
                                                    <Pencil size={16} />
                                                    {tr('تعديل الموعد')}
                                                </button>
                                                <button
                                                    className='btn primary'
                                                    onClick={() => setChecking(lesson)}
                                                >
                                                    <Check size={20} />
                                                    {tr('تسجيل الحضور')}
                                                </button>
                                            </div>
                                        )
                                        : (
                                            <span className={`schedule-done is-${lesson.status}`}>
                                                {completed
                                                    ? <CheckCircle2 size={20} />
                                                    : lesson.status === 'postponed'
                                                    ? <Clock3 size={20} />
                                                    : <CircleX size={20} />}
                                                {completed
                                                    ? tr('تم تسجيل الحضور')
                                                    : lesson.status === 'postponed'
                                                    ? tr('مؤجلة')
                                                    : tr('ملغاة')}
                                            </span>
                                        )}
                                    {lesson.notebook && lesson.status !== 'cancelled' && (
                                        <ScheduleActions
                                            compact
                                            lesson={lesson}
                                            zone={zone}
                                            onNavigate={value =>
                                            {
                                                setDay(value);
                                                setView('day');
                                            }}
                                            onDone={() => void query.refetch()}
                                        />
                                    )}
                                    <Link
                                        className='schedule-book-link'
                                        to={`/notebooks/${lesson.type}/${
                                            refId(lesson.type === 'group' ? lesson.group : lesson.enrollment)
                                        }`}
                                    >
                                        {tr('عرض الحصص')}
                                    </Link>
                                </article>
                            );
                        })}
                    </div>
                )
                : (
                    <Empty
                        text={tr('مفيش حصص في اليوم ده')}
                        detail={tr('أضف موعدًا لطالب أو مجموعة لعرضه هنا.')}
                        action={
                            <button
                                className='btn secondary'
                                onClick={() => setAdding(true)}
                            >
                                <Plus size={18} />
                                {tr('إضافة موعد')}
                            </button>
                        }
                    />
                )}
            {legacy.length > 0 && (
                <details className='book-future-bills'>
                    <summary>{tr('مواعيد مسجلة بالنظام السابق')} ({number(legacy.length)})</summary>
                    {legacy.map(s => (
                        <Link className='schedule-legacy' to={`/sessions/${s._id}`} key={s._id}>
                            <Clock3 size={18} />
                            {time(s.startsAt, zone)} · {s.title}
                            <span>{tr('فتح الحصة')}</span>
                        </Link>
                    ))}
                </details>
            )}
            {adding && (
                <ScheduleForm
                    day={day}
                    zone={zone}
                    onSaved={setDay}
                    onClose={() => setAdding(false)}
                />
            )}
            {editing && (
                <ScheduleForm
                    day={day}
                    zone={zone}
                    lesson={editing}
                    onSaved={setDay}
                    onClose={() => setEditing(undefined)}
                />
            )}
            {checking && <CheckAttendance lesson={checking} onClose={() => setChecking(undefined)} />}
            {focused && (
                <Modal
                    title={focused.group?.name ?? focused.student?.fullName ?? focused.title}
                    onClose={() => setFocused(undefined)}
                >
                    <div className='book-form'>
                        <p>{date(focused.startsAt, zone, true)}</p>
                        <p>{focused.subject}</p>
                        {focused.status === 'scheduled'
                            ? (
                                <div className='book-form-actions'>
                                    <button
                                        className='btn secondary'
                                        onClick={() =>
                                        {
                                            setEditing(focused);
                                            setFocused(undefined);
                                        }}
                                    >
                                        <Pencil size={16} />
                                        {tr('تعديل الموعد')}
                                    </button>
                                    <button
                                        className='btn primary'
                                        onClick={() =>
                                        {
                                            setChecking(focused);
                                            setFocused(undefined);
                                        }}
                                    >
                                        <Check size={18} />
                                        {tr('تسجيل الحضور')}
                                    </button>
                                </div>
                            )
                            : (
                                <p className='schedule-done'>
                                    {tr(
                                        focused.status === 'completed'
                                            ? 'تم تسجيل الحضور'
                                            : focused.status === 'postponed'
                                            ? 'مؤجلة'
                                            : 'ملغاة',
                                    )}
                                </p>
                            )}
                        <ScheduleActions lesson={focused} zone={zone} onDone={() => setFocused(undefined)} />
                    </div>
                </Modal>
            )}
        </div>
    );
}

function ScheduleCalendar({ view, day, lessons, zone, onLesson, onDay }: {
    view: 'week' | 'month';
    day: string;
    lessons: RecordData[];
    zone: string;
    onLesson: (lesson: RecordData) => void;
    onDay: (day: string) => void;
})
{
    const selected = DateTime.fromISO(day);
    const first = view === 'month' ? selected.startOf('month') : selected;
    const start = first.minus({ days: (first.weekday + 1) % 7 });
    const days = Array.from(
        { length: view === 'week' ? 7 : Math.ceil(((first.weekday + 1) % 7 + first.daysInMonth!) / 7) * 7 },
        (_, i) => start.plus({ days: i }),
    );
    const grouped = new Map<string, RecordData[]>();
    for (const lesson of lessons)
    {
        const key = DateTime.fromISO(lesson.startsAt).setZone(zone).toISODate()!;
        grouped.set(key, [...(grouped.get(key) ?? []), lesson]);
    }
    const today = DateTime.now().setZone(zone).toISODate();
    return (
        <section
            className='schedule-calendar-section'
            aria-label={tr(view === 'week' ? 'الجدول الأسبوعي' : 'الجدول الشهري')}
        >
            <p className='calendar-scroll-hint'>
                {tr('اضغط على الحصة لتعديلها أو تسجيل الحضور. اسحب الجدول لعرض باقي الأيام.')}
            </p>
            <div className='schedule-calendar-scroll' tabIndex={0} aria-label={tr('جدول يمكن تمريره أفقيًا')}>
                <div className={`schedule-calendar-grid view-${view}`}>
                    {Array.from(
                        { length: 7 },
                        (_, i) => (
                            <div className='schedule-weekday' key={`weekday-${i}`}>
                                {start.plus({ days: i }).setLocale(getLocale()).toFormat('cccc')}
                            </div>
                        ),
                    )}
                    {days.map(current =>
                    {
                        const iso = current.toISODate()!;
                        const items = grouped.get(iso) ?? [];
                        const displayed = view === 'month' ? items.slice(0, 3) : items;
                        return (
                            <section
                                key={iso}
                                className={`schedule-calendar-day ${iso === today ? 'today' : ''} ${
                                    view === 'month' && current.month !== selected.month
                                        ? 'outside-month'
                                        : ''
                                }`}
                            >
                                <button
                                    className='calendar-date-button'
                                    aria-label={date(iso, zone)}
                                    onClick={() => onDay(iso)}
                                >
                                    {current.setLocale(getLocale()).toFormat(view === 'week' ? 'd LLL' : 'd')}
                                    {items.length > 0 && <small>{number(items.length)}</small>}
                                </button>
                                <div className='calendar-day-lessons'>
                                    {displayed.map(lesson => (
                                        <button
                                            className={`calendar-lesson ${lesson.status}`}
                                            key={lesson._id}
                                            onClick={() => onLesson(lesson)}
                                        >
                                            <span>
                                                {time(lesson.startsAt, zone)}
                                                {lesson.status === 'completed' && <Check size={13} />}
                                            </span>
                                            <strong>
                                                {lesson.group?.name ?? lesson.student?.fullName
                                                    ?? lesson.title}
                                            </strong>
                                        </button>
                                    ))}
                                </div>
                                {items.length > displayed.length && (
                                    <button
                                        className='calendar-more'
                                        onClick={() => onDay(iso)}
                                    >
                                        {tr('{0} حصص أخرى', { 0: number(items.length - displayed.length) })}
                                    </button>
                                )}
                                {view === 'week' && !items.length && (
                                    <span className='calendar-free-day'>{tr('لا توجد حصص')}</span>
                                )}
                            </section>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}

function ScheduleForm(
    { day, zone, lesson, onSaved, onClose }: {
        day: string;
        zone: string;
        lesson?: RecordData;
        onSaved: (day: string) => void;
        onClose: () => void;
    },
)
{
    const action = useAction();
    const books = useScheduleTargets();
    const [book, setBook] = useState(
        lesson ? `${lesson.type}:${refId(lesson.type === 'group' ? lesson.group : lesson.enrollment)}` : '',
    );
    const [subjects, setSubjects] = useState<string[]>(
        lesson?.subjects?.length ? lesson.subjects : lesson ? [lesson.subject] : [''],
    );
    const [at, setAt] = useState(lesson ? localInput(lesson.startsAt, zone) : `${day}T16:00`);
    const [duration, setDuration] = useState(
        lesson
            ? String((new Date(lesson.endsAt).getTime() - new Date(lesson.startsAt).getTime()) / 60000)
            : '60',
    );
    const [scope, setScope] = useState('single');
    const [notes, setNotes] = useState(lesson?.notes ?? '');
    const [repeat, setRepeat] = useState(false);
    const [weeks, setWeeks] = useState('4');
    const [requestKey] = useState(() => crypto.randomUUID());
    const available = books.targets;
    const [rules, setRules] = useState<RecordData>(DEFAULT_BILLING_RULES);
    const [setupStudents, setSetupStudents] = useState<string[]>([]);
    const selectedTarget = available.find(item => `${item.kind}:${item._id}` === book);
    return (
        <Modal title={tr(lesson ? 'تعديل الموعد' : 'إضافة موعد')} onClose={onClose}>
            <form
                className='book-form'
                onSubmit={async e =>
                {
                    e.preventDefault();
                    const selected = available.find((b: RecordData) => `${b.kind}:${b._id}` === book);
                    if (!selected)
                    {
                        return;
                    }
                    if (
                        await action.run(async () =>
                        {
                            const prepared = await prepareScheduleTarget(
                                selected,
                                subjectValues(subjects),
                                rules,
                                setupStudents,
                                requestKey,
                            );
                            return send(
                                lesson ? `/notebook-schedule/${lesson._id}` : '/notebook-schedule',
                                lesson ? 'PATCH' : 'POST',
                                {
                                    kind: prepared.kind,
                                    book: prepared._id,
                                    startsAt: toISO(at, zone),
                                    duration: Number(duration),
                                    subjects: subjectValues(subjects),
                                    ...(lesson
                                        ? { expectedRevision: lesson.revision ?? 0, scope, notes }
                                        : { repeatWeeks: repeat ? Number(weeks) : 1, requestKey }),
                                },
                            );
                        })
                    )
                    {
                        onSaved(at.slice(0, 10));
                        onClose();
                    }
                }}
            >
                {books.isPending
                    ? <Spinner />
                    : books.error
                    ? <ErrorState error={books.error} retry={books.refetch} />
                    : (
                        <>
                            <label className='book-field'>
                                <span>{tr('الحصة لمين؟')}</span>
                                <select
                                    aria-label={tr('الحصة لمين؟')}
                                    required
                                    value={book}
                                    onChange={e =>
                                    {
                                        setBook(e.target.value);
                                        setSetupStudents([]);
                                        const selected = available.find((item: RecordData) =>
                                            `${item.kind}:${item._id}` === e.target.value
                                        );
                                        setSubjects(
                                            selected?.subjects?.length
                                                ? selected.subjects
                                                : [selected?.subject ?? ''],
                                        );
                                    }}
                                >
                                    <option value=''>{tr('اختار طالب أو مجموعة')}</option>
                                    {available.map((b: RecordData) => (
                                        <option value={`${b.kind}:${b._id}`} key={b._id}>
                                            {[b.name, b.subject].filter(Boolean).join(' · ')}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            {!available.length && (
                                <p className='book-inline-note'>
                                    {tr('أضف المجموعة أو الطالب وحدد نظام الحصص أولًا.')}{' '}
                                    <Link to='/notebooks'>{tr('كل السجلات')}</Link>
                                </p>
                            )}
                            <SubjectFields value={subjects} onChange={setSubjects} />
                            <ScheduleTargetSetup
                                target={selectedTarget}
                                rules={rules}
                                onRules={setRules}
                                students={setupStudents}
                                onStudents={setSetupStudents}
                            />
                            <label className='book-field'>
                                <span>{tr('موعد الحصة')}</span>
                                <DatePicker
                                    required
                                    type='datetime-local'
                                    value={at}
                                    onChange={setAt}
                                    aria-label={tr('موعد الحصة')}
                                />
                            </label>
                            <label className='book-field'>
                                <span>{tr('مدة الحصة')}</span>
                                <select
                                    aria-label={tr('مدة الحصة')}
                                    value={duration}
                                    onChange={e => setDuration(e.target.value)}
                                >
                                    {[30, 45, 60, 90, 120].map(n => (
                                        <option key={n} value={n}>{tr('{0} دقيقة', { 0: number(n) })}</option>
                                    ))}
                                </select>
                            </label>
                            {lesson
                                ? (
                                    <>
                                        <label className='book-field'>
                                            <span>{tr('تطبيق التعديل على')}</span>
                                            <select
                                                aria-label={tr('تطبيق التعديل على')}
                                                value={scope}
                                                onChange={e => setScope(e.target.value)}
                                            >
                                                <option value='single'>{tr('هذه الحصة فقط')}</option>
                                                {lesson.recurrenceId && (
                                                    <option value='following'>
                                                        {tr('هذه الحصة والحصص التالية')}
                                                    </option>
                                                )}
                                            </select>
                                        </label>
                                        <p className='book-inline-note'>
                                            {tr('الحصص التي سُجّل حضورها تظل محفوظة كما هي.')}
                                        </p>
                                        <label className='book-field'>
                                            <span>{tr('ملاحظات (اختياري)')}</span>
                                            <textarea
                                                value={notes}
                                                rows={2}
                                                maxLength={5000}
                                                onChange={e => setNotes(e.target.value)}
                                            />
                                        </label>
                                    </>
                                )
                                : (
                                    <label className='schedule-repeat'>
                                        <input
                                            type='checkbox'
                                            checked={repeat}
                                            onChange={e => setRepeat(e.target.checked)}
                                        />
                                        {tr('نفس الموعد كل أسبوع')}
                                    </label>
                                )}
                            {!lesson && repeat && (
                                <label className='book-field'>
                                    <span>{tr('عدد الأسابيع، شامل الأسبوع ده')}</span>
                                    <input
                                        type='number'
                                        required
                                        min='1'
                                        max='26'
                                        value={weeks}
                                        onChange={e => setWeeks(e.target.value)}
                                    />
                                </label>
                            )}
                            <p className='book-inline-note'>
                                {tr('إضافة الموعد لا تحسب حصة. الحصة تتحسب بعد تأكيد الحضور فقط.')}
                            </p>
                        </>
                    )}
                <div className='book-form-actions'>
                    <button className='btn primary' disabled={action.busy || !available.length || !book}>
                        {tr(lesson ? 'حفظ التعديل' : 'حفظ الموعد')}
                    </button>
                    <button type='button' className='btn secondary' onClick={onClose}>{tr('إلغاء')}</button>
                </div>
            </form>
            {lesson && <ScheduleActions lesson={lesson} zone={zone} onDone={onClose} />}
        </Modal>
    );
}

function CheckAttendance({ lesson, onClose }: { lesson: RecordData; onClose: () => void; })
{
    const action = useAction();
    const showReceipt = useAttendanceFeedback();
    const kind = lesson.type;
    const bookId = refId(kind === 'group' ? lesson.group : lesson.enrollment);
    const query = useQuery(
        {
            queryKey: ['notebooks', `/${kind}/${bookId}`],
            queryFn: async () => (await api<RecordData>(`/notebooks/${kind}/${bookId}`)).data,
        },
    );
    const [choice, setChoice] = useState(kind === 'individual' ? 'all' : '');
    const [absent, setAbsent] = useState<string[]>([]);
    const [requestKey] = useState(() => crypto.randomUUID());
    return (
        <Modal title={tr('تأكيد حضور الحصة')} onClose={onClose}>
            <div className='book-form'>
                {query.isPending
                    ? <Spinner />
                    : query.error || !query.data
                    ? <ErrorState error={query.error} retry={query.refetch} />
                    : (
                        <>
                            <div className='attendance-confirm-heading'>
                                <strong>{query.data.name}</strong>
                                <p>{date(lesson.startsAt, DEFAULT_TIMEZONE, true)}</p>
                            </div>
                            {kind === 'group'
                                ? (
                                    <>
                                        <p>{tr('المجموعة كلها حاضرة؟')}</p>
                                        <div className='attendance-options'>
                                            <button
                                                type='button'
                                                aria-pressed={choice === 'all'}
                                                onClick={() =>
                                                {
                                                    setChoice('all');
                                                    setAbsent([]);
                                                }}
                                            >
                                                <CheckCircle2 size={24} />
                                                <strong>{tr('الكل حاضر')}</strong>
                                                <small>{tr('تأكيد حضور كل طلاب المجموعة')}</small>
                                            </button>
                                            <button
                                                type='button'
                                                aria-pressed={choice === 'some'}
                                                onClick={() => setChoice('some')}
                                            >
                                                <Users size={24} />
                                                <strong>{tr('فيه طلاب غايبين')}</strong>
                                                <small>{tr('اختار أسماء الغايبين')}</small>
                                            </button>
                                        </div>
                                    </>
                                )
                                : (
                                    <div className='book-segment'>
                                        <button
                                            type='button'
                                            aria-pressed={choice === 'all'}
                                            onClick={() =>
                                            {
                                                setChoice('all');
                                                setAbsent([]);
                                            }}
                                        >
                                            {tr('الطالب حاضر')}
                                        </button>
                                        <button
                                            type='button'
                                            aria-pressed={choice === 'some'}
                                            onClick={() =>
                                            {
                                                setChoice('some');
                                                setAbsent(query.data!.members.map((m: RecordData) => m._id));
                                            }}
                                        >
                                            {tr('الطالب غائب')}
                                        </button>
                                    </div>
                                )}
                            {choice === 'some' && kind === 'group' && (
                                <fieldset className='absent-student-list'>
                                    <legend>{tr('علّم على الطالب الغائب فقط')}</legend>
                                    {query.data.members.map((m: RecordData) => (
                                        <label key={m._id}>
                                            <input
                                                type='checkbox'
                                                checked={absent.includes(m._id)}
                                                onChange={e =>
                                                    setAbsent(
                                                        e.target.checked
                                                            ? [...absent, m._id]
                                                            : absent.filter(id => id !== m._id),
                                                    )}
                                            />
                                            <span>{m.student.fullName}</span>
                                            <small>{absent.includes(m._id) ? tr('غائب') : tr('حاضر')}</small>
                                        </label>
                                    ))}
                                </fieldset>
                            )}
                            <p className='book-inline-note'>
                                {tr('الحاضر يُضاف لعدّاد حصصه، والغائب لا تُحسب عليه الحصة.')}
                            </p>
                            <div className='book-form-actions'>
                                <button
                                    type='button'
                                    className='btn primary'
                                    disabled={action.busy || !choice
                                        || (choice === 'some' && absent.length === 0)}
                                    onClick={async () =>
                                    {
                                        if (
                                            await action.run(async () =>
                                            {
                                                const result = await send(
                                                    `/notebooks/${kind}/${bookId}/lessons`,
                                                    'POST',
                                                    {
                                                        scheduleId: lesson._id,
                                                        startsAt: lesson.startsAt,
                                                        status: 'completed',
                                                        rows: query.data!.members.map((m: RecordData) => (
                                                            {
                                                                enrollment: m._id,
                                                                status: absent.includes(m._id)
                                                                    ? 'absent'
                                                                    : 'present',
                                                            }
                                                        )),
                                                        requestKey,
                                                    },
                                                );
                                                showReceipt(result.data.attendanceReceipt);
                                            }, null)
                                        )
                                        {
                                            onClose();
                                        }
                                    }}
                                >
                                    <Check size={19} />
                                    {tr('تأكيد الحضور وحساب الحصة')}
                                </button>
                                <button type='button' className='btn secondary' onClick={onClose}>
                                    {tr('إلغاء')}
                                </button>
                            </div>
                        </>
                    )}
            </div>
        </Modal>
    );
}
