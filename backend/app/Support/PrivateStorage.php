<?php

declare(strict_types=1);

namespace App\Support;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use InvalidArgumentException;

/**
 * Stockage documentaire privé sécurisé (hors racine publique) + URLs signées temporaires.
 */
final class PrivateStorage
{
    /**
     * @var list<string>
     */
    public const DEFAULT_ALLOWED_MIMES = [
        'application/pdf',
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ];

    public const DEFAULT_MAX_BYTES = 20 * 1024 * 1024; // 20 Mo

    /**
     * Stocke un fichier de manière sécurisée avec validation MIME réelle et nom UUID.
     *
     * @param  list<string>|null  $allowedMimes
     * @return array{disk:string, path:string, original_name:string, mime_type:string, size_bytes:int}
     */
    public static function store(
        UploadedFile $file,
        string $directory,
        ?array $allowedMimes = null,
        int $maxBytes = self::DEFAULT_MAX_BYTES,
        ?string $disk = null,
    ): array {
        $allowed = $allowedMimes ?? self::DEFAULT_ALLOWED_MIMES;
        $realMime = (string) $file->getMimeType();

        if (! in_array($realMime, $allowed, true)) {
            throw new InvalidArgumentException("Forbidden MIME type: {$realMime}");
        }

        if ($file->getSize() > $maxBytes) {
            throw new InvalidArgumentException('File exceeds maximum allowed size.');
        }

        $targetDisk = $disk ?? config('filesystems.default', 'local');
        $safeExtension = strtolower($file->guessExtension() ?: $file->getClientOriginalExtension() ?: 'bin');
        $filename = Str::uuid()->toString().'.'.$safeExtension;
        $cleanDir = trim($directory, '/');

        $path = Storage::disk($targetDisk)->putFileAs($cleanDir, $file, $filename, [
            'visibility' => 'private',
        ]);

        return [
            'disk' => $targetDisk,
            'path' => (string) $path,
            'original_name' => $file->getClientOriginalName(),
            'mime_type' => $realMime,
            'size_bytes' => (int) $file->getSize(),
        ];
    }

    /**
     * Retourne une URL signée temporaire (S3/MinIO natif ou route signée Laravel pour disque local).
     */
    public static function temporaryUrl(string $disk, string $path, int $minutes = 15): string
    {
        $expiration = now()->addMinutes($minutes);

        if ($disk === 's3') {
            return Storage::disk($disk)->temporaryUrl($path, $expiration);
        }

        return URL::temporarySignedRoute('api.v1.files.download', $expiration, [
            'disk' => $disk,
            'path' => base64_encode($path),
        ]);
    }
}
