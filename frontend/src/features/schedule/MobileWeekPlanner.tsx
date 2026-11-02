import { CalendarDays, Pencil, Plus, X } from 'lucide-react';
import { DateTime } from 'luxon';
import { useState } from 'react';
import { getLocale, t as tr } from '../../i18n/translations';
import type { RecordData } from '../../types/app-types';
import { number, time } from '../../utils/format';
import type { PlannerSlot } from './planner-types';

interface MobileWeekPlannerProps
{
    first: DateTime;
    initialDay: string;
    lessons: RecordData[];
    drafts: PlannerSlot[];
    books: RecordData[];
    zone: string;
    onPick: (value: { weekday: number; time: string; }) => void;
    onEdit: (lesson: RecordData) => void;
    onRemove: (index: number) => void;
}

export function MobileWeekPlanner(
    { first, initialDay, lessons, drafts, books, zone, onPick, onEdit, onRemove }: MobileWeekPlannerProps,
)
{
    const [weekday, setWeekday] = useState(() => (DateTime.fromISO(initialDay).weekday + 1) % 7);
    const selected = first.plus({ days: weekday });
    const existing = lessons.filter(lesson =>
        DateTime.fromISO(lesson.startsAt).setZone(zone).toISODate() === selected.toISODate()
    );
    const items = [
        ...existing.map(lesson => (
            {
                type: 'saved' as const,
                lesson,
                minute: DateTime.fromISO(lesson.startsAt).setZone(zone).hour * 60
                    + DateTime.fromISO(lesson.startsAt).setZone(zone).minute,
            }
        )),
        ...drafts.flatMap((slot, index) =>
            slot.weekday === weekday
                ? [
                    {
                        type: 'draft' as const,
                        slot,
                        index,
                        minute: Number(slot.time.slice(0, 2)) * 60 + Number(slot.time.slice(3)),
                    },
                ]
                : []
        ),
    ].sort((a, b) => a.minute - b.minute);

    return (
        <section className='mobile-week-planner' aria-label={tr('مخطط الأسبوع للموبايل')}>
            <div className='mobile-planner-days' role='group' aria-label={tr('اختار يومًا للتعديل')}>
                {Array.from({ length: 7 }, (_, index) =>
                {
                    const date = first.plus({ days: index });
                    const count = lessons.filter(lesson =>
                        DateTime.fromISO(lesson.startsAt).setZone(zone).toISODate() === date.toISODate()
                    ).length + drafts.filter(slot =>
                        slot.weekday === index
                    ).length;
                    return (
                        <button
                            type='button'
                            key={index}
                            aria-pressed={weekday === index}
                            onClick={() => setWeekday(index)}
                        >
                            <strong>{date.setLocale(getLocale()).toFormat('cccc')}</strong>
                            <span>{date.setLocale(getLocale()).toFormat('d LLL')}</span>
                            {count > 0 && <small>{number(count)}</small>}
                        </button>
                    );
                })}
            </div>
            <div className='mobile-planner-day-heading'>
                <h2>
                    {selected.setLocale(getLocale()).toFormat(
                        getLocale().startsWith('ar') ? 'cccc، d LLL' : 'cccc, d LLL',
                    )}
                </h2>
                <button
                    type='button'
                    className='btn primary'
                    disabled={!books.length}
                    onClick={() => onPick({ weekday, time: '16:00' })}
                >
                    <Plus size={18} />
                    {tr('إضافة موعد')}
                </button>
            </div>
            {!items.length && (
                <div className='mobile-planner-empty'>
                    <CalendarDays size={27} />
                    <p>{tr(books.length ? 'لا توجد مواعيد لهذا اليوم' : 'أضف مجموعة أو طالبًا أولًا')}</p>
                </div>
            )}
            <div className='mobile-planner-entries'>
                {items.map(item =>
                    item.type === 'saved'
                        ? (
                            <button
                                type='button'
                                key={item.lesson._id}
                                className='mobile-planner-entry'
                                disabled={!item.lesson.notebook || item.lesson.status !== 'scheduled'}
                                onClick={() => onEdit(item.lesson)}
                            >
                                <span className='mobile-planner-entry-time'>
                                    {time(item.lesson.startsAt, zone)}
                                </span>
                                <span>
                                    <strong>
                                        {item.lesson.group?.name ?? item.lesson.student?.fullName
                                            ?? item.lesson.title}
                                    </strong>
                                    <small>
                                        {tr(
                                            item.lesson.status === 'completed'
                                                ? 'تم تسجيل الحضور'
                                                : 'موعد محفوظ',
                                        )}
                                    </small>
                                </span>
                                {item.lesson.status === 'scheduled' && item.lesson.notebook && (
                                    <Pencil size={16} />
                                )}
                            </button>
                        )
                        : (
                            <div
                                key={`draft-${item.slot.book}-${item.slot.time}`}
                                className='mobile-planner-entry is-draft'
                            >
                                <span className='mobile-planner-entry-time'>
                                    {time(
                                        selected.set(
                                            { hour: Math.floor(item.minute / 60), minute: item.minute % 60 },
                                        ).toISO()!,
                                        zone,
                                    )}
                                </span>
                                <span>
                                    <strong>{books.find(book => book._id === item.slot.book)?.name}</strong>
                                    <small>{tr('جديد، لم يُحفظ بعد')}</small>
                                </span>
                                <button
                                    type='button'
                                    className='icon-button'
                                    aria-label={tr('إزالة الموعد المقترح')}
                                    onClick={() => onRemove(item.index)}
                                >
                                    <X size={17} />
                                </button>
                            </div>
                        )
                )}
            </div>
        </section>
    );
}
