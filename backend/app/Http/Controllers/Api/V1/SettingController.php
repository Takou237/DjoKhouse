<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Setting;
use App\Models\User;
use App\Support\AuditLogger;
use App\Support\PrivateStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

final class SettingController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($actor->can('settings.view') || $actor->can('settings.manage'), 403);

        $rows = Setting::query()->orderBy('group')->orderBy('key')->get();

        $grouped = [];
        $flat = [];
        $assets = [
            'logo_url' => null,
            'stamp_url' => null,
        ];

        foreach ($rows as $row) {
            $value = $row->typedValue();
            $grouped[$row->group][$row->key] = [
                'key' => $row->key,
                'group' => $row->group,
                'type' => $row->type,
                'value' => $value,
                'description' => $row->description,
                'updated_at' => $row->updated_at?->toIso8601String(),
            ];
            $flat[$row->key] = $value;

            if ($row->key === 'company.logo_path' && is_string($value) && $value !== '') {
                $assets['logo_url'] = PrivateStorage::temporaryUrl(config('filesystems.default', 'local'), $value, 30);
            }
            if ($row->key === 'company.stamp_path' && is_string($value) && $value !== '') {
                $assets['stamp_url'] = PrivateStorage::temporaryUrl(config('filesystems.default', 'local'), $value, 30);
            }
        }

        return response()->json([
            'settings' => $flat,
            'grouped' => $grouped,
            'assets' => $assets,
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($actor->can('settings.manage'), 403);

        $data = $request->validate([
            'settings' => ['required', 'array', 'min:1'],
            'settings.*.key' => ['required', 'string', 'max:128'],
            'settings.*.value' => ['nullable'],
        ]);

        $changes = [];

        DB::transaction(function () use ($data, $actor, &$changes): void {
            foreach ($data['settings'] as $item) {
                $key = (string) $item['key'];
                // Les fichiers passent uniquement par l'endpoint uploadAsset sécurisé
                if (in_array($key, ['company.logo_path', 'company.stamp_path'], true)) {
                    continue;
                }

                $existing = Setting::query()->where('key', $key)->first();
                if (! $existing) {
                    continue;
                }

                $before = $existing->typedValue();
                $newValue = $item['value'] ?? null;

                $updated = Setting::putValue(
                    key: $key,
                    value: $newValue,
                    group: $existing->group,
                    type: $existing->type,
                    updatedBy: $actor->id,
                    description: $existing->description,
                );

                $after = $updated->typedValue();
                if ($before !== $after) {
                    $changes[$key] = ['before' => $before, 'after' => $after];
                }
            }
        });

        if ($changes !== []) {
            AuditLogger::log(
                'settings_updated',
                'Mise à jour des paramètres DjoKhouse',
                null,
                $actor,
                ['changes' => $changes],
                $request,
                'settings',
            );
        }

        return $this->index($request);
    }

    public function uploadAsset(Request $request, string $asset): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        abort_unless($actor->can('settings.manage'), 403);
        abort_unless(in_array($asset, ['logo', 'stamp'], true), 404);

        $request->validate([
            'file' => ['required', 'file', 'max:5120'], // 5 Mo max
        ]);

        $settingKey = $asset === 'logo' ? 'company.logo_path' : 'company.stamp_path';

        try {
            $stored = PrivateStorage::store(
                file: $request->file('file'),
                directory: 'branding',
                allowedMimes: ['image/png', 'image/jpeg', 'image/webp'],
                maxBytes: 5 * 1024 * 1024,
            );
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'code' => 'INVALID_FILE',
            ], 422);
        }

        Setting::putValue(
            key: $settingKey,
            value: $stored['path'],
            group: 'company',
            type: 'file',
            updatedBy: $actor->id,
        );

        AuditLogger::log(
            'settings_asset_uploaded',
            "Mise à jour du visuel {$asset}",
            null,
            $actor,
            [
                'asset' => $asset,
                'original_name' => $stored['original_name'],
                'mime_type' => $stored['mime_type'],
                'size_bytes' => $stored['size_bytes'],
            ],
            $request,
            'settings',
        );

        return response()->json([
            'asset' => $asset,
            'path' => $stored['path'],
            'url' => PrivateStorage::temporaryUrl($stored['disk'], $stored['path'], 30),
        ]);
    }
}
