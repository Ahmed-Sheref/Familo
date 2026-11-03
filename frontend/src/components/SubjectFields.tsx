import { Plus, X } from 'lucide-react';
import { useId } from 'react';
import { t as tr } from '../i18n/translations';

export function SubjectFields(
    { value, onChange, required = false }: {
        value: string[];
        onChange: (value: string[]) => void;
        required?: boolean;
    },
)
{
    const id = useId();
    return (
        <fieldset className='subject-fields'>
            <legend>{tr(required ? 'المواد' : 'المواد (اختياري)')}</legend>
            {value.map((subject, index) => (
                <div className='subject-field-row' key={`${id}-${index}`}>
                    <input
                        aria-label={index === 0 ? tr('المادة') : tr('المادة {0}', { 0: index + 1 })}
                        required={required}
                        maxLength={100}
                        placeholder={tr('اسم المادة')}
                        value={subject}
                        onChange={event =>
                            onChange(
                                value.map((item, position) => position === index ? event.target.value : item),
                            )}
                    />
                    {value.length > 1 && (
                        <button
                            type='button'
                            className='icon-button'
                            aria-label={tr('حذف المادة {0}', { 0: index + 1 })}
                            onClick={() => onChange(value.filter((_, position) => position !== index))}
                        >
                            <X size={16} />
                        </button>
                    )}
                </div>
            ))}
            {value.length < 10 && (
                <button
                    type='button'
                    className='text-link subject-add'
                    onClick={() => onChange([...value, ''])}
                >
                    <Plus size={16} />
                    {tr('إضافة مادة')}
                </button>
            )}
        </fieldset>
    );
}

export function subjectValues(values: string[])
{
    return [...new Set(values.map(value => value.trim()).filter(Boolean))];
}
