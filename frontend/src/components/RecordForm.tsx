import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronDown, LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';
import { DatePicker } from './DatePicker';
import { Modal } from './UI';

export interface Field
{
    name: string;
    label: string;
    type?:
        | 'text'
        | 'email'
        | 'tel'
        | 'number'
        | 'textarea'
        | 'select'
        | 'date'
        | 'datetime-local'
        | 'checkbox'
        | 'password';
    options?: { value: string; label: string; }[];
    required?: boolean;
    min?: number;
    max?: number;
    step?: string;
    hint?: string;
    nullable?: boolean;
    full?: boolean;
    advanced?: boolean;
    showWhen?: { name: string; value: string; };
}

function fieldSchema(field: Field): z.ZodTypeAny
{
    if (field.type === 'checkbox')
    {
        return z.boolean();
    }
    if (field.type === 'number')
    {
        let numeric: z.ZodTypeAny = z.number({ error: tr('أدخل رقماً صالحاً') }).min(
            field.min ?? 0,
            tr('الحد الأدنى {0}', { 0: field.min ?? 0 }),
        ).max(field.max ?? 1e9);
        if (field.nullable)
        {
            numeric = numeric.nullable();
        }
        else if (!field.required)
        {
            numeric = numeric.optional();
        }
        return z.preprocess(value =>
        {
            if (value === '' || value === null || value === undefined)
            {
                return field.nullable ? null : undefined;
            }
            return Number(value);
        }, numeric);
    }
    if (field.type === 'email')
    {
        return z.union([z.string().email(tr('أدخل بريداً صالحاً')), z.literal('')]);
    }
    const text = z.string().trim().max(field.type === 'textarea' ? 5000 : 500);
    return field.required ? text.min(1, tr('هذا الحقل مطلوب')) : text;
}

function readDraft(key: string): Record<string, unknown>
{
    try
    {
        const stored: unknown = JSON.parse(sessionStorage.getItem(key) ?? '{}');
        return stored && typeof stored === 'object' && !Array.isArray(stored)
            ? stored as Record<string, unknown>
            : {};
    }
    catch
    {
        return {};
    }
}

export function RecordForm({ title, fields, defaults = {}, onSave, onClose, onFieldChange }: {
    title: string;
    fields: Field[];
    defaults?: Record<string, any>;
    onSave: (values: Record<string, any>) => Promise<boolean | void>;
    onClose: () => void;
    onFieldChange?: (name: string, value: unknown, set: (name: string, value: any) => void) => void;
})
{
    useLanguage();
    const { user } = useAuth();
    const identity = defaults._id ?? defaults.student ?? defaults.group ?? 'new';
    const draftKey = `familo.draft:${user?.id ?? 'guest'}:${window.location.pathname}:${identity}:${
        fields.map(field => field.name).join(',')
    }`;
    const safeNames = fields.filter(field => field.type !== 'password').map(field => field.name);
    const [savedDraft] = useState(() => readDraft(draftKey));
    const [restored, setRestored] = useState(safeNames.some(name => savedDraft[name] !== undefined));
    const [additional, setAdditional] = useState(false);
    const freshDefaults = Object.fromEntries(
        fields.map(field => [field.name, defaults[field.name] ?? (field.type === 'checkbox' ? false : '')]),
    );
    const initialValues = Object.fromEntries(
        fields.map(field => [
            field.name,
            field.type !== 'password' && savedDraft[field.name] !== undefined
                ? savedDraft[field.name]
                : freshDefaults[field.name],
        ]),
    );
    const form = useForm<Record<string, unknown>>(
        {
            resolver: zodResolver(
                z.object(Object.fromEntries(fields.map(field => [field.name, fieldSchema(field)]))),
            ),
            defaultValues: initialValues,
        },
    );
    const values = form.watch();
    useEffect(() =>
    {
        if (fields.some(field => field.advanced && form.formState.errors[field.name]))
        {
            setAdditional(true);
        }
    }, [fields, form.formState.errors]);
    useEffect(() =>
    {
        const subscription = form.watch(values =>
        {
            const safeValues = Object.fromEntries(safeNames.map(name => [name, values[name]]));
            if (!safeNames.length)
            {
                return;
            }
            try
            {
                sessionStorage.setItem(draftKey, JSON.stringify(safeValues));
            }
            catch
            {
                /* The live form still works without browser storage. */
            }
        });
        return () => subscription.unsubscribe();
    }, [form, draftKey, safeNames.join(',')]);
    function clearDraft()
    {
        try
        {
            sessionStorage.removeItem(draftKey);
        }
        catch
        {
            /* Browser storage is optional. */
        }
        setRestored(false);
    }
    const submit = form.handleSubmit(async values =>
    {
        const success = await onSave(values);
        if (success !== false)
        {
            clearDraft();
            onClose();
        }
    });
    return (
        <Modal title={tr(title)} onClose={onClose}>
            <form onSubmit={submit} noValidate>
                {restored && (
                    <div className='draft-notice'>
                        <span>{tr('استكمل بياناتك من آخر مرة.')}</span>
                        <button
                            type='button'
                            onClick={() =>
                            {
                                form.reset(freshDefaults);
                                clearDraft();
                            }}
                        >
                            {tr('مسح المسودة')}
                        </button>
                    </div>
                )}
                <div className='form-grid'>
                    {fields.map(field => (
                        <label
                            hidden={(field.advanced && !additional)
                                || (field.showWhen && values[field.showWhen.name] !== field.showWhen.value)
                                || false}
                            className={`field ${field.full || field.type === 'textarea' ? 'full' : ''} ${
                                field.type === 'checkbox' ? 'checkbox-field' : ''
                            }`}
                            key={field.name}
                        >
                            <span>{tr(field.label)}{field.required && <b className='required'>*</b>}</span>
                            {field.type === 'select'
                                ? (
                                    <select
                                        aria-label={tr(field.label)}
                                        {...form.register(field.name,
                                        {
                                            onChange: event =>
                                                onFieldChange?.(
                                                    field.name,
                                                    event.target.value,
                                                    form.setValue,
                                                ),
                                        })}
                                    >
                                        <option value=''>{tr('اختر…')}</option>
                                        {field.options?.map(option => (
                                            <option value={option.value} key={option.value}>
                                                {/^[a-f\d]{24}$/i.test(option.value)
                                                    ? option.label
                                                    : tr(option.label)}
                                            </option>
                                        ))}
                                    </select>
                                )
                                : field.type === 'date' || field.type === 'datetime-local'
                                ? (
                                    <DatePicker
                                        aria-label={tr(field.label)}
                                        type={field.type}
                                        value={String(form.watch(field.name) ?? '')}
                                        onChange={value =>
                                            form.setValue(field.name, value,
                                            {
                                                shouldDirty: true,
                                                shouldValidate: true,
                                            })}
                                        required={field.required}
                                    />
                                )
                                : field.type === 'textarea'
                                ? (
                                    <textarea
                                        aria-label={tr(field.label)}
                                        rows={3}
                                        {...form.register(field.name)}
                                    />
                                )
                                : (
                                    <input
                                        aria-label={tr(field.label)}
                                        aria-invalid={!!form.formState.errors[field.name]}
                                        type={field.type ?? 'text'}
                                        min={field.min}
                                        max={field.max}
                                        step={field.step ?? (field.type === 'number' ? '1' : undefined)}
                                        {...form.register(field.name)}
                                        autoComplete={field.type === 'password' ? 'new-password' : undefined}
                                    />
                                )}
                            {field.hint && <small>{tr(field.hint)}</small>}
                            {form.formState.errors[field.name] && (
                                <small className='field-error'>
                                    {tr(String(form.formState.errors[field.name]?.message))}
                                </small>
                            )}
                        </label>
                    ))}
                </div>
                {fields.some(field => field.advanced) && (
                    <button
                        type='button'
                        className='additional-fields-toggle'
                        aria-expanded={additional}
                        onClick={() => setAdditional(value => !value)}
                    >
                        {tr('بيانات إضافية')}
                        <ChevronDown size={16} />
                    </button>
                )}
                <div className='modal-footer'>
                    <button type='submit' className='btn primary' disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting && <LoaderCircle size={17} className='spin' />}
                        {tr('حفظ البيانات')}
                    </button>
                    <button
                        className='btn secondary'
                        type='button'
                        onClick={() =>
                        {
                            clearDraft();
                            onClose();
                        }}
                    >
                        {tr('إلغاء')}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
