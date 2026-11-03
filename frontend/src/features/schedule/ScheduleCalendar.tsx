import { Check } from 'lucide-react';
import { DateTime } from 'luxon';
import { getLocale, t as tr } from '../../i18n/translations';
import type { RecordData } from '../../types/app-types';
import { date, number, time } from '../../utils/format';

export function ScheduleCalendar({ view, day, lessons, zone, onLesson, onDay, preview = false }: {
    view: 'week' | 'month';
    day: string;
    lessons: RecordData[];
    zone: string;
    onLesson: (lesson: RecordData) => void;
    onDay: (day: string) => void;
    preview?: boolean;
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
            <p className='calendar-tap-hint'>
                {tr(
                    view === 'month' || preview
                        ? 'اضغط على اليوم لعرض حصصه.'
                        : 'اضغط على الحصة لعرض تفاصيلها أو تسجيل الحضور.',
                )}
            </p>
            <div className='schedule-calendar-scroll' tabIndex={0} aria-label={tr('جدول الحصص')}>
                <div className={`schedule-calendar-grid view-${view}`}>
                    {Array.from(
                        { length: 7 },
                        (_, i) => (
                            <div className='schedule-weekday' key={`weekday-${i}`}>
                                <span className='calendar-weekday-full'>
                                    {start.plus({ days: i }).setLocale(getLocale()).toFormat('cccc')}
                                </span>
                                <span className='calendar-weekday-short'>
                                    {getLocale().startsWith('ar')
                                        ? ['سبت', 'أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع'][i]
                                        : start.plus({ days: i }).setLocale(getLocale()).toFormat('ccc')}
                                </span>
                            </div>
                        ),
                    )}
                    {days.map(current =>
                    {
                        const iso = current.toISODate()!;
                        const items = grouped.get(iso) ?? [];
                        const displayed = view === 'month'
                            ? items.slice(0, 3)
                            : preview
                            ? items.slice(0, 1)
                            : items;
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
                                    aria-current={iso === today ? 'date' : undefined}
                                    onClick={() => onDay(iso)}
                                >
                                    {view === 'week' && (
                                        <span className='calendar-day-name'>
                                            {current.setLocale(getLocale()).toFormat('cccc')}
                                        </span>
                                    )}
                                    <span>
                                        {current.setLocale(getLocale()).toFormat(
                                            view === 'week' ? 'd LLL' : 'd',
                                        )}
                                    </span>
                                    {(items.length > 0 || view === 'week') && (
                                        <small>{number(items.length)}</small>
                                    )}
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
                                        aria-label={tr('{0} حصص أخرى',
                                        {
                                            0: number(items.length - displayed.length),
                                        })}
                                        onClick={() => onDay(iso)}
                                    >
                                        {preview && view === 'week'
                                            ? `+${number(items.length - displayed.length)}`
                                            : tr('{0} حصص أخرى',
                                            {
                                                0: number(items.length - displayed.length),
                                            })}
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
