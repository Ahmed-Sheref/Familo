import { DateTime } from 'luxon';
import type { RecordData } from '../../types/app-types';
import type { PlannerSlot } from './planner-types';

export interface OccupiedTime
{
    start: number;
    end: number;
    name: string;
}

export function slotStart(first: DateTime, slot: Pick<PlannerSlot, 'weekday' | 'time'>, week = 0)
{
    const [hour, minute] = slot.time.split(':').map(Number);
    return first.plus({ weeks: week, days: slot.weekday }).set({ hour, minute });
}

export function occupiedTimes(
    first: DateTime,
    weeks: number,
    lessons: RecordData[],
    drafts: PlannerSlot[],
    books: RecordData[],
    excludedIds: string[] = [],
)
{
    const intervals: OccupiedTime[] = lessons.filter(lesson =>
        ['scheduled', 'completed'].includes(lesson.status) && !excludedIds.includes(lesson._id)
    ).map(lesson => (
        {
            start: DateTime.fromISO(lesson.startsAt).toMillis(),
            end: DateTime.fromISO(lesson.endsAt).toMillis(),
            name: lesson.group?.name ?? lesson.student?.fullName ?? lesson.title,
        }
    ));
    for (const slot of drafts)
    {
        for (let week = 0; week < weeks; week++)
        {
            const start = slotStart(first, slot, week);
            intervals.push(
                {
                    start: start.toMillis(),
                    end: start.plus({ minutes: slot.duration }).toMillis(),
                    name: books.find(book => book._id === slot.book)?.name ?? '',
                },
            );
        }
    }
    return intervals.sort((a, b) => a.start - b.start);
}

export function findSlotConflict(first: DateTime, weeks: number, slot: PlannerSlot, occupied: OccupiedTime[])
{
    for (let week = 0; week < weeks; week++)
    {
        const start = slotStart(first, slot, week).toMillis();
        const end = start + slot.duration * 60000;
        const conflict = occupied.find(item => item.start < end && item.end > start);
        if (conflict)
        {
            return conflict;
        }
    }
}

export function suggestedTimes(first: DateTime, weeks: number, slot: PlannerSlot, occupied: OccupiedTime[])
{
    const [hour, minute] = slot.time.split(':').map(Number);
    const preferred = hour * 60 + minute;
    const minutes = Array.from({ length: 48 }, (_, index) => index * 30);
    minutes.sort((a, b) => ((a - preferred + 1440) % 1440) - ((b - preferred + 1440) % 1440));
    const available: string[] = [];
    for (const at of minutes)
    {
        const time = `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
        if (!findSlotConflict(first, weeks, { ...slot, time }, occupied))
        {
            available.push(time);
        }
        if (available.length === 3)
        {
            break;
        }
    }
    return available;
}
