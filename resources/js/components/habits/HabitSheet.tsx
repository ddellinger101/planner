import { Check, Trash2, X } from 'lucide-react';
import {
    createElement,
    useEffect,
    useRef,
    useState,
    type CSSProperties,
    type FormEvent,
} from 'react';
import type { Habit } from '@/api/day';
import { HABIT_COLORS, useDeleteHabit, useSaveHabit } from '@/api/habits';
import { HABIT_ICONS, suggestedIcon, habitColor } from '@/lib/habitIcons';

export type HabitTarget =
    | {
          kind: 'create';
          routine: Habit['routine'];
          /** What to start with, when the habit comes from a goal. */
          title?: string;
          target?: number;
      }
    | { kind: 'edit'; habit: Habit };

const ROUTINES: { value: Habit['routine']; label: string }[] = [
    { value: 'morning', label: 'Morning' },
    { value: 'evening', label: 'Evening' },
    { value: 'anytime', label: 'Anytime' },
];

/** Add a habit, or change or delete one. */
export default function HabitSheet({
    target,
    onSaved,
    onClose,
}: {
    target: HabitTarget;
    onSaved?: () => void;
    onClose: () => void;
}) {
    const save = useSaveHabit();
    const remove = useDeleteHabit();
    const titleInput = useRef<HTMLInputElement>(null);
    const habit = target.kind === 'edit' ? target.habit : null;
    const start = target.kind === 'create' ? target : null;

    const [title, setTitle] = useState(habit?.title ?? start?.title ?? '');
    const [routine, setRoutine] = useState(
        habit?.routine ?? (target.kind === 'create' ? target.routine : 'anytime'),
    );
    // No color of its own means the habit wears one that goes with its icon.
    const [color, setColor] = useState(habit?.color ?? null);
    // No icon of its own means one is picked to suit its name.
    const [icon, setIcon] = useState(habit?.icon ?? null);
    const [target_, setTarget] = useState(habit?.target_per_week ?? start?.target ?? 7);
    const [confirming, setConfirming] = useState(false);

    // Without a color of its own, it wears one that goes with its icon.
    const autoColor = habitColor({ title, routine, icon });
    const busy = save.isPending || remove.isPending;

    useEffect(() => {
        titleInput.current?.focus();

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };

        document.addEventListener('keydown', onKeyDown);

        return () => document.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    const submit = (event: FormEvent) => {
        event.preventDefault();

        if (title.trim() && !busy) {
            save.mutate(
                {
                    id: habit?.id,
                    title: title.trim(),
                    routine,
                    color,
                    icon,
                    target_per_week: target_,
                },
                {
                    onSuccess: () => {
                        onSaved?.();
                        onClose();
                    },
                },
            );
        }
    };

    return (
        <div
            className="sheet-backdrop"
            onMouseDown={(event) => event.target === event.currentTarget && onClose()}
        >
            <form
                className="sheet"
                role="dialog"
                aria-modal="true"
                aria-labelledby="habit-sheet-title"
                onSubmit={submit}
            >
                <div className="d-flex align-items-center justify-content-between mb-2">
                    <h2 id="habit-sheet-title" className="font-display h3 mb-0">
                        {habit ? 'Edit habit' : 'New habit'}
                    </h2>
                    <button
                        type="button"
                        className="icon-button"
                        aria-label="Close"
                        onClick={onClose}
                    >
                        <X aria-hidden="true" />
                    </button>
                </div>

                <label className="field-label" htmlFor="habit-title">
                    Habit
                </label>
                <input
                    ref={titleInput}
                    id="habit-title"
                    className="field-input mb-3"
                    type="text"
                    value={title}
                    maxLength={255}
                    autoComplete="off"
                    placeholder="Floss, read 20 pages, walk…"
                    onChange={(event) => setTitle(event.target.value)}
                />

                <span className="field-label" id="habit-routine">
                    When
                </span>
                <div className="segmented mb-3" role="radiogroup" aria-labelledby="habit-routine">
                    {ROUTINES.map(({ value, label }) => (
                        <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={routine === value}
                            aria-pressed={routine === value}
                            onClick={() => setRoutine(value)}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                <span className="field-label" id="habit-color">
                    Color
                </span>
                <div
                    className="color-swatches is-compact mb-3"
                    role="radiogroup"
                    aria-labelledby="habit-color"
                >
                    <button
                        type="button"
                        role="radio"
                        className="color-swatch is-category"
                        style={{ background: autoColor }}
                        aria-checked={color === null}
                        aria-label="Automatic, to go with its icon"
                        onClick={() => setColor(null)}
                    >
                        {color === null && <Check aria-hidden="true" size={16} />}
                        Auto
                    </button>
                    {HABIT_COLORS.map(({ value, name }) => (
                        <button
                            key={value}
                            type="button"
                            role="radio"
                            className="color-swatch"
                            style={{ background: value }}
                            aria-checked={color === value}
                            aria-label={name}
                            onClick={() => setColor(value)}
                        >
                            {color === value && <Check aria-hidden="true" size={16} />}
                        </button>
                    ))}
                </div>

                <span className="field-label" id="habit-icon">
                    Icon
                </span>
                <div
                    className="cat icon-choices mb-3"
                    style={{ '--cat': color ?? autoColor } as CSSProperties}
                    role="radiogroup"
                    aria-labelledby="habit-icon"
                >
                    <button
                        type="button"
                        role="radio"
                        aria-checked={icon === null}
                        aria-label="Automatic, from its name"
                        title="Automatic, from its name"
                        onClick={() => setIcon(null)}
                    >
                        {createElement(suggestedIcon({ title, routine }), { size: 22 })}
                    </button>
                    {HABIT_ICONS.map(({ id, name, icon: Choice }) => (
                        <button
                            key={id}
                            type="button"
                            role="radio"
                            aria-checked={icon === id}
                            aria-label={name}
                            title={name}
                            onClick={() => setIcon(id)}
                        >
                            <Choice aria-hidden="true" size={22} />
                        </button>
                    ))}
                </div>

                <div className="row g-3 mb-3">
                    <div className="col-12 col-sm-6">
                        <label className="field-label" htmlFor="habit-target">
                            How often
                        </label>
                        <select
                            id="habit-target"
                            className="field-input"
                            value={target_}
                            onChange={(event) => setTarget(Number(event.target.value))}
                        >
                            <option value={7}>Every day</option>
                            {[6, 5, 4, 3, 2].map((times) => (
                                <option key={times} value={times}>
                                    {times} times a week
                                </option>
                            ))}
                            <option value={1}>Once a week</option>
                        </select>
                    </div>
                </div>

                {(save.isError || remove.isError) && (
                    <p className="small" role="alert" style={{ color: 'var(--danger)' }}>
                        That didn’t save. Please try again.
                    </p>
                )}

                {confirming && habit ? (
                    <div role="group" aria-label="Delete this habit?">
                        <p className="mb-2">
                            Delete <strong>{habit.title}</strong> and its whole history? This can’t
                            be undone.
                        </p>
                        <div className="d-flex gap-2 justify-content-end">
                            <button
                                type="button"
                                className="button-plain"
                                onClick={() => setConfirming(false)}
                            >
                                Keep it
                            </button>
                            <button
                                type="button"
                                className="button-ink is-danger"
                                disabled={busy}
                                onClick={() => remove.mutate(habit.id, { onSuccess: onClose })}
                            >
                                Delete habit
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="d-flex align-items-center gap-2">
                        {habit && (
                            <button
                                type="button"
                                className="icon-button task-delete-always"
                                aria-label="Delete this habit"
                                onClick={() => setConfirming(true)}
                            >
                                <Trash2 aria-hidden="true" size={20} />
                            </button>
                        )}
                        <button type="button" className="button-plain ms-auto" onClick={onClose}>
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="button-ink"
                            disabled={!title.trim() || busy}
                        >
                            {habit ? 'Save' : 'Add habit'}
                        </button>
                    </div>
                )}
            </form>
        </div>
    );
}
