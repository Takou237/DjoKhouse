<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('client_contacts', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('client_id')->constrained('clients')->cascadeOnDelete();
            $table->string('full_name', 160);
            $table->string('job_title', 120)->nullable();
            $table->string('phone', 60)->nullable();
            $table->string('secondary_phone', 60)->nullable();
            $table->string('email', 160)->nullable();
            $table->string('bank_name', 120)->nullable();
            $table->string('bank_account', 120)->nullable(); // RIB / IBAN
            $table->string('mobile_money_operator', 40)->nullable(); // mtn | orange
            $table->string('mobile_money_number', 60)->nullable();
            $table->boolean('is_primary')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('client_contacts');
    }
};
