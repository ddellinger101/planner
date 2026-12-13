import PageHeader from '@/components/PageHeader';
import WeddingReport from '@/components/reports/WeddingReport';

/** The wedding checklist at a glance. Shared: the wedding belongs to both people. */
export default function WeddingPage() {
    return (
        <>
            <PageHeader showPersonFilter={false}>Wedding</PageHeader>
            <main className="container-fluid page-body">
                <WeddingReport />
            </main>
        </>
    );
}
