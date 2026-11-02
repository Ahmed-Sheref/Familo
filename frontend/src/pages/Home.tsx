import {
    ArrowLeft,
    BookOpen,
    CalendarDays,
    ClipboardList,
    Settings2,
    Users,
    UsersRound,
    Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { TodayDate } from '../components/TodayDate';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';

const destinations = [
    {
        to: '/schedule',
        title: 'جدول الحصص',
        detail: 'مواعيدك وتسجيل الحضور، حصة بحصة.',
        icon: CalendarDays,
        tone: 'schedule',
        action: 'افتح جدولك',
    },
    {
        to: '/students',
        title: 'الطلاب',
        detail: 'ضيف طالب أو افتح ملفه بسهولة.',
        icon: UsersRound,
        tone: 'students',
        action: 'شوف طلابك',
    },
    {
        to: '/groups',
        title: 'المجموعات',
        detail: 'مجموعاتك والطلاب المسجلين فيها.',
        icon: Users,
        tone: 'groups',
        action: 'افتح المجموعات',
    },
    {
        to: '/notebooks',
        title: 'سجل الحصص',
        detail: 'حضور كل طالب وتقدّمه في دورة الحصص.',
        icon: BookOpen,
        tone: 'notebooks',
        action: 'عرض سجل الحصص',
    },
    {
        to: '/subscriptions',
        title: 'الاشتراكات',
        detail: 'راجع دورات الطلاب وأنظمة اشتراكهم.',
        icon: ClipboardList,
        tone: 'subscriptions',
        action: 'راجع الاشتراكات',
    },
    {
        to: '/collection',
        title: 'الإيرادات',
        detail: 'حساب الطالب، دفعاته وملخص لولي الأمر.',
        icon: Wallet,
        tone: 'collection',
        action: 'افتح حسابات الطلاب',
    },
];

export function Home()
{
    useLanguage();
    const { user } = useAuth();
    return (
        <div className='workspace-home'>
            <header className='home-welcome'>
                <div>
                    <h1>{tr('أهلًا {0}، نورت مساحتك', { 0: user?.name.split(' ')[0] ?? '' })}</h1>
                    <p>{tr('اختر القسم الذي تحتاجه.')}</p>
                </div>
                <TodayDate />
            </header>
            <div className='home-section-label'>
                <h2>{tr('تحب تبدأ بإيه؟')}</h2>
            </div>
            <section className='home-destinations' aria-label={tr('أقسام مساحتك')}>
                {destinations.map(({ to, title, detail, icon: Icon, tone, action }) => (
                    <Link
                        to={to}
                        key={to}
                        className={`home-destination home-${tone}`}
                        aria-label={tr(action)}
                    >
                        <div className='home-card-top'>
                            <span className='home-card-icon'>
                                <Icon size={27} strokeWidth={1.65} />
                            </span>
                            {tone === 'schedule' && (
                                <span className='home-card-hint'>{tr('ابدأ من هنا')}</span>
                            )}
                        </div>
                        <h3>{tr(title)}</h3>
                        <p>{tr(detail)}</p>
                        <span className='home-card-action'>
                            {tr(action)}
                            <ArrowLeft size={17} className='forward-arrow' />
                        </span>
                    </Link>
                ))}
            </section>
            <div className='home-bottom-note'>
                <Link to='/settings'>
                    <Settings2 size={17} />
                    {tr('إعدادات مساحتك')}
                </Link>
            </div>
        </div>
    );
}
