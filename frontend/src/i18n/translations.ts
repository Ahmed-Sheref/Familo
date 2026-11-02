import { english } from './en';

export type Language = 'ar' | 'en';
const storageKey = 'familo.language';
const listeners = new Set<() => void>();
function readLanguage(): Language
{
    try
    {
        return localStorage.getItem(storageKey) === 'en' ? 'en' : 'ar';
    }
    catch
    {
        return 'ar';
    }
}
let language = readLanguage();
const arabicByEnglish = new Map(Object.entries(english).map(([arabic, translated]) => [translated, arabic]));
const messagePatterns = Object.entries(english).filter(([key]) => /\{\w+\}/.test(key)).map(
    ([key, translated]) =>
    {
        const names: string[] = [];
        const pattern = key.split(/(\{\w+\})/).map(part =>
        {
            if (/^\{\w+\}$/.test(part))
            {
                names.push(part.slice(1, -1));
                return '(.+?)';
            }
            return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        }).join('');
        return { expression: new RegExp(`^${pattern}$`), names, translated };
    },
);
export const getLanguage = () => language;
export const getLocale = () => language === 'ar' ? 'ar-EG' : 'en-GB';
export function subscribeLanguage(listener: () => void)
{
    listeners.add(listener);
    return () =>
    {
        listeners.delete(listener);
    };
}
export function setLanguage(value: Language)
{
    language = value;
    document.documentElement.lang = value;
    document.documentElement.dir = value === 'ar' ? 'rtl' : 'ltr';
    document.title = value === 'ar' ? 'FAMILO | إدارة الدروس الخاصة' : 'FAMILO | Tutor management';
    try
    {
        localStorage.setItem(storageKey, value);
    }
    catch
    {
        /* Language still works in memory. */
    }
    listeners.forEach(listener => listener());
}
export function t(message: string, values: Record<string, unknown> = {}): string
{
    let translated = language === 'en'
        ? (english[message] ?? message)
        : (arabicByEnglish.get(message) ?? message);
    if (language === 'en' && translated === message && /[\u0600-\u06ff]/.test(message))
    {
        const pattern = messagePatterns.find(item => item.expression.test(message));
        if (pattern)
        {
            const matches = pattern.expression.exec(message)!;
            translated = pattern.translated;
            values =
            {
                ...Object.fromEntries(pattern.names.map((name, index) => [name, matches[index + 1]])),
                ...values,
            };
        }
    }
    return translated.replace(/\{(\w+)\}/g, (match, name: string) => String(values[name] ?? match));
}
setLanguage(language);
