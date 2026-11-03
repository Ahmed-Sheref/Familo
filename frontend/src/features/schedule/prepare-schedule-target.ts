import { t as tr } from '../../i18n/translations';
import { api, send } from '../../services/api';
import type { RecordData } from '../../types/app-types';
import { refId } from '../../utils/format';
import { billingRulePayload } from '../lesson-register/RecordFields';

/** Complete a missing register without creating students again or charging for booking. */
export async function prepareScheduleTarget(
    target: RecordData,
    subjects: string[],
    rules: RecordData,
    students: string[],
    requestKey: string,
)
{
    if (!target.notebook && (!Number.isFinite(Number(rules.price)) || Number(rules.price) <= 0))
    {
        throw new Error(tr('حدد مبلغ الدورة بالريال لتجهيز سجل الحصص'));
    }
    if (target.rawStudent)
    {
        return (await send<RecordData>('/notebooks', 'POST',
        {
            kind: 'individual',
            name: target.name,
            subject: subjects.join('، '),
            subjects,
            students: [{ student: target.rawStudent }],
            rules: billingRulePayload(rules),
            requestKey,
        })).data;
    }
    if (target.kind === 'group' && !target.members.length)
    {
        if (!students.length)
        {
            throw new Error(tr('اختر طالبًا واحدًا على الأقل للمجموعة'));
        }
        const current = (await api<RecordData>(`/notebooks/group/${target._id}`)).data;
        const present = new Set(current.members.map((member: RecordData) => refId(member.student)));
        for (const student of students)
        {
            if (!present.has(student))
            {
                await send(`/notebooks/group/${target._id}/students`, 'POST', { student });
            }
        }
    }
    if (!target.notebook)
    {
        await send(`/notebooks/${target.kind}/${target._id}/rules`, 'PUT', billingRulePayload(rules));
    }
    return { kind: target.kind, _id: target._id };
}
