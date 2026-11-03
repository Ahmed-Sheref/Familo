import { expect, test } from '@playwright/test';
import { DateTime } from 'luxon';
import { findSlotConflict, occupiedTimes } from '../../frontend/src/features/schedule/planner-availability';

test('weekly availability handles midnight, adjacent lessons and conflicts in later weeks', () =>
{
    const first = DateTime.fromISO('2026-11-07', { zone: 'Asia/Riyadh' });
    const night = { kind: 'group', book: 'a', weekday: 0, time: '23:30', duration: 90 };
    const occupied = occupiedTimes(first, 2, [], [night], [{ _id: 'a', name: 'Night lesson' }]);
    expect(findSlotConflict(first, 2, { ...night, weekday: 1, time: '00:30', duration: 30 }, occupied)?.name)
        .toBe('Night lesson');
    expect(findSlotConflict(first, 2, { ...night, weekday: 1, time: '01:00', duration: 60 }, occupied))
        .toBeUndefined();
    const later = occupiedTimes(
        first,
        1,
        [
            {
                _id: 'later',
                status: 'scheduled',
                title: 'Next week',
                startsAt: '2026-11-14T13:00:00Z',
                endsAt: '2026-11-14T14:00:00Z',
            },
        ],
        [],
        [],
    );
    expect(findSlotConflict(first, 1, { ...night, time: '16:00', duration: 60 }, later)).toBeUndefined();
    expect(findSlotConflict(first, 2, { ...night, time: '16:00', duration: 60 }, later)?.name).toBe(
        'Next week',
    );
});
