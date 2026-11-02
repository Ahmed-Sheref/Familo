import { useSyncExternalStore } from 'react';
import { getLanguage, setLanguage, subscribeLanguage, t } from '../i18n/translations';
export function useLanguage()
{
    const language = useSyncExternalStore(subscribeLanguage, getLanguage, () => 'ar' as const);
    return { language, setLanguage, t };
}
