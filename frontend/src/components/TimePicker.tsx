import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';
import { number } from '../utils/format';

export function TimePicker({ value, onChange }: { value: string; onChange: (value: string) => void; })
{
    useLanguage();
    const parts = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
    const hour = parts ? Number(parts[1]) : 16;
    const minute = parts ? Number(parts[2]) : 0;
    const save = (nextHour: number, nextMinute = minute) =>
        onChange(`${String(nextHour).padStart(2, '0')}:${String(nextMinute).padStart(2, '0')}`);
    return (
        <div className='twelve-hour-picker' role='group' aria-label={tr('اختيار الوقت بنظام ١٢ ساعة')}>
            <select
                aria-label={tr('الساعة')}
                value={hour % 12 || 12}
                onChange={e => save(Number(e.target.value) % 12 + (hour >= 12 ? 12 : 0))}
            >
                {Array.from(
                    { length: 12 },
                    (_, i) => <option key={i + 1} value={i + 1}>{number(i + 1)}</option>,
                )}
            </select>
            <b>:</b>
            <select
                aria-label={tr('الدقيقة')}
                value={minute}
                onChange={e => save(hour, Number(e.target.value))}
            >
                {Array.from(
                    { length: 60 },
                    (_, i) => <option key={i} value={i}>{number(i).padStart(2, number(0))}</option>,
                )}
            </select>
            <select
                className='time-period'
                aria-label={tr('الفترة')}
                value={hour >= 12 ? 'pm' : 'am'}
                onChange={e => save(hour % 12 + (e.target.value === 'pm' ? 12 : 0))}
            >
                <option value='am'>{tr('صباحًا')}</option>
                <option value='pm'>{tr('مساءً')}</option>
            </select>
        </div>
    );
}
