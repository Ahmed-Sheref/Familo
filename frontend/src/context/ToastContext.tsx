import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { createContext, type ReactNode, useCallback, useContext, useState } from 'react';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';
const ToastContext = createContext<(message: string, error?: boolean) => void>(() =>
{});
const DismissContext = createContext<() => void>(() =>
{});
export function ToastProvider({ children }: { children: ReactNode; })
{
    useLanguage();
    const [toasts, setToasts] = useState<{ id: number; message: string; error: boolean; }[]>([]);
    const dismiss = useCallback(() => setToasts([]), []);
    const toast = useCallback((message: string, error = false) =>
    {
        const id = Date.now() + Math.random();
        setToasts([{ id, message, error }]);
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), error ? 6000 : 3000);
    }, []);
    return (
        <ToastContext.Provider value={toast}>
            <DismissContext.Provider value={dismiss}>
                {children}
                <div className='toasts' aria-live='polite'>
                    {toasts.map((t) => (
                        <div className={`toast ${t.error ? 'toast-error' : ''}`} key={t.id}>
                            {t.error ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />}
                            <span>{tr(t.message)}</span>
                            <button
                                aria-label={tr('إغلاق التنبيه')}
                                onClick={() => setToasts((a) => a.filter((x) => x.id !== t.id))}
                            >
                                <X size={16} />
                            </button>
                        </div>
                    ))}
                </div>
            </DismissContext.Provider>
        </ToastContext.Provider>
    );
}
export const useToast = () => useContext(ToastContext);
export const useDismissToasts = () => useContext(DismissContext);
