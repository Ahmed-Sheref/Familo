import type { ReactNode } from 'react';
import { Badge } from '../../components/UI';
import { t as tr } from '../../i18n/translations';
import type { RecordData } from '../../types/app-types';
import { date, labels, money, number } from '../../utils/format';

export function reportColumns(type: string, zone: string, currency: string)
{
    const student = { label: tr('الطالب'), render: (row: RecordData) => row.student?.fullName ?? row.name };
    const columns: Record<string, { label: string; render: (row: RecordData) => ReactNode; }[]> =
    {
        payments: [student, { label: tr('التاريخ'), render: row => date(row.paymentDate, zone) },
        {
            label: tr('المبلغ'),
            render: row => money(row.amount, currency),
        }, { label: tr('طريقة الدفع'), render: row => labels[row.method] }],
        unpaidInvoices: [student, { label: tr('موعد الاستحقاق'), render: row => date(row.dueDate, zone) },
        {
            label: tr('المتبقي'),
            render: row => money(row.outstandingAmount, currency),
        }, { label: tr('الحالة'), render: row => <Badge value={row.status} /> }],
        attendance: [student, { label: tr('المواد'), render: row => row.session?.subject },
        {
            label: tr('الموعد'),
            render: row => date(row.session?.startsAt, zone, true),
        },
        {
            label: tr('الحالة'),
            render: row => (
                <Badge
                    value={row.session?.status === 'postponed'
                        ? 'postponed'
                        : row.session?.status === 'cancelled'
                        ? 'cancelled'
                        : row.status}
                />
            ),
        }],
        performance: [student, { label: tr('حضر'), render: row => number(row.present + row.late) },
        {
            label: tr('غاب'),
            render: row => number(row.absent + row.excused),
        },
        {
            label: tr('نسبة الحضور'),
            render: row =>
                row.total - row.pending
                    ? `${number(Math.round((row.present + row.late) / (row.total - row.pending) * 100))}٪`
                    : '—',
        }],
        sessions: [
            {
                label: tr('الطالب / المجموعة'),
                render: row => row.group?.name ?? row.student?.fullName ?? row.title,
            },
            { label: tr('المواد'), render: row => row.subject },
            { label: tr('الموعد'), render: row => date(row.startsAt, zone, true) },
            {
                label: tr('المدة'),
                render: row =>
                    tr('{0} دقيقة',
                    {
                        0: number(
                            (new Date(row.endsAt).getTime() - new Date(row.startsAt).getTime()) / 60000,
                        ),
                    }),
            },
            { label: tr('الحالة'), render: row => <Badge value={row.status} /> },
        ],
        subscriptions: [
            student,
            {
                label: tr('النظام'),
                render: row =>
                    row.postpaid && row.quota !== null
                        ? tr('كل {0} حصص', { 0: number(row.quota) })
                        : row.termName || labels[row.type],
            },
            { label: tr('الحصص المسجلة'), render: row => number(row.consumedCredits) },
            {
                label: tr('الحصص المتبقية'),
                render: row => row.remainingCredits === null ? tr('غير محدود') : number(row.remainingCredits),
            },
        ],
        revenueByStudent: [student, { label: tr('الإيرادات'), render: row => money(row.total, currency) }],
        paymentMethods: [{ label: tr('طريقة الدفع'), render: row => labels[row.method] },
        {
            label: tr('الإيرادات'),
            render: row => money(row.amount, currency),
        }],
    };
    return columns[type] ?? columns.payments!;
}
