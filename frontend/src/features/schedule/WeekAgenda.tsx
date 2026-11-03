import { CheckCircle2, Pencil, Plus } from 'lucide-react';
import { DateTime } from 'luxon';
import type { ReactNode } from 'react';
import { getLocale, t as tr } from '../../i18n/translations';
import type { RecordData } from '../../types/app-types';
import { number, time } from '../../utils/format';

interface WeekAgendaProps
{
    first: DateTime;
    zone: string;
    lessons: RecordData[];
    onLesson: (lesson: RecordData) => void;
    onEditLesson?: (lesson: RecordData) => void;
    onAdd?: (weekday: number) => void;
    editorDay?: number;
    editor?: ReactNode;
    disabled?: boolean;
}

export function WeekAgenda(
    {
        first,
        zone,
        lessons,
        onLesson,
        onEditLesson,
        onAdd,
        editorDay,
        editor,
        disabled,
    }: WeekAgendaProps,
)
{
    const today = DateTime.now().setZone(zone).toISODate();
    return (
        <section className='week-agenda' aria-label={tr('مواعيد الأسبوع')}>
            {Array.from({ length: 7 }, (_, weekday) =>
            {
                const day = first.plus({ days: weekday });
                const name = day.setLocale(getLocale()).toFormat('cccc');
                const saved = lessons.filter(lesson =>
                    DateTime.fromISO(lesson.startsAt).setZone(zone).toISODate() === day.toISODate()
                ).map(lesson => (
                    { type: 'saved' as const, lesson, at: DateTime.fromISO(lesson.startsAt).toMillis() }
                ));
                const items = saved.sort((a, b) => a.at - b.at);
                return (
                    <article
                        key={weekday}
                        className={`week-day${!items.length ? ' is-empty' : ''}${
                            day.toISODate() === today ? ' is-today' : ''
                        }${editorDay === weekday ? ' is-editing' : ''}`}
                        data-testid={`week-day-${weekday}`}
                    >
                        <header className='week-day-heading'>
                            <div>
                                <h2>{name}{day.toISODate() === today && <span>{tr('اليوم')}</span>}</h2>
                                <time dateTime={day.toISODate()!}>
                                    {day.setLocale(getLocale()).toFormat('d LLL')}
                                </time>
                            </div>
                            <span className='week-day-count'>
                                {items.length === 1
                                    ? tr('موعد واحد')
                                    : items.length === 2
                                    ? tr('موعدان')
                                    : items.length > 2
                                    ? tr('{0} مواعيد', { 0: number(items.length) })
                                    : tr('بدون مواعيد')}
                            </span>
                            {onAdd && (
                                <button
                                    type='button'
                                    className='week-add'
                                    aria-label={tr('إضافة موعد يوم {0}', { 0: name })}
                                    aria-expanded={editorDay === weekday}
                                    disabled={disabled}
                                    onClick={() => onAdd(weekday)}
                                >
                                    <Plus size={17} />
                                    {tr('إضافة')}
                                </button>
                            )}
                        </header>
                        <div className='week-day-entries'>
                            {items.map(item => (
                                <div
                                    key={item.lesson._id}
                                    className={`week-entry is-${item.lesson.status}`}
                                >
                                    <button
                                        type='button'
                                        className='week-saved-main'
                                        disabled={disabled || !item.lesson.notebook}
                                        onClick={() => onLesson(item.lesson)}
                                    >
                                        <span className='week-entry-time'>
                                            {time(item.lesson.startsAt, zone)}
                                            <small>{time(item.lesson.endsAt, zone)}</small>
                                        </span>
                                        <span className='week-entry-name'>
                                            <strong>
                                                {item.lesson.group?.name
                                                    ?? item.lesson.student?.fullName
                                                    ?? item.lesson.title}
                                            </strong>
                                            {item.lesson.status !== 'scheduled' && (
                                                <small>
                                                    {tr(
                                                        item.lesson.status === 'completed'
                                                            ? 'تم تسجيل الحضور'
                                                            : item.lesson.status === 'postponed'
                                                            ? 'مؤجلة'
                                                            : 'ملغاة',
                                                    )}
                                                </small>
                                            )}
                                        </span>
                                    </button>
                                    {item.lesson.status === 'completed'
                                        ? <CheckCircle2 size={18} />
                                        : item.lesson.status === 'scheduled' && item.lesson.notebook
                                                && onEditLesson
                                        ? (
                                            <button
                                                type='button'
                                                className='week-remove week-edit'
                                                disabled={disabled}
                                                aria-label={tr('تعديل موعد {0}',
                                                {
                                                    0: item.lesson.group?.name
                                                        ?? item.lesson.student?.fullName
                                                        ?? item.lesson.title,
                                                })}
                                                onClick={() => onEditLesson(item.lesson)}
                                            >
                                                <Pencil size={16} />
                                                <span>{tr('تعديل')}</span>
                                            </button>
                                        )
                                        : null}
                                </div>
                            ))}
                        </div>
                        {editorDay === weekday && editor}
                    </article>
                );
            })}
        </section>
    );
}
