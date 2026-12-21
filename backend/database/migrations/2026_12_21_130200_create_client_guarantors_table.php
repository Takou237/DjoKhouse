<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('client_guarantors', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('client_id')->constrained('clients')->cascadeOnDelete(); // locataire / client garanti
            $table->foreignId('guarantor_id')->constrained('clients')->cascadeOnDelete(); // garant (autre fiche client)
            $table->string('relationship', 120)->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->unique(['client_id', 'guarantor_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('client_guarantors');
    }
};
