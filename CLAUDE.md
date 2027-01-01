# My Planner

A web app that replaces the printed yearly planner (a bullet journal) Dustin builds every year.
Live at https://plan.dustindellinger.com. Two users, Dustin and Elizabeth, share one planner.

The full build plan is [docs/PLAN.md](docs/PLAN.md). Work one phase at
a time, on a branch per phase, and open a PR at the end of each phase with a short summary and
screenshots at mobile and desktop widths. Stop for Dustin's review after each PR. Anything under
the plan's Open Questions must be confirmed with Dustin before building the part that depends on it.

## Project context

The printed book has a Year page, 4 Quarter pages, 12 Month pages, 52 Week pages and a page per
day. The app keeps that structure but is not a digital copy of the book: it should be faster to
plan with, fun to use, and connected to Google Tasks and Google Calendar.

Every page is organized into the same categories:

| Category   | Notes                                                                  |
| ---------- | ---------------------------------------------------------------------- |
| Personal   | Each person's own. Slug `health`, its first name. Holds the weight goal. |
| Finances   |                                                                        |
| Home       | Many tasks belong to morning/evening routines.                         |
| Family     |                                                                        |
| Only 4 You | Dustin's music project. Has its own custom icon.                       |
| Wedding    | Slug `wedding`. Everything in it is for both people. Can be turned off. |
| Other      | Slug `other`. What fits nowhere else. Can be turned off.                |

What each view carries over from the book:

- **Year:** 1-year goals by category; Q1–Q4 overview.
- **Quarter:** quarter goals by category (+ weight goal); the three months at a glance.
- **Month:** "Best Part About This Month"; monthly goals by category (+ weight); important dates.
- **Week:** "Best Part About This Week"; weekly goals by category (+ weight); meal plan Mon–Sun.
- **Day:** gratitude; affirmation; weight; main tasks by category; meals; today's events.
- Saturday and Sunday use the normal Day view. Notes and Shopping List are dropped.

Beyond the book: checkboxes everywhere, optional times on tasks, recurring and starred tasks,
morning/evening routines and a habit tracker, period rollover review,
a weekly planning flow, weight tracking, pull-ups, rewards, a Brain Dump page, push notifications, two-way
Google Tasks and Google Calendar sync, and meals read from Chef (https://chef.dustindellinger.com)
through its "Menu" Google Calendar. The planner never writes meals.

## Stack

| Concern         | Choice                                                                     |
| --------------- | -------------------------------------------------------------------------- |
| Backend         | Laravel 13, PHP 8.3+                                                       |
| Database        | MySQL/MariaDB on Cloudways; SQLite locally and in tests                    |
| Frontend        | React + TypeScript + Vite, served by Laravel as a single-page app          |
| Layout          | Bootstrap 5 (SCSS) for grid and utilities only; custom components on top   |
| Icons           | Lucide line icons, plus the custom Only 4 You icon                         |
| Data fetching   | TanStack Query (optimistic updates for the instant checkbox feel)          |
| Auth            | Google sign-in (Socialite) with a two-email allowlist; Sanctum SPA session |
| Google APIs     | google/apiclient: Tasks API v1, Calendar API v3                            |
| Background work | Laravel scheduler via Cloudways cron; database queue driver                |
| Push            | Web Push (VAPID); the app is a PWA with a service worker                   |
| Deploy          | GitHub Actions builds, then rsyncs over SSH to Cloudways                   |
| Tests           | Pest for PHP; Vitest + Testing Library for components                      |

## Commands

```sh
composer dev          # PHP server, queue worker, logs and Vite together
php artisan test      # Pest
vendor/bin/pint       # format PHP
npm test              # Vitest
npm run typecheck
npm run lint
npm run format        # Prettier
npm run build
```

## Layout

Bothresources/js/main.tsx` is the Vite entry; `App.tsx` is the root component. Don't add a file
  whose name differs from another only by case: the repo is developed on Windows.
Bothresources/js/components/AppShell.tsx` is the frame around every signed-in page: the left
  rail (tablet and up), the bottom bar (phones) and the quick-add button. Pages live in
  `resources/js/pages/`; the Day, Week, Month, Quarter and Year views share `PeriodPage.tsx`.
Bothresources/js/api/` holds the fetch client and the TanStack Query hooks. Item changes are
  optimistic: the cache updates first and rolls back if the request fails.
Bothresources/scss/` holds the styles: `_tokens.scss` (colors, fonts, dark mode), `_shell.scss`
  (navigation and page frame) and `_components.scss`.

## Design system

- Colors and fonts are CSS custom properties on `:root` in `_tokens.scss`, with a second set
  under `[data-bs-theme='dark']`. The theme follows the device setting.
- Category colors come from the API. Wrap anything category-colored in an element with the
  `cat` class and set `--cat` inline; `--cat-strong` and `--cat-highlight` derive from it.
- Sections are `planner-card` boxes with an ink border, not shadows. Headings that name a
  category use `highlight-heading`. The hand-lettered display font is for titles only.
- Every category icon renders through `CategoryIcon`; checkable rows through `TaskRow`.
- Bootstrap supplies the grid, reset and utilities only. Don't use its components.
- A sheet that can grow long puts its buttons in `.sheet-actions`, which stays in sight at its bottom.
- Check new screens at 375, 768, 1280 and 1920 px wide, in light and dark mode.
Bothroutes/web.php` serves `/health` and Google sign-in under `/auth`, and falls through to the
  SPA for every other path. `routes/api.php` is the JSON API, all behind `auth:sanctum`.
Bothapp/Support/Period.php` and `resources/js/lib/period.ts` are twins. Their tests share the
  same cases; change both together.
Bothdocs/` holds the plan, deployment notes, Google API notes and inspiration images.

### Themes

The look is a theme, chosen per person in Settings and stored on the user (`users.theme`).
`resources/js/lib/theme.ts` lists them and sets `data-theme` on the root element; the blade
template applies the one remembered on the device before first paint. Light and dark are
separate: every theme has both and follows the device (`data-bs-theme`).

- **Fun** (`fun`, the default): the bullet-journal look described above. Its values are the
  tokens on `:root`.
- **Clean** (`clean`): a system-app look in `_theme-clean.scss`: system typeface, white cards
  on gray, hairlines, round checks, one blue tint. Category colors are the same in Fun and Clean.
- **My Theme** (`mine`): natural colors over a drawn scene or the person's own photo
  (`Backdrop.tsx`, `BackgroundController`), each widget tinted (`--widget`), large routine icons.

**Palettes** (`users.palette`, `_palettes.scss`) are apart from themes and recolor whichever is on:
they swap category colors by value, so a new color there must be added to `$cat-colors`.
Checked for contrast in light and dark; check any new hue the same way.

**Routine icons** (`lib/habitIcons.ts`, `Medallion.tsx`) are drawn from tokens, so every theme has
them. A habit without an icon or color of its own gets one from its name. A habit's color is exactly
its own in every theme, palette and mode: use `habitStyle` with `.cat.is-habit`, never `--cat`.

**Routines** are an advanced option (`users.routines_enabled`, off by default; `useRoutines`). Off,
habits are one list and a routine task is shown as an ordinary task; the data is kept.

A theme changes tokens first (`--fill`/`--on-fill` for solid controls, `--stroke` for outline
width, `--rule-style` for the rule between list rows, plus the colors and fonts) and reshapes
components second. Write new component styles against the tokens so both themes get them. To
add a theme, add it to `THEMES` in `theme.ts` and `User::THEMES`, and add a
`_theme-<id>.scss` partial.

## Data model notes

- Household data uses the `BelongsToHousehold` trait: a global scope limits every query to the
  signed-in user's household and new rows are stamped with it. In jobs and commands there is no
  signed-in user, so set `household_id` explicitly and filter by it yourself.
- "Both people" is a null user id: `items.assignee_user_id` and `rewards.beneficiary_user_id`.
- The person filter has four views (`PersonFilterContext`): **Default** (everything shared,
  but only your own Personal: the item endpoints take `own_health=1`), **Both** (everything), and
  one per person (theirs plus what belongs to both). A new Personal item
  defaults to its maker, or to the person on screen, never to both.
- Journal entries, weight, and the routine checklists and habits are always the signed-in
  person's own, whatever view is chosen. The Day and Week views fetch your own items a second
  time for the routines. Everything else is shared by the household.
- While one person's view is on screen, a new day task is assigned to that person
  (`useCreateItem`), so it doesn't vanish from the view it was added in.
- A task that is the other person's carries their initial in the Default and Both views
  (`OwnerTag`, `useTaskOwner`); your own tasks and ones for both never do. An event's owner is
  drawn in the Both view only (`useShowsOwners`). One person's view has no initials.
- Each person can hide, for themselves only, a calendar someone else in the household shows
  (`hidden_calendars`; `/api/events` leaves those calendars out for that viewer).
- A new person gets the first unused color from `User::PERSON_COLORS` (mirrored in
  `resources/js/api/session.ts`).
- Categories are seeded by a migration, so `migrate` alone sets up production.
- A repeating task is a series of ordinary items (`app/Services/RecurrenceService.php`). The
  first occurrence holds the RRULE and has no `recurrence_parent_id`; the rest point at it.
  `recurrence_date` is the date the rule produced an occurrence for and never changes, which is
  what stops a moved or deleted occurrence from being generated again. Occurrences exist 60
  days ahead, topped up by a daily scheduled job and whenever items are listed.
- Carrying a goal forward at a rollover copies it into the later period with
  `carried_from_item_id` set and marks the original `dropped`, so it stops counting against
  the period it left. A `period_reviews` row records that a household finished reviewing a
  period, even with items left open.
- A goal pulled from a larger period, and one placed in a smaller period or on a day, point at
  their source with `parent_item_id`. Finishing one offers to finish the source (`ParentPrompt`).
- A day's planning steps are in `components/plan/` and cover your own day. Check in and
  Morning are for today only. A workout added there is a task with `workout_routine_id`, and
  finishing that workout checks it off. `reminders` holds one person's choice for one task or
  event; without one, a task follows Settings and an event has no reminder.
- Plans work down one level at a time. While a year, quarter or month is planned, "Add to Plan" asks for a
  quarter, month or week (`PlanSheet`'s `within`), never a date. `PeriodBoard` shows those smaller periods with
  their goals, to drag or move between, in the Place step and on the Year, Quarter and Month views.
- A goal can repeat (`items.repeats_every`: quarter, month or week; `GoalRepeater`). It stays in its own period and
  each smaller period not yet over gets an ordinary goal with `parent_item_id` set to it. `RecurrenceService` is for day tasks only.
- "Start fresh" (`StartFresh.tsx`, `/api/brain-dump/take-back`) puts open items that came from the Brain Dump
  back in their boxes, deleting the planned item, its open copies and its Google task.
- The planning flow (`PlanPage.tsx`, `/plan/<key>`) covers days, weeks, months, quarters and years;
  `stepsFor` lists each one's steps. Except for a day, planning is done ahead, so a period view's button opens the
  following period (`periodToPlan`). Its copy names periods ("Week 45") rather than saying "this
  week", which would read wrong on the Sunday before.
- Habits belong to no category and to one person: the `own` scope on `Habit` hides everyone
  else's, and `ItemController` does the same for another person's routine tasks. They count
  equally with tasks in the Day view's ring.
- Habit streaks and 30-day completion are computed in `app/Support/HabitStats.php`: daily
  habits streak in days, habits with a weekly target in weeks that met it, and a day or week
  still under way never breaks a streak. The `habits` query key holds both lists of habits and
  the stats object, so cache updaters must check `Array.isArray` before mapping.
- Brain Dump buckets (Must Do, Could Do, Buy List, Contact List) are an enum, not categories. Each maps to a default category for
  "Add to Plan" (`BrainDumpBucket::defaultCategorySlug` on the server, `BUCKETS` in
  `resources/js/api/brainDump.ts`); keep the two in step. An item leaves the board when its
  `assigned_item_id` is set.
- A reward is earned when every linked task that still counts is done by the deadline, and
  expires if the deadline passes first (`app/Services/RewardEvaluator.php`). Dropped and deleted
  tasks stop counting. It is re-checked when a linked task changes, when rewards are listed or
  edited, and nightly. Earned, expired and claimed are final, except that giving an expired
  reward a later deadline reopens it. A reward can be saved with no tasks to assign later: until
  then its deadline is null, and it can't be earned or expire. It can be linked to goals of any period as
  well as tasks; until a deadline is picked, the sheet offers the end of the longest period chosen.
- The weight chart is hand-drawn SVG (`WeightChart.tsx`), sized to its container. Its line
  color is the `--chart-line` token, which was checked with the dataviz palette validator on
  both themes; re-run it if the color changes. Goals are drawn as neutral levels, not series.
- The wedding checklist (2026-12 to 2027-09) was imported by a migration as month goals with due
  dates, under quarter goals, under year goals. The wedding day is the last Wedding important date.
  New Wedding items, day tasks too, default to both people (`lib/categories.ts`, `ItemController`).
  Where nothing picks a category (Brain Dump, a week's day column) the fallback is Home, never Wedding.
- Wedding and Other are optional sections (`Category::OPTIONAL`, `OPTIONAL_SECTIONS` in
  `lib/categories.ts`), switched for the whole household in Settings
  (`households.hidden_categories`, a list of slugs). Off, what they hold is kept but left out:
  `/api/categories` skips them (`all=1` doesn't) and queries that list, count or remind use the
  `inShownCategories` scope, so a new query over items or important dates needs it too. Google
  Tasks keeps syncing a section that is off. `useSections` hides the Wedding page and menu entry.
- A goal can have a `due_date` (shown as "by Feb 28"). `/api/items?from&to` lists day tasks only,
  so a dated goal stays on its period's page and never shows up as a day task.
- The Wedding page (`/wedding`, in the nav after Brain Dump) is shared by both people;
  `lib/wedding.ts` does its arithmetic. `/reports/wedding`, where it started, redirects there.
- Pull-ups (`pull_up_entries`) hold the most done in one set each day, not a day's total: one number
  per person and day, entered at the top of the Workout page. The goal (20 by 2027-12-31 unless
  changed) is in `users.report_settings`, and the best set ever is what counts toward it.
- Reports (`/reports`, tabs Routines, Workouts, Pull-ups and Weight) are personal. The server returns the raw
  record (`ReportController`) and `resources/js/lib/reports.ts` does the arithmetic. A **full day**
  has every habit's circle checked, including habits with a weekly target; routine tasks don't
  count. One habit's completion can pass 100%; in a group, extra on one never offsets another.
  Weekly targets are in `users.report_settings`. Graphs are hand-drawn SVG in `components/reports/charts.tsx`, one series each.
- The exercise catalog is Free Exercise DB (public domain, no key), shipped in `database/data`,
  imported by a migration and refreshed monthly by `ExerciseCatalog`; photos load from jsDelivr.
  Custom exercises are rows with a `household_id`. Catalog rows are never deleted: history uses them.
- Workouts are personal and one is under way at a time. Starting one copies the last finished
  sets of each exercise, whichever routine they were in, plus any increase chosen
  (`WorkoutHistory`). A session saves as a whole; unsaved changes stay in localStorage until the
  server has them. Finishing drops sets that weren't checked off.
- An important date that repeats yearly is stored once; the API returns it with `occurs_on`
  for each year in the range asked for.
- Goal counts for the Quarter and Year views come from `/api/items/summary`, cached under the
  `item-summary` query key (not `items`, whose caches are lists that optimistic updates edit).
- Google sync lives in `app/Services/Google/`. It calls Google's REST APIs with Laravel's HTTP
  client (no `google/apiclient`), behind `GoogleTasksService`, `GoogleCalendarService` and
  `GoogleContactsService` so
  tests swap in `tests/Fakes/`. Tests forbid stray HTTP requests.
- Signing in grants no API access. Each person connects from Settings (`/auth/google/connect`),
  which asks for Tasks and read-only Contacts; `GoogleAccount::hasGranted()` is the check.
  A revoked grant sets `needs_reconnect` and sync stops until they reconnect.
- Only day-scope tasks sync, each to the Google list mapped to its category
  (`google_task_lists.category_id`), in the account of its assignee (its creator for "Both").
  A star is a `⭐ ` title prefix and a time is a first `⏰ 3:30 PM` notes line
  (`TaskFormat`). Saving an item marks it `dirty` and queues `PushItemToGoogle`; `google:sync`
  polls every five minutes; the newer side wins a conflict. Occurrences of a repeating task
  are sent seven days ahead. `TaskSync::pending()` is the one definition of "waiting to send".
- A Google task with no due date becomes a Brain Dump "Could Do" item that keeps its Google ids;
  adding it to the plan carries them onto the item, in the category of the list it came from.
- Calendar sync (`CalendarSync`) reads each calendar a person set to "Show events" into
  `events`, and the one set to "Meals from Chef" into `meal_entries` through `ChefMealParser`
  (format in `docs/chef-calendar-format.md`); that calendar is never written to. It asks Google
  for a window of days (60 back, 365 ahead) with repeating events expanded: changes every
  poll, the whole window once a day. There is no sync token.
- A meal slot Chef hasn't planned can hold a note typed in the planner: a `meal_entries` row
  with no Google ids (`source` is `note`). Reading a Chef meal for the same day and slot
  deletes the note, and a slot Chef has planned can't be written to (409). An unlabelled Chef
  meal counts as dinner (`MealEntry::slotsShownAs`).
- Events made in the planner go to their maker's primary Google calendar. An event is
  `editable` unless it is on a read-only calendar or is one occurrence of a repeating event.
  Timed events are stored in UTC, all-day events as first and last day (`ends_on` inclusive,
  unlike Google's). The API returns both people's events; the client filters by person and
  drops duplicates from a calendar both follow (`eventsFor` in `resources/js/api/events.ts`).
- An important date with `add_to_calendar` is mirrored as an all-day (yearly) Google event.
  Its occurrences are skipped when the calendar is read, so it isn't shown twice.
- A 403 from Google is a `GoogleAuthException` with `revoked: false`: the request was refused
  but reconnecting would not help. Calendar sync only asks to reconnect when `revoked`.
- Contacts' birthdays are `important_dates` rows with `source = google_contacts`, owned by the
  person whose contacts they are, shown to the household, read-only in the planner, and stored
  in year 1904 when the contact has no birth year.
- The app is installable: `public/manifest.webmanifest`, icons in `public/icons/` (all drawn from `logo.svg`, which is also the favicon and the mark in the rail; bump `CACHE` in `sw.js` when they change), and a
  hand-written service worker, `public/sw.js`, registered in production builds only. It tries
  the network first for pages and `GET /api/*` and falls back to what it kept, so the last
  pages opened can be read offline; hashed build assets are cache-first. Sign-out tells it to
  drop the kept API answers. Bump `CACHE` in `sw.js` to discard an old cache.
- Push notifications (`app/Services/Push/`): `ReminderPlanner` runs every minute and works
  out what is due from the current state, so nothing is scheduled ahead and a task that is
  moved or finished needs no cleanup. `PushNotifier::notifyOnce` records a key per reminder
  and person in `scheduled_notifications`, which is what keeps each to one send. Sending goes
  through the `PushSender` interface (`minishlink/web-push`; faked in tests). Preferences are
  JSON on the user, with defaults in `App\Support\NotificationPreferences`.
- The queue is the database driver, drained every minute by the scheduler (`routes/console.php`),
  so the server needs no worker process beyond the cron entry.
- On phones the document never scrolls: `.shell` is a screen-sized frame, the page scrolls
  inside `.shell-scroll`, and the bottom bar is the frame's last row. Nothing in the shell is
  `position: fixed` below the `md` breakpoint, because iOS leaves fixed elements where the
  keyboard pushed them in a Home Screen app (`useKeyboardRecovery` also undoes the page
  shift). From `md` up the document scrolls as usual. Don't read `window.scrollY` for page
  position; use the scroller. The frame's height is `100%` handed down from `<html>`, not a
  viewport unit: `dvh`/`lvh` count the status bar in an iOS Home Screen app and push the
  bottom bar partly off screen.
- The Day view's Schedule shows events only; its tasks are in their boxes. The Organize step of
  planning a day passes `Timeline` the tasks too, to drag them onto a time.
- On the Schedule, events lasting the whole day (all-day, or midnight to midnight)
  sit in a strip above the hours. Timed blocks each run the full width; one starting during
  another is laid over it and stepped in, and only blocks starting within half an hour of
  each other share the width (`layOut` in `Timeline.tsx`; the stylesheet does the arithmetic
  from `--depth`, `--column` and `--columns`).
- Tapping an event opens it to read (title, place, notes) before any editing. Google's notes
  can hold HTML; `plainText` reads them as text, and they are never put on the page as markup.
- Push is sent with `contentEncoding: aes128gcm`; the library's default is an older format
  Safari can't read. `WebPushSenderTest` runs the real library against a mock HTTP client
  (set `OPENSSL_CONF` to PHP's `extras/ssl/openssl.cnf` to run it on Windows).
- Scrolling containers that hold task rows need `position: relative`: Bootstrap's
  `visually-hidden` text is absolutely positioned and otherwise widens the whole page.
- On the Day view, tasks with a `routine` appear in the routine checklists and not in the
  category boxes. Every item editor goes through `ItemSheet`, opened with `useItemEditor()`.
- Controllers return models directly. Dates serialize as `YYYY-MM-DD`, item times as `HH:MM`.
- Tests run on SQLite locally; CI runs them again on MariaDB, which is what production uses.

## Conventions

- Timezone is America/New_York by default. Store datetimes in UTC, dates as DATE, and times as
  TIME in the user's local zone.
- Weeks start Monday (ISO weeks).
- Every user-facing list respects the person filter (Dustin / Elizabeth / Both).
- All Google calls go through service classes (`GoogleTasksService`, `GoogleCalendarService`,
  `GoogleContactsService`) behind interfaces so they can be mocked in tests.
- Never block the UI on Google; all pushes to Google are queued.
- Secrets live only in the server's `.env` and in GitHub Actions secrets. Never commit
  credentials or tokens.
- Small, focused commits; a branch and PR per phase; screenshots in each PR at mobile and
  desktop widths.
- When a requirement conflicts with live Google API behavior, stop and tell Dustin instead of
  inventing a workaround.
