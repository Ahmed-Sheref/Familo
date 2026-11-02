import { t as tr } from '../i18n/translations';

export const DEFAULT_TIMEZONE = 'Asia/Riyadh';
export const timezoneChoices = [
    { value: 'Asia/Riyadh', label: 'السعودية — الرياض' },
    { value: 'Africa/Cairo', label: 'مصر — القاهرة' },
    { value: 'Asia/Dubai', label: 'الإمارات — دبي' },
];
export function timezoneLabel(value: string)
{
    return tr(timezoneChoices.find(choice => choice.value === value)?.label ?? 'توقيت مخصص');
}
