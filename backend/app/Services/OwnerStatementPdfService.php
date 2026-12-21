<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\OwnerStatement;
use App\Models\Setting;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Support\Facades\Storage;

final class OwnerStatementPdfService
{
    /**
     * @return array{disk:string, path:string}
     */
    public function generate(OwnerStatement $statement): array
    {
        $statement->loadMissing('owner');
        $isStamped = $statement->isValidatedOrPaid();

        $pdf = Pdf::loadView('pdf.owner_statement', [
            'statement' => $statement,
            'isStamped' => $isStamped,
            'companyName' => (string) (Setting::getValue('company.name') ?? config('djokhouse.name', 'DjoKhouse SARL')),
            'companySlogan' => (string) (Setting::getValue('company.slogan') ?? config('djokhouse.slogan', 'Un Camerounais, un terrain')),
            'companyRccm' => (string) (Setting::getValue('company.rccm') ?? '—'),
            'companyNiu' => (string) (Setting::getValue('company.niu') ?? '—'),
            'companyAddress' => (string) (Setting::getValue('company.address') ?? 'Douala, Cameroun'),
            'companyPhone' => (string) (Setting::getValue('company.phone') ?? '—'),
            'companyEmail' => (string) (Setting::getValue('company.email') ?? '—'),
            'logoDataUri' => $this->readAssetAsDataUri('company.logo_path'),
            'stampDataUri' => $isStamped ? $this->readAssetAsDataUri('company.stamp_path') : null,
        ])->setPaper('a4');

        $disk = config('filesystems.default', 'local');
        $path = "owner_statements/{$statement->id}/{$statement->reference}.pdf";
        Storage::disk($disk)->put($path, $pdf->output(), ['visibility' => 'private']);

        $statement->forceFill([
            'pdf_disk' => $disk,
            'pdf_path' => $path,
        ])->save();

        return ['disk' => $disk, 'path' => $path];
    }

    private function readAssetAsDataUri(string $settingKey): ?string
    {
        $path = Setting::getValue($settingKey);
        if (! is_string($path) || $path === '') {
            return null;
        }

        $disk = config('filesystems.default', 'local');
        if (! Storage::disk($disk)->exists($path)) {
            return null;
        }

        $bytes = Storage::disk($disk)->get($path);
        $mime = Storage::disk($disk)->mimeType($path) ?: 'image/png';

        return 'data:'.$mime.';base64,'.base64_encode($bytes);
    }
}
