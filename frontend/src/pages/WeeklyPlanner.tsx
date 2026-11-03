import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronLeft, ChevronRight, Pencil, Plus, Trash2, X } from 'lucide-react';
import { DateTime } from 'luxon';
import { useState } from 'react';
import { DatePicker } from '../components/DatePicker';
import { SubjectFields, subjectValues } from '../components/SubjectFields';
import { TimePicker } from '../components/TimePicker';
import { ErrorState, Modal, Spinner } from '../components/UI';
import { DEFAULT_BILLING_RULES } from '../features/lesson-register/RecordFields';
import { MobileWeekPlanner } from '../features/schedule/MobileWeekPlanner';
import type { PlannerSlot } from '../features/schedule/planner-types';
import { prepareScheduleTarget } from '../features/schedule/prepare-schedule-target';
import { ScheduleTargetSetup } from '../features/schedule/ScheduleTargetSetup';
import { useScheduleTargets } from '../features/schedule/useScheduleTargets';
import { useAction } from '../hooks/useData';
import { useLanguage } from '../hooks/useLanguage';
import { getLocale, t as tr } from '../i18n/translations';
import { allRecords, send } from '../services/api';
import type { RecordData } from '../types/app-types';
import { number, time } from '../utils/format';

export function WeeklyPlanner(
    { day, zone, onClose, onEdit }: {
        day: string;
        zone: string;
        onClose: (savedWeek?: string) => void;
        onEdit: (lesson: RecordData) => void;
    },
)
{
    useLanguage();
    const [start, setStart] = useState(() => weekStart(day));
    const [drafts, setDrafts] = useState<PlannerSlot[]>([]);
    const [picking, setPicking] = useState<{ weekday: number; time: string; }>();
    const [weeks, setWeeks] = useState(4);
    const [showAllHours, setShowAllHours] = useState(false);
    const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
    const action = useAction();
    const books = useScheduleTargets();
    const first = DateTime.fromISO(start, { zone });
    const lessons = useQuery(
        {
            queryKey: ['weekly-planner', start, zone],
            queryFn: () =>
                allRecords('/sessions',
                {
                    from: first.toUTC().toISO(),
                    to: first.plus({ days: 6 }).endOf('day').toUTC().toISO(),
                }),
        },
    );
    const available = books.targets;
    const fromHour = showAllHours ? 0 : 8;
    const toHour = showAllHours ? 24 : 23;
    const rows = Array.from({ length: (toHour - fromHour) * 2 }, (_, i) => fromHour * 60 + i * 30);
    const height = rows.length * 40;
    const busyLessons = (lessons.data ?? []).filter(s => ['scheduled', 'completed'].includes(s.status));
    const position = (minute: number) => (minute - fromHour * 60) / 30 * 40;
    const save = async () =>
    {
        if (
            await action.run(
                () => send('/weekly-planner', 'POST', { startsOn: start, weeks, requestKey, slots: drafts }),
                tr('تم حفظ الجدول الأسبوعي'),
            )
        )
        {
            setDrafts([]);
            setRequestKey(crypto.randomUUID());
            onClose(start);
        }
    };
    const add = (slots: PlannerSlot[]) =>
    {
        const next = [...drafts];
        for (const slot of slots)
        {
            const minute = minuteOf(slot.time);
            const conflict = next.some(s =>
                s.weekday === slot.weekday && minuteOf(s.time) < minute + slot.duration
                && minuteOf(s.time) + s.duration > minute
            )
                || busyLessons.some(s =>
                {
                    const starts = DateTime.fromISO(s.startsAt).setZone(zone);
                    const ends = DateTime.fromISO(s.endsAt).setZone(zone);
                    const at = first.plus({ days: slot.weekday }).set(
                        { hour: Math.floor(minute / 60), minute: minute % 60 },
                    );
                    return starts < at.plus({ minutes: slot.duration }) && ends > at;
                });
            if (conflict)
            {
                throw new Error(tr('يوجد تعارض في المواعيد. غيّر الموعد المتداخل ثم احفظ مرة أخرى.'));
            }
            next.push(slot);
        }
        setDrafts(next);
        setPicking(undefined);
    };
    return (
        <section className='weekly-planner'>
            <div className='book-page-heading'>
                <div>
                    <h1>{tr('تعديل الجدول الأسبوعي')}</h1>
                    <p className='planner-desktop-copy'>
                        {tr('اضغط على خانة فارغة، واختار المجموعة أو الطالب وأيام الحصص.')}
                    </p>
                    <p className='planner-mobile-copy'>{tr('اختار يومًا، وأضف موعد المجموعة أو الطالب.')}</p>
                </div>
                <button className='btn secondary' disabled={action.busy} onClick={() => onClose()}>
                    <X size={18} />
                    {tr('العودة للجدول اليومي')}
                </button>
            </div>
            <div className='planner-controls'>
                <div className='schedule-day-arrows'>
                    <button
                        disabled={drafts.length > 0}
                        aria-label={tr('الأسبوع السابق')}
                        onClick={() => setStart(first.minus({ weeks: 1 }).toISODate()!)}
                    >
                        <ChevronRight size={18} />
                    </button>
                    <strong>
                        {first.setLocale(getLocale()).toFormat('d LLL')} —{' '}
                        {first.plus({ days: 6 }).setLocale(getLocale()).toFormat('d LLL yyyy')}
                    </strong>
                    <button
                        disabled={drafts.length > 0}
                        aria-label={tr('الأسبوع التالي')}
                        onClick={() => setStart(first.plus({ weeks: 1 }).toISODate()!)}
                    >
                        <ChevronLeft size={18} />
                    </button>
                </div>
                {!drafts.length && (
                    <DatePicker
                        aria-label={tr('اختار أسبوع البدء')}
                        value={start}
                        onChange={value =>
                        {
                            if (DateTime.fromISO(value).isValid)
                            {
                                setStart(weekStart(value));
                            }
                        }}
                    />
                )}
                <label className='planner-hours'>
                    <input
                        type='checkbox'
                        checked={showAllHours}
                        onChange={e => setShowAllHours(e.target.checked)}
                    />
                    {tr('عرض كل ساعات اليوم')}
                </label>
            </div>
            <p className='planner-instructions'>
                {tr('الخانات الخضراء مواعيد محفوظة، والمتقطعة مواعيد جديدة لم تُحفظ بعد.')}
            </p>
            {books.error || lessons.error
                ? (
                    <ErrorState
                        error={books.error || lessons.error}
                        retry={() =>
                        {
                            void books.refetch();
                            void lessons.refetch();
                        }}
                    />
                )
                : books.isPending || lessons.isPending
                ? <Spinner />
                : (
                    <>
                        <MobileWeekPlanner
                            first={first}
                            initialDay={day}
                            lessons={busyLessons}
                            drafts={drafts}
                            books={available}
                            zone={zone}
                            onPick={setPicking}
                            onEdit={onEdit}
                            onRemove={index => setDrafts(drafts.filter((_, i) => i !== index))}
                        />
                        <div
                            className='planner-scroll'
                            tabIndex={0}
                            aria-label={tr('شبكة أيام الأسبوع وساعاته')}
                        >
                            <div className='planner-grid'>
                                <div className='planner-time-column'>
                                    <div className='planner-grid-header'>{tr('الوقت')}</div>
                                    <div style={{ height }}>
                                        {rows.map(minute => (
                                            <div key={minute} className='planner-time-label'>
                                                {time(
                                                    first.set(
                                                        {
                                                            hour: Math.floor(minute / 60),
                                                            minute: minute % 60,
                                                        },
                                                    ).toISO()!,
                                                    zone,
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                                {Array.from({ length: 7 }, (_, weekday) =>
                                {
                                    const date = first.plus({ days: weekday });
                                    const existing = busyLessons.filter(s =>
                                        DateTime.fromISO(s.startsAt).setZone(zone).toISODate()
                                            === date.toISODate()
                                    );
                                    return (
                                        <div className='planner-day' key={weekday}>
                                            <div className='planner-grid-header'>
                                                <strong>
                                                    {date.setLocale(getLocale()).toFormat('cccc')}
                                                </strong>
                                                <small>{date.setLocale(getLocale()).toFormat('d LLL')}</small>
                                            </div>
                                            <div className='planner-day-body' style={{ height }}>
                                                {rows.map(minute => (
                                                    <button
                                                        type='button'
                                                        className='planner-empty-slot'
                                                        data-testid={`planner-slot-${weekday}-${minute}`}
                                                        key={minute}
                                                        style={{ top: position(minute) }}
                                                        aria-label={tr('حجز {0} الساعة {1}',
                                                        {
                                                            0: date.setLocale(getLocale()).toFormat('cccc'),
                                                            1: time(
                                                                date.set(
                                                                    {
                                                                        hour: Math.floor(minute / 60),
                                                                        minute: minute % 60,
                                                                    },
                                                                ).toISO()!,
                                                                zone,
                                                            ),
                                                        })}
                                                        onClick={() =>
                                                            setPicking(
                                                                {
                                                                    weekday,
                                                                    time: `${
                                                                        String(Math.floor(minute / 60))
                                                                            .padStart(
                                                                                2,
                                                                                '0',
                                                                            )
                                                                    }:${
                                                                        String(minute % 60).padStart(2, '0')
                                                                    }`,
                                                                },
                                                            )}
                                                    >
                                                        <Plus size={13} />
                                                    </button>
                                                ))}
                                                {existing.map(lesson =>
                                                {
                                                    const at = DateTime.fromISO(lesson.startsAt).setZone(
                                                        zone,
                                                    );
                                                    const minute = at.hour * 60 + at.minute;
                                                    if (minute < fromHour * 60 || minute >= toHour * 60)
                                                    {
                                                        return null;
                                                    }
                                                    const duration = (new Date(lesson.endsAt).getTime()
                                                        - new Date(lesson.startsAt).getTime()) / 60000;
                                                    return (
                                                        <button
                                                            type='button'
                                                            className={`planner-booking ${lesson.status}`}
                                                            key={lesson._id}
                                                            style={
                                                            {
                                                                top: position(minute) + 2,
                                                                height: Math.min(
                                                                    height - position(minute) - 4,
                                                                    Math.max(36, duration / 30 * 40 - 4),
                                                                ),
                                                            }}
                                                            disabled={!lesson.notebook
                                                                || lesson.status !== 'scheduled'}
                                                            onClick={() => onEdit(lesson)}
                                                        >
                                                            <span>
                                                                {time(lesson.startsAt, zone)}
                                                                {lesson.status === 'scheduled'
                                                                    && lesson.notebook
                                                                    && <Pencil size={12} />}
                                                            </span>
                                                            <strong>
                                                                {lesson.group?.name
                                                                    ?? lesson.student?.fullName
                                                                    ?? lesson.title}
                                                            </strong>
                                                            {lesson.status === 'completed' && (
                                                                <small>{tr('تم تسجيل الحضور')}</small>
                                                            )}
                                                        </button>
                                                    );
                                                })}
                                                {drafts.map((slot, index) =>
                                                {
                                                    const minute = minuteOf(slot.time);
                                                    if (
                                                        slot.weekday !== weekday || minute < fromHour * 60
                                                        || minute >= toHour * 60
                                                    )
                                                    {
                                                        return null;
                                                    }
                                                    return (
                                                        <div
                                                            className='planner-booking is-draft'
                                                            key={index}
                                                            style={
                                                            {
                                                                top: position(minute) + 2,
                                                                height: Math.min(
                                                                    height - position(minute) - 4,
                                                                    Math.max(36, slot.duration / 30 * 40 - 4),
                                                                ),
                                                            }}
                                                        >
                                                            <span>
                                                                {time(
                                                                    date.set(
                                                                        {
                                                                            hour: Math.floor(minute / 60),
                                                                            minute: minute % 60,
                                                                        },
                                                                    ).toISO()!,
                                                                    zone,
                                                                )}
                                                                <button
                                                                    aria-label={tr('إزالة الموعد المقترح')}
                                                                    onClick={() =>
                                                                        setDrafts(
                                                                            drafts.filter((_, i) =>
                                                                                i !== index
                                                                            ),
                                                                        )}
                                                                >
                                                                    <X size={13} />
                                                                </button>
                                                            </span>
                                                            <strong>
                                                                {available.find(b => b._id === slot.book)
                                                                    ?.name}
                                                            </strong>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </>
                )}
            <div className='planner-save-bar'>
                <div>
                    <strong>{tr('{0} مواعيد جديدة في الأسبوع', { 0: number(drafts.length) })}</strong>
                    <small>{tr('إضافة الموعد لا تحسب حصة. الحصة تتحسب بعد تأكيد الحضور فقط.')}</small>
                </div>
                <label>
                    {tr('تكرار لمدة')}
                    <select
                        aria-label={tr('عدد أسابيع الجدول')}
                        value={weeks}
                        onChange={e => setWeeks(Number(e.target.value))}
                    >
                        {[1, 2, 4, 8, 12, 16, 26].map(n => (
                            <option key={n} value={n}>{tr('{0} أسابيع', { 0: number(n) })}</option>
                        ))}
                    </select>
                </label>
                <button className='btn primary' disabled={!drafts.length || action.busy} onClick={save}>
                    <Check size={18} />
                    {tr('حفظ الجدول')}
                </button>
                {drafts.length > 0 && (
                    <button
                        className='planner-discard'
                        disabled={action.busy}
                        onClick={() => setDrafts([])}
                    >
                        <Trash2 size={17} />
                        {tr('مسح المقترحات')}
                    </button>
                )}
            </div>
            {picking && (
                <SlotPicker
                    initial={picking}
                    books={available}
                    first={first}
                    onClose={() => setPicking(undefined)}
                    onAdd={add}
                />
            )}
        </section>
    );
}
function weekStart(day: string)
{
    const value = DateTime.fromISO(day);
    return value.minus({ days: (value.weekday + 1) % 7 }).toISODate()!;
}
function minuteOf(value: string)
{
    const [hour, minute] = value.split(':').map(Number);
    return hour * 60 + minute;
}

function SlotPicker(
    { initial, books, first, onClose, onAdd }: {
        initial: { weekday: number; time: string; };
        books: RecordData[];
        first: DateTime;
        onClose: () => void;
        onAdd: (slots: PlannerSlot[]) => void;
    },
)
{
    const [book, setBook] = useState('');
    const [subjects, setSubjects] = useState<string[]>(['']);
    const [at, setAt] = useState(initial.time);
    const [duration, setDuration] = useState(60);
    const [days, setDays] = useState([initial.weekday]);
    const [error, setError] = useState('');
    const [rules, setRules] = useState<RecordData>(DEFAULT_BILLING_RULES);
    const [students, setStudents] = useState<string[]>([]);
    const [requestKey] = useState(() => crypto.randomUUID());
    const [busy, setBusy] = useState(false);
    const client = useQueryClient();
    const selected = books.find(item => item._id === book);
    return (
        <Modal title={tr('مواعيد المجموعة أو الطالب')} onClose={onClose} fullScreenOnMobile>
            <form
                className='book-form'
                onSubmit={async e =>
                {
                    e.preventDefault();
                    if (!selected)
                    {
                        return;
                    }
                    try
                    {
                        setBusy(true);
                        const prepared = await prepareScheduleTarget(
                            selected,
                            subjectValues(subjects),
                            rules,
                            students,
                            requestKey,
                        );
                        void client.invalidateQueries({ predicate: query => query.queryKey[0] !== 'auth' });
                        onAdd(
                            [...days].sort((a, b) => a - b).map(weekday => (
                                {
                                    kind: prepared.kind,
                                    book: prepared._id,
                                    weekday,
                                    time: at,
                                    duration,
                                    subjects: subjectValues(subjects),
                                }
                            )),
                        );
                    }
                    catch (reason)
                    {
                        setError((reason as Error).message);
                    }
                    finally
                    {
                        setBusy(false);
                    }
                }}
            >
                <label className='book-field'>
                    <span>{tr('الحصة لمين؟')}</span>
                    <select
                        aria-label={tr('الحصة لمين؟')}
                        required
                        value={book}
                        onChange={e =>
                        {
                            setBook(e.target.value);
                            setStudents([]);
                            const selected = books.find(item => item._id === e.target.value);
                            setSubjects(
                                selected?.subjects?.length ? selected.subjects : [selected?.subject ?? ''],
                            );
                            setError('');
                        }}
                    >
                        <option value=''>{tr('اختار طالب أو مجموعة')}</option>
                        {books.map(b => (
                            <option key={b._id} value={b._id}>
                                {[b.name, b.subject].filter(Boolean).join(' · ')}
                            </option>
                        ))}
                    </select>
                </label>
                {!books.length && (
                    <p className='book-inline-note'>
                        {tr('أضف المجموعة أو الطالب وحدد نظام الحصص أولًا.')}
                    </p>
                )}
                <SubjectFields value={subjects} onChange={setSubjects} />
                <ScheduleTargetSetup
                    target={selected}
                    rules={rules}
                    onRules={setRules}
                    students={students}
                    onStudents={setStudents}
                />
                <fieldset className='planner-day-picker'>
                    <legend>{tr('أيام الحصص في الأسبوع')}</legend>
                    <p>{tr('اختار كل الأيام المطلوبة لنفس المجموعة، مثل السبت والاثنين والأربعاء.')}</p>
                    <div>
                        {Array.from(
                            { length: 7 },
                            (_, day) => (
                                <label key={day} className={days.includes(day) ? 'chosen' : ''}>
                                    <input
                                        type='checkbox'
                                        checked={days.includes(day)}
                                        onChange={e =>
                                        {
                                            setDays(
                                                e.target.checked
                                                    ? [...days, day]
                                                    : days.filter(d => d !== day),
                                            );
                                            setError('');
                                        }}
                                    />
                                    {first.plus({ days: day }).setLocale(getLocale()).toFormat('cccc')}
                                </label>
                            ),
                        )}
                    </div>
                </fieldset>
                <div className='planner-slot-settings'>
                    <div className='book-field'>
                        <span>{tr('الوقت في الأيام المختارة')}</span>
                        <TimePicker
                            value={at}
                            onChange={value =>
                            {
                                setAt(value);
                                setError('');
                            }}
                        />
                    </div>
                    <label className='book-field'>
                        <span>{tr('مدة الحصة')}</span>
                        <select
                            aria-label={tr('مدة الحصة')}
                            value={duration}
                            onChange={e => setDuration(Number(e.target.value))}
                        >
                            {[30, 45, 60, 90, 120].map(n => (
                                <option key={n} value={n}>{tr('{0} دقيقة', { 0: number(n) })}</option>
                            ))}
                        </select>
                    </label>
                </div>
                {error && <p className='inline-error' role='alert'>{error}</p>}
                <p className='book-inline-note'>
                    {tr('لو المواعيد مختلفة في بعض الأيام، ضيفها من خاناتها بعد كده.')}
                </p>
                <div className='book-form-actions'>
                    <button className='btn primary' disabled={!book || !days.length || busy}>
                        {tr('إضافة المواعيد للمخطط')}
                    </button>
                    <button type='button' className='btn secondary' onClick={onClose}>{tr('إلغاء')}</button>
                </div>
            </form>
        </Modal>
    );
}
