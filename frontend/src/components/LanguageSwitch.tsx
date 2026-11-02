import { Languages } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
export function LanguageSwitch()
{
    const { language, setLanguage } = useLanguage();
    return (
        <div className='language-switch' role='group' aria-label='Language / اللغة'>
            <Languages size={16} aria-hidden='true' />
            <button
                type='button'
                lang='ar'
                aria-pressed={language === 'ar'}
                onClick={() => setLanguage('ar')}
            >
                العربية
            </button>
            <button
                type='button'
                lang='en'
                aria-pressed={language === 'en'}
                onClick={() => setLanguage('en')}
            >
                English
            </button>
        </div>
    );
}
