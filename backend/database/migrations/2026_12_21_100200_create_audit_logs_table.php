<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('audit_logs', function (Blueprint $table): void {
            $table->bigIncrements('id');
            $table->string('log_name')->nullable();
            $table->text('description');
            $table->nullableMorphs('subject', 'audit_subject');
            $table->string('event')->nullable();
            $table->nullableMorphs('causer', 'audit_causer');
            $table->json('properties')->nullable();
            $table->uuid('batch_uuid')->nullable();

            // Contexte sécurité DjoKhouse (CDC section 7)
            $table->string('role_name', 80)->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->string('user_agent', 500)->nullable();

            $table->timestamps();

            $table->index('log_name');
            $table->index('event');
            $table->index('created_at');
        });

        // Verrou append-only au niveau PostgreSQL (empêche UPDATE / DELETE même en SQL applicatif)
        if (DB::getDriverName() === 'pgsql') {
            DB::unprepared(<<<'SQL'
                CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
                RETURNS TRIGGER AS $$
                BEGIN
                    RAISE EXCEPTION 'audit_logs is strictly append-only (UPDATE/DELETE forbidden)';
                END;
                $$ LANGUAGE plpgsql;

                CREATE TRIGGER trg_audit_logs_immutable
                BEFORE UPDATE OR DELETE ON audit_logs
                FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();
            SQL);
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::unprepared('DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;');
            DB::unprepared('DROP FUNCTION IF EXISTS prevent_audit_log_mutation();');
        }

        Schema::dropIfExists('audit_logs');
    }
};
