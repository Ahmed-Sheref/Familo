import { lazy, Suspense } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { Empty, Spinner } from './components/UI';
import { useAuth } from './context/AuthContext';
import { useLanguage } from './hooks/useLanguage';
import { t as tr } from './i18n/translations';
import { AppLayout } from './layouts/AppLayout';
import { Login } from './pages/Login';
const Dashboard = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })));
const Home = lazy(() => import('./pages/Home').then(m => ({ default: m.Home })));
const LessonRegister = lazy(() =>
    import('./pages/LessonRegister').then(m => ({ default: m.LessonRegister }))
);
const LearningRecord = lazy(() =>
    import('./pages/LearningRecordDetails').then(m => ({ default: m.LearningRecord }))
);
const Revenue = lazy(() => import('./pages/Revenue').then(m => ({ default: m.Revenue })));
const Schedule = lazy(() => import('./pages/Schedule').then(m => ({ default: m.Schedule })));
const Students = lazy(() => import('./pages/Students').then((m) => ({ default: m.Students })));
const StudentDetails = lazy(() => import('./pages/Students').then((m) => ({ default: m.StudentDetails })));
const Groups = lazy(() => import('./pages/Groups').then((m) => ({ default: m.Groups })));
const GroupDetails = lazy(() => import('./pages/Groups').then((m) => ({ default: m.GroupDetails })));
const Subscriptions = lazy(() => import('./pages/Subscriptions').then((m) => ({ default: m.Subscriptions })));
const Sessions = lazy(() => import('./pages/Sessions').then((m) => ({ default: m.Sessions })));
const SessionDetails = lazy(() => import('./pages/Sessions').then((m) => ({ default: m.SessionDetails })));
const Payments = lazy(() => import('./pages/Payments').then((m) => ({ default: m.Payments })));
const Reports = lazy(() => import('./pages/Reports').then((m) => ({ default: m.Reports })));
const Settings = lazy(() => import('./pages/Settings').then((m) => ({ default: m.Settings })));
const Notifications = lazy(() => import('./pages/Settings').then((m) => ({ default: m.Notifications })));
const Credits = lazy(() => import('./pages/Settings').then((m) => ({ default: m.Credits })));
export default function App()
{
    useLanguage();
    const { user, loading } = useAuth();
    if (loading)
    {
        return (
            <div className='startup'>
                <Spinner />
            </div>
        );
    }
    return (
        <Suspense fallback={<Spinner />}>
            <Routes>
                <Route path='/login' element={<Login />} />
                <Route path='/register' element={<Login />} />
                <Route element={user ? <AppLayout /> : <Navigate to='/login' replace />}>
                    <Route index element={<Home />} />
                    <Route path='notebooks' element={<LessonRegister />} />
                    <Route path='notebooks/:kind/:id' element={<LearningRecord />} />
                    <Route path='collection' element={<Revenue />} />
                    <Route path='schedule' element={<Schedule />} />
                    <Route path='overview' element={<Dashboard />} />
                    <Route path='students' element={<Students />} />
                    <Route path='students/:id' element={<StudentDetails />} />
                    <Route path='groups' element={<Groups />} />
                    <Route path='groups/:id' element={<GroupDetails />} />
                    <Route path='subscriptions' element={<Subscriptions />} />
                    <Route path='sessions' element={<Sessions />} />
                    <Route path='sessions/:id' element={<SessionDetails />} />
                    <Route path='makeup-lessons' element={<Sessions makeup />} />
                    <Route path='payments' element={<Payments />} />
                    <Route path='reports' element={<Reports />} />
                    <Route path='credit-transactions' element={<Credits />} />
                    <Route path='notifications' element={<Notifications />} />
                    <Route path='settings' element={<Settings />} />
                    <Route
                        path='*'
                        element={
                            <Empty
                                text={tr('الصفحة غير موجودة')}
                                action={
                                    <Link className='btn primary' to='/'>
                                        {tr('العودة للرئيسية')}
                                    </Link>
                                }
                            />
                        }
                    />
                </Route>
            </Routes>
        </Suspense>
    );
}
