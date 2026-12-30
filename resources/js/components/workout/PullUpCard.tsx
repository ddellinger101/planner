import { BicepsFlexed, ChartColumn } from 'lucide-react';
import type { FormEvent } from 'react';
import { Link } from 'react-router';
import { MAX_PULL_UPS, useLogPullUps, usePullUps } from '@/api/pullUps';
import { useReportSettings } from '@/api/reports';
import { bestSet, parsePullUps } from '@/lib/pullUps';
import { formatDay } from '@/lib/reports';
import { useDraft } from '@/lib/useDraft';

/** Today's most pull-ups in one set, and how close the best set is to the goal. */
export default function PullUpCard({ today }: { today: string }) {
    const entries = usePullUps();
    const settings = useReportSettings();
    const log = useLogPullUps();
    const list = entries.data ?? [];
    const saved = String(list.find((entry) => entry.date === today)?.reps ?? '');
    const draft = useDraft(saved);
    const reps = parsePullUps(draft.value);
    const unchanged = draft.value.trim() === saved;
    const best = bestSet(list);

    const submit = (event: FormEvent) => {
        event.preventDefault();

        if (reps !== null && !unchanged) {
            log.mutate({ date: today, reps }, { onSuccess: () => draft.reset() });
        }
    };

    return (
        <section className="planner-card pull-ups" aria-labelledby="pull-ups-heading">
            <div className="pull-ups-head">
                <h2 id="pull-ups-heading" className="font-display h4 routine-heading mb-0">
                    <BicepsFlexed aria-hidden="true" size={20} /> Pull-ups
                </h2>
                <Link className="small fw-bold" to="/reports/pull-ups">
                    <ChartColumn aria-hidden="true" size={14} /> See progress
                </Link>
            </div>

            <form className="pull-ups-form" onSubmit={submit}>
                <label htmlFor="pull-ups-today">Most in one set today</label>
                <input
                    id="pull-ups-today"
                    className="field-input"
                    type="number"
                    inputMode="numeric"
                    step="1"
                    min="0"
                    max={MAX_PULL_UPS}
                    value={draft.value}
                    disabled={!entries.isSuccess}
                    onChange={(event) => draft.set(event.target.value)}
                />
                <button
                    type="submit"
                    className="button-ink"
                    disabled={reps === null || unchanged || log.isPending}
                >
                    {saved !== '' && unchanged ? 'Saved' : 'Save'}
                </button>
            </form>

            {settings.data && entries.data && (
                <Progress
                    best={best?.reps ?? 0}
                    target={settings.data.pull_ups_target}
                    by={settings.data.pull_ups_by}
                />
            )}

            {(log.isError || entries.isError) && (
                <p className="pull-ups-error small mb-0" role="alert">
                    {log.isError
                        ? 'That didn’t save. Please try again.'
                        : 'Your pull-ups didn’t load. Check your connection and try again.'}
                </p>
            )}
        </section>
    );
}

function Progress({ best, target, by }: { best: number; target: number; by: string }) {
    const left = target - best;

    return (
        <div className="pull-ups-progress">
            <div
                className="pull-ups-track"
                role="progressbar"
                aria-label="Best set toward the goal"
                aria-valuemin={0}
                aria-valuemax={target}
                aria-valuenow={Math.min(best, target)}
                aria-valuetext={`${best} of ${target}`}
            >
                <span style={{ width: `${Math.min(1, best / target) * 100}%` }} />
            </div>
            <div className="pull-ups-scale">
                <span>
                    Best <strong>{best}</strong>
                    {left > 0 ? ` · ${left} to go` : ' · Goal reached!'}
                </span>
                <span>
                    Goal {target} by{' '}
                    {formatDay(by, { month: 'short', day: 'numeric', year: 'numeric' })}
                </span>
            </div>
        </div>
    );
}
