<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Concerns\Archivable;
use App\Support\RolesAndPermissions;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Activitylog\LogOptions;
use Spatie\Activitylog\Traits\LogsActivity;
use Spatie\Permission\Traits\HasRoles;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use Archivable, HasApiTokens, HasFactory, HasRoles, LogsActivity, Notifiable;

    protected string $guard_name = 'web';

    protected $attributes = [
        'is_active' => true,
        'locale' => 'fr',
        'failed_login_attempts' => 0,
    ];

    protected $fillable = [
        'name',
        'email',
        'phone',
        'job_title',
        'commercial_zone_id',
        'service_location_id',
        'project_id',
        'locale',
        'is_active',
        'password',
    ];

    protected $hidden = [
        'password',
        'remember_token',
        'two_factor_secret',
        'two_factor_recovery_codes',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'two_factor_secret' => 'encrypted',
            'two_factor_recovery_codes' => 'encrypted:array',
            'two_factor_confirmed_at' => 'datetime',
            'last_login_at' => 'datetime',
            'locked_until' => 'datetime',
            'failed_login_attempts' => 'integer',
        ];
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly([
                'name',
                'email',
                'phone',
                'job_title',
                'commercial_zone_id',
                'service_location_id',
                'project_id',
                'locale',
                'is_active',
                'archive_reason',
            ])
            ->logOnlyDirty()
            ->dontSubmitEmptyLogs()
            ->useLogName('users');
    }

    /**
     * @return BelongsTo<CommercialZone, $this>
     */
    public function commercialZone(): BelongsTo
    {
        return $this->belongsTo(CommercialZone::class);
    }

    /**
     * @return BelongsTo<ServiceLocation, $this>
     */
    public function serviceLocation(): BelongsTo
    {
        return $this->belongsTo(ServiceLocation::class);
    }

    /**
     * @return BelongsTo<Project, $this>
     */
    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function hasTwoFactorEnabled(): bool
    {
        return $this->two_factor_secret !== null && $this->two_factor_confirmed_at !== null;
    }

    public function requiresTwoFactor(): bool
    {
        if (! config('djokhouse.two_factor_enforced', false)) {
            return false;
        }

        return $this->hasAnyRole(RolesAndPermissions::TWO_FACTOR_REQUIRED_ROLES);
    }

    public function isLocked(): bool
    {
        return $this->locked_until !== null && $this->locked_until->isFuture();
    }

    public function primaryRoleName(): ?string
    {
        return $this->roles->first()?->name;
    }
}
