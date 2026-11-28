import type { ReactNode } from 'react';
import { RANGES, type RangeKey } from '@/lib/reports';

/** A row of choices, one of them made. */
export function Segmented<T extends string>({
    label,
    options,
    value,
    onChange,
}: {
    label: string;
    options: readonly { key: T; label: string; short?: string }[];
    value: T;
    onChange: (value: T) => void;
}) {
    return (
        <div className="segmented is-scrolling" role="group" aria-label={label}>
            {options.map((option) => (
                <button
                    key={option.key}
                    type="button"
                    aria-pressed={value === option.key}
                    aria-label={option.short ? option.label : undefined}
                    onClick={() => onChange(option.key)}
                >
                    {option.short ?? option.label}
                </button>
            ))}
        </div>
    );
}

const RANGE_OPTIONS = RANGES.map(({ key, label }) => ({ key, label, short: key }));

export const RangePicker = ({
    value,
    onChange,
}: {
    value: RangeKey;
    onChange: (value: RangeKey) => void;
}) => <Segmented label="Time range" options={RANGE_OPTIONS} value={value} onChange={onChange} />;

export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
    return (
        <div className="planner-card stat-tile">
            <span className="stat-label">{label}</span>
            <span className="stat-value">{value}</span>
            {note && <span className="stat-note">{note}</span>}
        </div>
    );
}

/** A labelled drop-down in a graph's row of filters. */
export function Filter({
    label,
    value,
    onChange,
    children,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    children: ReactNode;
}) {
    return (
        <label className="report-filter">
            <span>{label}</span>
            <select
                className="field-input"
                value={value}
                onChange={(event) => onChange(event.target.value)}
            >
                {children}
            </select>
        </label>
    );
}
