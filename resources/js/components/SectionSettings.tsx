import CategoryIcon from '@/components/CategoryIcon';
import { OPTIONAL_SECTIONS } from '@/lib/categories';
import { useSections, useUpdateSection } from '@/lib/useSections';

/** Which of the optional sections the household's planner has. */
export default function SectionSettings() {
    const { isShown } = useSections();
    const save = useUpdateSection();

    return (
        <section className="planner-card p-3" aria-labelledby="settings-sections">
            <h2 id="settings-sections" className="font-display h3">
                Sections
            </h2>
            <p className="text-soft small">
                Turning a section off hides its tasks, goals and dates for everyone who shares this
                planner. Nothing is deleted: it all comes back when you turn it on again.
            </p>
            {OPTIONAL_SECTIONS.map(({ slug, name, icon, note }) => (
                <div key={slug} className="mb-2">
                    <label className="d-flex gap-2 align-items-center fw-bold">
                        <input
                            type="checkbox"
                            checked={isShown(slug)}
                            aria-describedby={`settings-section-${slug}`}
                            onChange={(event) => save.mutate({ slug, shown: event.target.checked })}
                        />
                        <CategoryIcon icon={icon} size={18} />
                        {name}
                    </label>
                    <p id={`settings-section-${slug}`} className="text-soft small mb-0">
                        {note}
                    </p>
                </div>
            ))}
            {save.isError && (
                <p className="small mt-2 mb-0" role="alert" style={{ color: 'var(--danger)' }}>
                    That didn’t save. Please try again.
                </p>
            )}
        </section>
    );
}
