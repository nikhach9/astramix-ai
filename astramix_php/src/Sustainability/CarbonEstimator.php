<?php
declare(strict_types=1);

namespace AstraMix\Sustainability;

use AstraMix\Core\ValidationException;
use AstraMix\Domain\InputSchema;

class CarbonEstimator
{
    public const DEFAULT_CO2_FACTORS = [
        "cement" => 0.90,
        "fly_ash" => 0.01,
        "blast_furnace_slag" => 0.07,
        "water" => 0.0003,
        "coarse_aggregate" => 0.005,
        "fine_aggregate" => 0.005,
        "superplasticizer" => 0.70,
    ];

    public static function estimate(array $materialQuantities, ?array $customFactors = null, bool $strictCustom = false): array
    {
        $factors = [];
        foreach (InputSchema::MATERIAL_FEATURE_ORDER as $mat) {
            if ($strictCustom) {
                $factors[$mat] = ($customFactors !== null && array_key_exists($mat, $customFactors))
                    ? $customFactors[$mat]
                    : null;
            } else {
                if ($customFactors !== null && array_key_exists($mat, $customFactors)) {
                    $factors[$mat] = $customFactors[$mat];
                } else {
                    $factors[$mat] = self::DEFAULT_CO2_FACTORS[$mat];
                }
            }
        }

        $breakdown = [];
        $lineItems = [];
        $missingIngredients = [];
        $totalMass = 0.0;
        $coveredMass = 0.0;
        $knownSubtotal = 0.0;
        $activeCount = 0;
        $coveredCount = 0;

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
            $ef = $factors[$mat] ?? null;

            if ($ef === null || !is_numeric($ef) || !is_finite((float)$ef) || (float)$ef < 0.0) {
                $missingIngredients[] = $mat;
                $breakdown[$mat] = null;
                $lineItems[] = [
                    "material" => $mat,
                    "label" => $labels[$mat] ?? $mat,
                    "quantity_kg_per_m3" => $qty,
                    "factor_kg_co2e_per_kg" => null,
                    "co2_kg_per_m3" => null,
                    "status" => "missing_factor",
                ];
            } else {
                $efFloat = (float)$ef;
                $itemCo2 = round($qty * $efFloat, 3);
                $knownSubtotal += $itemCo2;
                $coveredMass += $qty;
                $coveredCount++;
                $breakdown[$mat] = $itemCo2;
                $lineItems[] = [
                    "material" => $mat,
                    "label" => $labels[$mat] ?? $mat,
                    "quantity_kg_per_m3" => $qty,
                    "factor_kg_co2e_per_kg" => $efFloat,
                    "co2_kg_per_m3" => $itemCo2,
                    "status" => "covered",
                ];
            }
        }

        $coverageRatio = $totalMass > 0.0 ? round($coveredMass / $totalMass, 4) : 1.0;
        $isComplete = count($missingIngredients) === 0;

        return [
            "is_complete" => $isComplete,
            "total" => round($knownSubtotal, 3),
            "total_co2_kg_per_m3" => round($knownSubtotal, 2),
            "breakdown" => $breakdown,
            "line_items" => $lineItems,
            "coverage" => [
                "covered_mass_kg_per_m3" => $coveredMass,
                "total_mass_kg_per_m3" => $totalMass,
                "covered_mass_ratio" => $coverageRatio,
                "covered_ingredient_count" => $coveredCount,
                "active_ingredient_count" => $activeCount,
                "missing_ingredients" => $missingIngredients,
            ],
            "unit" => "kg_co2e_per_m3",
            "factors_used" => $factors,
            "provenance" => [
                "dataset" => "ICE_V3_CRADLE_TO_GATE_A1_A3",
                "scope" => "A1-A3 embodied cradle-to-gate carbon",
            ],
        ];
    }
}
