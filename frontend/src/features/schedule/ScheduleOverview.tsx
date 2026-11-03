import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DateTime } from 'luxon';
import { useState } from 'react';
import { ErrorState, Modal, Spinner } from '../../components/UI';
import { getLocale, t as tr } from '../../i18n/translations';
import { api } from '../../services/api';
import type { RecordData } from '../../types/app-types';
import { ScheduleCalendar } from './ScheduleCalendar';

export function ScheduleOverview(
    { day, initialView, zone, onClose, onDay, onLesson }: {
        day: string;
        initialView: 'week' | 'month';
        zone: string;
        onClose: () => void;
        onDay: (value: string) => void;
        onLesson: (lesson: RecordData) => void;
    },
)
{
    const [selectedDay, setSelectedDay] = useState(day);
    const [view, setView] = useState(initialView);
    const selected = DateTime.fromISO(selectedDay);
    const first = selected.minus({ days: (selected.weekday + 1) % 7 });
    const query = useQuery(
        {
            queryKey: ['notebook-schedule', selectedDay, view],
            queryFn: async () =>
                (await api<RecordData[]>(`/notebook-schedule?day=${selectedDay}&view=${view}`)).data,
            refetchInterval: 30000,
        },
    );
    const shift = (direction: number) =>
        setSelectedDay(
            selected.plus(view === 'month' ? { months: direction } : { days: direction * 7 }).toISODate()!,
        );
    return (
        <Modal title={tr('الجدول كاملًا')} onClose={onClose} fullScreenOnMobile wide>
            <div className='schedule-overview'>
                <div className='book-tabs overview-tabs' role='tablist' aria-label={tr('فترة العرض الموسع')}>
                    {(['week', 'month'] as const).map(value => (
                        <button
                            key={value}
                            role='tab'
                            aria-selected={view === value}
                            onClick={() => setView(value)}
                        >
                            {tr(value === 'week' ? 'أسبوعي' : 'شهري')}
                        </button>
                    ))}
                </div>
                <div className='schedule-day-arrows overview-period'>
                    <button
                        aria-label={tr(view === 'week' ? 'الأسبوع السابق' : 'الشهر السابق')}
                        onClick={() => shift(-1)}
                    >
                        <ChevronRight size={20} />
                    </button>
                    <strong>
                        {view === 'month'
                            ? selected.setLocale(getLocale()).toFormat('LLLL yyyy')
                            : `${first.setLocale(getLocale()).toFormat('d LLL')} — ${
                                first.plus({ days: 6 }).setLocale(getLocale()).toFormat('d LLL yyyy')
                            }`}
                    </strong>
                    <button
                        aria-label={tr(view === 'week' ? 'الأسبوع التالي' : 'الشهر التالي')}
                        onClick={() => shift(1)}
                    >
                        <ChevronLeft size={20} />
                    </button>
                </div>
                {query.isPending
                    ? <Spinner />
                    : query.error
                    ? <ErrorState error={query.error} retry={query.refetch} />
                    : (
                        <ScheduleCalendar
                            preview
                            view={view}
                            day={selectedDay}
                            zone={zone}
                            lessons={query.data?.filter(lesson => lesson.notebook) ?? []}
                            onDay={value =>
                            {
                                onClose();
                                onDay(value);
                            }}
                            onLesson={lesson =>
                            {
                                onClose();
                                onLesson(lesson);
                            }}
                        />
                    )}
            </div>
        </Modal>
    );
}
