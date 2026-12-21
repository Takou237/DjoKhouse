<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('clients', function (Blueprint $table): void {
            $table->id();
            $table->string('reference', 40)->unique(); // DJK-CLI-YYYY-NNNN
            $table->boolean('is_company')->default(false)->index();
            $table->json('categories')->nullable(); // tenant, owner, buyer, prospect, guarantor, supplier, partner
            $table->string('display_name', 200)->index();

            // Personne physique
            $table->string('civility', 20)->nullable(); // M., Mme, Mlle
            $table->string('first_name', 120)->nullable();
            $table->string('last_name', 120)->nullable();
            $table->date('birth_date')->nullable();
            $table->string('nationality', 100)->nullable();
            $table->string('profession', 120)->nullable();
            $table->string('employer', 160)->nullable();
            $table->unsignedBigInteger('monthly_income_xaf')->nullable();
            $table->string('id_type', 40)->nullable(); // cni, passport, residence_permit
            $table->string('id_number', 100)->nullable();

            // Personne morale
            $table->string('company_name', 180)->nullable();
            $table->string('legal_form', 60)->nullable(); // SARL, SA, SAS, GIE, EI...
            $table->string('rccm', 120)->nullable();
            $table->string('niu', 120)->nullable();
            $table->string('headquarters_address', 255)->nullable();
            $table->string('legal_representative', 160)->nullable();

            // Coordonnées principales
            $table->string('phone', 60)->nullable();
            $table->string('email', 160)->nullable()->index();
            $table->string('city', 100)->nullable()->index();
            $table->string('address', 255)->nullable();

            // Fournisseur / prestataire
            $table->string('supplier_specialty', 140)->nullable();
            $table->string('payment_terms', 160)->nullable();
            $table->unsignedTinyInteger('supplier_rating')->nullable(); // 1..5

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
        Schema::dropIfExists('clients');
    }
};
