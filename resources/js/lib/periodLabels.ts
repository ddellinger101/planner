import { nextPeriod, periodContains, periodFromDate, type Period, type Scope } from './period';

const LOCALE = 'en-US';

// Period dates are plain calendar dates, so they are always formatted in UTC.
const format = (ymd: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', ...options }).format(
        new Date(`${ymd}T00:00:00Z`),
    );

const year = (ymd: string) => ymd.slice(0, 4);
const month = (ymd: string) => ymd.slice(0, 7);

/** "Jan 4 – 10, 2027", "Jan 26 – Feb 1, 2026" or "Dec 28, 2026 – Jan 3, 2027". */
function dateRange(start: string, end: string): string {
    const monthDay: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };

    if (year(start) !== year(end)) {
        return `${format(start, monthDay)}, ${year(start)} – ${format(end, monthDay)}, ${year(end)}`;
    }

    const last =
        month(start) === month(end) ? format(end, { day: 'numeric' }) : format(end, monthDay);

    return `${format(start, monthDay)} – ${last}, ${year(end)}`;
}

/**
 * A heading and a smaller line of detail for a period. The short form is for
 * a phone's header, where the person filter shares the row: "Q4" and
 * "Oct – Dec 2026" for "Quarter 4" and "October – December 2026".
 */
export function periodLabel(period: Period, short = false): { title: string; subtitle: string } {
    const monthName = short ? 'short' : 'long';

    switch (period.scope) {
        case 'year':
            return { title: period.key, subtitle: '' };
        case 'quarter':
            return {
                title: `${short ? 'Q' : 'Quarter '}${period.key.slice(-1)}`,
                subtitle: `${format(period.start, { month: monthName })} – ${format(period.end, { month: monthName })} ${year(period.start)}`,
            };
        case 'month':
            return { title: format(period.start, { month: 'long' }), subtitle: year(period.start) };
        case 'week':
            return {
                title: `Week ${Number(period.key.slice(-2))}`,
                subtitle: dateRange(period.start, period.end),
            };
        case 'day':
            return {
                title: format(period.start, { weekday: 'long' }),
                subtitle: format(period.start, {
                    month: monthName,
                    day: 'numeric',
                    year: 'numeric',
                }),
            };
    }
}

/** A one-line name, for menus and buttons: "Week 1 (Jan 4 – 10, 2027)". */
export function periodName(period: Period): string {
    const { title, subtitle } = periodLabel(period);

    if (period.scope === 'day') {
        return `${title}, ${format(period.start, { month: 'short', day: 'numeric' })}`;
    }

    if (period.scope === 'month') {
        return `${title} ${subtitle}`;
    }

    return subtitle ? `${title} (${subtitle})` : title;
}

/** The shortest name that still identifies a period: "Week 40", "Quarter 3", "March 2027". */
export function periodShortName(period: Period): string {
    return period.scope === 'week' || period.scope === 'quarter'
        ? periodLabel(period).title
        : periodName(period);
}

/** "15:30" → "3:30 PM". */
export function formatTime(time: string): string {
    const [hours, minutes] = time.split(':').map(Number);
    const hour = hours % 12 || 12;

    return `${hour}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
}

/**
 * The period to show when switching scope from another period. If today is
 * in view, stay on today; otherwise stay near what was being looked at.
 */
export function relatedPeriod(current: Period, scope: Scope, today: string): Period {
    return periodFromDate(scope, periodContains(current, today) ? today : current.start);
}

export const SCOPES: Scope[] = ['day', 'week', 'month', 'quarter', 'year'];

export const SCOPE_NAMES: Record<Scope, string> = {
    day: 'Day',
    week: 'Week',
    month: 'Month',
    quarter: 'Quarter',
    year: 'Year',
};

/**
 * What a period view's Plan button opens. Planning is done ahead, usually on a
 * Sunday, so the period under way hands over to the one after it. A period
 * further ahead plans itself, and one already over has nothing left to plan.
 */
export function periodToPlan(
    period: Period,
    today: string,
): { period: Period; label: string } | null {
    if (period.end < today) {
        return null;
    }

    // A day is planned as it starts, so its button plans that day.
    if (period.scope === 'day') {
        return { period, label: 'Plan My Day' };
    }

    const upcoming = nextPeriod(periodFromDate(period.scope, today));

    return period.start <= upcoming.start
        ? { period: upcoming, label: `Plan next ${SCOPE_NAMES[period.scope].toLowerCase()}` }
        : { period, label: `Plan ${periodShortName(period)}` };
}

// How many periods the planner offers, counting the one under way.
const PLAN_CHOICES: Record<Scope, number> = { day: 7, week: 8, month: 12, quarter: 4, year: 3 };

/**
 * The periods that can be planned instead of this one: the one under way and
 * those ahead, plus this one if a link has brought us somewhere outside them.
 */
export function periodsToPlan(period: Period, today: string): Period[] {
    const choices = [periodFromDate(period.scope, today)];

    while (choices.length < PLAN_CHOICES[period.scope]) {
        choices.push(nextPeriod(choices[choices.length - 1]));
    }

    return choices.some((choice) => choice.key === period.key)
        ? choices
        : [...choices, period].sort((a, b) => a.start.localeCompare(b.start));
}

/**
 * A planner choice's name, saying which is which: "Next month: December 2026".
 * Kept short enough for the menu to show it whole on a phone.
 */
export function planChoiceName(period: Period, today: string): string {
    const current = periodFromDate(period.scope, today);
    const { title, subtitle } = periodLabel(period, true);
    const name = period.scope === 'quarter' ? `${title} (${subtitle})` : periodName(period);
    const relative =
        period.key === current.key ? 'This' : period.key === nextPeriod(current).key ? 'Next' : '';

    if (!relative) {
        return name;
    }

    if (period.scope === 'day') {
        return `${relative === 'This' ? 'Today' : 'Tomorrow'}: ${name}`;
    }

    // "This week" already says what "Week 44" would.
    return `${relative} ${SCOPE_NAMES[period.scope].toLowerCase()}: ${period.scope === 'week' ? subtitle : name}`;
}
