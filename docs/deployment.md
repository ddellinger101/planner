# Deployment

Pushing to `main` runs `.github/workflows/ci.yml`: test, build, rsync to Cloudways, migrate,
cache, then a health check: `php8.3 artisan app:check` on the server, and the same two pages from
outside at https://plan.dustindellinger.com. Cloudways' bot protection sometimes answers the outside
check with a "being verified" page; that shows as a warning on the run and doesn't fail the deploy.

## One-time Cloudways setup

1. **Create the application.** In the Select Application list choose **Custom App**, under the
   PHP heading, and name it `planner`. Don't choose Laravel: that entry installs Laravel 10.11,
   and this project is on Laravel 13.
2. **PHP version.** Server > Settings & Packages > Packages: PHP 8.3 or newer. This setting is
   server-wide, so check that the other applications on the server run on it.
3. **Domain and SSL.** Application > Domain Management: add `plan.dustindellinger.com` as the
   primary domain and point its DNS A record at the server. Then SSL Certificate > Let's Encrypt.
   Turn on HTTPS redirection.
4. **Webroot.** Application > Application Settings > General > Webroot: `public_html/public`.
5. **`public_html` contents.** Nothing to do. The first deploy replaces whatever Cloudways put
   there (rsync runs with `--delete`), except `.env` and `storage/`.
6. **SSH access.** Application > Access Details > Application Credentials: create an SSH user
   for this application and enable SSH access for it in Application Settings. Add the public
   half of a new key pair (`ssh-keygen -t ed25519 -f planner_deploy`) under SSH Keys. Deploying
   as the application user keeps file ownership correct; deploying as the master user means
   running "Reset Permissions" after every deploy.
7. **`.env` on the server**, in `public_html/.env`:

    ```ini
    APP_NAME="My Planner"
    APP_ENV=production
    APP_KEY=            # php artisan key:generate --show
    APP_DEBUG=false
    APP_URL=https://plan.dustindellinger.com

    DB_CONNECTION=mysql
    DB_HOST=127.0.0.1
    DB_PORT=3306
    DB_DATABASE=        # Application > Access Details > MySQL Access
    DB_USERNAME=
    DB_PASSWORD=

    SESSION_DRIVER=database
    SESSION_SECURE_COOKIE=true
    CACHE_STORE=database
    QUEUE_CONNECTION=database

    GOOGLE_CLIENT_ID=
    GOOGLE_CLIENT_SECRET=
    PLANNER_ALLOWED_EMAILS=dustindellinger@gmail.com,<Elizabeth's address>
    PLANNER_HOUSEHOLD_NAME="Our Planner"
    PLANNER_CONTACT_EMAIL=          # shown on the public /privacy and /terms pages
    ```

8. **Cron.** Application > Cron Job Management > Advanced:

    ```
    * * * * * cd /home/master/applications/qbphznqzbn/public_html && /usr/bin/php8.3 artisan schedule:run >> /dev/null 2>&1
    ```

Use `php8.3` explicitly on the server's command line: the default `php` there is 8.2, while the
application's web pool runs 8.3. The same goes for Chef's queue cron on this server: run with
`/usr/bin/php` it fails on every tick, and meals stop reaching the Menu calendar.

## Google Cloud setup

In the Google Cloud project that holds the OAuth client:

1. **APIs & Services > Library**: enable **Google Tasks API**, **Google Calendar API** and
   **People API** (the one behind Contacts).
2. **Google Auth Platform > Data Access**: add the scopes `.../auth/tasks`,
   `.../auth/calendar.events`, `.../auth/calendar.readonly` and `.../auth/contacts.readonly`.
3. **Audience**: while the app is in "Testing", add both people as test users. In that mode
   Google expires the saved access after seven days, and the planner then asks to reconnect;
   publishing the app ("In production") stops that. With these scopes Google shows an
   "unverified app" warning that each person clicks through once.

Then each person opens Settings in the planner and chooses **Connect Google**, ticking every
box on Google's screen. Someone who connected before a scope was added uses **Connect again**
in Settings to grant it.

Under Calendars in Settings, each person chooses which of their calendars to show. Whoever
has the calendar Chef writes to sets it to **Meals from Chef**; see
[chef-calendar-format.md](chef-calendar-format.md). Nothing needs adding to `.env`. Sync runs from the cron entry above:
it polls Google every five minutes and sends queued changes every minute.

The first sync imports each mapped list's open tasks. A task that already exists both in the
planner and in Google is not matched up, so it appears twice; delete one copy.

## Push notifications

Notifications are signed with a pair of keys that live only in the server's `.env`.

1. Over SSH, in `public_html`, run:

    ```
    php8.3 artisan push:keys
    ```

2. Paste the three lines it prints into `.env`, changing `VAPID_SUBJECT` to
   `mailto:` followed by your own address (the push services use it only to reach whoever
   runs the sender).
3. Run `php8.3 artisan optimize` so the new settings are read, or redeploy.

Then each person opens Settings on each phone or computer and chooses **Turn on for this
device**. On an iPhone or iPad the planner has to be added to the Home Screen first (Share >
Add to Home Screen) and opened from there; this needs iOS 16.4 or later.

Reminders are sent by the same cron entry as everything else, once a minute. Generating new
keys later signs every device out of notifications, so keep the first pair.

## GitHub settings

Repository > Settings > Secrets and variables > Actions.

| Kind     | Name                 | Value                                                                    |
| -------- | -------------------- | ------------------------------------------------------------------------ |
| Secret   | `CLOUDWAYS_SSH_HOST` | The server's public IP                                                   |
| Secret   | `CLOUDWAYS_SSH_USER` | The application SSH user from step 6                                     |
| Secret   | `CLOUDWAYS_SSH_KEY`  | The private half of the deploy key                                       |
| Secret   | `CLOUDWAYS_APP_PATH` | Absolute path to `public_html` (run `pwd` there over SSH), no trailing slash |

The deploy job runs in the GitHub environment named `production`, so the secrets can be
stored either there or at the repository level.

## What a deploy leaves alone

`.env`, `storage/` and the `public/storage` symlink are excluded from the sync, so sessions,
logs and uploads survive each deploy.
