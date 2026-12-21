<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Concerns\Archivable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class Client extends Model
{
    use Archivable, HasFactory;

    public const CATEGORIES = [
        'tenant',
        'owner',
        'buyer',
        'prospect',
        'guarantor',
        'supplier',
        'partner',
    ];

    protected $fillable = [
        'reference',
        'is_company',
        'categories',
        'display_name',
        'civility',
        'first_name',
        'last_name',
        'birth_date',
        'nationality',
        'profession',
        'employer',
        'monthly_income_xaf',
        'id_type',
        'id_number',
        'company_name',
        'legal_form',
        'rccm',
        'niu',
        'headquarters_address',
        'legal_representative',
        'phone',
        'email',
        'city',
        'address',
        'supplier_specialty',
        'payment_terms',
        'supplier_rating',
        'notes',
        'created_by',
        'archive_reason',
        'archived_by',
    ];

    protected function casts(): array
    {
        return [
            'is_company' => 'boolean',
            'categories' => 'array',
            'birth_date' => 'date:Y-m-d',
            'monthly_income_xaf' => 'integer',
            'supplier_rating' => 'integer',
        ];
    }

    public function contacts(): HasMany
    {
        return $this->hasMany(ClientContact::class)->orderByDesc('is_primary')->orderBy('id');
    }

    public function documents(): HasMany
    {
        return $this->hasMany(ClientDocument::class)->orderByDesc('id');
    }

    public function noteEntries(): HasMany
    {
        return $this->hasMany(ClientNote::class)->orderByDesc('occurred_at')->orderByDesc('id');
    }

    public function guarantors(): BelongsToMany
    {
        return $this->belongsToMany(self::class, 'client_guarantors', 'client_id', 'guarantor_id')
            ->withPivot(['id', 'relationship', 'notes'])
            ->withTimestamps();
    }

    public function propertiesOwned(): HasMany
    {
        return $this->hasMany(Property::class, 'owner_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
