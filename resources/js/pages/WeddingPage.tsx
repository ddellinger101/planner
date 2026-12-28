import { Gem } from 'lucide-react';
import { Link } from 'react-router';
import EmptyState from '@/components/EmptyState';
import PageHeader from '@/components/PageHeader';
import WeddingReport from '@/components/reports/WeddingReport';
import { WEDDING } from '@/lib/categories';
import { useSections } from '@/lib/useSections';

/** The wedding checklist at a glance. Shared: the wedding belongs to both people. */
export default function WeddingPage() {
    const { isShown } = useSections();

    return (
        <>
            <PageHeader showPersonFilter={false}>Wedding</PageHeader>
            <main className="container-fluid page-body">
                {isShown(WEDDING) ? (
                    <WeddingReport />
                ) : (
                    <EmptyState icon={Gem} title="Wedding is turned off">
                        Everything in it is kept. Turn it back on in{' '}
                        <Link to="/settings">Settings</Link>.
                    </EmptyState>
                )}
            </main>
        </>
    );
}
