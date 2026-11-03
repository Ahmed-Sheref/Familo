import { type FormEvent, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SubjectFields, subjectValues } from '../../components/SubjectFields';
import { Modal } from '../../components/UI';
import { useAction } from '../../hooks/useData';
import { t as tr } from '../../i18n/translations';
import { send } from '../../services/api';
import type { RecordData } from '../../types/app-types';
import { FormActions, RecordField } from '../lesson-register/RecordFields';
import { groupStudents, GroupStudentsFields } from './GroupStudentsFields';

export function GroupForm({ group, onClose }: { group?: RecordData; onClose: () => void; })
{
    const navigate = useNavigate();
    const [name, setName] = useState(group?.name ?? '');
    const [subjects, setSubjects] = useState<string[]>(
        group?.subjects?.length ? group.subjects : [group?.subject ?? ''],
    );
    const [capacity, setCapacity] = useState(group?.capacity == null ? '' : String(group.capacity));
    const [schedule, setSchedule] = useState(group?.schedule ?? '');
    const [description, setDescription] = useState(group?.description ?? '');
    const [status, setStatus] = useState(group?.status ?? 'active');
    const [existing, setExisting] = useState<string[]>([]);
    const [students, setStudents] = useState('');
    const submitted = useRef<{ fingerprint: string; key: string; } | null>(null);
    const action = useAction();
    const save = async (event: FormEvent) =>
    {
        event.preventDefault();
        const payload =
        {
            name: name.trim(),
            subjects: subjectValues(subjects),
            capacity: capacity.trim() ? Number(capacity) : null,
            schedule,
            description,
            status,
            ...(!group ? { students: groupStudents(existing, students) } : {}),
        };
        const fingerprint = JSON.stringify(payload);
        if (!submitted.current || submitted.current.fingerprint !== fingerprint)
        {
            submitted.current = { fingerprint, key: crypto.randomUUID() };
        }
        let savedGroup: RecordData | undefined;
        const saved = await action.run(async () =>
        {
            const result = await send<RecordData>(
                group ? `/groups/${group._id}` : '/groups',
                group ? 'PUT' : 'POST',
                { ...payload, ...(!group ? { requestKey: submitted.current!.key } : {}) },
            );
            savedGroup = result.data;
        });
        if (saved)
        {
            onClose();
            if (!group && savedGroup)
            {
                navigate(`/groups/${savedGroup._id}`);
            }
        }
    };
    return (
        <Modal title={tr(group ? 'تعديل المجموعة' : 'إنشاء مجموعة جديدة')} onClose={onClose}>
            <form className='book-form' onSubmit={save}>
                <RecordField label='اسم المجموعة'>
                    <input
                        required
                        maxLength={200}
                        value={name}
                        onChange={event => setName(event.target.value)}
                    />
                </RecordField>
                <SubjectFields value={subjects} onChange={setSubjects} />
                {!group && (
                    <GroupStudentsFields
                        existing={existing}
                        onExisting={setExisting}
                        names={students}
                        onNames={setStudents}
                    />
                )}
                <RecordField label='الحد الأقصى للطلاب (اختياري)'>
                    <input
                        type='number'
                        min={1}
                        max={1000}
                        placeholder={tr('بدون حد أقصى')}
                        value={capacity}
                        onChange={event => setCapacity(event.target.value)}
                    />
                </RecordField>
                <details className='group-extra-fields'>
                    <summary>{tr('تفاصيل إضافية (اختياري)')}</summary>
                    <RecordField label='الجدول المعتاد'>
                        <input
                            value={schedule}
                            maxLength={500}
                            onChange={event => setSchedule(event.target.value)}
                        />
                    </RecordField>
                    <RecordField label='وصف المجموعة'>
                        <textarea
                            value={description}
                            maxLength={5000}
                            rows={3}
                            onChange={event => setDescription(event.target.value)}
                        />
                    </RecordField>
                    <RecordField label='الحالة'>
                        <select value={status} onChange={event => setStatus(event.target.value)}>
                            <option value='active'>{tr('نشطة')}</option>
                            <option value='inactive'>{tr('غير نشطة')}</option>
                        </select>
                    </RecordField>
                </details>
                <FormActions busy={action.busy} onClose={onClose} label='حفظ البيانات' />
            </form>
        </Modal>
    );
}
