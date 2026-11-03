import { CircleHelp, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../hooks/useLanguage';
import { tourSteps } from './tour-steps';

type Highlight = { x: number; y: number; width: number; height: number; };
export function ProductTour()
{
    const { language } = useLanguage();
    const { user } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [index, setIndex] = useState<number | null>(null);
    const [highlight, setHighlight] = useState<Highlight | null>(null);
    const [readyStep, setReadyStep] = useState<number | null>(null);
    const startRoute = useRef('/');
    const launch = useRef<HTMLButtonElement>(null);
    const dialog = useRef<HTMLDivElement>(null);
    const background = useRef<HTMLElement | null>(null);
    const mask = useId().replaceAll(':', '');
    const heading = useId();
    const description = useId();
    const entry = index === null ? null : tourSteps[index];
    const text = (ar: string, en: string) => language === 'ar' ? ar : en;
    const close = () =>
    {
        setIndex(null);
        navigate(startRoute.current);
    };
    const ready = readyStep === index && !!highlight && location.pathname === entry?.route;
    const chapter = index !== null && index >= 8 ? 2 : index !== null && index >= 4 ? 1 : 0;
    const chapters = [
        text('تجهيز مساحتك', 'Set up your workspace'),
        text('متابعة الحصص', 'Manage lessons'),
        text('الحساب والمتابعة', 'Payments and follow-up'),
    ];
    useEffect(() =>
    {
        if (index === null)
        {
            return;
        }
        background.current = document.querySelector('.notebook-app');
        const element = background.current;
        const previouslyInert = element?.inert;
        if (element)
        {
            element.inert = true;
        }
        return () =>
        {
            if (element)
            {
                element.inert = previouslyInert ?? false;
            }
            launch.current?.focus({ preventScroll: true });
        };
    }, [index === null]);
    useEffect(() =>
    {
        if (!entry)
        {
            return;
        }
        setHighlight(null);
        setReadyStep(null);
        if (location.pathname !== entry.route)
        {
            navigate(entry.route);
            return;
        }
        let scrolled: Element | null = null;
        let frame = 0;
        const measure = () =>
        {
            const element = document.querySelector(entry.target)
                ?? ('fallback' in entry ? document.querySelector(entry.fallback) : null)
                ?? document.querySelector('.notebook-main h1');
            if (!element || !element.getClientRects().length)
            {
                return;
            }
            if (scrolled !== element)
            {
                scrolled = element;
                window.scrollTo(
                    {
                        top: Math.max(0, window.scrollY + element.getBoundingClientRect().top - 24),
                        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                            ? 'instant'
                            : 'smooth',
                    },
                );
            }
            const box = element.getBoundingClientRect();
            const x = Math.max(6, box.left - 6);
            const y = Math.max(6, box.top - 6);
            const right = Math.min(innerWidth - 6, box.right + 6);
            const bottom = Math.min(innerHeight - 6, box.bottom + 6);
            if (right <= x || bottom <= y)
            {
                setHighlight(null);
                setReadyStep(null);
                return;
            }
            setHighlight(
                { x, y, width: right - x, height: bottom - y },
            );
            setReadyStep(index);
        };
        const schedule = () =>
        {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(measure);
        };
        const observer = new MutationObserver(schedule);
        observer.observe(document.querySelector('.notebook-main') ?? document.body,
        {
            childList: true,
            subtree: true,
        });
        window.addEventListener('resize', schedule);
        window.addEventListener('scroll', schedule, true);
        schedule();
        dialog.current?.focus({ preventScroll: true });
        return () =>
        {
            observer.disconnect();
            cancelAnimationFrame(frame);
            window.removeEventListener('resize', schedule);
            window.removeEventListener('scroll', schedule, true);
        };
    }, [index, location.pathname, navigate]);
    return (
        <>
            <button
                ref={launch}
                type='button'
                className='tour-launch'
                onClick={() =>
                {
                    startRoute.current = location.pathname + location.search;
                    setIndex(0);
                }}
                aria-label={text('شرح البرنامج', 'Start tutorial')}
                title={text('شرح البرنامج', 'Start tutorial')}
            >
                <CircleHelp size={20} aria-hidden='true' />
                <span>{text('شرح البرنامج', 'Start tutorial')}</span>
            </button>
            {entry && index !== null && createPortal(
                <div className='product-tour' data-step={index + 1}>
                    <svg className='tour-shade' aria-hidden='true' width='100%' height='100%'>
                        <defs>
                            <mask id={mask}>
                                <rect width='100%' height='100%' fill='white' />
                                {highlight && <rect {...highlight} rx='10' fill='black' />}
                            </mask>
                        </defs>
                        <rect
                            width='100%'
                            height='100%'
                            fill='#102b22'
                            fillOpacity='.76'
                            mask={`url(#${mask})`}
                        />
                        {highlight && (
                            <rect {...highlight} rx='10' fill='none' stroke='#f4cd7b' strokeWidth='3' />
                        )}
                    </svg>
                    <div
                        className='tour-card'
                        ref={dialog}
                        role='dialog'
                        aria-modal='true'
                        aria-labelledby={heading}
                        aria-describedby={description}
                        aria-busy={!ready}
                        tabIndex={-1}
                        onKeyDown={event =>
                        {
                            if (event.key === 'Escape')
                            {
                                close();
                            }
                            if (event.key === 'Tab')
                            {
                                const buttons = Array.from(
                                    dialog.current?.querySelectorAll<HTMLButtonElement>(
                                        'button:not(:disabled)',
                                    ) ?? [],
                                );
                                const first = buttons[0], last = buttons.at(-1);
                                if (
                                    event.shiftKey
                                    && (document.activeElement === first
                                        || document.activeElement === dialog.current)
                                )
                                {
                                    event.preventDefault();
                                    last?.focus();
                                }
                                else if (!event.shiftKey && document.activeElement === last)
                                {
                                    event.preventDefault();
                                    first?.focus();
                                }
                            }
                        }}
                    >
                        <div className='tour-card-top'>
                            <span>
                                {text('جولة البرنامج', 'Workspace tour')} ·{' '}
                                {new Intl.NumberFormat(language).format(index + 1)} /{' '}
                                {new Intl.NumberFormat(language).format(tourSteps.length)}
                            </span>
                            <button
                                type='button'
                                aria-label={text('إغلاق الشرح', 'Close tutorial')}
                                onClick={close}
                            >
                                <X size={20} />
                            </button>
                        </div>
                        <div className='tour-chapters' aria-label={text('مراحل الشرح', 'Tour chapters')}>
                            {chapters.map((label, position) => (
                                <span
                                    key={position}
                                    className={position === chapter ? 'current' : ''}
                                    aria-current={position === chapter ? 'step' : undefined}
                                >
                                    {new Intl.NumberFormat(language).format(position + 1)}. {label}
                                </span>
                            ))}
                        </div>
                        <div className='tour-content' key={index}>
                            <h2 id={heading}>{entry.title[language === 'ar' ? 0 : 1]}</h2>
                            <p id={description}>{entry.body[language === 'ar' ? 0 : 1]}</p>
                            {'example' in entry && (
                                <div className='tour-example'>{entry.example[language === 'ar' ? 0 : 1]}</div>
                            )}
                        </div>
                        <div className='tour-step-state' role='status'>
                            {!ready
                                ? text('لحظة، بنوصل للجزء المطلوب…', 'Getting the next step ready…')
                                : text('خد وقتك، وبعدها اضغط التالي.', 'Take your time, then choose Next.')}
                        </div>
                        <div
                            className='tour-progress'
                            role='progressbar'
                            aria-label={text('تقدم الجولة', 'Tour progress')}
                            aria-valuemin={1}
                            aria-valuemax={tourSteps.length}
                            aria-valuenow={index + 1}
                        >
                            <span style={{ width: `${(index + 1) / tourSteps.length * 100}%` }} />
                        </div>
                        <div className='tour-actions'>
                            <button type='button' onClick={close}>{text('تخطي', 'Skip')}</button>
                            <button
                                type='button'
                                disabled={index === 0}
                                onClick={() => setIndex(index - 1)}
                            >
                                {text('السابق', 'Previous')}
                            </button>
                            <button
                                type='button'
                                className='tour-next'
                                disabled={!ready}
                                onClick={() =>
                                {
                                    if (index < tourSteps.length - 1)
                                    {
                                        setIndex(index + 1);
                                    }
                                    else
                                    {
                                        try
                                        {
                                            localStorage.setItem(
                                                `familo.tutorial.v1.${user?.id}`,
                                                'completed',
                                            );
                                        }
                                        catch
                                        {
                                            /* Replay remains available without storage. */
                                        }
                                        close();
                                    }
                                }}
                            >
                                {index === tourSteps.length - 1
                                    ? text('فهمت، ابدأ الاستخدام', 'Finish tutorial')
                                    : text('التالي، فهمت', 'Next, got it')}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body,
            )}
        </>
    );
}
