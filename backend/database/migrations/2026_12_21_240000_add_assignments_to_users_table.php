<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->foreignId('commercial_zone_id')
                ->nullable()
                ->after('job_title')
                ->constrained('commercial_zones')
                ->nullOnDelete();

            $table->foreignId('service_location_id')
                ->nullable()
                ->after('commercial_zone_id')
                ->constrained('service_locations')
                ->nullOnDelete();

            $table->foreignId('project_id')
                ->nullable()
                ->after('service_location_id')
                ->constrained('projects')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('commercial_zone_id');
            $table->dropConstrainedForeignId('service_location_id');
            $table->dropConstrainedForeignId('project_id');
        });
    }
};
