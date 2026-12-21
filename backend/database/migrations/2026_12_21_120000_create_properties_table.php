<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('properties', function (Blueprint $table): void {
            $table->id();
            $table->string('reference', 40)->unique();
            $table->foreignId('parent_id')->nullable()->constrained('properties')->nullOnDelete();
            $table->string('name', 180);
            $table->string('ownership_type', 20)->default('own')->index(); // own | mandate
            $table->unsignedBigInteger('owner_id')->nullable()->index(); // FK clients (Phase 1.4)
            $table->string('owner_name', 180)->nullable();
            $table->string('property_type', 32)->index(); // land | house | building | apartment | commercial | warehouse | parking
            $table->string('status', 32)->default('available')->index(); // 8 statuts
            $table->string('city', 100)->index();
            $table->string('neighborhood', 120)->nullable()->index();
            $table->string('landmark', 255)->nullable();
            $table->string('address', 255)->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->decimal('area_sqm', 10, 2)->nullable();
            $table->unsignedSmallInteger('rooms')->nullable();
            $table->unsignedSmallInteger('bedrooms')->nullable();
            $table->unsignedSmallInteger('bathrooms')->nullable();
            $table->string('floor', 32)->nullable();
            $table->json('amenities')->nullable();
            $table->unsignedBigInteger('reference_rent_xaf')->nullable();
            $table->unsignedBigInteger('reference_sale_price_xaf')->nullable();
            $table->unsignedBigInteger('monthly_charges_xaf')->nullable();
            $table->string('land_title_number', 120)->nullable();
            $table->text('description')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('archive_reason')->nullable();
            $table->foreignId('archived_by')->nullable()->constrained('users')->nullOnDelete();
            $table->softDeletes();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('properties');
    }
};
