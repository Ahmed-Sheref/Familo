import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Check, Eye, EyeOff, LoaderCircle, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation } from 'react-router-dom';
import { z } from 'zod';
import { Brand } from '../components/Brand';
import { LanguageSwitch } from '../components/LanguageSwitch';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';

function readAuthDraft()
{
    try
    {
        return JSON.parse(sessionStorage.getItem('familo.auth.fields') ?? '{}');
    }
    catch
    {
        return {};
    }
}

export function Login()
{
    useLanguage();
    const { user, login, register } = useAuth();
    const location = useLocation();
    const [creating, setCreating] = useState(location.pathname === '/register');
    const [error, setError] = useState('');
    const [visible, setVisible] = useState(false);
    const [draft] = useState(readAuthDraft);
    const schema = z.object(
        {
            name: z.string().max(100),
            email: z.string().trim().email(tr('أدخل بريداً إلكترونياً صالحاً')),
            password: z.string().min(1, tr('أدخل كلمة المرور')),
            confirmPassword: z.string(),
        },
    ).superRefine((values, context) =>
    {
        if (!creating)
        {
            return;
        }
        if (values.name.trim().length < 2)
        {
            context.addIssue({ code: 'custom', path: ['name'], message: tr('اكتب اسمك بالكامل') });
        }
        if (values.password.length < 8)
        {
            context.addIssue(
                { code: 'custom', path: ['password'], message: tr('كلمة المرور تحتاج 8 أحرف على الأقل') },
            );
        }
        if (new TextEncoder().encode(values.password).length > 72)
        {
            context.addIssue(
                { code: 'custom', path: ['password'], message: tr('كلمة المرور تتجاوز 72 بايت') },
            );
        }
        if (values.password !== values.confirmPassword)
        {
            context.addIssue(
                { code: 'custom', path: ['confirmPassword'], message: tr('كلمتا المرور غير متطابقتين') },
            );
        }
    });
    const form = useForm<z.infer<typeof schema>>(
        {
            resolver: zodResolver(schema),
            defaultValues:
            {
                name: draft.name ?? '',
                email: draft.email ?? '',
                password: '',
                confirmPassword: '',
            },
            shouldUnregister: false,
        },
    );
    useEffect(() =>
    {
        const subscription = form.watch(values =>
        {
            try
            {
                sessionStorage.setItem(
                    'familo.auth.fields',
                    JSON.stringify({ name: values.name, email: values.email }),
                );
            }
            catch
            {
                /* Email and name can still be entered when browser storage is unavailable. */
            }
        });
        return () => subscription.unsubscribe();
    }, [form]);
    if (user)
    {
        return <Navigate to='/' replace />;
    }

    return (
        <div className='auth-page'>
            <header className='auth-topbar'>
                <Brand />
                <LanguageSwitch />
            </header>
            <main className='auth-main'>
                <section className='auth-intro'>
                    <span className='auth-kicker'>{tr('مساحة أبسط ليومك الدراسي')}</span>
                    <h1>
                        {tr('ركّز على طلابك.')}
                        <br />
                        <span>{tr('وسيّب التنظيم علينا.')}</span>
                    </h1>
                    <p>{tr('حصصك وطلابك ومدفوعاتك، في مكان واضح وسهل.')}</p>
                    <ul className='auth-benefits'>
                        <li>
                            <Check size={18} />
                            {tr('اعرف حصص اليوم في نظرة واحدة')}
                        </li>
                        <li>
                            <Check size={18} />
                            {tr('سجّل الحضور والمدفوعات بسهولة')}
                        </li>
                        <li>
                            <Check size={18} />
                            {tr('ارجع لأي تفاصيل وقت ما تحتاجها')}
                        </li>
                    </ul>
                    <div className='familo-preview' aria-hidden='true'>
                        <Brand compact />
                        <div className='preview-line long' />
                        <div className='preview-line' />
                        <div className='preview-cards'>
                            <span />
                            <span />
                            <span />
                        </div>
                        <div className='preview-lesson'>
                            <span className='preview-dot' />
                            <span>{tr('كل حصة، في مكانها.')}</span>
                            <Check size={18} />
                        </div>
                    </div>
                </section>
                <section className='auth-card'>
                    <div className='auth-tabs' role='tablist' aria-label={tr('الوصول إلى حسابك')}>
                        <button
                            type='button'
                            role='tab'
                            aria-selected={!creating}
                            onClick={() =>
                            {
                                setCreating(false);
                                setError('');
                                form.clearErrors();
                            }}
                        >
                            {tr('تسجيل الدخول')}
                        </button>
                        <button
                            type='button'
                            role='tab'
                            aria-selected={creating}
                            onClick={() =>
                            {
                                setCreating(true);
                                setError('');
                                form.clearErrors();
                            }}
                        >
                            {tr('إنشاء حساب')}
                        </button>
                    </div>
                    <h2>{creating ? tr('ابدأ مع FAMILO') : tr('أهلاً بعودتك')}</h2>
                    <p>
                        {creating
                            ? tr('أنشئ حسابك الخاص وابدأ تنظيم دروسك.')
                            : tr('ادخل حسابك وكمّل يومك من آخر خطوة.')}
                    </p>
                    <form
                        noValidate
                        onSubmit={form.handleSubmit(async values =>
                        {
                            setError('');
                            try
                            {
                                if (creating)
                                {
                                    await register(
                                        {
                                            name: values.name.trim(),
                                            email: values.email,
                                            password: values.password,
                                        },
                                    );
                                }
                                else
                                {
                                    await login({ email: values.email, password: values.password });
                                }
                                try
                                {
                                    sessionStorage.removeItem('familo.auth.fields');
                                }
                                catch
                                {
                                    /* Optional browser storage. */
                                }
                            }
                            catch (reason)
                            {
                                setError((reason as Error).message);
                            }
                        })}
                    >
                        {creating && (
                            <label className='field' htmlFor='teacher-name'>
                                <span>{tr('اسمك بالكامل')}</span>
                                <input
                                    id='teacher-name'
                                    aria-label={tr('اسمك بالكامل')}
                                    autoComplete='name'
                                    {...form.register('name')}
                                />
                                <small className='field-error'>
                                    {tr(String(form.formState.errors.name?.message ?? ''))}
                                </small>
                            </label>
                        )}
                        <label className='field' htmlFor='teacher-email'>
                            <span>{tr('البريد الإلكتروني')}</span>
                            <input
                                id='teacher-email'
                                aria-label={tr('البريد الإلكتروني')}
                                type='email'
                                dir='ltr'
                                autoComplete='username'
                                placeholder='teacher@example.com'
                                {...form.register('email')}
                            />
                            <small className='field-error'>
                                {tr(String(form.formState.errors.email?.message ?? ''))}
                            </small>
                        </label>
                        <div className='field'>
                            <label htmlFor='teacher-password'>{tr('كلمة المرور')}</label>
                            <div className='password-input'>
                                <input
                                    id='teacher-password'
                                    aria-label={tr('كلمة المرور')}
                                    type={visible ? 'text' : 'password'}
                                    dir='ltr'
                                    autoComplete={creating ? 'new-password' : 'current-password'}
                                    {...form.register('password')}
                                />
                                <button
                                    type='button'
                                    aria-label={visible ? tr('إخفاء كلمة المرور') : tr('إظهار كلمة المرور')}
                                    onClick={() => setVisible(value => !value)}
                                >
                                    {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                            {creating && <small>{tr('استخدم 8 أحرف على الأقل.')}</small>}
                            <small className='field-error'>
                                {tr(String(form.formState.errors.password?.message ?? ''))}
                            </small>
                        </div>
                        {creating && (
                            <label className='field' htmlFor='teacher-password-confirm'>
                                <span>{tr('تأكيد كلمة المرور')}</span>
                                <input
                                    id='teacher-password-confirm'
                                    aria-label={tr('تأكيد كلمة المرور')}
                                    type={visible ? 'text' : 'password'}
                                    dir='ltr'
                                    autoComplete='new-password'
                                    {...form.register('confirmPassword')}
                                />
                                <small className='field-error'>
                                    {tr(String(form.formState.errors.confirmPassword?.message ?? ''))}
                                </small>
                            </label>
                        )}
                        {error && <div className='inline-error' role='alert'>{tr(error)}</div>}
                        <button className='btn primary auth-submit' disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? <LoaderCircle className='spin' size={20} /> : (
                                <>
                                    {creating ? tr('إنشاء الحساب') : tr('الدخول إلى مساحتي')}
                                    <ArrowLeft size={19} />
                                </>
                            )}
                        </button>
                    </form>
                    <div className='auth-privacy'>
                        <ShieldCheck size={17} />
                        {tr('حساب خاص بك، وبيانات طلابك في مساحتك.')}
                    </div>
                </section>
            </main>
            <footer className='auth-footer'>{tr('FAMILO · تعليم أقرب، وتنظيم أبسط.')}</footer>
        </div>
    );
}
