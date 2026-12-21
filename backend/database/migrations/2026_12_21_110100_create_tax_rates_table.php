<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tax_rates', function (Blueprint $table): void {
            $table->id();
            $table->string('tax_type', 32)->index(); // vat | withholding
            $table->string('label_fr', 150);
            $table->string('label_en', 150);
            // Stocké en points de base (basis points) pour éviter tout flottant (ex: 19,25 % = 1925 bps)
            $table->unsignedInteger('rate_bps');
            $table->date('effective_from')->index();
            $table->date('effective_to')->nullable()->index();
            $table->string('applies_to', 64)->default('commercial_lease'); // all | commercial_lease | residential_lease
            $table->text('notes')->nullable();
            $table->boolean('is_active')->default(true);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['tax_type', 'effective_from', 'effective_to'], 'tax_rates_lookup_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tax_rates');
    }
};
