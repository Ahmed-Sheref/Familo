import { DateTime } from 'luxon';
import { t as tr } from '../i18n/translations';
import { getLocale } from '../i18n/translations';
import type { RecordData } from '../types/app-types';
import { DEFAULT_TIMEZONE } from './timezone';
export function money(value = 0, currency = 'SAR')
{
    return new Intl.NumberFormat(getLocale(), { style: 'currency', currency, maximumFractionDigits: 2 })
        .format(value / 100);
}
export const number = (value: number) =>
    new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 1 }).format(value);
export function date(value?: string, timezone = DEFAULT_TIMEZONE, time = false)
{
    if (!value)
    {
        return '—';
    }
    return DateTime.fromISO(value)
        .setZone(timezone)
        .setLocale(getLocale())
        .toFormat(time ? tr('d LLL yyyy، h:mm a') : 'd LLL yyyy');
}
export function time(value: string, timezone = DEFAULT_TIMEZONE)
{
    return DateTime.fromISO(value).setZone(timezone).setLocale(getLocale()).toFormat('h:mm a');
}
export const localInput = (value?: string, zone = DEFAULT_TIMEZONE) =>
    (value ? DateTime.fromISO(value) : DateTime.now()).setZone(zone).toFormat("yyyy-MM-dd'T'HH:mm");
export const toISO = (value: string, zone = DEFAULT_TIMEZONE, end = false) =>
{
    const d = DateTime.fromISO(value, { zone });
    return (end ? d.endOf('day') : d).toUTC().toISO()!;
};
export const refId = (value: string | RecordData | undefined | null): string =>
    typeof value === 'string' ? value : (value?._id ?? '');
const labelKeys: Record<string, string> =
{
    active: 'نشط',
    inactive: 'غير نشط',
    archived: 'مؤرشف',
    expired: 'منتهٍ',
    upcoming: 'قادم',
    cancelled: 'ملغاة',
    scheduled: 'مجدولة',
    completed: 'مكتملة',
    pending: 'لم يُسجّل',
    present: 'حاضر',
    absent: 'غائب',
    excused: 'بعذر',
    late: 'متأخر',
    monthly: 'شهري',
    term: 'فصل دراسي',
    individual: 'فردية',
    group: 'جماعية',
    unpaid: 'غير مسددة',
    partial: 'سداد جزئي',
    void: 'ملغاة',
    postponed: 'مؤجلة',
    paid: 'مسددة',
    cash: 'نقدي',
    bank_transfer: 'تحويل بنكي',
    instapay: 'إنستاباي',
    wallet: 'محفظة إلكترونية',
    other: 'أخرى',
    initial: 'رصيد افتتاحي',
    deduction: 'خصم حصة',
    addition: 'إضافة يدوية',
    manual_deduction: 'خصم يدوي',
    reversal: 'رد حصة',
    adjustment: 'تسوية إدارية',
};
export const labels = new Proxy(labelKeys, { get: (target, name: string) => tr(target[name] ?? name) });
