import { createElement, type CSSProperties } from 'react';
import { BicepsFlexed, Dumbbell, Footprints, Shield, Timer, type LucideIcon } from 'lucide-react';
import type { WorkoutType } from '@/api/workouts';
import { iconOf, type HasIcon } from '@/lib/habitIcons';

type Props = {
    icon: LucideIcon;
    size?: 'small' | 'medium' | 'large';
    /** Not done yet: the icon in outline, waiting to be filled in. */
    empty?: boolean;
    /** 0 to 1: how far round its ring is drawn. Without it there is no ring. */
    ring?: number;
};

/** An icon on a disc of its color. Sits inside a `.cat` element, which says which color. */
export default function Medallion({ icon, size = 'medium', empty = false, ring }: Props) {
    return (
        <span
            className={[
                'medallion',
                `is-${size}`,
                empty ? 'is-empty' : '',
                ring === undefined ? '' : 'has-ring',
            ]
                .filter(Boolean)
                .join(' ')}
            style={
                ring === undefined
                    ? undefined
                    : ({ '--ring': Math.min(1, Math.max(0, ring)) } as CSSProperties)
            }
            aria-hidden="true"
        >
            <span className="medallion-disc">{createElement(icon, { strokeWidth: 2.25 })}</span>
        </span>
    );
}

/** A habit's icon on its disc. */
export function HabitMedallion({ habit, ...rest }: { habit: HasIcon } & Omit<Props, 'icon'>) {
    return <Medallion icon={iconOf(habit)} {...rest} />;
}

const WORKOUT_ICONS: Record<WorkoutType, LucideIcon> = {
    push: Dumbbell,
    pull: BicepsFlexed,
    legs: Footprints,
    core: Shield,
    other: Timer,
};

/** Each kind of workout has a color of its own, as each habit does. */
const WORKOUT_COLORS: Record<WorkoutType, string> = {
    push: '#e2711d',
    pull: '#3b7dd8',
    legs: '#4c9a2a',
    core: '#8257d6',
    other: '#64748b',
};

export function WorkoutMedallion({ type, size }: { type: WorkoutType; size?: Props['size'] }) {
    return (
        <span
            className="cat d-inline-flex"
            style={{ '--cat': WORKOUT_COLORS[type] } as CSSProperties}
        >
            <Medallion icon={WORKOUT_ICONS[type]} size={size} />
        </span>
    );
}
