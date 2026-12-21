<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('properties', 'parcel_geojson')) {
            Schema::table('properties', function (Blueprint $table): void {
                $table->json('parcel_geojson')->nullable()->after('longitude');
            });
        }

        Schema::create('service_locations', function (Blueprint $table): void {
            $table->id();
            $table->string('name', 180);
            $table->string('type', 40)->default('agency')->index(); // headquarters | agency | sales_office | warehouse | partner_office
            $table->string('city', 100)->index();
            $table->string('district', 120)->nullable();
            $table->string('address', 255)->nullable();
            $table->string('phone', 60)->nullable();
            $table->string('email', 160)->nullable();
            $table->decimal('latitude', 10, 7);
            $table->decimal('longitude', 10, 7);
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('service_locations');

        if (Schema::hasColumn('properties', 'parcel_geojson')) {
            Schema::table('properties', function (Blueprint $table): void {
                $table->dropColumn('parcel_geojson');
            });
        }
    }
};
