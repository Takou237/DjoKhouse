<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('properties', function (Blueprint $table): void {
            $table->unsignedBigInteger('deposit_amount_xaf')->nullable()->after('monthly_charges_xaf');
            $table->unsignedSmallInteger('advance_months')->nullable()->after('deposit_amount_xaf');
        });

        Schema::table('contracts', function (Blueprint $table): void {
            $table->unsignedSmallInteger('advance_months')->default(0)->after('deposit_amount_xaf');
        });
    }

    public function down(): void
    {
        Schema::table('properties', function (Blueprint $table): void {
            $table->dropColumn(['deposit_amount_xaf', 'advance_months']);
        });

        Schema::table('contracts', function (Blueprint $table): void {
            $table->dropColumn('advance_months');
        });
    }
};
