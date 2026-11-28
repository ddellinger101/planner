import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { addDays, formatDay, mondayOf, type Point } from '@/lib/reports';
import { useWidth } from '@/lib/useWidth';

// The Reports page's graphs: one series each, in the chart color, drawn as SVG
// at the size of their container like the weight chart.

const HEIGHT = 260;
const MARGIN = { top: 18, right: 16, bottom: 30, left: 52 };
/** Above this many points, only the last one gets a marker. */
const MAX_MARKERS = 45;

export const compact = (value: number) =>
    Math.abs(value) >= 10_000
        ? `${(value / 1000).toFixed(Math.abs(value) >= 100_000 ? 0 : 1)}k`
        : value.toLocaleString('en-US', { maximumFractionDigits: 1 });

/** Round tick values covering low to high. */
export function ticksFor(low: number, high: number, whole: boolean): number[] {
    const span = high - low || 1;
    const rough = span / 4;
    const power = 10 ** Math.floor(Math.log10(rough));
    let step = [1, 2, 5, 10].map((unit) => unit * power).find((unit) => unit >= rough)!;

    if (whole) {
        step = Math.max(1, Math.ceil(step));
    }

    const first = Math.floor(low / step + 1e-9) * step;
    const ticks: number[] = [];

    for (let tick = first; ; tick += step) {
        ticks.push(Number(tick.toFixed(4)));

        if (tick >= high - 1e-9) {
            return ticks;
        }
    }
}

type TrendProps = {
    points: Point[];
    kind: 'bar' | 'line';
    /** What is being measured, for the text summary. */
    name: string;
    /** How a value reads in the tooltip. */
    format: (value: number) => string;
    /** A level to reach, drawn across the graph. */
    target?: { value: number; label: string };
    /** Values are percentages. */
    percent?: boolean;
    /** The top of the axis, unless a value goes past it, when it is known (100 for percentages). */
    max?: number;
    /** Lines can start the axis near the data; bars always start at zero. */
    zero?: boolean;
    /** Values that are counts: no fractions on the axis. */
    whole?: boolean;
};

/** Values over time, as bars or as a line. Hover, tap or arrow keys read one out. */
export function TrendChart({
    points,
    kind,
    name,
    format,
    target,
    max,
    percent = false,
    zero = true,
    whole = false,
}: TrendProps) {
    const [containerRef, width] = useWidth();
    const [active, setActive] = useState<number | null>(null);
    const values = points.flatMap((point) => (point.value === null ? [] : [point.value]));

    if (values.length === 0) {
        return (
            <div ref={containerRef} className="weight-chart is-empty">
                <p className="text-soft mb-0">Nothing to show in this range yet.</p>
            </div>
        );
    }

    const all = target ? [...values, target.value] : values;
    const fromZero = kind === 'bar' || zero;
    const low = fromZero ? Math.min(0, ...all) : Math.min(...all);
    const high = Math.max(...all, ...(fromZero ? [0] : []), ...(max === undefined ? [] : [max]));
    const ticks = ticksFor(low, high === low ? low + 1 : high, whole);
    const bottom = ticks[0];
    const top = ticks.at(-1)!;
    const plotWidth = width - MARGIN.left - MARGIN.right;
    const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
    const slot = plotWidth / points.length;
    const barWidth = Math.max(1, Math.min(24, slot - 2));
    const x = (index: number) => MARGIN.left + slot * (index + 0.5);
    const y = (value: number) => MARGIN.top + (1 - (value - bottom) / (top - bottom)) * plotHeight;

    const marks = points.flatMap((point, index) =>
        point.value === null
            ? []
            : [{ ...point, index, value: point.value, x: x(index), y: y(point.value) }],
    );
    const line = marks
        .map((mark, index) => `${index ? 'L' : 'M'}${mark.x.toFixed(1)} ${mark.y.toFixed(1)}`)
        .join(' ');
    const last = marks.at(-1)!;
    const selected = active === null ? undefined : marks[active];
    // As many labels as fit without touching.
    const every = Math.ceil(points.length / Math.max(1, Math.floor(plotWidth / 64)));

    const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
        const pointer = event.clientX - event.currentTarget.getBoundingClientRect().left;
        let nearest = 0;

        marks.forEach((mark, index) => {
            if (Math.abs(mark.x - pointer) < Math.abs(marks[nearest].x - pointer)) {
                nearest = index;
            }
        });
        setActive(nearest);
    };

    const onKeyDown = (event: KeyboardEvent) => {
        const end = marks.length - 1;
        const next = {
            ArrowLeft: active === null ? end : Math.max(0, active - 1),
            ArrowRight: active === null ? end : Math.min(end, active + 1),
            Home: 0,
            End: end,
        }[event.key];

        if (next !== undefined) {
            event.preventDefault();
            setActive(next);
        } else if (event.key === 'Escape') {
            setActive(null);
        }
    };

    return (
        <div ref={containerRef} className="weight-chart">
            <svg
                width={width}
                height={HEIGHT}
                role="img"
                aria-label={`${name}, ${marks[0].label} to ${last.label}. Latest: ${format(last.value)}. Use the arrow keys to step through.`}
                tabIndex={0}
                onPointerMove={onPointerMove}
                onPointerDown={onPointerMove}
                onPointerLeave={() => setActive(null)}
                onKeyDown={onKeyDown}
                onBlur={() => setActive(null)}
            >
                {ticks.map((tick) => (
                    <g key={tick}>
                        <line
                            className={tick === 0 ? 'chart-base' : 'chart-grid'}
                            x1={MARGIN.left}
                            x2={width - MARGIN.right}
                            y1={y(tick)}
                            y2={y(tick)}
                        />
                        <text
                            className="chart-tick"
                            x={MARGIN.left - 8}
                            y={y(tick)}
                            textAnchor="end"
                            dominantBaseline="central"
                        >
                            {compact(tick)}
                            {percent && '%'}
                        </text>
                    </g>
                ))}

                {points.map(
                    (point, index) =>
                        // Counted back from the newest, which always has its label.
                        (points.length - 1 - index) % every === 0 && (
                            <text
                                key={point.key}
                                className="chart-tick"
                                x={Math.min(x(index), width - 22)}
                                y={HEIGHT - 8}
                                textAnchor="middle"
                            >
                                {point.tick}
                            </text>
                        ),
                )}

                {kind === 'bar' &&
                    marks.map((mark, index) => {
                        const height = Math.abs(mark.y - y(0));
                        const radius = Math.min(4, barWidth / 2, height);
                        const left = mark.x - barWidth / 2;
                        // Rounded at the end away from the baseline, up or down.
                        const way = mark.value < 0 ? -1 : 1;

                        return (
                            <path
                                key={mark.key}
                                className={`chart-bar${selected && active !== index ? ' is-muted' : ''}`}
                                d={`M${left} ${y(0)} V${mark.y + way * radius} Q${left} ${mark.y} ${left + radius} ${mark.y} H${left + barWidth - radius} Q${left + barWidth} ${mark.y} ${left + barWidth} ${mark.y + way * radius} V${y(0)} Z`}
                            />
                        );
                    })}

                {kind === 'line' && marks.length > 1 && <path className="chart-line" d={line} />}

                {target && (
                    <>
                        <line
                            className="chart-goal"
                            x1={MARGIN.left}
                            x2={width - MARGIN.right}
                            y1={y(target.value)}
                            y2={y(target.value)}
                        />
                        <text
                            className="chart-goal-label"
                            x={MARGIN.left + 4}
                            y={y(target.value) - 6}
                        >
                            {target.label}
                        </text>
                    </>
                )}

                {kind === 'line' &&
                    (marks.length <= MAX_MARKERS ? marks : [last]).map((mark) => (
                        <circle
                            key={mark.key}
                            className="chart-dot"
                            cx={mark.x}
                            cy={mark.y}
                            r={4}
                        />
                    ))}

                {selected && kind === 'line' && (
                    <>
                        <line
                            className="chart-crosshair"
                            x1={selected.x}
                            x2={selected.x}
                            y1={MARGIN.top}
                            y2={HEIGHT - MARGIN.bottom}
                        />
                        <circle className="chart-dot" cx={selected.x} cy={selected.y} r={6} />
                    </>
                )}
            </svg>

            {selected && (
                <div
                    className="chart-tooltip"
                    role="status"
                    style={{
                        left: selected.x > width / 2 ? undefined : selected.x + 12,
                        right: selected.x > width / 2 ? width - selected.x + 12 : undefined,
                        top: Math.max(4, Math.min(selected.y - 44, HEIGHT - 80)),
                    }}
                >
                    <strong>{format(selected.value)}</strong>
                    <span>{selected.label}</span>
                </div>
            )}
        </div>
    );
}

export type BarRow = { label: string; value: number | null };

/** Parts side by side: one bar each, with its value written out. */
export function BarList({
    rows,
    format,
    max,
    name,
}: {
    rows: BarRow[];
    format: (value: number) => string;
    max?: number;
    name: string;
}) {
    // The scale stretches for a value that goes past its usual top.
    const top = Math.max(max ?? 1, ...rows.map((row) => row.value ?? 0));

    if (rows.every((row) => row.value === null)) {
        return (
            <div className="weight-chart is-empty">
                <p className="text-soft mb-0">Nothing to show in this range yet.</p>
            </div>
        );
    }

    return (
        <ul className="bar-list" aria-label={name}>
            {rows.map((row) => (
                <li key={row.label}>
                    <span className="bar-list-label">{row.label}</span>
                    <span className="bar-list-track" aria-hidden="true">
                        <span
                            style={{ width: `${((row.value ?? 0) / top) * 100}%` } as CSSProperties}
                        />
                    </span>
                    <span className="bar-list-value">
                        {row.value === null ? '—' : format(row.value)}
                    </span>
                </li>
            ))}
        </ul>
    );
}

export type HeatDay = {
    date: string;
    /** 0 to 1, or null when there was nothing to do. */
    level: number | null;
    label: string;
};

/** Every day as a square, weeks across and weekdays down; fuller is stronger. */
export function HeatCalendar({ days, name }: { days: HeatDay[]; name: string }) {
    const [active, setActive] = useState<HeatDay | null>(null);

    if (days.length === 0) {
        return null;
    }

    const byDate = new Map(days.map((day) => [day.date, day]));
    const end = days.at(-1)!.date;
    const weeks: string[] = [];

    for (let monday = mondayOf(days[0].date); monday <= end; monday = addDays(monday, 7)) {
        weeks.push(monday);
    }

    const step = (level: number | null) =>
        level === null
            ? 'none'
            : level >= 1
              ? 4
              : level >= 0.67
                ? 3
                : level >= 0.34
                  ? 2
                  : level > 0
                    ? 1
                    : 0;

    return (
        <div className="heat">
            <div
                className="heat-scroll"
                // The latest weeks are the ones wanted first.
                ref={(element) => {
                    if (element && element.dataset.weeks !== String(weeks.length)) {
                        element.dataset.weeks = String(weeks.length);
                        element.scrollLeft = element.scrollWidth;
                    }
                }}
            >
                <table className="heat-grid" aria-label={name}>
                    <thead>
                        <tr>
                            <td />
                            {weeks.map((monday, index) => {
                                const month = monday.slice(0, 7);

                                return (
                                    <th key={monday} scope="col">
                                        {/* A month is named over the first week that starts in it. */}
                                        {(index === 0
                                            ? weeks[2]?.slice(0, 7) === month || weeks.length < 3
                                            : weeks[index - 1].slice(0, 7) !== month) && (
                                            <span>{formatDay(monday, { month: 'short' })}</span>
                                        )}
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody>
                        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((letter, weekday) => (
                            <tr key={weekday}>
                                <th scope="row">{letter}</th>
                                {weeks.map((monday) => {
                                    const day = byDate.get(addDays(monday, weekday));

                                    return (
                                        <td key={monday}>
                                            {day && (
                                                <span
                                                    className="heat-cell"
                                                    data-level={step(day.level)}
                                                    role="img"
                                                    aria-label={`${formatDay(day.date, { month: 'short', day: 'numeric' })}: ${day.label}`}
                                                    onPointerEnter={() => setActive(day)}
                                                    onPointerDown={() => setActive(day)}
                                                />
                                            )}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className="heat-foot">
                <span aria-live="polite">
                    {active ? (
                        <>
                            <strong>
                                {formatDay(active.date, {
                                    weekday: 'short',
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric',
                                })}
                            </strong>{' '}
                            {active.label}
                        </>
                    ) : (
                        'Point at or tap a day to see it.'
                    )}
                </span>
                <span className="heat-legend" aria-hidden="true">
                    None
                    {[0, 1, 2, 3, 4].map((level) => (
                        <span key={level} className="heat-cell" data-level={level} />
                    ))}
                    Full
                </span>
            </div>
        </div>
    );
}

/** A graph's values in words. */
export function PointTable({
    points,
    format,
    name,
}: {
    points: Point[];
    format: (value: number) => string;
    name: string;
}) {
    return (
        <div className="routine-grid-scroll report-table">
            <table className="history-table">
                <thead>
                    <tr>
                        <th scope="col">When</th>
                        <th scope="col" className="is-number">
                            {name}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {[...points].reverse().map((point) => (
                        <tr key={point.key}>
                            <th scope="row">{point.label}</th>
                            <td className="is-number">
                                {point.value === null ? '—' : format(point.value)}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
