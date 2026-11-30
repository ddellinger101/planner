import { Egg, Flower2, Ghost, Snowflake, Star, type LucideIcon } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { Session } from '@/api/session';
import type { BackgroundId, PaletteId } from '@/lib/theme';

const tree = (x: number, base: number, height: number) => {
    const half = height * 0.24;
    const at = (part: number) => base - height * part;

    return `M${x} ${at(1)} L${x + half * 0.55} ${at(0.62)} H${x + half * 0.28} L${x + half * 0.8} ${at(0.32)} H${x + half * 0.4} L${x + half} ${at(0.05)} H${x + 4} V${base + 8} H${x - 4} V${at(0.05)} H${x - half} L${x - half * 0.4} ${at(0.32)} H${x - half * 0.8} L${x - half * 0.28} ${at(0.62)} H${x - half * 0.55} Z`;
};

/** A row of trees across the picture, a little uneven. */
const row = (base: number, height: number, step: number, offset: number) =>
    Array.from({ length: Math.ceil(1700 / step) }, (_, index) =>
        tree(
            index * step + offset,
            base + ((index * 37) % 23),
            height * (0.72 + ((index * 53) % 40) / 100),
        ),
    ).join(' ');

// Drawn in layers, from the far one to the near one. The stylesheet colors
// them from the palette, so every scene suits every palette, light and dark.
const SCENES: Record<Exclude<BackgroundId, 'plain' | 'photo'>, ReactNode> = {
    hills: (
        <>
            <circle className="scene-sun" cx="1180" cy="230" r="105" />
            <path className="scene-1" d="M0 520 Q240 390 520 480 T1020 440 T1600 500 V1000 H0 Z" />
            <path className="scene-2" d="M0 640 Q300 520 640 620 T1240 570 T1600 630 V1000 H0 Z" />
            <path className="scene-3" d="M0 760 Q360 650 760 750 T1600 720 V1000 H0 Z" />
            <path className="scene-4" d="M0 870 Q420 790 900 870 T1600 850 V1000 H0 Z" />
        </>
    ),
    forest: (
        <>
            <circle className="scene-sun" cx="420" cy="260" r="90" />
            <path className="scene-1" d="M0 520 Q400 430 800 500 T1600 480 V1000 H0 Z" />
            <path className="scene-2" d="M0 630 H1600 V1000 H0 Z" />
            <path className="scene-2" d={row(640, 250, 74, 20)} />
            <path className="scene-3" d="M0 780 H1600 V1000 H0 Z" />
            <path className="scene-3" d={row(790, 330, 108, 50)} />
            <path className="scene-4" d="M0 950 H1600 V1000 H0 Z" />
            <path className="scene-4" d={row(960, 400, 160, 10)} />
        </>
    ),
    lake: (
        <>
            <circle className="scene-sun" cx="800" cy="300" r="95" />
            <path
                className="scene-1"
                d="M0 560 L190 330 L330 470 L560 220 L790 480 L960 350 L1180 540 L1380 300 L1600 520 V1000 H0 Z"
            />
            <path
                className="scene-2"
                d="M0 620 L240 470 L430 590 L700 430 L930 600 L1200 480 L1420 610 L1600 520 V1000 H0 Z"
            />
            <path className="scene-water" d="M0 690 H1600 V1000 H0 Z" />
            <path
                className="scene-1"
                d="M520 730 H1080 V736 H520 Z M620 780 H980 V787 H620 Z M700 840 H900 V848 H700 Z"
            />
            <path className="scene-4" d="M0 920 Q800 860 1600 930 V1000 H0 Z" />
            <path className="scene-4" d={row(930, 260, 130, 0)} />
        </>
    ),
    dunes: (
        <>
            <circle className="scene-sun" cx="1120" cy="300" r="125" />
            <path className="scene-1" d="M0 600 Q420 400 860 560 Q1200 660 1600 510 V1000 H0 Z" />
            <path className="scene-2" d="M0 710 Q520 560 820 690 Q1160 830 1600 640 V1000 H0 Z" />
            <path className="scene-3" d="M0 780 Q300 720 640 800 Q1100 910 1600 770 V1000 H0 Z" />
            <path className="scene-4" d="M0 900 Q520 810 980 900 Q1300 950 1600 890 V1000 H0 Z" />
        </>
    ),
};

const MOTIFS: Partial<Record<PaletteId, LucideIcon[]>> = {
    rwb: [Star],
    christmas: [Snowflake],
    halloween: [Ghost],
    spring: [Flower2, Egg],
};

// Across, down, and size, as percents and rems: scattered, but the same each time.
const SPOTS = [
    [6, 10, 2.2],
    [18, 24, 1.3],
    [30, 7, 1.7],
    [43, 19, 1.2],
    [55, 8, 2.4],
    [67, 26, 1.4],
    [79, 12, 1.8],
    [92, 20, 2.1],
    [11, 44, 1.5],
    [36, 38, 1.1],
    [72, 46, 1.6],
    [95, 52, 1.3],
];

/** The picture behind My Theme. Decoration only. */
export default function Backdrop({ user }: { user: Session['user'] }) {
    if (user.theme !== 'mine') {
        return null;
    }

    const motifs = MOTIFS[user.palette] ?? [];
    const photo = user.background === 'photo' ? user.background_photo : null;

    return (
        <div className="backdrop" aria-hidden="true">
            {user.background === 'photo' ? (
                photo && (
                    <div
                        className="backdrop-photo"
                        style={{
                            backgroundImage: `url("/api/me/background?v=${encodeURIComponent(photo)}")`,
                        }}
                    />
                )
            ) : user.background === 'plain' ? null : (
                <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice">
                    {SCENES[user.background]}
                </svg>
            )}
            {SPOTS.slice(0, motifs.length ? undefined : 0).map(([left, top, size], index) => {
                const Motif = motifs[index % motifs.length];

                return (
                    <Motif
                        key={index}
                        className="backdrop-motif"
                        style={
                            {
                                left: `${left}%`,
                                top: `${top}%`,
                                width: `${size}rem`,
                                height: `${size}rem`,
                                color: `var(--hue-${(index % 3) + 1})`,
                                '--turn': `${(index * 47) % 50}deg`,
                            } as CSSProperties
                        }
                    />
                );
            })}
        </div>
    );
}
