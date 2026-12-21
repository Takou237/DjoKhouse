<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Concerns\Archivable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class LandDossier extends Model
{
    use Archivable, HasFactory;

    public const LEGAL_STATUSES = [
        'tf_established',
        'subdivision_in_progress',
        'registration_in_progress',
        'abandonment_cert',
        'sale_convention',
    ];

    public const DEVELOPMENT_STAGES = [
        'acquisition',
        'subdivision_study',
        'demarcation_vrd',
        'marketing',
        'notarial_closing',
        'delivered',
    ];

    public const NOTARY_STEPS = [
        'technical_file',
        'urbanism_cert',
        'sale_deed',
        'dgi_registration',
        'mutation_tf',
        'title_withdrawn',
    ];

    protected $fillable = [
        'reference',
        'property_id',
        'title',
        'land_title_number',
        'lot_number',
        'conservation_office',
        'area_sqm',
        'legal_status',
        'development_stage',
        'notary_name',
        'notary_phone',
        'notary_step',
        'encumbrances',
        'boundary_geojson',
        'acquisition_price_xaf',
        'notes',
        'created_by',
        'archive_reason',
        'archived_by',
    ];

    protected function casts(): array
    {
        return [
            'area_sqm' => 'float',
            'boundary_geojson' => 'array',
            'acquisition_price_xaf' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<Property, $this>
     */
    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
