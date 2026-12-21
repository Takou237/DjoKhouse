<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Setting extends Model
{
    protected $fillable = [
        'group',
        'key',
        'type',
        'value',
        'description',
        'updated_by',
    ];

    public function updatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    /**
     * Retourne la valeur typée du paramètre.
     */
    public function typedValue(): mixed
    {
        if ($this->value === null) {
            return null;
        }

        return match ($this->type) {
            'integer' => (int) $this->value,
            'boolean' => filter_var($this->value, FILTER_VALIDATE_BOOLEAN),
            'json' => json_decode($this->value, true),
            default => $this->value,
        };
    }

    public static function getValue(string $key, mixed $default = null): mixed
    {
        $setting = self::query()->where('key', $key)->first();

        return $setting ? $setting->typedValue() : $default;
    }

    public static function putValue(
        string $key,
        mixed $value,
        string $group = 'company',
        string $type = 'string',
        ?int $updatedBy = null,
        ?string $description = null,
    ): self {
        $serialized = match (true) {
            $value === null => null,
            $type === 'boolean' => $value ? '1' : '0',
            $type === 'json' => json_encode($value, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            default => (string) $value,
        };

        return self::query()->updateOrCreate(
            ['key' => $key],
            [
                'group' => $group,
                'type' => $type,
                'value' => $serialized,
                'description' => $description ?? self::query()->where('key', $key)->value('description'),
                'updated_by' => $updatedBy,
            ],
        );
    }
}
