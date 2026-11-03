import { AlertCircle, ChevronLeft, ChevronRight, Inbox, LoaderCircle, Search, X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef } from 'react';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';
import { labels, number } from '../utils/format';
export function Spinner()
{
    useLanguage();
    return (
        <div className='loading' role='status'>
            <LoaderCircle className='spin' />
            <span>{tr('جارٍ تحميل البيانات…')}</span>
        </div>
    );
}
export function ErrorState({ error, retry }: { error: unknown; retry?: () => void; })
{
    useLanguage();
    return (
        <div className='empty error'>
            <AlertCircle />
            <h3>{tr('تعذر تحميل البيانات')}</h3>
            <p>{error instanceof Error ? error.message : tr('تحقق من الاتصال بالخادم')}</p>
            {retry && (
                <button className='btn secondary' onClick={retry}>
                    {tr('إعادة المحاولة')}
                </button>
            )}
        </div>
    );
}
export function Empty({
    text = tr('لا توجد سجلات بعد'),
    detail = tr('ستظهر البيانات هنا بمجرد إضافتها.'),
    action,
}: {
    text?: string;
    detail?: string;
    action?: ReactNode;
})
{
    useLanguage();
    return (
        <div className='empty'>
            <div className='empty-icon'>
                <Inbox size={30} />
            </div>
            <h3>{text}</h3>
            <p>{detail}</p>
            {action}
        </div>
    );
}
export function Badge({ value, children }: { value?: string; children?: ReactNode; })
{
    useLanguage();
    return <span className={`badge badge-${value}`}>{children ?? labels[value ?? ''] ?? value}</span>;
}
export function PageHeader({
    title,
    subtitle,
    actions,
}: {
    title: string;
    subtitle: string;
    actions?: ReactNode;
})
{
    useLanguage();
    return (
        <div className='page-header'>
            <div>
                <div className='eyebrow'>{tr('مساحة المعلم')}</div>
                <h1>{title}</h1>
                <p>{subtitle}</p>
            </div>
            <div className='page-actions'>{actions}</div>
        </div>
    );
}
export function SearchInput({
    value,
    onChange,
    placeholder = tr('ابحث بالاسم أو رقم الهاتف…'),
    ariaLabel = placeholder,
}: {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    ariaLabel?: string;
})
{
    useLanguage();
    return (
        <div className='search-field'>
            <Search size={18} aria-hidden='true' />
            <input
                type='search'
                aria-label={ariaLabel}
                placeholder={placeholder}
                value={value}
                onChange={(e) => onChange(e.target.value)}
            />
        </div>
    );
}
export function Modal({
    title,
    children,
    onClose,
    wide = false,
    fullScreenOnMobile = false,
}: {
    title: string;
    children: ReactNode;
    onClose: () => void;
    wide?: boolean;
    fullScreenOnMobile?: boolean;
})
{
    useLanguage();
    const heading = useId();
    const dialog = useRef<HTMLDivElement>(null);
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    useEffect(() =>
    {
        const previous = document.activeElement as HTMLElement | null;
        const before = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        dialog.current?.querySelector<HTMLElement>('input,select,button,textarea')?.focus();
        const key = (e: KeyboardEvent) =>
        {
            const dialogs = document.querySelectorAll('[role=dialog]');
            if (dialogs[dialogs.length - 1] !== dialog.current)
            {
                return;
            }
            if (e.key === 'Escape')
            {
                closeRef.current();
            }
            if (e.key === 'Tab')
            {
                const items = Array.from(
                    dialog.current?.querySelectorAll<HTMLElement>(
                        'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]',
                    ) ?? [],
                );
                const first = items[0];
                const last = items[items.length - 1];
                if (e.shiftKey && document.activeElement === first)
                {
                    e.preventDefault();
                    last?.focus();
                }
                else if (!e.shiftKey && document.activeElement === last)
                {
                    e.preventDefault();
                    first?.focus();
                }
            }
        };
        document.addEventListener('keydown', key);
        return () =>
        {
            document.body.style.overflow = before;
            document.removeEventListener('keydown', key);
            previous?.focus();
        };
    }, []);
    return (
        <div
            className={`modal-backdrop${fullScreenOnMobile ? ' fullscreen-mobile' : ''}`}
            onMouseDown={(e) =>
            {
                if (e.target === e.currentTarget)
                {
                    onClose();
                }
            }}
        >
            <div
                ref={dialog}
                role='dialog'
                aria-modal='true'
                aria-labelledby={heading}
                className={`modal ${wide ? 'wide' : ''}`}
            >
                <div className='modal-header'>
                    <h2 id={heading}>{title}</h2>
                    <button className='icon-button' aria-label={tr('إغلاق')} onClick={onClose}>
                        <X size={20} />
                    </button>
                </div>
                {children}
            </div>
        </div>
    );
}
export interface Column<T>
{
    label: string;
    render: (row: T) => ReactNode;
}
export function Table<T extends { _id: string; }>({
    rows,
    columns,
    loading,
    error,
    retry,
    empty,
}: {
    rows: T[];
    columns: Column<T>[];
    loading?: boolean;
    error?: unknown;
    retry?: () => void;
    empty?: string;
})
{
    useLanguage();
    if (loading)
    {
        return <Spinner />;
    }
    if (error)
    {
        return <ErrorState error={error} retry={retry} />;
    }
    if (!rows.length)
    {
        return <Empty text={empty} />;
    }
    return (
        <div className='table-scroll'>
            <table className='data-table' role='table'>
                <thead>
                    <tr>
                        {columns.map((c, i) => <th key={i}>{tr(c.label)}</th>)}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row) => (
                        <tr key={row._id}>
                            {columns.map((c, i) => (
                                <td key={i} data-label={tr(c.label)}>
                                    <div className='table-cell-value'>{c.render(row)}</div>
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
export function Pagination({
    page,
    meta,
    onChange,
}: {
    page: number;
    meta?: { total: number; pages: number; };
    onChange: (page: number) => void;
})
{
    useLanguage();
    return (
        <div className='pagination'>
            <span>{number(meta?.total ?? 0)} {tr('سجل')}</span>
            <div>
                <button
                    className='icon-button'
                    disabled={page <= 1}
                    aria-label={tr('الصفحة السابقة')}
                    onClick={() => onChange(page - 1)}
                >
                    <ChevronRight size={18} />
                </button>
                <span>
                    {number(page)} / {number(Math.max(meta?.pages ?? 1, 1))}
                </span>
                <button
                    className='icon-button'
                    disabled={page >= (meta?.pages ?? 1)}
                    aria-label={tr('الصفحة التالية')}
                    onClick={() => onChange(page + 1)}
                >
                    <ChevronLeft size={18} />
                </button>
            </div>
        </div>
    );
}
export function Tabs({
    tabs,
    active,
    onChange,
}: {
    tabs: { id: string; label: string; }[];
    active: string;
    onChange: (id: string) => void;
})
{
    useLanguage();
    return (
        <div className='tabs' role='tablist'>
            {tabs.map((t) => (
                <button
                    role='tab'
                    aria-selected={active === t.id}
                    className={active === t.id ? 'selected' : ''}
                    key={t.id}
                    onClick={() => onChange(t.id)}
                >
                    {tr(t.label)}
                </button>
            ))}
        </div>
    );
}
export function Avatar({ name, large }: { name: string; large?: boolean; })
{
    useLanguage();
    return (
        <span className={`avatar ${large ? 'large' : ''}`}>
            {name
                .trim()
                .split(' ')
                .slice(0, 2)
                .map((n) => n[0])
                .join('')}
        </span>
    );
}
