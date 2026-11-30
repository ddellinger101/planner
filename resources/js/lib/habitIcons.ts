import {
    Apple,
    Baby,
    Bath,
    BedDouble,
    Bike,
    BookOpen,
    Brain,
    Briefcase,
    Camera,
    ChefHat,
    Church,
    CigaretteOff,
    Code,
    Coffee,
    Dog,
    Dumbbell,
    Flame,
    Flower2,
    Footprints,
    Gamepad2,
    GlassWater,
    GraduationCap,
    Guitar,
    HandHeart,
    Heart,
    House,
    Languages,
    Leaf,
    ListChecks,
    Mail,
    Mic,
    Moon,
    Music,
    Palette,
    PenLine,
    PersonStanding,
    Phone,
    PiggyBank,
    Pill,
    Salad,
    Scale,
    ShowerHead,
    Smartphone,
    Sparkles,
    Sprout,
    Star,
    Sun,
    Sunrise,
    Target,
    Timer,
    Toothbrush,
    Trash2,
    Trees,
    Users,
    Utensils,
    WashingMachine,
    WineOff,
    type LucideIcon,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import type { Habit } from '@/api/day';

/**
 * The icons a habit can have. `match` is what a habit's name is checked
 * against to pick one for it, in this order, until someone chooses.
 */
export const HABIT_ICONS: { id: string; name: string; icon: LucideIcon; match?: RegExp }[] = [
    {
        id: 'no-alcohol',
        name: 'No alcohol',
        icon: WineOff,
        match: /alcohol|drinking|sober|\bno (wine|beer|drinks?)/,
    },
    {
        id: 'no-smoking',
        name: 'No smoking',
        icon: CigaretteOff,
        match: /smok|vap(e|ing)|cigar|nicotine/,
    },
    {
        id: 'toothbrush',
        name: 'Toothbrush',
        icon: Toothbrush,
        match: /teeth|tooth|floss|mouthwash/,
    },
    { id: 'pill', name: 'Pill', icon: Pill, match: /vitamin|\bpills?\b|medic|\bmeds\b|supplement/ },
    { id: 'water', name: 'Water', icon: GlassWater, match: /water(?! (the )?plants)|hydrat/ },
    {
        id: 'meditate',
        name: 'Lotus',
        icon: Flower2,
        match: /meditat|mindful|breath|\byoga\b|gratitude/,
    },
    { id: 'stretch', name: 'Stretch', icon: PersonStanding, match: /stretch|posture|mobility/ },
    { id: 'bike', name: 'Bike', icon: Bike, match: /\bbik(e|ing)\b|cycl(e|ing)|peloton/ },
    {
        id: 'walk',
        name: 'Footprints',
        icon: Footprints,
        match: /walk(?!.*\b(dog|puppy)\b)|\bsteps\b|\brun\b|running|jog|hike/,
    },
    {
        id: 'gym',
        name: 'Dumbbell',
        icon: Dumbbell,
        match: /gym|work ?out|lift|exercise|weights|push-?ups|train/,
    },
    { id: 'scale', name: 'Scale', icon: Scale, match: /weigh/ },
    { id: 'pen', name: 'Pen', icon: PenLine, match: /journal|writ(e|ing)|diary|affirm/ },
    {
        id: 'language',
        name: 'Language',
        icon: Languages,
        match: /spanish|french|language|duolingo/,
    },
    { id: 'book', name: 'Book', icon: BookOpen, match: /\bread(ing)?\b|\bbooks?\b|pages/ },
    { id: 'study', name: 'Study', icon: GraduationCap, match: /stud(y|ies)|learn|homework|course/ },
    { id: 'guitar', name: 'Guitar', icon: Guitar, match: /guitar|bass|band|rehears/ },
    { id: 'mic', name: 'Microphone', icon: Mic, match: /\bsing|vocal/ },
    { id: 'music', name: 'Music', icon: Music, match: /music|piano|drum|song|practice/ },
    { id: 'palette', name: 'Paint', icon: Palette, match: /paint|draw|\bart\b|craft/ },
    { id: 'camera', name: 'Camera', icon: Camera, match: /photo|camera/ },
    { id: 'code', name: 'Code', icon: Code, match: /\bcod(e|ing)\b|program/ },
    { id: 'shower', name: 'Shower', icon: ShowerHead, match: /shower|shave/ },
    { id: 'bath', name: 'Bath', icon: Bath, match: /\bbath|skin ?care|face/ },
    { id: 'phone-off', name: 'Screen', icon: Smartphone, match: /screen|scroll|social media/ },
    { id: 'game', name: 'Game', icon: Gamepad2, match: /\bgam(e|ing)/ },
    { id: 'bed', name: 'Bed', icon: BedDouble, match: /make (the |my )?bed|\bnap\b/ },
    { id: 'moon', name: 'Moon', icon: Moon, match: /sleep|bed ?time|in bed|lights out/ },
    { id: 'sunrise', name: 'Sunrise', icon: Sunrise, match: /wake|get up|early/ },
    { id: 'coffee', name: 'Coffee', icon: Coffee, match: /coffee|caffeine|\btea\b/ },
    { id: 'salad', name: 'Salad', icon: Salad, match: /salad|veg|healthy|protein|diet|calorie/ },
    { id: 'apple', name: 'Apple', icon: Apple, match: /fruit|snack|sugar/ },
    { id: 'cook', name: 'Cook', icon: ChefHat, match: /cook|meal|lunch|recipe/ },
    { id: 'eat', name: 'Meal', icon: Utensils, match: /\beat|breakfast|dinner|dishes|kitchen/ },
    { id: 'laundry', name: 'Laundry', icon: WashingMachine, match: /laundry|clothes/ },
    { id: 'trash', name: 'Trash', icon: Trash2, match: /trash|garbage|recycl/ },
    { id: 'plant', name: 'Plant', icon: Sprout, match: /plants?\b|garden/ },
    { id: 'dog', name: 'Dog', icon: Dog, match: /\bdogs?\b|puppy|\bpets?\b|\bcats?\b|litter/ },
    { id: 'baby', name: 'Child', icon: Baby, match: /\bkids?\b|\bbaby\b|bedtime story/ },
    { id: 'house', name: 'House', icon: House, match: /clean|tidy|\bhouse|vacuum|declutter/ },
    { id: 'money', name: 'Money', icon: PiggyBank, match: /budget|money|financ|spend|sav(e|ing)/ },
    { id: 'mail', name: 'Mail', icon: Mail, match: /e-?mail|inbox/ },
    { id: 'phone', name: 'Phone', icon: Phone, match: /\bcall\b|phone/ },
    { id: 'work', name: 'Work', icon: Briefcase, match: /\bwork\b|office/ },
    { id: 'list', name: 'Checklist', icon: ListChecks, match: /\bplan|to-?do|review/ },
    { id: 'church', name: 'Church', icon: Church, match: /pray|church|bible|devotion/ },
    { id: 'give', name: 'Kindness', icon: HandHeart, match: /kind|volunteer|thank/ },
    { id: 'heart', name: 'Heart', icon: Heart, match: /\blove|date night|wife|husband|partner/ },
    { id: 'people', name: 'People', icon: Users, match: /family|friend/ },
    { id: 'brain', name: 'Brain', icon: Brain, match: /brain|puzzle|focus|therapy/ },
    { id: 'sun', name: 'Sun', icon: Sun, match: /outside|sunlight|sunscreen/ },
    { id: 'trees', name: 'Trees', icon: Trees, match: /nature|park/ },
    { id: 'leaf', name: 'Leaf', icon: Leaf },
    { id: 'timer', name: 'Timer', icon: Timer },
    { id: 'target', name: 'Target', icon: Target },
    { id: 'flame', name: 'Flame', icon: Flame },
    { id: 'star', name: 'Star', icon: Star },
    { id: 'sparkles', name: 'Sparkles', icon: Sparkles },
];

export type HasIcon = Pick<Habit, 'title' | 'routine'> & { icon?: string | null };

const FALLBACK = { morning: Sunrise, evening: Moon, anytime: Sparkles };

/** The icon a habit gets from its name alone. */
export function suggestedIcon({ title, routine }: Pick<HasIcon, 'title' | 'routine'>): LucideIcon {
    const name = title.toLowerCase();

    return HABIT_ICONS.find(({ match }) => match?.test(name))?.icon ?? FALLBACK[routine];
}

/** A habit's icon: the one chosen for it, or else one that suits its name. */
export const iconOf = (habit: HasIcon): LucideIcon =>
    HABIT_ICONS.find(({ id }) => id === habit.icon)?.icon ?? suggestedIcon(habit);

// In an order that keeps neighbors in the list above well apart in color.
const AUTO_COLORS = [
    '#64748b',
    '#e2711d',
    '#3b7dd8',
    '#d64545',
    '#2f8f83',
    '#8257d6',
    '#d99a1c',
    '#c2409f',
    '#4c9a2a',
    '#e8677a',
    '#1ba3c6',
    '#4f5bd5',
];

/** A habit's color: the one chosen for it, or else one that goes with its icon. */
export function habitColor(habit: HasIcon & { color?: string | null }): string {
    if (habit.color) {
        return habit.color;
    }

    const icon = iconOf(habit);
    const index = HABIT_ICONS.findIndex((choice) => choice.icon === icon);

    return AUTO_COLORS[index % AUTO_COLORS.length];
}

const luminance = (hex: string) =>
    [1, 3, 5]
        .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
        .map((part) => (part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
        .reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index], 0);

/**
 * A habit's color for a `.cat.is-habit` element. It is kept apart from `--cat`,
 * which themes and palettes recolor: a habit's color is always exactly its own.
 */
export function habitStyle(habit: Parameters<typeof habitColor>[0]): CSSProperties {
    const color = habitColor(habit);
    const contrast = 1.05 / (luminance(color) + 0.05);

    return {
        '--habit': color,
        '--habit-on': contrast >= 3 ? '#fff' : '#1b1a21',
    } as CSSProperties;
}
