import { ExistingStudents } from '../../components/ExistingStudents';
import { t as tr } from '../../i18n/translations';
import type { RecordData } from '../../types/app-types';
import { BillingRuleFields } from '../lesson-register/RecordFields';

export function ScheduleTargetSetup(
    { target, rules, onRules, students, onStudents }: {
        target?: RecordData;
        rules: RecordData;
        onRules: (value: RecordData) => void;
        students: string[];
        onStudents: (value: string[]) => void;
    },
)
{
    if (!target || (target.notebook && (target.kind !== 'group' || target.members.length)))
    {
        return null;
    }
    return (
        <section className='schedule-target-setup' aria-label={tr('تجهيز سجل الحصص')}>
            <h3>{tr('تجهيز سجل الحصص')}</h3>
            <p>{tr('حدد النظام مرة واحدة، وبعدها اختار المواعيد مباشرة.')}</p>
            {target.kind === 'group' && !target.members.length && (
                <ExistingStudents selected={students} onChange={onStudents} initiallyOpen />
            )}
            {!target.notebook && <BillingRuleFields value={rules} onChange={onRules} />}
        </section>
    );
}
