import { CalendarDays } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSettings } from '../hooks/useData';
import { useLanguage } from '../hooks/useLanguage';
import { DEFAULT_TIMEZONE } from '../utils/timezone';

/** Display only: the calendars never change stored lesson dates. */
export function TodayDate()
{
    const { language } = useLanguage();
    const { data: settings } = useSettings();
    const [now, setNow] = useState(() => new Date());
    useEffect(() =>
    {
        const refresh = () => setNow(new Date());
        const timer = window.setInterval(refresh, 60000);
        window.addEventListener('focus', refresh);
        return () =>
        {
            window.clearInterval(timer);
            window.removeEventListener('focus', refresh);
        };
    }, []);
    const locale = language === 'ar' ? 'ar-SA' : 'en-GB';
    const options: Intl.DateTimeFormatOptions =
    {
        timeZone: settings?.timezone ?? DEFAULT_TIMEZONE,
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    };
    return (
        <div className='home-date today-date' dir={language === 'ar' ? 'rtl' : 'ltr'}>
            <CalendarDays size={21} aria-hidden='true' />
            <div className='today-date-content'>
                <span className='today-weekday'>
                    {new Intl.DateTimeFormat(locale, { timeZone: options.timeZone, weekday: 'long' }).format(
                        now,
                    )}
                </span>
                <time dateTime={now.toISOString()}>
                    {new Intl.DateTimeFormat(locale, { ...options, calendar: 'gregory' }).format(now)}
                </time>
                <span className='today-hijri'>
                    {new Intl.DateTimeFormat(locale, { ...options, calendar: 'islamic-umalqura' }).format(
                        now,
                    )}
                </span>
            </div>
        </div>
    );
}
