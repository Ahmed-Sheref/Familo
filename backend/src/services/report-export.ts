import { DateTime } from 'luxon';

type ExportColumn = [arabic: string, english: string, value: (row: any) => unknown, money?: boolean];
export function reportExportRows(
    report: any,
    type: string,
    timezone: string,
    language: 'ar' | 'en',
    currency = 'SAR',
)
{
    const day = (value: Date | string) =>
        (value instanceof Date ? DateTime.fromJSDate(value) : DateTime.fromISO(value)).setZone(timezone)
            .toFormat('dd/LL/yyyy');
    const labels: Record<string, [string, string]> =
    {
        cash: ['نقدي', 'Cash'],
        bank_transfer: ['تحويل بنكي', 'Bank transfer'],
        instapay: ['إنستاباي', 'InstaPay'],
        wallet: ['محفظة', 'Wallet'],
        other: ['أخرى', 'Other'],
        present: ['حاضر', 'Present'],
        absent: ['غائب', 'Absent'],
        excused: ['غائب بعذر', 'Excused'],
        late: ['متأخر', 'Late'],
        pending: ['لم يسجل', 'Pending'],
        completed: ['مكتملة', 'Completed'],
        scheduled: ['مجدولة', 'Scheduled'],
        postponed: ['مؤجلة', 'Postponed'],
        cancelled: ['ملغاة', 'Cancelled'],
    };
    const label = (value: string) => labels[value]?.[language === 'ar' ? 0 : 1] ?? value;
    const student: ExportColumn = ['الطالب', 'Student', row => row.student?.fullName ?? row.name ?? ''];
    const amount: ExportColumn = ['المبلغ', 'Amount', row => row.amount / 100, true];
    const columns: Record<string, ExportColumn[]> =
    {
        payments: [student, ['التاريخ', 'Date', row => day(row.paymentDate)], amount, [
            'طريقة الدفع',
            'Method',
            row => label(row.method),
        ]],
        invoices: [
            student,
            ['موعد الاستحقاق', 'Due date', row => day(row.dueDate)],
            ['قيمة الفاتورة', 'Invoice amount', row => row.finalAmount / 100, true],
            ['المدفوع', 'Paid', row => row.paidAmount / 100, true],
            ['المتبقي', 'Remaining', row => row.outstandingAmount / 100, true],
        ],
        attendance: [student, ['المواد', 'Subjects', row => row.session?.subject], [
            'التاريخ',
            'Date',
            row => day(row.session.startsAt),
        ], [
            'الحالة',
            'Status',
            row => label(row.session?.status === 'completed' ? row.status : row.session?.status),
        ]],
        sessions: [
            ['الحصة', 'Lesson', row => row.group?.name ?? row.student?.fullName ?? row.title],
            ['المواد', 'Subjects', row => row.subject],
            ['التاريخ', 'Date', row => day(row.startsAt)],
            ['الدقائق', 'Minutes', row => (row.endsAt.getTime() - row.startsAt.getTime()) / 60000],
            ['الحالة', 'Status', row => label(row.status)],
        ],
        subscriptions: [
            student,
            [
                'عدد الحصص',
                'Lesson quota',
                row => row.quota ?? (language === 'ar' ? 'غير محدود' : 'Unlimited'),
            ],
            ['الحصص المسجلة', 'Recorded lessons', row => row.consumedCredits],
            ['المتبقي', 'Remaining lessons', row => row.remainingCredits ?? ''],
        ],
        performance: [student, ['حضر', 'Attended', row => row.present + row.late], [
            'غاب',
            'Absent',
            row => row.absent + row.excused,
        ]],
        revenueByStudent: [student, ['الإيرادات', 'Revenue', row => row.total / 100, true]],
        paymentMethods: [['طريقة الدفع', 'Method', row => label(row.method)], amount],
    };
    columns.unpaidInvoices = columns.invoices!;
    for (const period of ['dailyRevenue', 'weeklyRevenue', 'monthlyRevenue'])
    {
        columns[period] = [['الفترة', 'Period', row => row.date], amount];
    }
    const fields = columns[type] ?? columns.payments!;
    return (report[type] ?? []).map((row: any) =>
        Object.fromEntries(
            fields.map((
                [arabic, english, value, monetary],
            ) => [(language === 'ar' ? arabic : english) + (monetary ? ` (${currency})` : ''), value(row)]),
        )
    );
}
