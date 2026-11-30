import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { removeBackground, uploadBackground } from '@/api/session';
import { useSession } from '@/context/SessionContext';
import { BACKGROUNDS, isTheme, THEMES, type BackgroundId } from '@/lib/theme';
import { shrinkPhoto } from '@/lib/shrinkPhoto';
import { useAppearance } from '@/lib/useAppearance';
import PalettePicker from './PalettePicker';

/** How the planner looks. Each person chooses their own. */
export default function AppearanceSettings() {
    const { user } = useSession();
    const save = useAppearance();

    return (
        <section className="planner-card p-3" aria-labelledby="settings-appearance">
            <h2 id="settings-appearance" className="font-display h3">
                Appearance
            </h2>
            <label className="field-label" htmlFor="settings-theme">
                Theme
            </label>
            <select
                id="settings-theme"
                className="field-input mb-2"
                value={user.theme}
                disabled={save.isPending}
                onChange={(event) => {
                    if (isTheme(event.target.value)) {
                        save.mutate({ theme: event.target.value });
                    }
                }}
            >
                {THEMES.map((theme) => (
                    <option key={theme.id} value={theme.id}>
                        {theme.name}
                    </option>
                ))}
            </select>
            <p className="text-soft small">
                {THEMES.find((theme) => theme.id === user.theme)?.description} Light or dark follows
                your device. Your choice is yours alone, on every device you sign in on.
            </p>
            {save.isError && (
                <p className="small" role="alert" style={{ color: 'var(--danger)' }}>
                    That didn’t save. Please try again.
                </p>
            )}

            {user.theme === 'mine' && <BackgroundChoice />}

            <span className="field-label">Colors</span>
            <PalettePicker />
        </section>
    );
}

function BackgroundChoice() {
    const { user } = useSession();
    const save = useAppearance();
    const queryClient = useQueryClient();
    const [problem, setProblem] = useState<string | null>(null);
    const settle = {
        onSuccess: (session: Awaited<ReturnType<typeof removeBackground>>) =>
            queryClient.setQueryData(['session'], session),
    };
    const upload = useMutation({
        scope: { id: 'appearance' },
        mutationFn: async (file: File) => uploadBackground(await shrinkPhoto(file)),
        onError: () => setProblem('That photo couldn’t be used. Try a JPEG or PNG.'),
        ...settle,
    });
    const remove = useMutation({
        scope: { id: 'appearance' },
        mutationFn: removeBackground,
        onError: () => setProblem('The photo couldn’t be removed. Please try again.'),
        ...settle,
    });

    return (
        <div className="mb-3">
            <label className="field-label" htmlFor="settings-background">
                Background
            </label>
            <select
                id="settings-background"
                className="field-input mb-2"
                value={user.background}
                disabled={save.isPending}
                onChange={(event) =>
                    save.mutate({ background: event.target.value as BackgroundId })
                }
            >
                {BACKGROUNDS.filter(({ id }) => id !== 'photo' || user.background_photo).map(
                    ({ id, name }) => (
                        <option key={id} value={id}>
                            {name}
                        </option>
                    ),
                )}
            </select>
            <div className="d-flex flex-wrap gap-2">
                <label className="button-plain is-small photo-button">
                    <ImagePlus aria-hidden="true" size={16} />
                    {upload.isPending
                        ? 'Uploading…'
                        : user.background_photo
                          ? 'Change photo'
                          : 'Use my own photo'}
                    <input
                        type="file"
                        accept="image/*"
                        className="visually-hidden"
                        disabled={upload.isPending}
                        onChange={(event) => {
                            const file = event.target.files?.[0];

                            // So the same photo can be chosen again.
                            event.target.value = '';
                            setProblem(null);

                            if (file) {
                                upload.mutate(file);
                            }
                        }}
                    />
                </label>
                {user.background_photo && (
                    <button
                        type="button"
                        className="button-plain is-small d-inline-flex align-items-center gap-1"
                        disabled={remove.isPending}
                        onClick={() => remove.mutate()}
                    >
                        <Trash2 aria-hidden="true" size={14} /> Remove photo
                    </button>
                )}
            </div>
            {(problem || save.isError) && (
                <p className="small mt-2 mb-0" role="alert" style={{ color: 'var(--danger)' }}>
                    {problem ?? 'That didn’t save. Please try again.'}
                </p>
            )}
        </div>
    );
}
