<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/** The photo a person puts behind My Theme. It is private: only they can fetch it. */
class BackgroundController extends Controller
{
    private const TYPES = ['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'];

    public function show(Request $request): Response
    {
        $name = $request->user()->background_photo;

        abort_unless($name !== null && Storage::disk('local')->exists($this->path($name)), 404);

        return response(Storage::disk('local')->get($this->path($name)), 200, [
            'Content-Type' => self::TYPES[pathinfo($name, PATHINFO_EXTENSION)],
            'X-Content-Type-Options' => 'nosniff',
            // The address changes with the photo, so a copy never goes stale.
            'Cache-Control' => 'private, max-age=31536000',
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'photo' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:8192', 'dimensions:max_width=6000,max_height=6000'],
        ]);

        $user = $request->user();
        $photo = $request->file('photo');
        $extension = array_search($photo->getMimeType(), self::TYPES, true);
        $name = $user->id.'-'.Str::random(24).'.'.$extension;
        $old = $user->background_photo;

        abort_unless($photo->storeAs('backgrounds', $name, 'local') !== false, 500, 'The photo could not be saved.');
        $user->update(['background' => 'photo', 'background_photo' => $name]);

        if ($old !== null) {
            Storage::disk('local')->delete($this->path($old));
        }

        return app(MeController::class)->show($request);
    }

    public function destroy(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->background_photo !== null) {
            Storage::disk('local')->delete($this->path($user->background_photo));
        }

        $user->update([
            'background_photo' => null,
            'background' => $user->background === 'photo' ? 'hills' : $user->background,
        ]);

        return app(MeController::class)->show($request);
    }

    private function path(string $name): string
    {
        return "backgrounds/{$name}";
    }
}
