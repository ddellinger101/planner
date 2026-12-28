import type { Category } from '@/api/session';

/** The category whose items belong to both people, at every level, by default. */
export const WEDDING = 'wedding';

/** The sections Settings can turn off; the same list as `Category::OPTIONAL` on the server. */
export const OPTIONAL_SECTIONS = [
    { slug: WEDDING, name: 'Wedding', icon: 'gem', note: 'Also hides the Wedding page.' },
    { slug: 'other', name: 'Other', icon: 'list-todo', note: 'For what fits nowhere else.' },
];

/**
 * The category a new item takes when nothing chose one: Home, the everyday
 * household list. Never Wedding, which is what took the old "Other" slot.
 */
export function fallbackCategory(categories: Category[]): Category | undefined {
    return (
        categories.find((category) => category.slug === 'home') ??
        categories.filter((category) => category.slug !== WEDDING).at(-1) ??
        categories.at(-1)
    );
}

/** Whether new items in this category belong to both people, even day tasks. */
export const isShared = (categories: Category[] | undefined, id: number | null | undefined) =>
    categories?.find((category) => category.id === id)?.slug === WEDDING;
