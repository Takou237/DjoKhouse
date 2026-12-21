<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Invoice;
use App\Models\InvoicePayment;
use App\Models\Quote;
use App\Models\Setting;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Support\Facades\Storage;

final class BillingPdfService
{
    /**
     * @return array<string, mixed>
     */
    private function companyData(): array
    {
        $rawLogo = Setting::getValue('company.logo_path');
        $rawStamp = Setting::getValue('company.stamp_path');

        return [
            'name' => (string) (Setting::getValue('company.name') ?: config('djokhouse.name', 'DjoKhouse SARL')),
            'slogan' => (string) (Setting::getValue('company.slogan') ?: config('djokhouse.slogan', '')),
            'address' => (string) (Setting::getValue('company.address') ?: ''),
            'rccm' => (string) (Setting::getValue('company.rccm') ?: ''),
            'niu' => (string) (Setting::getValue('company.niu') ?: ''),
            'phone' => (string) (Setting::getValue('company.phone') ?: ''),
            'email' => (string) (Setting::getValue('company.email') ?: ''),
            'representative' => (string) (Setting::getValue('company.legal_representative') ?: ''),
            'bank_name' => (string) (Setting::getValue('banking.bank_name') ?: ''),
            'bank_account' => (string) (Setting::getValue('banking.bank_account') ?: ''),
            'mtn_momo' => (string) (Setting::getValue('banking.mtn_momo') ?: ''),
            'orange_money' => (string) (Setting::getValue('banking.orange_money') ?: ''),
            'logo_data_uri' => $this->toDataUri(is_string($rawLogo) ? $rawLogo : null),
            'stamp_data_uri' => $this->toDataUri(is_string($rawStamp) ? $rawStamp : null),
        ];
    }

    private function toDataUri(?string $path): ?string
    {
        if (! $path) {
            return null;
        }
        foreach (['private', 'local'] as $disk) {
            if (Storage::disk($disk)->exists($path)) {
                $mime = Storage::disk($disk)->mimeType($path) ?: 'image/png';
                $content = Storage::disk($disk)->get($path);

                return 'data:'.$mime.';base64,'.base64_encode($content);
            }
        }

        return null;
    }

    public function renderInvoicePdf(Invoice $invoice): string
    {
        $invoice->loadMissing(['items.property', 'client', 'property', 'commercial', 'validator', 'payments']);
        $company = $this->companyData();
        $isOfficial = $invoice->validation_status === 'validated' && $invoice->status !== 'cancelled';

        $pdf = Pdf::loadView('pdf.billing-document', [
            'docType' => 'invoice',
            'locale' => $invoice->locale ?: 'fr',
            'doc' => $invoice,
            'company' => $company,
            'isOfficial' => $isOfficial,
            'watermark' => match (true) {
                $invoice->status === 'cancelled' => ($invoice->locale === 'en' ? 'CANCELLED' : 'ANNULÉE'),
                ! $isOfficial => ($invoice->locale === 'en' ? 'PENDING VALIDATION' : 'EN ATTENTE DE VALIDATION'),
                default => null,
            },
        ])->setPaper('a4');

        return $pdf->output();
    }

    public function renderQuotePdf(Quote $quote): string
    {
        $quote->loadMissing(['items.property', 'client', 'property', 'commercial']);
        $company = $this->companyData();
        $isOfficial = in_array($quote->status, ['sent', 'accepted', 'converted'], true);

        $pdf = Pdf::loadView('pdf.billing-document', [
            'docType' => 'quote',
            'locale' => $quote->locale ?: 'fr',
            'doc' => $quote,
            'company' => $company,
            'isOfficial' => $isOfficial,
            'watermark' => $quote->status === 'draft'
                ? ($quote->locale === 'en' ? 'DRAFT' : 'BROUILLON')
                : ($quote->status === 'rejected' ? ($quote->locale === 'en' ? 'REJECTED' : 'REFUSÉ') : null),
        ])->setPaper('a4');

        return $pdf->output();
    }

    public function renderPaymentReceiptPdf(Invoice $invoice, InvoicePayment $payment): string
    {
        $invoice->loadMissing(['client', 'property']);
        $payment->loadMissing(['receiver', 'treasuryAccount']);
        $company = $this->companyData();

        $pdf = Pdf::loadView('pdf.payment-receipt', [
            'locale' => $invoice->locale ?: 'fr',
            'invoice' => $invoice,
            'payment' => $payment,
            'company' => $company,
        ])->setPaper('a5', 'landscape');

        return $pdf->output();
    }
}
