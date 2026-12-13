<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * The wedding checklist from "Our Wedding — Planning Plan" (Google Drive,
 * Wedding folder), counted back from Saturday, August 21, 2027.
 *
 * Each checklist line is a month goal with a due date, under a quarter goal,
 * under a year goal, so it shows on the Year, Quarter and Month pages and
 * finishing the last one offers to finish the one above. Everything belongs to
 * both people. The wedding day itself is an important date in Wedding, which
 * the Wedding report counts down to.
 */
return new class extends Migration
{
    private const YEAR_2026 = 'Book the venue and start planning the wedding';

    private const YEAR_2027 = 'Get married on August 21';

    /** Quarter goals, and the year goal each one serves. */
    private const QUARTERS = [
        '2026-Q4' => ['Book SoundPlex, set the budget and lock the guest list', '2026'],
        '2027-Q1' => ['Book the photographer, caterer, music and officiant; save-the-dates out', '2027'],
        '2027-Q2' => ['Rings, outfits, cake and decor sorted; invitations out by June 1', '2027'],
        '2027-Q3' => ['RSVPs in, marriage license, final details, and the wedding', '2027'],
    ];

    /** Month => [title, due date, notes]. */
    private const MONTHS = [
        '2026-12' => [
            ['Get SoundPlex’s final pricing, then book it (the ceremony is there too)', '2026-12-31', 'SoundPlex Studios, (609) 697-2077. Ask the venue questions in the plan before signing.'],
            ['Set the all-in budget ceiling', '2026-12-31', null],
            ['Decide the kids policy and lock the guest list at 80 or fewer', '2026-12-31', null],
            ['Decide which vendors we need, based on what SoundPlex includes', '2026-12-31', null],
        ],
        '2027-01' => [
            ['Research and book a photographer for 3–4 hours', '2027-01-31', null],
            ['Book a caterer and bar service, if SoundPlex allows outside vendors', '2027-01-31', 'Ask for a quote on food stations, not plated meals.'],
            ['Research officiants, or pick a friend to get ordained', '2027-01-31', null],
            ['Start the free wedding website on The Knot with the date and venue', '2027-01-31', null],
            ['Collect guest addresses and contact info', '2027-01-31', null],
        ],
        '2027-02' => [
            ['Send save-the-dates, printed or digital', '2027-02-28', 'Late August is vacation season, so get them out by the end of February.'],
            ['Share the website with guests and add a cash fund or registry', '2027-02-28', null],
            ['Book music: a band, a DJ or a musician', '2027-02-28', 'Ask whether SoundPlex’s engineer runs sound.'],
            ['Book the officiant', '2027-02-28', null],
            ['Optional: hotel block near Cherry Hill and our wedding-night room', '2027-02-28', null],
        ],
        '2027-03' => [
            ['Choose wedding rings', '2027-03-31', null],
            ['Buy our outfits and schedule any alterations', '2027-03-31', null],
            ['Book dessert and the cake', '2027-03-31', 'A vintage cake with painted flowers, a white cake with raspberries, or a tower of mini cakes.'],
            ['Book hair and makeup, if wanted', '2027-03-31', null],
        ],
        '2027-04' => [
            ['Price the decor from the Pinterest board', '2027-04-30', 'Candles, flowers, ceiling draping, lanterns, frames, and a champagne tower if we want one.'],
            ['Order rentals or a photo booth only for what the venue doesn’t cover', '2027-04-30', null],
            ['Order invitations, or go digital, and buy stamps', '2027-04-30', null],
        ],
        '2027-05' => [
            ['Turn on RSVPs on the website', '2027-05-31', null],
            ['Plan the menu, drink stations and late-night snacks with the caterer', '2027-05-31', null],
            ['Order hand fans and other guest touches', '2027-05-31', null],
        ],
        '2027-06' => [
            ['Send invitations, with RSVPs due July 16', '2027-06-01', null],
            ['Plan the ceremony, or schedule the legal signing beforehand', '2027-06-30', null],
        ],
        '2027-07' => [
            ['Invite the C List if A and B RSVPs leave room', '2027-07-10', null],
            ['Chase missing RSVPs', '2027-07-23', 'RSVPs were due July 16.'],
            ['Finalize the ceremony outline and line up the day-of point person', '2027-07-31', null],
            ['Pack a day-of emergency kit', '2027-07-31', null],
            ['Apply for the marriage license (bring the divorce decrees)', '2027-07-30', 'Apply between about July 23 and August 13: it is issued 72 hours after applying and is valid for 30 days. $28, with ID and proof of residency.'],
        ],
        '2027-08' => [
            ['Give the final headcount to SoundPlex and the caterer', '2027-08-11', null],
            ['Confirm payments and arrival times with every vendor; fill tip envelopes', '2027-08-14', null],
            ['Send song requests to the music and a shot list to the photographer', '2027-08-14', null],
            ['Write toasts and hand the run-of-show to the point person', '2027-08-18', null],
            ['Relax', '2027-08-20', 'August 19–20.'],
            ['Get married!', '2027-08-21', 'Saturday, August 21, at SoundPlex Studios.'],
        ],
        '2027-09' => [
            ['Send thank-you cards', '2027-09-30', null],
            ['Review our vendors', '2027-09-30', null],
        ],
    ];

    public function up(): void
    {
        $wedding = DB::table('categories')->where('slug', 'wedding')->value('id');

        if ($wedding === null) {
            return;
        }

        foreach (DB::table('households')->pluck('id') as $household) {
            $maker = DB::table('users')->where('household_id', $household)->orderBy('id')->value('id');
            $imported = DB::table('items')
                ->where('household_id', $household)
                ->where('category_id', $wedding)
                ->where('title', self::YEAR_2027)
                ->exists();

            if ($maker === null || $imported) {
                continue;
            }

            DB::transaction(fn () => $this->import($household, $maker, $wedding));
        }
    }

    private function import(int $household, int $maker, int $wedding): void
    {
        $add = fn (string $scope, string $key, string $title, ?string $due, ?string $notes, ?int $parent, int $sort) => DB::table('items')->insertGetId([
            'household_id' => $household,
            'created_by' => $maker,
            'assignee_user_id' => null,
            'category_id' => $wedding,
            'title' => $title,
            'notes' => $notes,
            'scope' => $scope,
            'period_key' => $key,
            'due_date' => $due,
            'starred' => false,
            'status' => 'open',
            'parent_item_id' => $parent,
            'sort' => $sort,
            'source' => 'app',
            'sync_state' => 'clean',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $years = [
            '2026' => $add('year', '2026', self::YEAR_2026, '2026-12-31', null, null, 0),
            '2027' => $add('year', '2027', self::YEAR_2027, '2027-08-21', 'SoundPlex Studios, 6713 Rudderow Ave, Pennsauken.', null, 0),
        ];

        $quarters = [];

        foreach (self::QUARTERS as $key => [$title, $year]) {
            $quarters[$key] = $add('quarter', $key, $title, null, null, $years[$year], 0);
        }

        foreach (self::MONTHS as $month => $tasks) {
            [$year, $number] = explode('-', $month);
            $quarter = $year.'-Q'.(intdiv((int) $number - 1, 3) + 1);

            foreach ($tasks as $sort => [$title, $due, $notes]) {
                $add('month', $month, $title, $due, $notes, $quarters[$quarter], $sort);
            }
        }

        DB::table('important_dates')->insert([
            'household_id' => $household,
            'title' => 'Our wedding day',
            'date' => '2027-08-21',
            'repeats_yearly' => false,
            'category_id' => $wedding,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        // The imported goals are ordinary goals by now; they stay.
    }
};
