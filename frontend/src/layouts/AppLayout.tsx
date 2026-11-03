import { BookOpen, CalendarDays, ChevronDown, House, LogOut, Settings2, Wallet, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Brand } from '../components/Brand';
import { LanguageSwitch } from '../components/LanguageSwitch';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';

const tools = [
    ['/sessions', 'الجدول السابق'],
    ['/students', 'الطلاب'],
    ['/groups', 'المجموعات'],
    ['/payments', 'المدفوعات والفواتير'],
    ['/subscriptions', 'الاشتراكات'],
    ['/makeup-lessons', 'الحصص التعويضية'],
    ['/credit-transactions', 'سجل أرصدة الحصص'],
    ['/reports', 'التقارير والإحصائيات'],
    ['/settings', 'الإعدادات'],
];
export function AppLayout()
{
    useLanguage();
    const { user, logout } = useAuth();
    const toast = useToast();
    const location = useLocation();
    const [open, setOpen] = useState(false);
    const menu = useRef<HTMLDivElement>(null);
    useEffect(() => setOpen(false), [location.pathname]);
    useEffect(() =>
    {
        const close = (event: MouseEvent) =>
        {
            if (!menu.current?.contains(event.target as Node))
            {
                setOpen(false);
            }
        };
        document.addEventListener('click', close);
        return () => document.removeEventListener('click', close);
    }, []);
    return (
        <div className='notebook-app'>
            <header className='notebook-topbar'>
                <Link to='/' aria-label='FAMILO'>
                    <Brand />
                </Link>
                <nav aria-label={tr('القائمة الرئيسية')} className='notebook-navigation'>
                    <NavLink to='/' end>
                        <House size={20} />
                        <span className='nav-label'>{tr('الرئيسية')}</span>
                    </NavLink>
                    <NavLink to='/schedule'>
                        <CalendarDays size={20} />
                        <span className='nav-label'>{tr('جدول الحصص')}</span>
                    </NavLink>
                    <NavLink to='/notebooks'>
                        <BookOpen size={20} />
                        <span className='nav-label'>{tr('سجل الحصص')}</span>
                    </NavLink>
                    <NavLink to='/collection'>
                        <Wallet size={20} />
                        <span className='nav-label'>{tr('الإيرادات')}</span>
                    </NavLink>
                </nav>
                <div className='notebook-account'>
                    <LanguageSwitch />
                    <div
                        className='notebook-menu'
                        ref={menu}
                        onKeyDown={e => e.key === 'Escape' && setOpen(false)}
                    >
                        <button
                            className='account-toggle'
                            onClick={() => setOpen(!open)}
                            aria-expanded={open}
                            aria-controls='teacher-tools'
                        >
                            <Settings2 size={19} />
                            <span>{user?.name.split(' ')[0]}</span>
                            {open ? <X size={15} /> : <ChevronDown size={15} />}
                        </button>
                        {open && (
                            <div id='teacher-tools' className='teacher-tools'>
                                <p>{tr('أدوات إضافية')}</p>
                                {tools.map(([to, label]) => <Link to={to} key={to}>{tr(label)}</Link>)}
                                <button
                                    onClick={async () =>
                                    {
                                        try
                                        {
                                            await logout();
                                        }
                                        catch (error)
                                        {
                                            toast((error as Error).message, true);
                                        }
                                    }}
                                >
                                    <LogOut size={16} />
                                    {tr('تسجيل الخروج')}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </header>
            <main className={`notebook-main${location.pathname === '/' ? ' notebook-main-home' : ''}`}>
                <Outlet />
            </main>
        </div>
    );
}
