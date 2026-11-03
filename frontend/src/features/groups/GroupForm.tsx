import { type FormEvent, useState } from 'react';
import { SubjectFields, subjectValues } from '../../components/SubjectFields';
import { Modal } from '../../components/UI';
import { useAction } from '../../hooks/useData';
import { t as tr } from '../../i18n/translations';
import { send } from '../../services/api';
import type { RecordData } from '../../types/app-types';
import { FormActions, RecordField } from '../lesson-register/RecordFields';

export function GroupForm({ group, onClose }: { group?: RecordData; onClose: () => void; })
{
    const [name, setName] = useState(group?.name ?? '');
    const [subjects, setSubjects] = useState<string[]>(
        group?.subjects?.length ? group.subjects : [group?.subject ?? ''],
    );
    const [capacity, setCapacity] = useState(group?.capacity == null ? '' : String(group.capacity));
    const [schedule, setSchedule] = useState(group?.schedule ?? '');
    const [description, setDescription] = useState(group?.description ?? '');
    const [status, setStatus] = useState(group?.status ?? 'active');
    const action = useAction();
    const save = async (event: FormEvent) =>
    {
        event.preventDefault();
        if (
            await action.run(() =>
                send(group ? `/groups/${group._id}` : '/groups', group ? 'PUT' : 'POST',
                {
                    name: name.trim(),
                    subjects: subjectValues(subjects),
                    capacity: capacity.trim() ? Number(capacity) : null,
                    schedule,
                    description,
                    status,
                })
            )
        )
        {
            onClose();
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
