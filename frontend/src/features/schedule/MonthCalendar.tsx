import { Check } from 'lucide-react';
import { DateTime } from 'luxon';
import { getLocale, t as tr } from '../../i18n/translations';
import type { RecordData } from '../../types/app-types';
import { date, number, time } from '../../utils/format';

export function MonthCalendar({ day, lessons, zone, onLesson, onDay }: {
    day: string;
    lessons: RecordData[];
    zone: string;
    onLesson: (lesson: RecordData) => void;
    onDay: (day: string) => void;
})
{
    const selected = DateTime.fromISO(day);
    const first = selected.startOf('month');
    const start = first.minus({ days: (first.weekday + 1) % 7 });
    const days = Array.from(
        { length: Math.ceil(((first.weekday + 1) % 7 + first.daysInMonth!) / 7) * 7 },
        (_, index) => start.plus({ days: index }),
    );
    const grouped = new Map<string, RecordData[]>();
    for (const lesson of lessons)
    {
        const key = DateTime.fromISO(lesson.startsAt).setZone(zone).toISODate()!;
        grouped.set(key, [...(grouped.get(key) ?? []), lesson]);
    }
    const today = DateTime.now().setZone(zone).toISODate();
    return (
        <section className='schedule-calendar-section month-calendar' aria-label={tr('الجدول الشهري')}>
            <p className='month-calendar-hint'>{tr('اضغط على اليوم لعرض حصصه.')}</p>
            <div className='schedule-calendar-scroll'>
                <div className='schedule-calendar-grid view-month'>
                    {Array.from({ length: 7 }, (_, index) => (
                        <div className='schedule-weekday' key={index}>
                            <span className='calendar-weekday-full'>
                                {start.plus({ days: index }).setLocale(getLocale()).toFormat('cccc')}
                            </span>
                            <span className='calendar-weekday-short'>
                                {getLocale().startsWith('ar')
                                    ? ['سبت', 'أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع'][index]
                                    : start.plus({ days: index }).setLocale(getLocale()).toFormat('ccc')}
                            </span>
                        </div>
                    ))}
                    {days.map(current =>
                    {
                        const iso = current.toISODate()!;
                        const items = grouped.get(iso) ?? [];
                        return (
                            <section
                                key={iso}
                                className={`schedule-calendar-day ${iso === today ? 'today' : ''} ${
                                    current.month !== selected.month ? 'outside-month' : ''
                                }`}
                            >
                                <button
                                    className='calendar-date-button'
                                    aria-label={date(iso, zone)}
                                    aria-current={iso === today ? 'date' : undefined}
                                    onClick={() => onDay(iso)}
                                >
                                    <span>{current.setLocale(getLocale()).toFormat('d')}</span>
                                    {items.length > 0 && <small>{number(items.length)}</small>}
                                </button>
                                <div className='calendar-day-lessons'>
                                    {items.slice(0, 3).map(lesson => (
                                        <button
                                            type='button'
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
                                {items.length > 3 && (
                                    <button
                                        className='calendar-more'
                                        onClick={() => onDay(iso)}
                                    >
                                        {tr('{0} حصص أخرى', { 0: number(items.length - 3) })}
                                    </button>
                                )}
                            </section>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
