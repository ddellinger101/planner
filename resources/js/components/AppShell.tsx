import { useRoutines } from '@/lib/useRoutines';
import {
    Brain,
    CalendarDays,
    CalendarRange,
    ChartColumn,
    ChevronUp,
    CircleAlert,
    Columns3,
    Dumbbell,
    Ellipsis,
    Gem,
    Gift,
    Palette,
    Plus,
    Settings,
    Sun,
    Sunrise,
    Target,
    X,
    type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import type { CalendarEvent } from '@/api/events';
import { useGoogle } from '@/api/google';
import type { Item } from '@/api/items';
import { usePendingReviews } from '@/api/review';
import { parsePeriod, todayPeriod, type Scope } from '@/lib/period';
import { relatedPeriod, SCOPE_NAMES, SCOPES } from '@/lib/periodLabels';
import { WEDDING } from '@/lib/categories';
import { useSections } from '@/lib/useSections';
import { useRemembered } from '@/lib/useRemembered';
import { useCurrentPeriod, useToday } from '@/lib/useCurrentPeriod';
import { EventEditorProvider, type EventDraft } from '@/context/EventEditorContext';
import { ItemEditorProvider } from '@/context/ItemEditorContext';
import { ParentPromptProvider, ReviewProvider } from '@/context/PlannerContexts';
import { useSession } from '@/context/SessionContext';
import Backdrop from './Backdrop';
import { PaletteSheet } from './PalettePicker';
import { periodPath } from './PeriodNav';
import EventSheet, { type EventTarget } from './EventSheet';
import ItemSheet, { type SheetTarget } from './ItemSheet';
import ParentPrompt from './review/ParentPrompt';
import RewardToast from './rewards/RewardToast';
import ReviewSheet from './review/ReviewSheet';

const PROMPTED_KEY = 'planner.review.prompted';
const WELCOMED_KEY = 'planner.welcomed';

/**
 * On a phone the page itself never scrolls: the content does, inside the
 * shell. iOS still slides the whole page up to keep a focused field above
 * the keyboard, and in a Home Screen app it can leave it there once the
 * keyboard closes, with the bottom bar stranded mid-screen. Put it back.
 */
function useKeyboardRecovery() {
    useEffect(() => {
        const phone = window.matchMedia?.('(max-width: 767.98px)');

        if (!phone) {
            return;
        }

        let timer = 0;
        const settle = () => {
            window.clearTimeout(timer);
            // After the keyboard's own animation, and only if no other field took focus.
            timer = window.setTimeout(() => {
                const typing = document.activeElement?.matches('input, textarea, select');

                if (phone.matches && !typing && (window.scrollY !== 0 || window.scrollX !== 0)) {
                    window.scrollTo(0, 0);
                }
            }, 250);
        };

        document.addEventListener('focusout', settle);
        window.visualViewport?.addEventListener('resize', settle);

        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('focusout', settle);
            window.visualViewport?.removeEventListener('resize', settle);
        };
    }, []);
}

function readFlag(key: string): boolean {
    try {
        return window.localStorage.getItem(key) !== null;
    } catch {
        return false;
    }
}

const readPrompted = () => {
    try {
        return window.localStorage.getItem(PROMPTED_KEY) ?? '';
    } catch {
        return '';
    }
};

const SCOPE_ICONS: Record<Scope, LucideIcon> = {
    day: Sun,
    week: Columns3,
    month: CalendarDays,
    quarter: CalendarRange,
    year: Target,
};

type Page = {
    path: string;
    label: string;
    icon: LucideIcon;
    /** The section it belongs to: turned off, the page leaves the menu. */
    section?: string;
};

// The places used every day, in order. Everything else is under "More".
const MAIN_SCOPES: Scope[] = ['day', 'week'];
const MAIN_PAGES: Page[] = [
    { path: '/workout', label: 'Workout', icon: Dumbbell },
    { path: '/routines', label: 'Routines', icon: Sunrise },
];
const MORE_SCOPES = SCOPES.filter((scope) => !MAIN_SCOPES.includes(scope));
const OTHER_PAGES: Page[] = [
    { path: '/brain-dump', label: 'Brain Dump', icon: Brain },
    { path: '/wedding', label: 'Wedding', icon: Gem, section: WEDDING },
    { path: '/reports', label: 'Reports', icon: ChartColumn },
    { path: '/rewards', label: 'Rewards', icon: Gift },
    { path: '/settings', label: 'Settings', icon: Settings },
];

const inMenu = (isShown: (section: string) => boolean) => (page: Page) =>
    page.section === undefined || isShown(page.section);

const MORE_PAGES: Page[] = [
    ...MORE_SCOPES.map((scope) => ({
        path: `/${scope}`,
        label: SCOPE_NAMES[scope],
        icon: SCOPE_ICONS[scope],
    })),
    ...OTHER_PAGES,
];

/** What the "More" page lists. */
export function useMorePages(): Page[] {
    const { isShown } = useSections();

    return MORE_PAGES.filter(inMenu(isShown));
}

type NavItemProps = {
    to: string;
    label: string;
    icon: LucideIcon;
    active: boolean;
};

// A plain Link, not NavLink: a period link points at a specific key, so the
// router can't tell that "/day/2027-01-04" is the current page for "Day".
function NavItem({ to, label, icon: Icon, active }: NavItemProps) {
    return (
        <Link
            to={to}
            className={`nav-item-link${active ? ' active' : ''}`}
            aria-current={active ? 'page' : undefined}
        >
            <span className="nav-item-icon">
                <Icon aria-hidden="true" size={20} />
            </span>
            {label}
        </Link>
    );
}

/** The frame around every signed-in page: navigation and the quick-add button. */
export default function AppShell() {
    const { user } = useSession();
    const { enabled: routines } = useRoutines();
    const { isShown } = useSections();
    const { pathname } = useLocation();
    const current = useCurrentPeriod();
    const today = useToday();
    const [sheet, setSheet] = useState<SheetTarget | null>(null);
    const closeSheet = useCallback(() => setSheet(null), []);
    const [eventSheet, setEventSheet] = useState<EventTarget | null>(null);
    const closeEventSheet = useCallback(() => setEventSheet(null), []);
    const eventEditor = useMemo(
        () => ({
            openEvent: (event: CalendarEvent) => setEventSheet({ kind: 'edit', event }),
            newEvent: (draft: EventDraft) => setEventSheet({ kind: 'create', draft }),
        }),
        [],
    );
    const editor = useMemo(
        () => ({ editItem: (item: Item) => setSheet({ kind: 'edit', item }) }),
        [],
    );

    // The rollover review opens by itself the first time a set of periods
    // needs it on this device; after that it waits behind each view's banner.
    const google = useGoogle();
    const pending = usePendingReviews();
    const pendingKey = (pending.data ?? []).map((entry) => entry.period_key).join(',');
    const [review, setReview] = useState<{ startAt?: string } | null>(null);
    const [prompted, setPrompted] = useState(readPrompted);
    const reviewOpen = review !== null || (pendingKey !== '' && prompted !== pendingKey);
    const reviewControls = useMemo(
        () => ({ openReview: (startAt?: string) => setReview({ startAt }) }),
        [],
    );
    const closeReview = useCallback(() => {
        setReview(null);
        setPrompted(pendingKey);

        try {
            window.localStorage.setItem(PROMPTED_KEY, pendingKey);
        } catch {
            // Private browsing: it may simply offer the review again next visit.
        }
    }, [pendingKey]);

    // Someone who has signed in but never connected Google is pointed to Settings, once per device.
    const [welcomed, setWelcomed] = useState(() => readFlag(WELCOMED_KEY));
    const showWelcome =
        !welcomed &&
        pathname !== '/settings' &&
        google.data !== undefined &&
        !google.data.needs_reconnect &&
        !google.data.tasks_connected &&
        !google.data.calendar_connected &&
        !google.data.contacts_connected;
    const dismissWelcome = () => {
        setWelcomed(true);

        try {
            window.localStorage.setItem(WELCOMED_KEY, '1');
        } catch {
            // Private browsing: it may simply greet them again next visit.
        }
    };

    const [finished, setFinished] = useState<Item | null>(null);
    const parentPrompt = useMemo(() => ({ offerParent: setFinished }), []);
    const closeParentPrompt = useCallback(() => setFinished(null), []);

    // Switching between Day, Week, Month… keeps you near what you were looking at.
    const section = pathname.split('/')[1] ?? '';
    const scopeLink = (scope: Scope) => ({
        to: current ? periodPath(relatedPeriod(current, scope, today)) : `/${scope}`,
        label: SCOPE_NAMES[scope],
        icon: SCOPE_ICONS[scope],
        // Planning a period is part of that period's view.
        active:
            section === scope ||
            (section === 'plan' && parsePeriod(pathname.split('/')[2])?.scope === scope),
    });
    const pageLink = ({ path, label, icon }: Page) => ({
        to: path,
        label,
        icon,
        active: `/${section}` === path,
    });

    const mainLinks = [
        ...MAIN_SCOPES.map(scopeLink),
        ...MAIN_PAGES.map((page) =>
            pageLink(page.path === '/routines' && !routines ? { ...page, label: 'Habits' } : page),
        ),
    ];
    const moreLinks = [
        ...MORE_SCOPES.map(scopeLink),
        ...OTHER_PAGES.filter(inMenu(isShown)).map(pageLink),
    ];
    // "More" is lit for anything without a place of its own.
    const onMorePage = !mainLinks.some((link) => link.active);
    // The rail has room to unfold it in place, and remembers whether you did.
    const [railMore, setRailMore] = useRemembered('rail-more', ['open', 'closed'], 'closed');
    const moreOpen = railMore === 'open';
    const [colors, setColors] = useState(false);
    const closeColors = useCallback(() => setColors(false), []);

    // A different section starts at its top. Paging between days or weeks keeps
    // your place, so the part of the page you were reading stays in view.
    const scroller = useRef<HTMLDivElement>(null);

    useEffect(() => {
        scroller.current?.scrollTo?.(0, 0);

        // From tablet width up it is the document that scrolls.
        if (window.scrollY !== 0) {
            window.scrollTo(0, 0);
        }
    }, [section]);

    useKeyboardRecovery();

    return (
        <ParentPromptProvider value={parentPrompt}>
            <ReviewProvider value={reviewControls}>
                <div
                    className="shell"
                    data-photo={
                        user.theme === 'mine' && user.background === 'photo' ? '' : undefined
                    }
                >
                    <Backdrop user={user} />
                    <nav className="rail" aria-label="Main">
                        <span className="rail-brand">
                            <img src="/icons/logo.svg" alt="" width={34} height={34} />
                        </span>
                        {mainLinks.map((link) => (
                            <NavItem key={link.label} {...link} />
                        ))}
                        <hr />
                        <button
                            type="button"
                            className={`nav-item-link${onMorePage && !moreOpen ? ' active' : ''}`}
                            aria-expanded={moreOpen}
                            onClick={() => setRailMore(moreOpen ? 'closed' : 'open')}
                        >
                            <span className="nav-item-icon">
                                {moreOpen ? (
                                    <ChevronUp aria-hidden="true" size={20} />
                                ) : (
                                    <Ellipsis aria-hidden="true" size={20} />
                                )}
                            </span>
                            {moreOpen ? 'Less' : 'More…'}
                        </button>
                        {moreOpen &&
                            moreLinks.map((link) => <NavItem key={link.label} {...link} />)}
                        <button
                            type="button"
                            className="nav-item-link"
                            aria-haspopup="dialog"
                            onClick={() => setColors(true)}
                        >
                            <span className="nav-item-icon">
                                <Palette aria-hidden="true" size={20} />
                            </span>
                            Colors
                        </button>
                    </nav>

                    {google.data?.needs_reconnect && pathname !== '/settings' && (
                        <div className="reconnect-banner" role="alert">
                            <CircleAlert aria-hidden="true" size={16} />
                            Google needs reconnecting before the planner can sync.
                            <Link to="/settings">Open Settings</Link>
                        </div>
                    )}

                    {showWelcome && (
                        <aside className="welcome-banner" aria-label="Welcome">
                            <span>
                                <strong>Welcome, {user.name.split(' ')[0]}.</strong> Connect your
                                Google account to bring in your tasks, calendar and birthdays.
                            </span>
                            <Link className="button-ink is-small" to="/settings">
                                Set it up
                            </Link>
                            <button
                                type="button"
                                className="icon-button is-small"
                                aria-label="Not now"
                                onClick={dismissWelcome}
                            >
                                <X aria-hidden="true" size={16} />
                            </button>
                        </aside>
                    )}

                    {/* On a phone this is what scrolls; the bar below it stays put. */}
                    <div className="shell-scroll" ref={scroller}>
                        <EventEditorProvider value={eventEditor}>
                            <ItemEditorProvider value={editor}>
                                <Outlet />
                            </ItemEditorProvider>
                        </EventEditorProvider>
                    </div>

                    {/* Out of the way during a workout, where it would cover the sets. */}
                    {!pathname.startsWith('/workout/') && (
                        <button
                            type="button"
                            className="fab"
                            aria-label="Quick add"
                            onClick={() =>
                                setSheet({
                                    kind: 'create',
                                    defaultPeriod: current ?? todayPeriod('day', user.timezone),
                                })
                            }
                        >
                            <Plus aria-hidden="true" size={26} />
                        </button>
                    )}

                    {reviewOpen && (
                        <ReviewSheet
                            reviews={pending.data ?? []}
                            startAt={review?.startAt}
                            // Keep it open even if the last open item is dealt with.
                            onShown={() => setReview((current) => current ?? {})}
                            onClose={closeReview}
                        />
                    )}

                    {finished && (
                        <ParentPrompt
                            key={finished.id}
                            child={finished}
                            onClose={closeParentPrompt}
                        />
                    )}

                    <RewardToast />

                    {colors && <PaletteSheet onClose={closeColors} />}

                    {sheet && (
                        <ItemSheet
                            // A fresh form for each thing opened.
                            key={sheet.kind === 'edit' ? sheet.item.id : 'create'}
                            target={sheet}
                            onClose={closeSheet}
                            onMakeEvent={(draft) => {
                                closeSheet();
                                setEventSheet({ kind: 'create', draft });
                            }}
                        />
                    )}

                    {eventSheet && (
                        <EventSheet
                            key={eventSheet.kind === 'edit' ? eventSheet.event.id : 'create'}
                            target={eventSheet}
                            onClose={closeEventSheet}
                        />
                    )}

                    <nav className="bottom-nav" aria-label="Main">
                        {mainLinks.map((link) => (
                            <NavItem key={link.label} {...link} />
                        ))}
                        <NavItem to="/more" label="More…" icon={Ellipsis} active={onMorePage} />
                    </nav>
                </div>
            </ReviewProvider>
        </ParentPromptProvider>
    );
}
