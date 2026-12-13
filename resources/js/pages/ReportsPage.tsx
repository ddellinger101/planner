import { useRoutines } from '@/lib/useRoutines';
import { Link, Navigate, useParams } from 'react-router';
import PageHeader from '@/components/PageHeader';
import RoutineReports from '@/components/reports/RoutineReports';
import WorkoutReports from '@/components/reports/WorkoutReports';
import WeightReports from '@/components/reports/WeightReports';
import WeddingReport from '@/components/reports/WeddingReport';

const TABS = [
    { key: 'routines', label: 'Routines', Report: RoutineReports },
    { key: 'workouts', label: 'Workouts', Report: WorkoutReports },
    { key: 'weight', label: 'Weight', Report: WeightReports },
    { key: 'wedding', label: 'Wedding', Report: WeddingReport },
];

/**
 * Reports are personal: they only ever show the signed-in person's own record.
 * The Wedding report is the exception, as the wedding belongs to both people.
 */
export default function ReportsPage() {
    const { tab: key = 'routines' } = useParams();
    const { enabled } = useRoutines();
    const tab = TABS.find((candidate) => candidate.key === key);

    if (!tab) {
        return <Navigate to="/reports" replace />;
    }

    return (
        <>
            <PageHeader showPersonFilter={false}>Reports</PageHeader>
            <main className="container-fluid page-body">
                <nav className="report-tabs" aria-label="Reports">
                    {TABS.map((one) => (
                        <Link
                            key={one.key}
                            to={`/reports/${one.key}`}
                            aria-current={one === tab ? 'page' : undefined}
                        >
                            {one.key === 'routines' && !enabled ? 'Habits' : one.label}
                        </Link>
                    ))}
                </nav>
                <tab.Report />
            </main>
        </>
    );
}
