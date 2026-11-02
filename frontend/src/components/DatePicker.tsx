import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useId, useRef, useState } from 'react';
import { useLanguage } from '../hooks/useLanguage';
import { getLocale, t as tr } from '../i18n/translations';
import { TimePicker } from './TimePicker';

interface DatePickerProps
{
    id?: string;
    value: string;
    onChange: (value: string) => void;
    type?: 'date' | 'datetime-local';
    min?: string;
    max?: string;
    required?: boolean;
    'aria-label'?: string;
}
export function DatePicker(
    { id, value, onChange, type = 'date', min, max, required, 'aria-label': label }: DatePickerProps,
)
{
    useLanguage();
    const panelId = useId();
    const root = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const [editing, setEditing] = useState(false);
    const [open, setOpen] = useState(false);
    const [month, setMonth] = useState(() =>
        DateTime.fromISO(value || DateTime.local().toISODate()!).startOf('month')
    );
    const selected = DateTime.fromISO(value);
    const monthStart = month.isValid ? month : DateTime.local().startOf('month');
    const start = monthStart.minus({ days: (monthStart.weekday + 1) % 7 });
    const timed = type === 'datetime-local';
    const locale = getLocale();
    const display = !editing && selected.isValid
        ? selected.setLocale(locale).toFormat(timed ? 'd LLL yyyy · h:mm a' : 'd LLL yyyy')
        : value;
    useEffect(() =>
    {
        const length = timed ? 16 : 10;
        const outside = min && value.slice(0, length) < min.slice(0, length)
            || max && value.slice(0, length) > max.slice(0, length);
        input.current?.setCustomValidity(
            value && (!DateTime.fromISO(value).isValid || outside) ? tr('اختار تاريخًا ووقتًا صالحين') : '',
        );
    }, [value, min, max, timed, locale]);
    useEffect(() =>
    {
        const close = (event: MouseEvent) =>
        {
            if (!root.current?.contains(event.target as Node))
            {
                setOpen(false);
            }
        };
        document.addEventListener('click', close);
        return () => document.removeEventListener('click', close);
    }, []);
    const choose = (day: DateTime) =>
    {
        const time = value.slice(11, 16) || '16:00';
        onChange(day.toISODate()! + (timed ? `T${time}` : ''));
        if (!timed)
        {
            setOpen(false);
        }
    };
    return (
        <div
            className='friendly-date'
            ref={root}
            onKeyDown={e =>
            {
                if (e.key === 'Escape' && open)
                {
                    e.stopPropagation();
                    setOpen(false);
                    root.current?.querySelector('input')?.focus();
                }
            }}
        >
            <div className='friendly-date-input'>
                <input
                    id={id}
                    ref={input}
                    aria-label={label}
                    type='text'
                    dir={editing ? 'ltr' : undefined}
                    value={value}
                    className={!editing && selected.isValid ? 'has-readable-date' : ''}
                    required={required}
                    placeholder={tr('اختار التاريخ')}
                    onFocus={() => setEditing(true)}
                    onBlur={() => setEditing(false)}
                    onChange={e => onChange(e.target.value)}
                />
                {!editing && selected.isValid && (
                    <span className='readable-date' aria-hidden='true'>{display}</span>
                )}
                <button
                    type='button'
                    aria-label={tr('فتح التقويم')}
                    aria-expanded={open}
                    aria-controls={panelId}
                    onClick={() =>
                    {
                        if (!open)
                        {
                            setMonth((selected.isValid ? selected : DateTime.local()).startOf('month'));
                        }
                        setOpen(!open);
                    }}
                >
                    <CalendarDays size={21} />
                </button>
            </div>
            {open && (
                <div
                    className='friendly-calendar'
                    id={panelId}
                    role='group'
                    aria-label={tr('اختيار التاريخ والوقت')}
                >
                    <div className='friendly-calendar-heading'>
                        <button
                            type='button'
                            aria-label={tr('الشهر السابق')}
                            onClick={() => setMonth(monthStart.minus({ months: 1 }))}
                        >
                            <ChevronRight size={19} />
                        </button>
                        <strong>{monthStart.setLocale(getLocale()).toFormat('LLLL yyyy')}</strong>
                        <button
                            type='button'
                            aria-label={tr('الشهر التالي')}
                            onClick={() => setMonth(monthStart.plus({ months: 1 }))}
                        >
                            <ChevronLeft size={19} />
                        </button>
                    </div>
                    <div className='friendly-calendar-grid'>
                        {Array.from(
                            { length: 7 },
                            (_, i) => (
                                <span key={i}>
                                    {start.plus({ days: i }).setLocale(getLocale()).toFormat('ccc')}
                                </span>
                            ),
                        )}
                        {Array.from({ length: 42 }, (_, i) =>
                        {
                            const day = start.plus({ days: i });
                            const iso = day.toISODate()!;
                            const disabled = Boolean(
                                min && iso < min.slice(0, 10) || max && iso > max.slice(0, 10),
                            );
                            return (
                                <button
                                    type='button'
                                    key={iso}
                                    disabled={disabled}
                                    aria-label={iso}
                                    aria-pressed={value.slice(0, 10) === iso}
                                    className={`${day.month !== monthStart.month ? 'outside' : ''} ${
                                        iso === DateTime.local().toISODate() ? 'is-today' : ''
                                    }`}
                                    onClick={() => choose(day)}
                                >
                                    {day.setLocale(getLocale()).toFormat('d')}
                                </button>
                            );
                        })}
                    </div>
                    {timed && (
                        <div className='friendly-time'>
                            <Clock3 size={18} />
                            <span>{tr('الوقت')}</span>
                            <TimePicker
                                value={selected.isValid ? selected.toFormat('HH:mm') : '16:00'}
                                onChange={next =>
                                    onChange(`${
                                        selected.isValid
                                            ? selected.toISODate()
                                            : DateTime.local().toISODate()
                                    }T${next}`)}
                            />
                        </div>
                    )}
                    <div className='friendly-calendar-footer'>
                        <button
                            type='button'
                            onClick={() =>
                            {
                                const today = DateTime.local();
                                if (
                                    (!min || today.toISODate()! >= min.slice(0, 10))
                                    && (!max || today.toISODate()! <= max.slice(0, 10))
                                )
                                {
                                    setMonth(today.startOf('month'));
                                    choose(today);
                                }
                            }}
                        >
                            {tr('اليوم')}
                        </button>
                        <button type='button' onClick={() => setOpen(false)}>
                            <CheckLabel />
                            {tr('تم الاختيار')}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
function CheckLabel()
{
    return <Check size={14} />;
}
