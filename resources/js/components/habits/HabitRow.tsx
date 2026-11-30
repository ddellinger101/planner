import type { CSSProperties } from 'react';
import type { Habit } from '@/api/day';

type Props = {
    /** A habit with its checks for one day. */
    habit: Habit;
    /** Its category's color, for a habit without one of its own. */
    color?: string;
    onCheck: (done: boolean) => void;
};

/** One habit and its circle. */
export default function HabitRow({ habit, color, onCheck }: Props) {
    const done = habit.checks.some((check) => check.done);

    return (
        <li
            className={`cat task-row${done ? ' is-done' : ''}`}
            style={{ '--cat': habit.color ?? color } as CSSProperties}
        >
            <button
                type="button"
                role="checkbox"
                aria-checked={done}
                aria-label={habit.title}
                className="check"
                onClick={() => onCheck(!done)}
            >
                <span className="check-box is-round">
                    <svg
                        aria-hidden="true"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                </span>
            </button>
            <div className="task-body">
                <span className="task-title">{habit.title}</span>
            </div>
        </li>
    );
}
