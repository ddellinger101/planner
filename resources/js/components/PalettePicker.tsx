import { useSession } from '@/context/SessionContext';
import { PALETTES } from '@/lib/theme';
import { useAppearance } from '@/lib/useAppearance';
import Sheet from './Sheet';

/** Recolor the planner, whatever its theme. */
export default function PalettePicker() {
    const { user } = useSession();
    const save = useAppearance();

    return (
        <>
            <div className="palette-choices" role="radiogroup" aria-label="Colors">
                {PALETTES.map((palette) => (
                    <button
                        key={palette.id}
                        type="button"
                        role="radio"
                        aria-checked={user.palette === palette.id}
                        aria-label={`${palette.name}: ${palette.note}`}
                        onClick={() => save.mutate({ palette: palette.id })}
                    >
                        <span className="palette-swatches" aria-hidden="true">
                            {palette.swatches.map((color) => (
                                <i key={color} style={{ background: color }} />
                            ))}
                        </span>
                        <strong>{palette.name}</strong>
                        <small className="text-soft">{palette.note}</small>
                    </button>
                ))}
            </div>
            {save.isError && (
                <p className="small mt-2 mb-0" role="alert" style={{ color: 'var(--danger)' }}>
                    That didn’t save. Please try again.
                </p>
            )}
        </>
    );
}

export function PaletteSheet({ onClose }: { onClose: () => void }) {
    return (
        <Sheet title="Colors" onClose={onClose}>
            <PalettePicker />
        </Sheet>
    );
}
