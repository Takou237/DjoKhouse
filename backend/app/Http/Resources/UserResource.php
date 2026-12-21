<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin User */
final class UserResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'phone' => $this->phone,
            'job_title' => $this->job_title,
            'commercial_zone_id' => $this->commercial_zone_id,
            'commercial_zone_name' => $this->relationLoaded('commercialZone') ? $this->commercialZone?->name : null,
            'service_location_id' => $this->service_location_id,
            'service_location_name' => $this->relationLoaded('serviceLocation') ? $this->serviceLocation?->name : null,
            'project_id' => $this->project_id,
            'project_name' => $this->relationLoaded('project') ? $this->project?->title : null,
            'locale' => $this->locale,
            'is_active' => $this->is_active,
            'roles' => $this->getRoleNames()->values()->all(),
            'direct_permissions' => $this->getDirectPermissions()->pluck('name')->values()->all(),
            'permissions' => $this->getAllPermissions()->pluck('name')->values()->all(),
            'two_factor_enabled' => $this->hasTwoFactorEnabled(),
            'two_factor_required' => $this->requiresTwoFactor(),
            'last_login_at' => $this->last_login_at?->toIso8601String(),
            'last_login_ip' => $this->last_login_ip,
            'is_locked' => $this->isLocked(),
            'locked_until' => $this->locked_until?->toIso8601String(),
            'archive_reason' => $this->archive_reason,
            'archived_by' => $this->archived_by,
            'deleted_at' => $this->deleted_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
