import { useState } from 'react';
import { ExistingStudents } from '../../components/ExistingStudents';
import { Modal } from '../../components/UI';
import { useAction } from '../../hooks/useData';
import { t as tr } from '../../i18n/translations';
import { send } from '../../services/api';
import { FormActions, RecordField } from './RecordFields';

export function AddStudentToRecordForm(
    { path, onClose, excluded = [] }: { path: string; onClose: () => void; excluded?: string[]; },
)
{
    const action = useAction();
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [existing, setExisting] = useState<string[]>([]);
    return (
        <Modal title={tr('إضافة طالب')} onClose={onClose}>
            <form
                className='book-form'
                onSubmit={async e =>
                {
                    e.preventDefault();
                    if (
                        await action.run(() =>
                            send(
                                `/notebooks${path}/students`,
                                'POST',
                                existing.length ? { student: existing[0] } : { fullName: name, phone },
                            )
                        )
                    )
                    {
                        onClose();
                    }
                }}
            >
                <ExistingStudents
                    selected={existing}
                    onChange={setExisting}
                    excluded={excluded}
                    single
                    initiallyOpen
                />
                {!existing.length && (
                    <>
                        <RecordField label='اسم الطالب'>
                            <input
                                required
                                maxLength={200}
                                value={name}
                                onChange={e => setName(e.target.value)}
                            />
                        </RecordField>
                        <RecordField label='رقم الهاتف (اختياري)'>
                            <input
                                type='tel'
                                maxLength={30}
                                value={phone}
                                onChange={e => setPhone(e.target.value)}
                            />
                        </RecordField>
                    </>
                )}
                <FormActions busy={action.busy} onClose={onClose} label='إضافة الطالب' />
            </form>
        </Modal>
    );
}
