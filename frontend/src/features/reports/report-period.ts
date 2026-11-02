import { DateTime } from 'luxon';
import type { RecordData } from '../../types/app-types';

export interface ReportFilters
{
    from: string;
    to: string;
    student: string;
    group: string;
    studentName?: string;
    groupName?: string;
}
export function reportPeriod(period: string, zone: string)
{
    const today = DateTime.now().setZone(zone).startOf('day');
    const previousMonth = today.minus({ months: 1 });
    const first = period === 'today'
        ? today
        : period === 'week'
        ? today.minus({ days: (today.weekday + 1) % 7 })
        : period === 'previous'
        ? previousMonth.startOf('month')
        : today.startOf('month');
    return (
        {
            from: first.toISODate()!,
            to: (period === 'previous' ? previousMonth.endOf('month') : today).toISODate()!,
        }
    );
}
export function revenueSeries(filters: ReportFilters, data: RecordData)
{
    const start = DateTime.fromISO(filters.from);
    const end = DateTime.fromISO(filters.to);
    const monthly = end.diff(start, 'days').days > 62;
    const recorded = new Map<string, number>(
        (monthly ? data.monthlyRevenue : data.dailyRevenue).map((row: RecordData) => [row.date, row.amount]),
    );
    const result: { date: string; amount: number; }[] = [];
    for (
        let current = monthly ? start.startOf('month') : start;
        current <= end;
        current = current.plus(monthly ? { months: 1 } : { days: 1 })
    )
    {
        const key = current.toFormat(monthly ? 'yyyy-MM' : 'yyyy-MM-dd');
        result.push({ date: current.toISODate()!, amount: recorded.get(key) ?? 0 });
    }
    return result;
}
