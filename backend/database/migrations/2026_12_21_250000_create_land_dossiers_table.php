<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('land_dossiers', function (Blueprint $table): void {
            $table->id();
            $table->string('reference', 40)->unique();
            $table->foreignId('property_id')->nullable()->constrained('properties')->nullOnDelete();
            $table->string('title', 200);
            $table->string('land_title_number', 120)->nullable()->index();
            $table->string('lot_number', 80)->nullable();
            $table->string('conservation_office', 150)->nullable();
            $table->decimal('area_sqm', 14, 2)->nullable();
            $table->string('legal_status', 50)->default('tf_established')->index();
            $table->string('development_stage', 50)->default('acquisition')->index();
            $table->string('notary_name', 150)->nullable();
            $table->string('notary_phone', 40)->nullable();
            $table->string('notary_step', 50)->default('technical_file')->index();
            $table->text('encumbrances')->nullable();
            $table->json('boundary_geojson')->nullable();
            $table->unsignedBigInteger('acquisition_price_xaf')->default(0);
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('archive_reason')->nullable();
            $table->foreignId('archived_by')->nullable()->constrained('users')->nullOnDelete();
            $table->softDeletes();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('land_dossiers');
    }
};
