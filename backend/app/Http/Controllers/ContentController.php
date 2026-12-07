<?php

namespace App\Http\Controllers;

use App\Models\AdhkarSet;
use App\Models\Announcement;
use App\Models\Book;
use App\Models\Category;
use App\Models\DhikrItem;
use App\Models\Hadith;
use App\Models\VirtueRule;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Public, read-only content in the same shape as the JSON files the PWA ships with.
 * Only published / verified / disputed rows are returned — never drafts, pending or rejected content.
 */
class ContentController extends Controller
{
    public function version(): JsonResponse
    {
        return response()->json(['contentVersion' => DB::table('content_versions')->latest('id')->value('version')]);
    }

    public function bundle(): JsonResponse
    {
        $version = DB::table('content_versions')->latest('id')->value('version') ?? 'none';
        $payload = Cache::remember("content-bundle:$version", 3600, function () use ($version) {
            $cat = fn (string $g) => Category::where('group', $g)->get()->map(fn ($c) => ['id' => substr($c->id, strlen($g) + 1), 'title' => $c->title])->values();

            return [
                'adhkar' => [
                    'contentVersion' => $version,
                    'categories' => $cat('item'),
                    'duaCategories' => $cat('dua'),
                    'virtueCategories' => $cat('virtue'),
                    'sets' => AdhkarSet::all(['id', 'title', 'time', 'icon', 'items']),
                    'items' => DhikrItem::visible()->get()->map->toClient()->values(),
                ],
                'hadiths' => [
                    'contentVersion' => $version,
                    'books' => Book::all(['id', 'name', 'author', 'numbering', 'url']),
                    'hadiths' => Hadith::visible()->get()->map->toClient()->values(),
                ],
                'rules' => [
                    'contentVersion' => $version,
                    'rules' => VirtueRule::visible()->get()->map->toClient()->values(),
                ],
            ];
        });

        return response()->json($payload)->header('Cache-Control', 'public, max-age=600');
    }

    public function announcements(): JsonResponse
    {
        return response()->json(['announcements' => Announcement::current()->latest()->limit(3)->get(['id', 'text', 'created_at'])]);
    }
}
