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
    selectedDay: number;
    onSelectDay: (weekday: number) => void;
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
        selectedDay,
        onSelectDay,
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
    const days = Array.from({ length: 7 }, (_, weekday) =>
    {
        const day = first.plus({ days: weekday });
        return (
            {
                day,
                weekday,
                name: day.setLocale(getLocale()).toFormat('cccc'),
                items: lessons.filter(lesson =>
                    DateTime.fromISO(lesson.startsAt).setZone(zone).toISODate() === day.toISODate()
                )
                    .sort((a, b) =>
                        DateTime.fromISO(a.startsAt).toMillis() - DateTime.fromISO(b.startsAt).toMillis()
                    ),
            }
        );
    });
    return (
        <section className='week-agenda' aria-label={tr('مواعيد الأسبوع')}>
            <nav className='week-day-strip' aria-label={tr('اختيار يوم من الأسبوع')}>
                {days.map(({ day, weekday, name, items }) => (
                    <button
                        key={weekday}
                        type='button'
                        aria-label={tr('عرض يوم {0}، {1}، عدد الحصص: {2}',
                        {
                            0: name,
                            1: day.setLocale(getLocale()).toFormat('d LLL'),
                            2: number(items.length),
                        })}
                        aria-pressed={selectedDay === weekday}
                        aria-current={day.toISODate() === today ? 'date' : undefined}
                        disabled={disabled}
                        onClick={() => onSelectDay(weekday)}
                        data-testid={`week-select-${weekday}`}
                    >
                        <span>{day.setLocale(getLocale()).toFormat('ccc')}</span>
                        <strong>{day.setLocale(getLocale()).toFormat('d')}</strong>
                        <i className={items.length ? 'has-lessons' : ''} aria-hidden='true' />
                    </button>
                ))}
            </nav>
            <div className='week-board'>
                {days.map(({ day, weekday, name, items }) => (
                    <article
                        key={weekday}
                        className={`week-day${selectedDay === weekday ? ' is-selected' : ''}${
                            day.toISODate() === today ? ' is-today' : ''
                        }`}
                        data-testid={`week-day-${weekday}`}
                    >
                        <header className='week-day-heading'>
                            <div>
                                <h2>{name}{day.toISODate() === today && <span>{tr('اليوم')}</span>}</h2>
                                <time dateTime={day.toISODate()!}>
                                    {day.setLocale(getLocale()).toFormat('d LLL')}
                                </time>
                            </div>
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
                                    <span>{tr('إضافة موعد')}</span>
                                </button>
                            )}
                        </header>
                        <div className='week-day-entries'>
                            {items.map(lesson =>
                            {
                                const name = lesson.group?.name ?? lesson.student?.fullName ?? lesson.title;
                                return (
                                    <div key={lesson._id} className={`week-entry is-${lesson.status}`}>
                                        <button
                                            type='button'
                                            className='week-saved-main'
                                            disabled={disabled || !lesson.notebook}
                                            title={`${name} · ${time(lesson.startsAt, zone)} — ${
                                                time(lesson.endsAt, zone)
                                            }`}
                                            onClick={() => onLesson(lesson)}
                                        >
                                            <strong className='week-entry-name'>
                                                <bdi>{name}</bdi>
                                            </strong>
                                            <time className='week-entry-time' dateTime={lesson.startsAt}>
                                                {time(lesson.startsAt, zone)}
                                            </time>
                                            {lesson.status !== 'scheduled' && (
                                                <small className='week-entry-status'>
                                                    {tr(
                                                        lesson.status === 'completed'
                                                            ? 'تم تسجيل الحضور'
                                                            : lesson.status === 'postponed'
                                                            ? 'مؤجلة'
                                                            : 'ملغاة',
                                                    )}
                                                </small>
                                            )}
                                        </button>
                                        {lesson.status === 'completed'
                                            ? <CheckCircle2 size={15} className='week-completed-mark' />
                                            : lesson.status === 'scheduled' && lesson.notebook && onEditLesson
                                            ? (
                                                <button
                                                    type='button'
                                                    className='week-edit'
                                                    disabled={disabled}
                                                    aria-label={tr('تعديل موعد {0}', { 0: name })}
                                                    onClick={() => onEditLesson(lesson)}
                                                >
                                                    <Pencil size={15} />
                                                </button>
                                            )
                                            : null}
                                    </div>
                                );
                            })}
                            {!items.length && <p className='week-day-empty'>{tr('مفيش حصص في اليوم ده')}</p>}
                        </div>
                    </article>
                ))}
            </div>
            {editor && <div className='week-editor-area'>{editor}</div>}
        </section>
    );
}
