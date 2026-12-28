import { api, ApiError } from './client';
import type { BackgroundId, PaletteId, ThemeId } from '@/lib/theme';

export type Member = {
    id: number;
    name: string;
    avatar_url: string | null;
    color: string;
};

export type Session = {
    user: Member & {
        email: string;
        timezone: string;
        /** The look this person chose; see `lib/theme.ts`. */
        theme: ThemeId;
        /** The colors it is drawn in. */
        palette: PaletteId;
        /** The picture behind My Theme. */
        background: BackgroundId;
        background_photo: string | null;
        /** Whether habits and tasks are sorted into routines; see `useRoutines`. */
        routines_enabled: boolean;
        /** The hours the Day view's timeline covers; 24 means midnight. */
        day_start_hour: number;
        day_end_hour: number;
    };
    household: {
        id: number;
        name: string;
        /** Slugs of the categories turned off in Settings. An answer kept offline may predate it. */
        hidden_categories?: string[];
        members: Member[];
    };
};

export type Category = {
    id: number;
    slug: string;
    name: string;
    color: string;
    icon: string;
};

/** The signed-in user, or null when nobody is signed in. */
export async function fetchSession(): Promise<Session | null> {
    try {
        return await api<Session>('/api/me');
    } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
            return null;
        }

        throw error;
    }
}

export const updateProfile = (
    changes: Partial<
        Pick<
            Session['user'],
            | 'name'
            | 'color'
            | 'timezone'
            | 'theme'
            | 'palette'
            | 'background'
            | 'routines_enabled'
            | 'day_start_hour'
            | 'day_end_hour'
        >
    >,
) => api<Session>('/api/me', { method: 'PATCH', body: changes });

export function uploadBackground(photo: Blob) {
    const body = new FormData();
    body.append('photo', photo, 'background.jpg');

    return api<Session>('/api/me/background', { method: 'POST', body });
}

export const removeBackground = () => api<Session>('/api/me/background', { method: 'DELETE' });

/** The colors a person can pick; the same list as `User::PERSON_COLORS` on the server. */
export const PERSON_COLORS = ['#2f8f83', '#e8677a', '#3b7dd8', '#8257d6', '#d9822b', '#64748b'];

/** The categories in use, leaving out any turned off in Settings. */
export const fetchCategories = () => api<Category[]>('/api/categories');

/** Every category, for Settings. */
export const fetchAllCategories = () => api<Category[]>('/api/categories?all=1');

/** Turn an optional section on or off for the household. */
export const updateSection = ({ slug, shown }: { slug: string; shown: boolean }) =>
    api<Session>(`/api/categories/${slug}`, { method: 'PATCH', body: { shown } });

export const signOut = () => api<null>('/auth/logout', { method: 'POST' });
