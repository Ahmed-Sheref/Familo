import { t as tr } from '../i18n/translations';
import type { RecordData } from '../types/app-types';
import { date, number } from './format';

export function invoiceLabel(invoice: RecordData, timezone?: string)
{
    const subscription = typeof invoice.subscription === 'object' ? invoice.subscription : undefined;
    const cycle = subscription?.postpaid && subscription.quota !== null
        ? tr('دورة {0} حصص', { 0: number(subscription.quota) })
        : subscription?.termName || tr('اشتراك الطالب');
    const name = subscription?.enrollment?.group?.name ?? subscription?.enrollment?.subject;
    return [name, cycle, date(subscription?.startsAt ?? invoice.invoiceDate ?? invoice.dueDate, timezone)]
        .filter(Boolean).join(' · ');
}
