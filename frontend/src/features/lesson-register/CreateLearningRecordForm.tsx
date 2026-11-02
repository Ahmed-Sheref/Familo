import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExistingStudents } from '../../components/ExistingStudents';
import { SubjectFields, subjectValues } from '../../components/SubjectFields';
import { Modal } from '../../components/UI';
import { useAction } from '../../hooks/useData';
import { t as tr } from '../../i18n/translations';
import { send } from '../../services/api';
import type { RecordData } from '../../types/app-types';
import {
    BillingRuleFields,
    billingRulePayload,
    DEFAULT_BILLING_RULES,
    FormActions,
    RecordField,
} from './RecordFields';

export function CreateLearningRecordForm(
    { onClose, initialKind }: { onClose: () => void; initialKind: string; },
)
{
    const action = useAction();
    const navigate = useNavigate();
    const [kind, setKind] = useState(initialKind);
    const [name, setName] = useState('');
    const [subjects, setSubjects] = useState<string[]>(['']);
    const subject = subjectValues(subjects).join('، ');
    const [students, setStudents] = useState('');
    const [existing, setExisting] = useState<string[]>([]);
    const [rules, setRules] = useState<RecordData>(DEFAULT_BILLING_RULES);
    const [requestKey] = useState(() => crypto.randomUUID());
    const submit = async (event: FormEvent) =>
    {
        event.preventDefault();
        await action.run(async () =>
        {
            const result = await send('/notebooks', 'POST',
            {
                kind,
                name: name || (existing.length ? 'دفتر طالب' : name),
                subject,
                subjects: subjectValues(subjects),
                rules: billingRulePayload(rules),
                students: kind === 'individual'
                    ? existing.length ? [{ student: existing[0] }] : [{ fullName: name }]
                    : [
                        ...existing.map(student => ({ student })),
                        ...students.split('\n').map(s => s.trim()).filter(Boolean).map(fullName => (
                            { fullName }
                        )),
                    ],
                requestKey,
            });
            navigate(`/notebooks/${result.data.kind}/${result.data._id}`);
        });
    };
    return (
        <Modal title={tr('إضافة مجموعة أو طالب')} onClose={onClose}>
            <form className='book-form' onSubmit={submit}>
                <div className='book-segment' role='group' aria-label={tr('نوع الدروس')}>
                    <button
                        type='button'
                        aria-pressed={kind === 'group'}
                        onClick={() =>
                        {
                            setKind('group');
                            setExisting([]);
                        }}
                    >
                        {tr('مجموعة')}
                    </button>
                    <button
                        type='button'
                        aria-pressed={kind === 'individual'}
                        onClick={() =>
                        {
                            setKind('individual');
                            setExisting([]);
                        }}
                    >
                        {tr('طالب فردي')}
                    </button>
                </div>
                <ExistingStudents selected={existing} onChange={setExisting} single={kind === 'individual'} />
                {(kind === 'group' || !existing.length) && (
                    <RecordField label={kind === 'group' ? 'اسم المجموعة' : 'اسم الطالب'}>
                        <input
                            autoFocus
                            value={name}
                            required
                            maxLength={200}
                            onChange={e =>
                                setName(e.target.value)}
                        />
                    </RecordField>
                )}
                <SubjectFields value={subjects} onChange={setSubjects} />
                {kind === 'group' && (
                    <RecordField label='أسماء الطلاب، كل اسم في سطر'>
                        <textarea
                            rows={3}
                            required={!existing.length}
                            value={students}
                            onChange={e => setStudents(e.target.value)}
                        />
                        <small>{tr('تقدر تضيف طلاب تانيين في أي وقت.')}</small>
                    </RecordField>
                )}
                <BillingRuleFields value={rules} onChange={setRules} />
                <FormActions busy={action.busy} onClose={onClose} label='عرض الحصص' />
            </form>
        </Modal>
    );
}
