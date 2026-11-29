<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * The exercise catalog: Free Exercise DB, which is public domain and needs no
 * key (https://github.com/yuhonas/free-exercise-db). A copy ships with the app
 * and a monthly job picks up what has been added or corrected since.
 */
class ExerciseCatalog
{
    public const SOURCE = 'free-exercise-db';

    public const BASE_URL = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main';

    public function importBundled(): int
    {
        return $this->import(json_decode(
            (string) file_get_contents(database_path('data/exercises.json')), true, flags: JSON_THROW_ON_ERROR,
        ));
    }

    public function refresh(): int
    {
        $rows = Http::timeout(30)->get(self::BASE_URL.'/dist/exercises.json')->throw()->json();

        if (! is_array($rows) || count($rows) < 100) {
            throw new RuntimeException('The exercise catalog came back incomplete; keeping the one we have.');
        }

        return $this->import($rows);
    }

    /**
     * Add or update catalog rows. Nothing is ever removed: someone's history
     * may point at it.
     *
     * @param  list<array<string, mixed>>  $rows
     */
    private function import(array $rows): int
    {
        $now = now();

        $clean = collect($rows)
            ->filter(fn ($row) => is_array($row)
                && is_string($row['id'] ?? null)
                && preg_match('/^[\w.\-]{1,100}$/', $row['id'])
                && is_string($row['name'] ?? null)
                && is_string($row['primaryMuscles'][0] ?? null))
            ->map(fn (array $row) => [
                'source' => self::SOURCE,
                'source_id' => $row['id'],
                'name' => mb_substr($row['name'], 0, 255),
                'category' => self::word($row['category'] ?? null, 40),
                'force' => self::word($row['force'] ?? null, 20),
                'level' => self::word($row['level'] ?? null, 20),
                'mechanic' => self::word($row['mechanic'] ?? null, 20),
                'equipment' => self::word($row['equipment'] ?? null, 40),
                'muscle' => self::word($row['primaryMuscles'][0], 40),
                'secondary_muscles' => json_encode($row['secondaryMuscles'] ?? []),
                'instructions' => json_encode($row['instructions'] ?? []),
                'images' => json_encode(array_values(array_filter(
                    $row['images'] ?? [],
                    fn ($path) => is_string($path) && preg_match('#^[\w.\-]+/[\w.\-]+\.(jpg|png|webp)$#', $path),
                ))),
                'created_at' => $now,
                'updated_at' => $now,
            ]);

        foreach ($clean->chunk(50) as $chunk) {
            DB::table('exercises')->upsert($chunk->values()->all(), ['source', 'source_id'], [
                'name', 'category', 'force', 'level', 'mechanic', 'equipment', 'muscle',
                'secondary_muscles', 'instructions', 'images', 'updated_at',
            ]);
        }

        return $clean->count();
    }

    private static function word(mixed $value, int $length): ?string
    {
        return is_string($value) && $value !== '' ? mb_substr($value, 0, $length) : null;
    }
}
