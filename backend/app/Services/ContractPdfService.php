<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Contract;
use App\Models\Setting;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Support\Facades\Storage;

final class ContractPdfService
{
    public function __construct(
        private readonly ContractTemplateRenderer $renderer,
    ) {}

    /**
     * Génère le PDF officiel brandé DjoKhouse.
     * CA-04 : filigrane BROUILLON/DRAFT si non validé, cachet/signature uniquement après validation DG.
     *
     * @return array{disk:string, path:string}
     */
    public function generate(Contract $contract): array
    {
        $viewData = $this->buildViewData($contract);
        $pdf = Pdf::loadView('pdf.contract', $viewData)->setPaper('a4');

        $disk = config('filesystems.default', 'local');
        $path = "contracts/{$contract->id}/{$contract->reference}.pdf";
        Storage::disk($disk)->put($path, $pdf->output(), ['visibility' => 'private']);

        $contract->forceFill([
            'pdf_disk' => $disk,
            'pdf_path' => $path,
        ])->save();

        return ['disk' => $disk, 'path' => $path];
    }

    public function renderHtmlPreview(Contract $contract): string
    {
        $viewData = $this->buildViewData($contract);

        return view('pdf.contract', $viewData)->render();
    }

    /**
     * @return array<string, mixed>
     */
    private function buildViewData(Contract $contract): array
    {
        $isStamped = $contract->isValidatedOrActive();
        $renderedBody = $this->renderer->render($contract);

        $companyName = (string) (Setting::getValue('company.name') ?? config('djokhouse.name', 'DjoKhouse SARL'));
        $companySlogan = (string) (Setting::getValue('company.slogan') ?? config('djokhouse.slogan', 'Un Camerounais, un terrain'));
        $companyRccm = (string) (Setting::getValue('company.rccm') ?? '—');
        $companyNiu = (string) (Setting::getValue('company.niu') ?? '—');
        $companyAddress = (string) (Setting::getValue('company.address') ?? 'Douala, Cameroun');
        $companyPhone = (string) (Setting::getValue('company.phone') ?? '—');
        $companyEmail = (string) (Setting::getValue('company.email') ?? '—');

        $logoDataUri = $this->readAssetAsDataUri('company.logo_path');
        $stampDataUri = $isStamped ? $this->readAssetAsDataUri('company.stamp_path') : null;

        return [
            'contract' => $contract,
            'renderedBody' => $renderedBody,
            'isStamped' => $isStamped,
            'watermarkText' => $contract->locale === 'en' ? 'DRAFT' : 'BROUILLON',
            'companyName' => $companyName,
            'companySlogan' => $companySlogan,
            'companyRccm' => $companyRccm,
            'companyNiu' => $companyNiu,
            'companyAddress' => $companyAddress,
            'companyPhone' => $companyPhone,
            'companyEmail' => $companyEmail,
            'logoDataUri' => $logoDataUri,
            'stampDataUri' => $stampDataUri,
        ];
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
