import { DateTime } from 'luxon';
import {
    Area,
    AreaChart,
    CartesianGrid,
    Cell,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';
import { getLocale } from '../i18n/translations';
import { labels, money, number } from '../utils/format';
import { Empty } from './UI';

export default function InsightsCharts({ revenue, attendance, currency }: {
    revenue: { month: string; period?: string; amount: number; }[];
    attendance: { status: string; count: number; }[];
    currency?: string;
})
{
    useLanguage();
    const colors = ['#167f73', '#eab66c', '#c7d9d5', '#7b9eaf'];
    const revenueData = revenue.map(item => (
        {
            ...item,
            month: item.period
                ? DateTime.fromISO(`${item.period}-01`).setLocale(getLocale()).toFormat('LLL')
                : item.month,
        }
    ));
    return (
        <div className='dashboard-charts'>
            <section className='panel'>
                <div className='panel-heading'>
                    <h2>{tr('الإيرادات خلال آخر 6 أشهر')}</h2>
                </div>
                <div className='chart-wrap' dir='ltr'>
                    <ResponsiveContainer width='100%' height={235}>
                        <AreaChart data={revenueData}>
                            <CartesianGrid vertical={false} strokeDasharray='4 4' stroke='#e8ede6' />
                            <XAxis dataKey='month' axisLine={false} tickLine={false} />
                            <YAxis
                                tickFormatter={value => number(value / 100)}
                                axisLine={false}
                                tickLine={false}
                            />
                            <Tooltip formatter={value => [money(Number(value), currency), tr('الإيرادات')]} />
                            <Area
                                isAnimationActive={false}
                                dataKey='amount'
                                stroke='#167f73'
                                fill='#e5f1e9'
                                strokeWidth={3}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            </section>
            <section className='panel'>
                <div className='panel-heading'>
                    <h2>{tr('متابعة الحضور')}</h2>
                </div>
                {attendance.length
                    ? (
                        <>
                            <div dir='ltr'>
                                <ResponsiveContainer width='100%' height={190}>
                                    <PieChart>
                                        <Pie
                                            isAnimationActive={false}
                                            data={attendance}
                                            dataKey='count'
                                            nameKey='status'
                                            innerRadius={55}
                                            outerRadius={78}
                                            stroke='none'
                                        >
                                            {attendance.map((item, index) => (
                                                <Cell
                                                    key={item.status}
                                                    fill={colors[index % colors.length]}
                                                />
                                            ))}
                                        </Pie>
                                        <Tooltip
                                            formatter={(
                                                value,
                                                name,
                                            ) => [number(Number(value)), labels[String(name)]]}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                            <div className='attendance-legend'>
                                {attendance.map((item, index) => (
                                    <div key={item.status}>
                                        <i style={{ background: colors[index % colors.length] }} />
                                        <span>{labels[item.status]}</span>
                                        <strong>{number(item.count)}</strong>
                                    </div>
                                ))}
                            </div>
                        </>
                    )
                    : (
                        <Empty
                            text={tr('لا يوجد حضور مسجل بعد')}
                            detail={tr('سجّل حضور أول حصة لعرض الإحصائيات.')}
                        />
                    )}
            </section>
        </div>
    );
}
