import { Repeat, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { usePlannedFromDump, useTakeBack } from '@/api/brainDump';
import type { Item } from '@/api/items';
import Sheet from '@/components/Sheet';
import { parsePeriod, type Period } from '@/lib/period';
import { periodName, periodShortName } from '@/lib/periodLabels';

/** Where an item was put: "Quarter 1", "Week 4" or "Monday, Jan 4". */
const placeOf = (item: Item) => {
    const period = parsePeriod(item.period_key)!;

    return period.scope === 'day' ? periodName(period) : periodShortName(period);
};

/**
 * Start a plan over: put what went from the Brain Dump into this period back
 * on the board. Shown only while there is something to put back.
 */
export default function StartFresh({ period }: { period: Period }) {
    const planned = usePlannedFromDump(period.key).data ?? [];
    const [open, setOpen] = useState(false);

    if (planned.length === 0) {
        return null;
    }

    const count = planned.length === 1 ? '1 thing' : `${planned.length} things`;

    return (
        <div className="planner-card start-fresh">
            <p className="mb-0">
                {count} from your Brain Dump {planned.length === 1 ? 'is' : 'are'} already planned
                in {periodShortName(period)}.
            </p>
            <button
                type="button"
                className="button-plain is-small d-inline-flex align-items-center gap-2"
                onClick={() => setOpen(true)}
            >
                <Undo2 aria-hidden="true" size={15} /> Start fresh
            </button>
            {open && (
                <StartFreshSheet period={period} planned={planned} onClose={() => setOpen(false)} />
            )}
        </div>
    );
}

function StartFreshSheet({
    period,
    planned,
    onClose,
}: {
    period: Period;
    planned: Item[];
    onClose: () => void;
}) {
    const takeBack = useTakeBack();
    const [kept, setKept] = useState<number[]>([]);
    const chosen = planned.filter((item) => !kept.includes(item.id));

    return (
        <Sheet title="Start fresh" onClose={onClose}>
            <p className="text-soft">
                These go back to the Brain Dump, out of the plan and off Google Tasks. Uncheck
                anything that should stay where it is.
            </p>
            <div className="d-flex gap-2 mb-2">
                <button type="button" className="button-plain is-small" onClick={() => setKept([])}>
                    Check all
                </button>
                <button
                    type="button"
                    className="button-plain is-small"
                    onClick={() => setKept(planned.map((item) => item.id))}
                >
                    Uncheck all
                </button>
            </div>
            <ul className="start-fresh-list">
                {planned.map((item) => (
                    <li key={item.id}>
                        <label>
                            <input
                                type="checkbox"
                                checked={!kept.includes(item.id)}
                                onChange={(event) =>
                                    setKept(
                                        event.target.checked
                                            ? kept.filter((id) => id !== item.id)
                                            : [...kept, item.id],
                                    )
                                }
                            />
                            <span className="flex-grow-1">{item.title}</span>
                            <span className="task-badge">
                                {(item.recurrence_rule || item.repeats_every) && (
                                    <Repeat aria-label="Repeats" size={12} />
                                )}
                                {placeOf(item)}
                            </span>
                        </label>
                    </li>
                ))}
            </ul>
            {takeBack.isError && (
                <p className="small mb-0" role="alert" style={{ color: 'var(--danger)' }}>
                    That didn’t save. Please try again.
                </p>
            )}
            <div className="sheet-actions d-flex justify-content-end gap-2">
                <button type="button" className="button-plain" onClick={onClose}>
                    Cancel
                </button>
                <button
                    type="button"
                    className="button-ink"
                    disabled={chosen.length === 0 || takeBack.isPending}
                    onClick={() =>
                        takeBack.mutate(
                            {
                                period_key: period.key,
                                item_ids: chosen.map((item) => item.id),
                            },
                            { onSuccess: onClose },
                        )
                    }
                >
                    Move {chosen.length} back
                </button>
            </div>
        </Sheet>
    );
}
