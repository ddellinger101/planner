import { CalendarCheck } from 'lucide-react';
import { Link } from 'react-router';
import type { Period } from '@/lib/period';
import { periodToPlan } from '@/lib/periodLabels';
import { useToday } from '@/lib/useCurrentPeriod';

/** The way into the planning flow from a period's view. */
export default function PlanLink({ period }: { period: Period }) {
    const plan = periodToPlan(period, useToday());

    return (
        plan && (
            <Link
                className="button-ink d-inline-flex align-items-center gap-2"
                to={`/plan/${plan.period.key}`}
            >
                <CalendarCheck aria-hidden="true" size={18} /> {plan.label}
            </Link>
        )
    );
}
