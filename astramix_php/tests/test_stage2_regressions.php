<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/autoload.php';

use AstraMix\Core\App;
use AstraMix\Core\Request;

$app = new App();
$passed = 0;
$failed = 0;

function assertCheck(string $name, callable $fn): void
{
    global $passed, $failed;
    try {
        $fn();
        echo "  [PASS] {$name}\n";
        $passed++;
    } catch (\Throwable $e) {
        echo "  [FAIL] {$name}: {$e->getMessage()}\n";
        $failed++;
    }
}

function callJson(App $app, string $method, string $path, array $body = []): array
{
    $req = new Request(
        $method,
        $path,
        ['content-type' => 'application/json'],
        [],
        empty($body) ? '' : json_encode($body)
    );
    $res = $app->handle($req);
    $status = $res->getStatusCode();
    $data = json_decode($res->getBody(), true);
    if ($status !== 200 || !is_array($data)) {
        throw new \RuntimeException("Expected HTTP 200 JSON from {$method} {$path}, got {$status}: {$res->getBody()}");
    }
    return $data;
}

echo "========================================================\n";
echo "   AstraMix AI Stage 2 Functional Regression Suite      \n";
echo "========================================================\n\n";

assertCheck("POST /api/v1/mix-lab/evaluate reports active model_version v0.2-grouped", function () use ($app) {
    $data = callJson($app, 'POST', '/api/v1/mix-lab/evaluate', [
        'mix' => [
            'cement' => 350,
            'blast_furnace_slag' => 0,
            'fly_ash' => 0,
            'water' => 175,
            'superplasticizer' => 3.5,
            'coarse_aggregate' => 1020,
            'fine_aggregate' => 760,
            'age' => 28,
        ],
    ]);
    $provVer = $data['provenance']['model_version'] ?? null;
    $cardVer = $data['cards']['predicted_strength']['details']['model_version'] ?? null;
    if ($provVer !== 'v0.2-grouped' || $cardVer !== 'v0.2-grouped') {
        throw new \RuntimeException("Expected v0.2-grouped, got provenance={$provVer}, card={$cardVer}");
    }
});

assertCheck("POST /api/v1/market/search price_filter=published_prices_only excludes quote-only suppliers", function () use ($app) {
    $all = callJson($app, 'POST', '/api/v1/market/search', [
        'tab' => 'ingredients',
        'country_code' => 'AM',
        'category' => 'cement',
        'quantity' => 1000,
        'unit' => 'kg',
        'price_filter' => 'all',
    ]);
    $pub = callJson($app, 'POST', '/api/v1/market/search', [
        'tab' => 'ingredients',
        'country_code' => 'AM',
        'category' => 'cement',
        'quantity' => 1000,
        'unit' => 'kg',
        'price_filter' => 'published_prices_only',
    ]);
    foreach ($pub['offers'] as $offer) {
        if (($offer['quote_completeness'] ?? '') === 'directory_lead_no_price' || !($offer['has_published_price'] ?? false)) {
            throw new \RuntimeException("Quote-only offer leaked into published_prices_only: " . ($offer['display_name'] ?? 'unknown'));
        }
    }
    $dirCountAll = (int)($all['sorting_metadata']['directory_lead_count'] ?? 0);
    $excluded = (int)($pub['excluded_quote_only_count'] ?? 0);
    if ($dirCountAll > 0 && $excluded !== $dirCountAll) {
        throw new \RuntimeException("Expected excluded_quote_only_count={$dirCountAll}, got {$excluded}");
    }
});

assertCheck("POST /api/v1/market/search strict category filter excludes unrelated suppliers for fly_ash in AM", function () use ($app) {
    $res = callJson($app, 'POST', '/api/v1/market/search', [
        'tab' => 'ingredients',
        'country_code' => 'AM',
        'category' => 'fly_ash',
        'quantity' => 1000,
        'unit' => 'kg',
    ]);
    foreach ($res['offers'] as $offer) {
        $cats = $offer['product_categories_confirmed'] ?? [];
        if (!in_array('fly_ash', $cats, true)) {
            throw new \RuntimeException("Unrelated supplier returned for fly_ash: " . ($offer['display_name'] ?? 'unknown'));
        }
    }
    if (count($res['offers']) > 0) {
        throw new \RuntimeException("Expected 0 fly_ash suppliers in AM dataset, got " . count($res['offers']));
    }
});

assertCheck("POST /api/v1/market/search category=all returns active non-ready-mix snapshots in AM", function () use ($app) {
    $res = callJson($app, 'POST', '/api/v1/market/search', [
        'tab' => 'ingredients',
        'country_code' => 'AM',
        'category' => 'all',
        'quantity' => 1000,
        'unit' => 'kg',
        'price_filter' => 'published_prices_only',
    ]);
    if (count($res['offers']) === 0) {
        throw new \RuntimeException("Expected > 0 published ingredient offers in AM for category=all");
    }
    foreach ($res['offers'] as $offer) {
        if (($offer['product_category'] ?? '') === 'ready_mix') {
            throw new \RuntimeException("Ready-mix offer leaked into ingredients category=all");
        }
    }
});

assertCheck("POST /api/v1/market/search returns Italy regional ready-mix benchmark reference", function () use ($app) {
    $res = callJson($app, 'POST', '/api/v1/market/search', [
        'tab' => 'ready_mix',
        'country_code' => 'IT',
        'volume_m3' => 6.0,
        'unit' => 'm3',
    ]);
    $bms = $res['benchmark_references'] ?? [];
    if (count($bms) === 0 || ($bms[0]['benchmark_id'] ?? '') !== 'it_fvg_2026_c2530_s4') {
        throw new \RuntimeException("Expected IT benchmark it_fvg_2026_c2530_s4 in ready_mix search");
    }
});

assertCheck("POST /api/v1/market/search sorting handles missing prices/distances/reviews honestly", function () use ($app) {
    $res = callJson($app, 'POST', '/api/v1/market/search', [
        'tab' => 'ingredients',
        'country_code' => 'AM',
        'category' => 'cement',
        'quantity' => 1000,
        'unit' => 'kg',
        'sort_by' => 'lowest_delivered_total',
    ]);
    $seenMissing = false;
    foreach ($res['offers'] as $o) {
        $hasPrice = ($o['delivered_total'] !== null || $o['reference_subtotal'] !== null);
        if (!$hasPrice) {
            $seenMissing = true;
        } elseif ($seenMissing) {
            throw new \RuntimeException("Priced offer ranked after missing-price offer in lowest_delivered_total sort");
        }
    }
    $weights = $res['sorting_metadata']['active_weights'] ?? [];
    if (($weights['reviews'] ?? -1) != 0.0 || ($weights['travel'] ?? -1) != 0.0) {
        throw new \RuntimeException("Expected reviews=0 and travel=0 active weights when no reviews/location provided");
    }
});

assertCheck("Production CORS restricts origins to allowlisted domains without wildcard reflection", function () {
    $_SERVER['HTTP_HOST'] = 'astramix-ai.com';
    $okApex = \AstraMix\Core\Response::resolveAllowedOrigin('https://astramix-ai.com');
    $okWww = \AstraMix\Core\Response::resolveAllowedOrigin('https://www.astramix-ai.com');
    $blockedEvil = \AstraMix\Core\Response::resolveAllowedOrigin('https://evil.example.com');
    $blockedWildcard = \AstraMix\Core\Response::resolveAllowedOrigin('*');
    $blockedLocalOnProd = \AstraMix\Core\Response::resolveAllowedOrigin('http://localhost:3000');
    unset($_SERVER['HTTP_HOST']);

    if ($okApex !== 'https://astramix-ai.com' || $okWww !== 'https://www.astramix-ai.com') {
        throw new \RuntimeException("Legitimate production origins must be allowlisted");
    }
    if ($blockedEvil !== null || $blockedWildcard !== null || $blockedLocalOnProd !== null) {
        throw new \RuntimeException("Untrusted or localhost origins must be rejected on production host");
    }
});

echo "\n========================================================\n";
echo "SUMMARY: Passed: {$passed} | Failed: {$failed}\n";
echo "========================================================\n";
exit($failed > 0 ? 1 : 0);
