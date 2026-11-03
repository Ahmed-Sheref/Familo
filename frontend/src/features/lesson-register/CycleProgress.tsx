import { t as tr } from '../../i18n/translations';
import type { RecordData } from '../../types/app-types';
import { date, number } from '../../utils/format';

export function CycleProgress({ member }: { member: RecordData; })
{
    const cycle = member.cycle;
    if (!cycle)
    {
        return <span className='book-waiting'>{tr('في انتظار أول حضور')}</span>;
    }
    if (cycle.quota === null)
    {
        return (
            <span className='cycle-term'>
                {tr('ترم')} <small>{date(cycle.endsAt)}</small>
            </span>
        );
    }
    const used = cycle.cycleClosed && cycle.outstandingAmount === 0 ? 0 : cycle.consumedCredits;
    return (
        <div className='cycle-progress'>
            <strong>{tr('{0} من {1}', { 0: number(used), 1: number(cycle.quota) })}</strong>
            <div className='cycle-track'>
                <span style={{ width: `${Math.min(100, used / cycle.quota * 100)}%` }} />
            </div>
            <small>
                {cycle.cycleClosed && cycle.outstandingAmount > 0 ? tr('حان موعد الدفع') : tr('حصة')}
            </small>
        </div>
    );
}
