import { afterEach, expect, it, vi } from 'vitest';
import { hasUpdate } from './update';

afterEach(() => {
    vi.unstubAllGlobals();
    document.head.innerHTML = '';
});

const run = (name: string) => {
    // Inert: only its address is read.
    const script = document.createElement('script');
    script.type = 'text/plain';
    script.setAttribute('src', `/build/assets/main-${name}.js`);
    document.head.append(script);
};

const serve = (body: string, status = 200) =>
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(body, { status })),
    );

it('notices a newer build, and only that', async () => {
    run('Aa1_b-2');

    serve('<script src="/build/assets/main-Aa1_b-2.js"></script>');
    expect(await hasUpdate()).toBe(false);

    serve('<script src="/build/assets/main-Zz9.js"></script>');
    expect(await hasUpdate()).toBe(true);

    // An error page, or no connection, is not an update.
    serve('Server error', 500);
    expect(await hasUpdate()).toBe(false);
    serve('Down for maintenance');
    expect(await hasUpdate()).toBe(false);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    expect(await hasUpdate()).toBe(false);
});

it('does nothing in development, where there is no build', async () => {
    serve('<script src="/build/assets/main-Zz9.js"></script>');

    expect(await hasUpdate()).toBe(false);
});
