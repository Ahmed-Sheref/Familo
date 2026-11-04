import { Check, X } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useRef, useState } from 'react';
import { SubjectFields, subjectValues } from '../../components/SubjectFields';
import { TimePicker } from '../../components/TimePicker';
import { getLocale, t as tr } from '../../i18n/translations';
import type { RecordData } from '../../types/app-types';
import { date, number, refId, time } from '../../utils/format';
import { DEFAULT_BILLING_RULES } from '../lesson-register/RecordFields';
import { findSlotConflict, occupiedTimes, slotStart, suggestedTimes } from './planner-availability';
import type { PlannerEditor, PlannerSlot } from './planner-types';
import { prepareScheduleTarget } from './prepare-schedule-target';
import { ScheduleTargetSetup } from './ScheduleTargetSetup';

interface WeeklyBookingFormProps
{
    initial: PlannerEditor;
    first: DateTime;
    weeks: number;
    books: RecordData[];
    lessons: RecordData[];
    onWeeks: (weeks: number) => void;
    checking: boolean;
    onCancel: () => void;
    onCommit: (slots: PlannerSlot[], scope: string, requestKey: string) => Promise<void>;
    onBusy: (busy: boolean) => void;
}

export function WeeklyBookingForm(
    { initial, first, weeks, books, lessons, onWeeks, checking, onCancel, onCommit, onBusy }:
        WeeklyBookingFormProps,
)
{
    const lesson = initial.lesson;
    const originalId = lesson
        ? refId(lesson.type === 'group' ? lesson.group : lesson.enrollment)
        : books.length === 1
        ? books[0]._id
        : '';
    const [book, setBook] = useState(originalId);
    const [days, setDays] = useState([initial.weekday]);
    const [times, setTimes] = useState<Record<number, string>>(() =>
        Object.fromEntries(Array.from({ length: 7 }, (_, index) => [index, initial.time]))
    );
    const [duration, setDuration] = useState(
        lesson
            ? Math.round(
                (DateTime.fromISO(lesson.endsAt).toMillis() - DateTime.fromISO(lesson.startsAt).toMillis())
                    / 60000,
            )
            : 60,
    );
    const [subjects, setSubjects] = useState<string[]>(
        lesson?.subjects?.length
            ? lesson.subjects
            : lesson
            ? [lesson.subject ?? '']
            : books.find(item => item._id === originalId)?.subjects ?? [''],
    );
    const [rules, setRules] = useState<RecordData>(DEFAULT_BILLING_RULES);
    const [students, setStudents] = useState<string[]>([]);
    const [scope, setScope] = useState('single');
    const [differentTimes, setDifferentTimes] = useState(false);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState<{ fingerprint: string; key: string; }>();
    const [busy, setBusy] = useState(false);
    const [requestKey] = useState(() => crypto.randomUUID());
    const heading = useRef<HTMLHeadingElement>(null);
    const selected = books.find(item => item._id === book);
    const repeatWeeks = lesson ? 1 : weeks;
    useEffect(() =>
    {
        heading.current?.focus({ preventScroll: true });
        heading.current?.scrollIntoView(
            {
                block: 'nearest',
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
            },
        );
    }, []);
    const slots = [...days].sort((a, b) => a - b).map(weekday => (
        {
            kind: selected?.kind ?? '',
            book,
            weekday,
            time: times[weekday],
            duration,
            subjects: subjectValues(subjects),
        }
    ));
    const fingerprint = JSON.stringify({ slots, weeks, scope });
    const occupied = (() =>
    {
        const excluded = lesson
            ? lessons.filter(item =>
                item._id === lesson._id || (scope === 'following'
                    && lesson.recurrenceId && item.recurrenceId === lesson.recurrenceId
                    && item.startsAt >= lesson.startsAt)
            ).map(item => item._id)
            : [];
        return occupiedTimes(
            first,
            weeks,
            lessons.filter(item =>
                !attempt || attempt.fingerprint !== fingerprint
                || item.scheduleBatch !== attempt.key
            ),
            [],
            books,
            excluded,
        );
    })();
    const availability = slots.map((slot, index) =>
    {
        // Include the other selected days: a late lesson may overlap the next day.
        const otherDays = occupiedTimes(
            first,
            repeatWeeks,
            [],
            slots.filter((_, other) => other !== index),
            books,
        );
        const intervals = [...occupied, ...otherDays];
        return (
            {
                slot,
                conflict: findSlotConflict(first, repeatWeeks, slot, intervals),
                suggestions: suggestedTimes(first, repeatWeeks, slot, intervals),
            }
        );
    });
    const conflicts = availability.some(item => item.conflict);
    return (
        <form
            className='week-booking-form'
            aria-label={tr(lesson ? 'تعديل الموعد داخل الأسبوع' : 'إضافة مواعيد للأسبوع')}
            onSubmit={async event =>
            {
                event.preventDefault();
                if (!selected || !days.length || conflicts || checking || busy)
                {
                    return;
                }
                setBusy(true);
                onBusy(true);
                setError('');
                try
                {
                    const prepared = await prepareScheduleTarget(
                        selected,
                        subjectValues(subjects),
                        rules,
                        students,
                        requestKey,
                    );
                    const preparedSlots = slots.map(slot => (
                        { ...slot, kind: prepared.kind, book: prepared._id }
                    ));
                    const nextAttempt = attempt?.fingerprint === fingerprint
                        ? attempt
                        : { fingerprint, key: crypto.randomUUID() };
                    setAttempt(nextAttempt);
                    await onCommit(preparedSlots, scope, nextAttempt.key);
                }
                catch (reason)
                {
                    setError((reason as Error).message);
                }
                finally
                {
                    setBusy(false);
                    onBusy(false);
                }
            }}
        >
            <div className='week-form-heading'>
                <h3 ref={heading} tabIndex={-1}>
                    {tr(
                        lesson
                            ? 'تعديل الموعد'
                            : 'حجز مواعيد',
                    )}
                </h3>
                <button
                    type='button'
                    className='icon-button'
                    aria-label={tr('إغلاق الإضافة')}
                    disabled={busy}
                    onClick={onCancel}
                >
                    <X size={18} />
                </button>
            </div>
            <fieldset disabled={busy} className='week-form-fields'>
                <label className='book-field'>
                    <span>{tr('الحصة لمين؟')}</span>
                    <select
                        aria-label={tr('الحصة لمين؟')}
                        required
                        value={book}
                        onChange={event =>
                        {
                            setBook(event.target.value);
                            setStudents([]);
                            const target = books.find(item => item._id === event.target.value);
                            setSubjects(target?.subjects?.length ? target.subjects : [target?.subject ?? '']);
                            setError('');
                        }}
                    >
                        <option value=''>{tr('اختار طالب أو مجموعة')}</option>
                        {books.map(target => (
                            <option key={target._id} value={target._id}>{target.name}</option>
                        ))}
                    </select>
                </label>
                <ScheduleTargetSetup
                    target={selected}
                    rules={rules}
                    onRules={setRules}
                    students={students}
                    onStudents={setStudents}
                />
                <fieldset className='week-days-picker'>
                    <legend>{tr(lesson ? 'يوم الحصة' : 'أيام الحصص في الأسبوع')}</legend>
                    <div>
                        {Array.from({ length: 7 }, (_, weekday) =>
                        {
                            const name = first.plus({ days: weekday }).setLocale(getLocale()).toFormat(
                                'cccc',
                            );
                            return (
                                <label key={weekday} className={days.includes(weekday) ? 'chosen' : ''}>
                                    <input
                                        type={lesson ? 'radio' : 'checkbox'}
                                        name={lesson ? 'lesson-day' : undefined}
                                        aria-label={name}
                                        checked={days.includes(weekday)}
                                        onChange={event =>
                                        {
                                            if (lesson)
                                            {
                                                setDays([weekday]);
                                                setError('');
                                                return;
                                            }
                                            if (event.target.checked)
                                            {
                                                setTimes(current => (
                                                    {
                                                        ...current,
                                                        [weekday]: current[days[0] ?? initial.weekday],
                                                    }
                                                ));
                                                setDays(current => [...current, weekday]);
                                            }
                                            else
                                            {
                                                setDays(current =>
                                                    current.filter(value => value !== weekday)
                                                );
                                            }
                                            setError('');
                                        }}
                                    />
                                    <span>
                                        {first.plus({ days: weekday }).setLocale(getLocale()).toFormat('ccc')}
                                    </span>
                                </label>
                            );
                        })}
                    </div>
                </fieldset>
                {days.length > 1 && (
                    <label className='week-different-times'>
                        <input
                            type='checkbox'
                            checked={differentTimes}
                            onChange={event =>
                            {
                                setDifferentTimes(event.target.checked);
                                if (!event.target.checked)
                                {
                                    setTimes(current =>
                                        Object.fromEntries(
                                            Array.from({ length: 7 }, (_, day) => [day, current[days[0]]]),
                                        )
                                    );
                                }
                            }}
                        />
                        {tr('وقت مختلف لكل يوم')}
                    </label>
                )}
                <label className='book-field'>
                    <span>{tr('مدة الحصة')}</span>
                    <select
                        aria-label={tr('مدة الحصة')}
                        value={duration}
                        onChange={event => setDuration(Number(event.target.value))}
                    >
                        {[...new Set([30, 45, 60, 90, 120, duration])].sort((a, b) => a - b).map(value => (
                            <option key={value} value={value}>{tr('{0} دقيقة', { 0: number(value) })}</option>
                        ))}
                    </select>
                </label>
                <div className='week-time-choices'>
                    {!days.length && (
                        <p className='inline-error' role='alert'>{tr('اختار يومًا واحدًا على الأقل')}</p>
                    )}
                    {availability.map(({ slot, conflict, suggestions }, index) =>
                    {
                        const day = first.plus({ days: slot.weekday });
                        const dayName = day.setLocale(getLocale()).toFormat('cccc');
                        const dayStart = day.toMillis();
                        const dayEnd = day.plus({ days: 1 }).toMillis();
                        const reserved = occupied.filter(item => item.start < dayEnd && item.end > dayStart);
                        if (!differentTimes && index > 0 && !conflict)
                        {
                            return null;
                        }
                        return (
                            <section
                                key={slot.weekday}
                                className={`week-time-choice${conflict ? ' has-conflict' : ''}`}
                                aria-label={tr('موعد يوم {0}', { 0: dayName })}
                            >
                                <h4>
                                    {differentTimes || days.length === 1 || index > 0
                                        ? dayName
                                        : tr('وقت الحصص في الأيام المختارة')}
                                    <span>{day.setLocale(getLocale()).toFormat('d LLL')}</span>
                                </h4>
                                {reserved.length > 0 && (
                                    <details className='week-reserved-details'>
                                        <summary>{tr('المواعيد الموجودة')}</summary>
                                        <div className='week-reserved'>
                                            {reserved.map((item, index) => (
                                                <span key={index}>
                                                    {time(
                                                        DateTime.fromMillis(item.start).toISO()!,
                                                        first.zoneName!,
                                                    )} — {time(
                                                        DateTime.fromMillis(item.end).toISO()!,
                                                        first.zoneName!,
                                                    )} · {item.name}
                                                </span>
                                            ))}
                                        </div>
                                    </details>
                                )}
                                <TimePicker
                                    value={times[slot.weekday]}
                                    onChange={value =>
                                    {
                                        setTimes(current =>
                                            differentTimes
                                                ? { ...current, [slot.weekday]: value }
                                                : Object.fromEntries(
                                                    Array.from({ length: 7 }, (_, day) => [day, value]),
                                                )
                                        );
                                        setError('');
                                    }}
                                />
                                {conflict && (
                                    <p className='week-conflict' role='alert'>
                                        {tr('يتعارض مع {0} يوم {1}، الساعة {2}',
                                        {
                                            0: conflict.name || tr('موعد آخر'),
                                            1: date(
                                                DateTime.fromMillis(conflict.start).toISO()!,
                                                first.zoneName!,
                                            ),
                                            2: time(
                                                DateTime.fromMillis(conflict.start).toISO()!,
                                                first.zoneName!,
                                            ),
                                        })}
                                    </p>
                                )}
                                {conflict && suggestions.length > 0 && (
                                    <div className='week-suggestions'>
                                        <span>{tr('أوقات متاحة')}</span>
                                        {suggestions.map(value => (
                                            <button
                                                type='button'
                                                key={value}
                                                onClick={() =>
                                                    setTimes(current =>
                                                        differentTimes
                                                            ? { ...current, [slot.weekday]: value }
                                                            : Object.fromEntries(
                                                                Array.from(
                                                                    { length: 7 },
                                                                    (_, day) => [day, value],
                                                                ),
                                                            )
                                                    )}
                                            >
                                                {time(
                                                    slotStart(first, { ...slot, time: value }).toISO()!,
                                                    first.zoneName!,
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </section>
                        );
                    })}
                </div>
                {!lesson && (
                    <label className='book-field'>
                        <span>{tr('يتكرر الموعد؟')}</span>
                        <select
                            aria-label={tr('عدد أسابيع الجدول')}
                            value={weeks}
                            onChange={event => onWeeks(Number(event.target.value))}
                        >
                            {[1, 2, 4, 8, 12, 16, 26].map(value => (
                                <option key={value} value={value}>
                                    {value === 1
                                        ? tr('هذا الأسبوع فقط')
                                        : tr('كل أسبوع لمدة {0} أسابيع', { 0: number(value) })}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                {!lesson && (
                    <p className='book-inline-note'>
                        {tr('التكرار للمواعيد فقط؛ الحضور ينقص نفس رصيد الحصص عبر كل الأسابيع.')}
                    </p>
                )}
                {lesson?.recurrenceId && (
                    <label className='book-field'>
                        <span>{tr('تطبيق التعديل على')}</span>
                        <select
                            aria-label={tr('تطبيق التعديل على')}
                            value={scope}
                            onChange={event => setScope(event.target.value)}
                        >
                            <option value='single'>{tr('هذه الحصة فقط')}</option>
                            <option value='following'>{tr('هذه الحصة والحصص التالية')}</option>
                        </select>
                    </label>
                )}
                <details className='week-extra-fields'>
                    <summary>{tr('المواد وتفاصيل إضافية')}</summary>
                    <SubjectFields value={subjects} onChange={setSubjects} />
                </details>
                {error && <p className='inline-error' role='alert'>{error}</p>}
                {!lesson && selected && days.length > 0 && (
                    <div className='week-booking-summary' role='status'>
                        <strong>
                            <bdi>{selected.name}</bdi>
                        </strong>
                        <span>{tr('عدد الحصص: {0}', { 0: number(days.length * weeks) })}</span>
                        <span>
                            <bdi>{date(slotStart(first, slots[0]).toISO()!, first.zoneName!)}</bdi>
                            {days.length * weeks > 1 && (
                                <>
                                    {' — '}
                                    <bdi>
                                        {date(
                                            slotStart(
                                                first.plus({ weeks: weeks - 1 }),
                                                slots[slots.length - 1],
                                            ).toISO()!,
                                            first.zoneName!,
                                        )}
                                    </bdi>
                                </>
                            )}
                        </span>
                    </div>
                )}
                <div className='week-form-actions'>
                    <button
                        type='submit'
                        className='btn primary'
                        disabled={!selected || !days.length || conflicts || checking || busy}
                    >
                        <Check size={17} />
                        {busy
                            ? tr('جاري الحفظ…')
                            : lesson
                            ? tr('حفظ التعديل')
                            : tr('تأكيد الحجز')}
                    </button>
                    <button type='button' className='btn secondary' onClick={onCancel}>{tr('إلغاء')}</button>
                </div>
            </fieldset>
        </form>
    );
}
