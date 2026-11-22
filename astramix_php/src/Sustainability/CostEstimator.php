<?php
declare(strict_types=1);

namespace AstraMix\Sustainability;

use AstraMix\Core\ValidationException;
use AstraMix\Domain\InputSchema;

class CostEstimator
{
    public const DEFAULT_COST_FACTORS = [
        "cement" => 0.12,
        "fly_ash" => 0.04,
        "blast_furnace_slag" => 0.06,
        "water" => 0.002,
        "coarse_aggregate" => 0.015,
        "fine_aggregate" => 0.020,
        "superplasticizer" => 2.50,
    ];

    public static function estimate(
        array $materialQuantities,
        ?array $customCosts = null,
        bool $strictCustom = false,
        string $currency = "USD"
    ): array {
        $costs = [];
        foreach (InputSchema::MATERIAL_FEATURE_ORDER as $mat) {
            if ($strictCustom) {
                $costs[$mat] = ($customCosts !== null && array_key_exists($mat, $customCosts))
                    ? $customCosts[$mat]
                    : null;
            } else {
                if ($customCosts !== null && array_key_exists($mat, $customCosts)) {
                    $costs[$mat] = $customCosts[$mat];
                } else {
                    $costs[$mat] = self::DEFAULT_COST_FACTORS[$mat];
                }
            }
        }

        $breakdown = [];
        $lineItems = [];
        $missingIngredients = [];
        $totalMass = 0.0;
        $pricedMass = 0.0;
        $knownSubtotal = 0.0;
        $activeCount = 0;
        $pricedCount = 0;

        $labels = [
            "cement" => "Cement",
            "blast_furnace_slag" => "Blast furnace slag",
            "fly_ash" => "Fly ash",
            "water" => "Mixing water",
            "superplasticizer" => "Superplasticizer",
            "coarse_aggregate" => "Coarse aggregate",
            "fine_aggregate" => "Fine aggregate",
        ];

        foreach (InputSchema::MATERIAL_FEATURE_ORDER as $mat) {
            $qty = isset($materialQuantities[$mat]) ? (float)$materialQuantities[$mat] : 0.0;
            if ($qty < 0.0) {
                throw new ValidationException("Quantity for '$mat' cannot be negative.");
            }
            if ($qty <= 0.0) {
                $breakdown[$mat] = 0.0;
                continue;
            }

            $activeCount++;
            $totalMass += $qty;
            $uPrice = $costs[$mat] ?? null;

            if ($uPrice === null || !is_numeric($uPrice) || !is_finite((float)$uPrice) || (float)$uPrice < 0.0) {
                $missingIngredients[] = $mat;
                $breakdown[$mat] = null;
                $lineItems[] = [
                    "material" => $mat,
                    "label" => $labels[$mat] ?? $mat,
                    "quantity_kg_per_m3" => $qty,
                    "unit_price_per_kg" => null,
                    "cost_per_m3" => null,
                    "status" => "missing_price",
                ];
            } else {
                $upFloat = (float)$uPrice;
                $itemCost = round($qty * $upFloat, 2);
                $knownSubtotal += $itemCost;
                $pricedMass += $qty;
                $pricedCount++;
                $breakdown[$mat] = $itemCost;
                $lineItems[] = [
                    "material" => $mat,
                    "label" => $labels[$mat] ?? $mat,
                    "quantity_kg_per_m3" => $qty,
                    "unit_price_per_kg" => $upFloat,
                    "cost_per_m3" => $itemCost,
                    "status" => "priced",
                ];
            }
        }

        $coverageRatio = $totalMass > 0.0 ? round($pricedMass / $totalMass, 4) : 1.0;
        $isComplete = count($missingIngredients) === 0;
        $knownSubtotalRounded = round($knownSubtotal, 2);

        return [
            "is_complete" => $isComplete,
            "total" => $knownSubtotalRounded,
            "total_cost_per_m3" => $knownSubtotalRounded,
            "currency" => strtoupper(trim($currency ?: "USD")),
            "breakdown" => $breakdown,
            "line_items" => $lineItems,
            "coverage" => [
                "priced_mass_kg_per_m3" => $pricedMass,
                "total_mass_kg_per_m3" => $totalMass,
                "priced_mass_coverage_ratio" => $coverageRatio,
                "priced_ingredient_count" => $pricedCount,
                "active_ingredient_count" => $activeCount,
                "missing_ingredients" => $missingIngredients,
            ],
            "unit" => "currency_per_m3",
            "unit_costs_used" => $costs,
            "provenance" => [
                "price_source" => "ASTRAMIX_ENGINEERING_REF_V1",
                "notes" => "Engineering benchmark baseline prices",
            ],
        ];
    }
}
