import { useState, type CSSProperties } from 'react';
import { habitColor } from '@/lib/habitIcons';
import type { Habit } from '@/api/day';
import Burst from '@/components/Burst';
import { HabitMedallion } from '@/components/Medallion';

type Props = {
    /** A habit with its checks for one day. */
    habit: Habit;
    onCheck: (done: boolean) => void;
};

/** One habit. Its circle is its icon: pressing it fills the icon in. */
export default function HabitRow({ habit, onCheck }: Props) {
    const done = habit.checks.some((check) => check.done);
    const [pressed, setPressed] = useState(0);

    const toggle = () => {
        if (!done) {
            setPressed(pressed + 1);
            // A tiny tap of feedback on phones that support it.
            navigator.vibrate?.(10);
        }

        onCheck(!done);
    };

    return (
        <li
            className={`cat task-row habit-row${done ? ' is-done' : ''}`}
            style={{ '--cat': habitColor(habit) } as CSSProperties}
        >
            <button
                type="button"
                role="checkbox"
                aria-checked={done}
                aria-label={habit.title}
                className={`check habit-check${done && pressed ? ' just-checked' : ''}`}
                onClick={toggle}
            >
                <HabitMedallion habit={habit} empty={!done} />
                <svg className="habit-tick" aria-hidden="true" viewBox="0 0 24 24">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
                {done && pressed > 0 && <Burst key={pressed} />}
            </button>
            <div className="task-body">
                <span className="task-title">{habit.title}</span>
            </div>
        </li>
    );
}
