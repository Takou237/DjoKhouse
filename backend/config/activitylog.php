<?php

use App\Models\AuditLog;

return [
    'enabled' => env('ACTIVITY_LOGGER_ENABLED', true),
    'delete_records_older_than_days' => 3650, // 10 ans (conservation audit/fiscal)
    'default_log_name' => 'system',
    'default_auth_driver' => null,
    'subject_returns_soft_deleted_models' => true,
    'activity_model' => AuditLog::class,
    'table_name' => 'audit_logs',
    'database_connection' => env('ACTIVITY_LOGGER_DB_CONNECTION'),
];
