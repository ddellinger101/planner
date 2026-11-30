const ENTRY = /\/build\/assets\/main-[\w-]+\.js/;

/** Not in the middle of something: a field being typed in, a sheet, or a workout. */
const isIdle = () =>
    !document.querySelector('[role="dialog"]') &&
    !document.activeElement?.matches('input, textarea, select') &&
    !window.location.pathname.startsWith('/workout/');

/** Whether the server has a newer build than the one running here. */
export async function hasUpdate(): Promise<boolean> {
    const running = document.querySelector<HTMLScriptElement>('script[src*="/build/assets/main-"]');
    const current = running?.src.match(ENTRY)?.[0];

    if (!current) {
        return false;
    }

    try {
        const response = await fetch('/', { cache: 'no-store' });
        const latest = response.ok ? (await response.text()).match(ENTRY)?.[0] : undefined;

        return latest !== undefined && latest !== current;
    } catch {
        // Offline: look again next time.
        return false;
    }
}

/**
 * Load a new version by itself. A Home Screen app is resumed rather than
 * reopened, so it would otherwise run the version it started with for days.
 */
export function keepUpToDate(): void {
    let checked = Date.now();

    const check = async () => {
        if (document.visibilityState !== 'visible' || Date.now() - checked < 15_000 || !isIdle()) {
            return;
        }

        checked = Date.now();

        // Looked at again afterwards: something may have been opened meanwhile.
        if ((await hasUpdate()) && isIdle()) {
            window.location.reload();
        }
    };

    document.addEventListener('visibilitychange', () => void check());
    window.setInterval(() => void check(), 60_000);
}
