import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronLeft, ChevronRight, Trash2, X } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DatePicker } from '../components/DatePicker';
import { ErrorState, Modal, Spinner } from '../components/UI';
import { useToast } from '../context/ToastContext';
import { findSlotConflict, occupiedTimes, slotStart } from '../features/schedule/planner-availability';
import type { PlannerEditor, PlannerSlot } from '../features/schedule/planner-types';
import { useScheduleTargets } from '../features/schedule/useScheduleTargets';
import { WeekAgenda } from '../features/schedule/WeekAgenda';
import { WeeklyBookingForm } from '../features/schedule/WeeklyBookingForm';
import { useLanguage } from '../hooks/useLanguage';
import { getLocale, t as tr } from '../i18n/translations';
import { allRecords, send } from '../services/api';
import type { RecordData } from '../types/app-types';
import { number } from '../utils/format';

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
    const [drafts, setDrafts] = useState<PlannerSlot[]>([]);
    const [editor, setEditor] = useState<PlannerEditor>();
    const [weeks, setWeeks] = useState(1);
    const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
    const [saving, setSaving] = useState(false);
    const [editingBusy, setEditingBusy] = useState(false);
    const [leave, setLeave] = useState<'back' | 'discard'>();
    const [saveError, setSaveError] = useState('');
    const books = useScheduleTargets();
    const client = useQueryClient();
    const toast = useToast();
    const first = DateTime.fromISO(start, { zone });
    const pending = drafts.length > 0 || !!editor;
    const busy = saving || editingBusy;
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

    const changeDrafts = (next: PlannerSlot[]) =>
    {
        setDrafts(next);
        setRequestKey(crypto.randomUUID());
        setSaveError('');
    };
    const commit = async (slots: PlannerSlot[], scope: string) =>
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
            const next = [...drafts.filter((_, index) => index !== editor?.draftIndex), ...slots];
            if (next.length > 42 || next.length * weeks > 520)
            {
                throw new Error(tr('قلل عدد أسابيع التكرار أو عدد المواعيد'));
            }
            changeDrafts(next);
        }
        setEditor(undefined);
    };
    const save = async () =>
    {
        if (!drafts.length || busy || editor || lessons.isFetching || lessons.error)
        {
            return;
        }
        setSaving(true);
        setSaveError('');
        try
        {
            for (const [index, slot] of drafts.entries())
            {
                const occupied = occupiedTimes(
                    first,
                    weeks,
                    (lessons.data ?? []).filter(lesson => lesson.scheduleBatch !== requestKey),
                    drafts.filter((_, i) => i !== index),
                    books.targets,
                );
                if (findSlotConflict(first, weeks, slot, occupied))
                {
                    setEditor({ weekday: slot.weekday, time: slot.time, draftIndex: index });
                    throw new Error(tr('يوجد تعارض في المواعيد. غيّر الموعد المتداخل ثم احفظ مرة أخرى.'));
                }
            }
            await send('/weekly-planner', 'POST', { startsOn: start, weeks, requestKey, slots: drafts });
            setDrafts([]);
            setRequestKey(crypto.randomUUID());
            await client.invalidateQueries({ predicate: query => query.queryKey[0] !== 'auth' });
            toast(tr('تم حفظ الجدول الأسبوعي'));
        }
        catch (reason)
        {
            setSaveError((reason as Error).message);
            void lessons.refetch();
        }
        finally
        {
            setSaving(false);
        }
    };
    const existing = lessons.data ?? [];
    const changeWeek = (value: string) =>
    {
        setStart(value);
        onWeekChange?.(value);
    };
    const editLesson = (lesson: RecordData) =>
    {
        const at = DateTime.fromISO(lesson.startsAt).setZone(zone);
        setEditor({ weekday: (at.weekday + 1) % 7, time: at.toFormat('HH:mm'), lesson });
    };
    return (
        <section className={`weekly-planner weekly-workspace${drafts.length ? ' has-drafts' : ''}`}>
            {!embedded && (
                <div className='book-page-heading'>
                    <div>
                        <h1>{tr('تعديل الجدول الأسبوعي')}</h1>
                        <p>{tr('مواعيدك قدامك. أضف أو عدّل من نفس الأسبوع.')}</p>
                    </div>
                    <button
                        className='btn secondary'
                        disabled={busy}
                        onClick={() => pending ? setLeave('back') : onClose(start)}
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
                    <strong>
                        {first.setLocale(getLocale()).toFormat('d LLL')} —{' '}
                        {first.plus({ days: 6 }).setLocale(getLocale()).toFormat('d LLL yyyy')}
                    </strong>
                    <button
                        disabled={pending || busy}
                        aria-label={tr('الأسبوع التالي')}
                        onClick={() => changeWeek(first.plus({ weeks: 1 }).toISODate()!)}
                    >
                        <ChevronLeft size={19} />
                    </button>
                </div>
                <fieldset className='week-start-picker' disabled={pending || busy}>
                    <DatePicker
                        aria-label={tr('اختار أسبوع البدء')}
                        value={start}
                        onChange={value =>
                        {
                            const selected = DateTime.fromISO(value, { zone });
                            if (selected.isValid)
                            {
                                changeWeek(selected.minus({ days: (selected.weekday + 1) % 7 }).toISODate()!);
                            }
                        }}
                    />
                </fieldset>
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
                        lessons={existing}
                        drafts={drafts}
                        books={books.targets}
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
                        onAdd={weekday => setEditor({ weekday, time: '16:00' })}
                        onEditDraft={index =>
                        {
                            const slot = drafts[index];
                            setEditor({ weekday: slot.weekday, time: slot.time, draftIndex: index });
                        }}
                        onRemoveDraft={index => changeDrafts(drafts.filter((_, i) => i !== index))}
                        editorDay={editor?.weekday}
                        editor={editor && (
                            <WeeklyBookingForm
                                key={`${editor.weekday}:${editor.draftIndex ?? editor.lesson?._id ?? 'new'}`}
                                initial={editor}
                                first={first}
                                weeks={weeks}
                                books={books.targets}
                                lessons={existing}
                                drafts={drafts}
                                checking={lessons.isFetching || !!lessons.error}
                                onCancel={() => setEditor(undefined)}
                                onCommit={commit}
                                onBusy={setEditingBusy}
                            />
                        )}
                    />
                </>
            )}
            {drafts.length > 0 && (
                <div className='week-save-bar' aria-label={tr('حفظ المواعيد الجديدة')}>
                    {saveError && <p className='inline-error' role='alert'>{saveError}</p>}
                    <label>
                        <span>{tr('تكرار المواعيد')}</span>
                        <select
                            aria-label={tr('عدد أسابيع الجدول')}
                            value={weeks}
                            disabled={busy}
                            onChange={event =>
                            {
                                setWeeks(Number(event.target.value));
                                setRequestKey(crypto.randomUUID());
                                setSaveError('');
                            }}
                        >
                            {[1, 2, 4, 8, 12, 16, 26].map(value => (
                                <option key={value} value={value}>
                                    {value === 1
                                        ? tr('هذا الأسبوع فقط')
                                        : tr('{0} أسابيع', { 0: number(value) })}
                                </option>
                            ))}
                        </select>
                    </label>
                    <button
                        type='button'
                        className='btn primary'
                        disabled={busy || !!editor || lessons.isFetching || !!lessons.error
                            || drafts.length * weeks > 520}
                        onClick={save}
                    >
                        <Check size={18} />
                        {tr('حفظ المواعيد ({0})', { 0: number(drafts.length * weeks) })}
                    </button>
                    <button
                        type='button'
                        className='week-discard'
                        disabled={busy}
                        onClick={() => setLeave('discard')}
                    >
                        <Trash2 size={17} />
                        {tr('مسح المقترحات')}
                    </button>
                </div>
            )}
            {leave && (
                <Modal title={tr('فيه مواعيد لم تُحفظ')} onClose={() => setLeave(undefined)}>
                    <div className='book-form'>
                        <p>{tr('تقدر تكمل ترتيب الأسبوع أو تتجاهل التغييرات.')}</p>
                        <div className='book-form-actions'>
                            <button className='btn primary' onClick={() => setLeave(undefined)}>
                                {tr('أكمل الترتيب')}
                            </button>
                            <button
                                className='btn secondary'
                                onClick={() =>
                                {
                                    changeDrafts([]);
                                    setEditor(undefined);
                                    setLeave(undefined);
                                    if (leave === 'back')
                                    {
                                        onClose(start);
                                    }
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
