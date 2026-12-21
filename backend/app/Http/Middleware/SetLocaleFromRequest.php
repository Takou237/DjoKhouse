<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class SetLocaleFromRequest
{
    public function handle(Request $request, Closure $next): Response
    {
        $supported = config('djokhouse.supported_locales', ['fr', 'en']);
        $userLocale = $request->user()?->locale;
        $headerLocale = substr((string) $request->header('Accept-Language', ''), 0, 2);

        $locale = in_array($userLocale, $supported, true)
            ? $userLocale
            : (in_array($headerLocale, $supported, true) ? $headerLocale : config('app.locale', 'fr'));

        app()->setLocale((string) $locale);

        return $next($request);
    }
}
