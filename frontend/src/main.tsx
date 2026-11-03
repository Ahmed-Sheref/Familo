import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { Component, type ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AttendanceFeedbackProvider } from './context/AttendanceFeedbackContext';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { t as tr } from './i18n/translations';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import './styles.css';
import './lesson-register.css';
import './schedule.css';
import './revenue.css';
import './planner.css';
import './home.css';
import './feedback.css';
import './reports.css';
import './mobile.css';
import './weekly-workspace.css';
import './features/tutorial/tutorial.css';
const client = new QueryClient(
    {
        defaultOptions:
        {
            queries:
            {
                retry: 1,
                staleTime: 15000,
                refetchOnWindowFocus: false,
                // A local API remains reachable when the computer has no Internet connection.
                networkMode: ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
                    ? 'always'
                    : 'online',
            },
        },
    },
);
class ErrorBoundary extends Component<{ children: ReactNode; }, { error: boolean; }>
{
    state = { error: false };
    static getDerivedStateFromError()
    {
        return { error: true };
    }
    render()
    {
        return this.state.error
            ? (
                <div className='empty startup'>
                    <h1>{tr('تعذر عرض الصفحة')}</h1>
                    <p>{tr('أعد تحميل الصفحة للمتابعة.')}</p>
                    <button className='btn primary' onClick={() => window.location.reload()}>
                        {tr('إعادة التحميل')}
                    </button>
                </div>
            )
            : (
                this.props.children
            );
    }
}
ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <ErrorBoundary>
            <QueryClientProvider client={client}>
                <BrowserRouter>
                    <ToastProvider>
                        <AuthProvider>
                            <AttendanceFeedbackProvider>
                                <App />
                            </AttendanceFeedbackProvider>
                        </AuthProvider>
                    </ToastProvider>
                </BrowserRouter>
            </QueryClientProvider>
        </ErrorBoundary>
    </React.StrictMode>,
);
