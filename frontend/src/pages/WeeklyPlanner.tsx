import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { DatePicker } from '../components/DatePicker';
import { ErrorState, Modal, Spinner } from '../components/UI';
import { useToast } from '../context/ToastContext';
import { slotStart } from '../features/schedule/planner-availability';
import type { PlannerEditor, PlannerSlot } from '../features/schedule/planner-types';
import { useScheduleTargets } from '../features/schedule/useScheduleTargets';
import { WeekAgenda } from '../features/schedule/WeekAgenda';
import { WeeklyBookingForm } from '../features/schedule/WeeklyBookingForm';
import { useLanguage } from '../hooks/useLanguage';
import { getLocale, t as tr } from '../i18n/translations';
import { allRecords, send } from '../services/api';
import type { RecordData } from '../types/app-types';

interface WeeklyPlannerProps
{
    day: string;
    zone: string;
    onClose: (selectedDay?: string) => void;
    onLesson?: (lesson: RecordData) => void;
    embedded?: boolean;
    onPendingChange?: (pending: boolean) => void;
    onWeekChange?: (day: string) => void;
}

export function WeeklyPlanner(
    { day, zone, onClose, onLesson, embedded = false, onPendingChange, onWeekChange }: WeeklyPlannerProps,
)
{
    useLanguage();
    const [start, setStart] = useState(() =>
    {
        const selected = DateTime.fromISO(day, { zone });
        return selected.minus({ days: (selected.weekday + 1) % 7 }).toISODate()!;
    });
    const [selectedDay, setSelectedDay] = useState(() => (DateTime.fromISO(day, { zone }).weekday + 1) % 7);
    const [editor, setEditor] = useState<PlannerEditor>();
    const [weeks, setWeeks] = useState(1);
    const [editingBusy, setEditingBusy] = useState(false);
    const [leave, setLeave] = useState(false);
    const workspace = useRef<HTMLElement>(null);
    const weekJump = useRef<HTMLDetailsElement>(null);
    const books = useScheduleTargets();
    const client = useQueryClient();
    const toast = useToast();
    const first = DateTime.fromISO(start, { zone });
    const pending = !!editor;
    const busy = editingBusy;
    const lessons = useQuery(
        {
            queryKey: ['weekly-planner', start, zone, weeks],
            queryFn: () =>
                allRecords('/sessions',
                {
                    // Include overnight lessons from the preceding day and every repeat week.
                    from: first.minus({ days: 1 }).toUTC().toISO(),
                    to: first.plus({ weeks, days: 1 }).toUTC().toISO(),
                }),
            placeholderData: keepPreviousData,
            refetchInterval: 30000,
        },
    );
    useEffect(() =>
    {
        onPendingChange?.(pending);
        const beforeUnload = (event: BeforeUnloadEvent) =>
        {
            if (pending)
            {
                event.preventDefault();
                event.returnValue = '';
            }
        };
        window.addEventListener('beforeunload', beforeUnload);
        return () =>
        {
            window.removeEventListener('beforeunload', beforeUnload);
            onPendingChange?.(false);
        };
    }, [pending, onPendingChange]);

    const closeEditor = (weekday = editor?.weekday) =>
    {
        if (weekday !== undefined)
        {
            setSelectedDay(weekday);
        }
        setEditor(undefined);
        requestAnimationFrame(() =>
        {
            const dayElement = workspace.current?.querySelector<HTMLElement>(
                `[data-testid="week-day-${weekday}"]`,
            );
            dayElement?.querySelector('button')?.focus({ preventScroll: true });
            dayElement?.scrollIntoView(
                {
                    block: 'nearest',
                    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
                },
            );
        });
    };
    const commit = async (slots: PlannerSlot[], scope: string, requestKey: string) =>
    {
        if (editor?.lesson)
        {
            const lesson = editor.lesson;
            const slot = slots[0];
            await send(`/notebook-schedule/${lesson._id}`, 'PATCH',
            {
                kind: slot.kind,
                book: slot.book,
                startsAt: slotStart(first, slot).toISO(),
                duration: slot.duration,
                subjects: slot.subjects,
                expectedRevision: lesson.revision ?? 0,
                scope,
                notes: lesson.notes ?? '',
            });
            await client.invalidateQueries({ predicate: query => query.queryKey[0] !== 'auth' });
            toast(tr('تم حفظ التعديل'));
        }
        else
        {
            await send('/weekly-planner', 'POST', { startsOn: start, weeks, requestKey, slots });
            await client.invalidateQueries({ predicate: query => query.queryKey[0] !== 'auth' });
            toast(tr('تم حجز المواعيد'));
        }
        closeEditor(slots[0].weekday);
    };
    const existing = lessons.data ?? [];
    const changeWeek = (value: string) =>
    {
        setStart(value);
        if (weekJump.current)
        {
            weekJump.current.open = false;
        }
        onWeekChange?.(value);
    };
    const editLesson = (lesson: RecordData) =>
    {
        const at = DateTime.fromISO(lesson.startsAt).setZone(zone);
        setSelectedDay((at.weekday + 1) % 7);
        setEditor({ weekday: (at.weekday + 1) % 7, time: at.toFormat('HH:mm'), lesson });
    };
    return (
        <section ref={workspace} className='weekly-planner weekly-workspace'>
            {!embedded && (
                <div className='book-page-heading'>
                    <div>
                        <h1>{tr('مواعيد الأسبوع')}</h1>
                        <p>{tr('اضغط على الحصة لعرضها أو تعديلها.')}</p>
                    </div>
                    <button
                        className='btn secondary'
                        disabled={busy}
                        onClick={() =>
                            pending
                                ? setLeave(true)
                                : onClose(first.plus({ days: selectedDay }).toISODate()!)}
                    >
                        <X size={18} />
                        {tr('العودة للجدول اليومي')}
                    </button>
                </div>
            )}
            <div className='week-toolbar'>
                <div className='schedule-day-arrows'>
                    <button
                        disabled={pending || busy}
                        aria-label={tr('الأسبوع السابق')}
                        onClick={() => changeWeek(first.minus({ weeks: 1 }).toISODate()!)}
                    >
                        <ChevronRight size={19} />
                    </button>
                    <details ref={weekJump} className='week-jump'>
                        <summary aria-label={tr('اختيار أسبوع آخر')}>
                            <strong>
                                {first.setLocale(getLocale()).toFormat('d LLL')} —{' '}
                                {first.plus({ days: 6 }).setLocale(getLocale()).toFormat('d LLL yyyy')}
                            </strong>
                            <ChevronDown size={13} />
                        </summary>
                        <fieldset className='week-start-picker' disabled={pending || busy}>
                            <DatePicker
                                aria-label={tr('اختار أسبوع البدء')}
                                value={start}
                                onChange={value =>
                                {
                                    const selected = DateTime.fromISO(value, { zone });
                                    if (selected.isValid)
                                    {
                                        changeWeek(
                                            selected.minus({ days: (selected.weekday + 1) % 7 }).toISODate()!,
                                        );
                                    }
                                }}
                            />
                        </fieldset>
                    </details>
                    <button
                        disabled={pending || busy}
                        aria-label={tr('الأسبوع التالي')}
                        onClick={() => changeWeek(first.plus({ weeks: 1 }).toISODate()!)}
                    >
                        <ChevronLeft size={19} />
                    </button>
                </div>
            </div>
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
                : null}
            {books.isPending || lessons.isPending ? <Spinner /> : (
                <>
                    {!books.targets.length && (
                        <p className='week-no-targets'>
                            <Link to='/students'>{tr('أضف مجموعة أو طالبًا أولًا')}</Link>
                        </p>
                    )}
                    <WeekAgenda
                        first={first}
                        zone={zone}
                        selectedDay={selectedDay}
                        onSelectDay={setSelectedDay}
                        lessons={existing}
                        disabled={busy || !!editor || !!lessons.error || !!books.error}
                        onLesson={lesson =>
                        {
                            if (onLesson)
                            {
                                onLesson(lesson);
                            }
                            else if (lesson.notebook && lesson.status === 'scheduled')
                            {
                                editLesson(lesson);
                            }
                            else
                            {
                                onClose(DateTime.fromISO(lesson.startsAt).setZone(zone).toISODate()!);
                            }
                        }}
                        onEditLesson={editLesson}
                        onAdd={weekday =>
                        {
                            setSelectedDay(weekday);
                            setWeeks(1);
                            setEditor({ weekday, time: '16:00' });
                        }}
                        editorDay={editor?.weekday}
                        editor={editor && (
                            <WeeklyBookingForm
                                key={`${editor.weekday}:${editor.lesson?._id ?? 'new'}`}
                                initial={editor}
                                first={first}
                                weeks={weeks}
                                onWeeks={setWeeks}
                                books={books.targets}
                                lessons={existing}
                                checking={lessons.isFetching || !!lessons.error}
                                onCancel={() => closeEditor()}
                                onCommit={commit}
                                onBusy={setEditingBusy}
                            />
                        )}
                    />
                </>
            )}
            {leave && (
                <Modal title={tr('فيه مواعيد لم تُحفظ')} onClose={() => setLeave(false)}>
                    <div className='book-form'>
                        <p>{tr('تقدر تكمل ترتيب الأسبوع أو تتجاهل التغييرات.')}</p>
                        <div className='book-form-actions'>
                            <button className='btn primary' onClick={() => setLeave(false)}>
                                {tr('أكمل الترتيب')}
                            </button>
                            <button
                                className='btn secondary'
                                onClick={() =>
                                {
                                    setEditor(undefined);
                                    setLeave(false);
                                    onClose(first.plus({ days: selectedDay }).toISODate()!);
                                }}
                            >
                                {tr('تجاهل التغييرات')}
                            </button>
                        </div>
                    </div>
                </Modal>
            )}
        </section>
    );
}
