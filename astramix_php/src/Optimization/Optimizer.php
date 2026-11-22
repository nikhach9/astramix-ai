<?php
declare(strict_types=1);

namespace AstraMix\Optimization;

use AstraMix\Core\OptimizationException;
use AstraMix\Domain\InputSchema;
use AstraMix\ML\StrengthPredictor;
use AstraMix\Sustainability\CarbonEstimator;
use AstraMix\Sustainability\CostEstimator;

class Optimizer
{
    public const DESIGN_VARIABLES = [
        "cement",
        "water",
        "fly_ash",
        "blast_furnace_slag",
        "coarse_aggregate",
        "fine_aggregate",
        "superplasticizer",
    ];

    public const DEFAULT_VARIABLE_BOUNDS = [
        "cement" => [102.0, 540.0],
        "water" => [121.75, 247.0],
        "fly_ash" => [0.0, 200.1],
        "blast_furnace_slag" => [0.0, 359.4],
        "coarse_aggregate" => [801.0, 1145.0],
        "fine_aggregate" => [594.0, 992.6],
        "superplasticizer" => [0.0, 32.2],
    ];

    public const DEFAULT_CO2_REFERENCE_KG_PER_M3 = 352.8025;
    public const DEFAULT_COST_REFERENCE_PER_M3 = 83.00;
    public const DEFAULT_SEARCH_SEED = 42;
    public const DEFAULT_SEARCH_BUDGET = 120;
    public const SEARCH_METHOD_ID = "seeded_stratified_bounded_search_v1";

    private const ANCHOR_CANDIDATES = [
        [165.0, 145.0, 120.0, 160.0, 1015.0, 755.0, 6.0],
        [190.0, 148.0, 110.0, 150.0, 1020.0, 750.0, 6.5],
        [220.0, 150.0, 95.0, 140.0, 1020.0, 750.0, 6.0],
        [250.0, 145.0, 120.0, 140.0, 1020.0, 760.0, 6.0],
        [280.0, 150.0, 100.0, 120.0, 1020.0, 750.0, 5.5],
        [300.0, 155.0, 80.0, 110.0, 1010.0, 755.0, 5.0],
        [320.0, 155.0, 80.0, 100.0, 1020.0, 750.0, 5.0],
        [350.0, 165.0, 40.0, 60.0, 1000.0, 750.0, 4.0],
        [380.0, 160.0, 30.0, 80.0, 1020.0, 740.0, 6.0],
        [400.0, 155.0, 20.0, 90.0, 1010.0, 735.0, 7.0],
        [420.0, 155.0, 0.0, 100.0, 1000.0, 740.0, 7.5],
        [450.0, 150.0, 40.0, 80.0, 1000.0, 750.0, 8.0],
        [475.0, 145.0, 0.0, 110.0, 1010.0, 725.0, 9.0],
        [490.0, 145.0, 0.0, 120.0, 1020.0, 720.0, 10.0],
        [515.0, 142.0, 0.0, 140.0, 1000.0, 710.0, 11.5],
        [525.0, 140.0, 0.0, 150.0, 1000.0, 700.0, 12.0],
        [540.0, 138.0, 0.0, 180.0, 980.0, 680.0, 14.0],
        [540.0, 132.0, 0.0, 200.0, 990.0, 675.0, 16.0],
    ];

    private StrengthPredictor $predictor;

    public function __construct(?StrengthPredictor $predictor = null)
    {
        $this->predictor = $predictor ?? new StrengthPredictor();
    }

    private function quantizeCandidate(array $vec, array $bounds): array
    {
        $out = [];
        foreach (self::DESIGN_VARIABLES as $idx => $v) {
            $low = (float)$bounds[$v][0];
            $high = (float)$bounds[$v][1];
            $clamped = min($high, max($low, (float)$vec[$idx]));
            $rounded = round($clamped, 2);
            if ($rounded < $low) {
                $rounded = ceil($low * 100.0) / 100.0;
            } elseif ($rounded > $high) {
                $rounded = floor($high * 100.0) / 100.0;
            }
            $out[$idx] = min($high, max($low, $rounded));
        }
        return $out;
    }

    private function projectRatiosWithinBounds(
        array $cand,
        array $bounds,
        ?float $maxWc,
        ?float $maxWb
    ): array {
        $x = $cand;
        $cLow = (float)$bounds['cement'][0];
        $cHigh = (float)$bounds['cement'][1];
        $wLow = (float)$bounds['water'][0];
        $wHigh = (float)$bounds['water'][1];
        $faLow = (float)$bounds['fly_ash'][0];
        $faHigh = (float)$bounds['fly_ash'][1];
        $slLow = (float)$bounds['blast_furnace_slag'][0];
        $slHigh = (float)$bounds['blast_furnace_slag'][1];

        if ($maxWc !== null && ($x[1] / $x[0]) > $maxWc) {
            $targetW = max($wLow, floor(($x[0] * $maxWc) * 100.0) / 100.0);
            $x[1] = min($x[1], $targetW);
            if (($x[1] / $x[0]) > $maxWc) {
                $neededC = min($cHigh, ceil(($x[1] / $maxWc) * 100.0) / 100.0);
                $x[0] = max($x[0], $neededC);
            }
            if (($x[1] / $x[0]) > $maxWc) {
                $x[1] = max($wLow, min($wHigh, floor(($x[0] * $maxWc) * 100.0) / 100.0));
            }
        }

        $effMaxWb = $maxWb !== null ? min(1.00, $maxWb) : 1.00;
        $binder = $x[0] + $x[2] + $x[3];
        if ($binder > 0.0 && ($x[1] / $binder) > $effMaxWb) {
            $neededBinder = ceil(($x[1] / $effMaxWb) * 100.0) / 100.0;
            $deficit = $neededBinder - $binder;
            if ($deficit > 0.0) {
                $addSl = min($slHigh - $x[3], $deficit * 0.6);
                $x[3] += max(0.0, $addSl);
                $deficit -= max(0.0, $addSl);
                $addFa = min($faHigh - $x[2], $deficit);
                $x[2] += max(0.0, $addFa);
                $deficit -= max(0.0, $addFa);
                if ($deficit > 0.0) {
                    $x[0] = min($cHigh, $x[0] + $deficit);
                }
            }
            $binder = $x[0] + $x[2] + $x[3];
            if ($binder > 0.0 && ($x[1] / $binder) > $effMaxWb) {
                $x[1] = max($wLow, floor(($binder * $effMaxWb) * 100.0) / 100.0);
            }
        }

        $binder = $x[0] + $x[2] + $x[3];
        if ($binder > 0.0 && ($x[1] / $binder) < 0.20) {
            $maxAllowedBinder = floor(($x[1] / 0.20) * 100.0) / 100.0;
            $excess = $binder - $maxAllowedBinder;
            if ($excess > 0.0) {
                $redSl = min($x[3] - $slLow, $excess);
                $x[3] -= max(0.0, $redSl);
                $excess -= max(0.0, $redSl);
                $redFa = min($x[2] - $faLow, $excess);
                $x[2] -= max(0.0, $redFa);
                $excess -= max(0.0, $redFa);
                if ($excess > 0.0) {
                    $x[0] = max($cLow, $x[0] - $excess);
                }
            }
            $binder = $x[0] + $x[2] + $x[3];
            if ($binder > 0.0 && ($x[1] / $binder) < 0.20) {
                $neededW = min($wHigh, ceil(($binder * 0.20) * 100.0) / 100.0);
                if ($maxWc !== null) {
                    $neededW = min($neededW, floor(($x[0] * $maxWc) * 100.0) / 100.0);
                }
                $x[1] = max($x[1], $neededW);
            }
        }

        return $this->quantizeCandidate($x, $bounds);
    }

    public function optimize(
        float $targetStrengthMpa,
        int $ageDays = 28,
        float $maxWcRatio = 0.60,
        ?float $maxWbRatio = null,
        float $alpha = 1.0,
        float $beta = 1.0,
        ?array $materialBounds = null,
        ?array $initialGuess = null,
        ?array $unitCosts = null,
        ?array $emissionFactors = null,
        int $seed = self::DEFAULT_SEARCH_SEED,
        int $evaluationBudget = self::DEFAULT_SEARCH_BUDGET,
        float $co2Reference = self::DEFAULT_CO2_REFERENCE_KG_PER_M3,
        float $costReference = self::DEFAULT_COST_REFERENCE_PER_M3
    ): array {
        if (!is_finite($targetStrengthMpa) || $targetStrengthMpa <= 0.0 || $targetStrengthMpa > 150.0) {
            throw new OptimizationException("Target compressive strength must be in (0, 150] MPa.");
        }
        if ($ageDays < 1 || $ageDays > 365) {
            throw new OptimizationException("Curing age must be between 1 and 365 days.");
        }
        if (!is_finite($maxWcRatio) || $maxWcRatio <= 0.0 || $maxWcRatio > 2.5) {
            throw new OptimizationException("max_w_c_ratio must be in (0.0, 2.5].");
        }
        if ($maxWbRatio !== null && (!is_finite($maxWbRatio) || $maxWbRatio < 0.20 || $maxWbRatio > 1.00)) {
            throw new OptimizationException("max_w_b_ratio must be in [0.20, 1.00].");
        }
        if (!is_finite($alpha) || !is_finite($beta) || $alpha < 0.0 || $beta < 0.0 || ($alpha == 0.0 && $beta == 0.0)) {
            throw new OptimizationException("Objective weights alpha and beta cannot both be zero or negative.");
        }
        if (!is_finite($co2Reference) || $co2Reference <= 0.0 || !is_finite($costReference) || $costReference <= 0.0) {
            throw new OptimizationException("Normalization references co2Reference and costReference must be > 0.");
        }
        if ($evaluationBudget <= 0) {
            throw new OptimizationException("evaluation_budget must be strictly positive.");
        }

        // Resolve active bounds strictly within validated model domain
        $bounds = self::DEFAULT_VARIABLE_BOUNDS;
        if ($materialBounds) {
            foreach ($materialBounds as $var => $rng) {
                if (!isset($bounds[$var])) {
                    throw new OptimizationException("Unknown material '$var' in material_bounds.");
                }
                if (isset($rng['min']) && isset($rng['max'])) {
                    $uLow = (float)$rng['min'];
                    $uHigh = (float)$rng['max'];
                    $sLow = (float)$bounds[$var][0];
                    $sHigh = (float)$bounds[$var][1];
                    if ($uLow > $uHigh) {
                        throw new OptimizationException("Material bound for '$var' has min ($uLow) > max ($uHigh).");
                    }
                    if ($uLow < $sLow || $uHigh > $sHigh) {
                        throw new OptimizationException(
                            "Material bound for '$var' [$uLow, $uHigh] exceeds validated training domain [$sLow, $sHigh]."
                        );
                    }
                    $bounds[$var] = [max($sLow, $uLow), min($sHigh, $uHigh)];
                }
            }
        }

        // Check empty feasible domain intersection
        if (($bounds['water'][0] / $bounds['cement'][1]) > $maxWcRatio + 1e-9) {
            throw new OptimizationException("Empty feasible domain: min water / max cement exceeds max_w_c_ratio.");
        }
        $maxBinder = $bounds['cement'][1] + $bounds['fly_ash'][1] + $bounds['blast_furnace_slag'][1];
        $effMaxWb = $maxWbRatio !== null ? $maxWbRatio : 1.00;
        if (($bounds['water'][0] / $maxBinder) > $effMaxWb + 1e-9) {
            throw new OptimizationException("Empty feasible domain: min water / max binder exceeds max_w_b_ratio.");
        }

        $candidates = [];
        $seenKeys = [];
        $addCandidate = function (array $vec) use (&$candidates, &$seenKeys, $bounds, $maxWcRatio, $maxWbRatio) {
            $q = $this->projectRatiosWithinBounds($vec, $bounds, $maxWcRatio, $maxWbRatio);
            $k = implode('|', array_map(fn($v) => number_format($v, 2, '.', ''), $q));
            if (!isset($seenKeys[$k])) {
                $seenKeys[$k] = true;
                $candidates[] = $q;
            }
        };

        if ($initialGuess !== null) {
            $igVec = [];
            $totalMass = 0.0;
            foreach (self::DESIGN_VARIABLES as $idx => $v) {
                $val = (float)($initialGuess[$v] ?? $initialGuess[$idx] ?? 0.0);
                if (!is_finite($val) || $val < $bounds[$v][0] - 1e-6 || $val > $bounds[$v][1] + 1e-6) {
                    throw new OptimizationException("initial_guess material bounds validation failed for $v=$val.");
                }
                $igVec[] = $val;
                $totalMass += $val;
            }
            if ($totalMass < 1000.0 || $totalMass > 4000.0) {
                throw new OptimizationException("initial_guess total mass validation failed.");
            }
            $qInit = $this->quantizeCandidate($igVec, $bounds);
            $kInit = implode('|', array_map(fn($v) => number_format($v, 2, '.', ''), $qInit));
            $seenKeys[$kInit] = true;
            $candidates[] = $qInit;
        }

        foreach (self::ANCHOR_CANDIDATES as $anc) {
            $addCandidate($anc);
        }

        // Stratified cement/SCM sweep (24 points)
        $cLow = $bounds['cement'][0];
        $cHigh = $bounds['cement'][1];
        for ($i = 0; $i < 8; $i++) {
            $cVal = $cLow + ($i / 7.0) * ($cHigh - $cLow);
            foreach (['high_slag', 'balanced_scm', 'low_water_high_sp'] as $mode) {
                if ($mode === 'high_slag') {
                    $wVal = $bounds['water'][0] + 0.20 * ($bounds['water'][1] - $bounds['water'][0]);
                    $faVal = $bounds['fly_ash'][0] + 0.25 * ($bounds['fly_ash'][1] - $bounds['fly_ash'][0]);
                    $slVal = $bounds['blast_furnace_slag'][0] + 0.65 * ($bounds['blast_furnace_slag'][1] - $bounds['blast_furnace_slag'][0]);
                    $spVal = $bounds['superplasticizer'][0] + 0.35 * ($bounds['superplasticizer'][1] - $bounds['superplasticizer'][0]);
                } elseif ($mode === 'balanced_scm') {
                    $wVal = $bounds['water'][0] + 0.30 * ($bounds['water'][1] - $bounds['water'][0]);
                    $faVal = $bounds['fly_ash'][0] + 0.55 * ($bounds['fly_ash'][1] - $bounds['fly_ash'][0]);
                    $slVal = $bounds['blast_furnace_slag'][0] + 0.45 * ($bounds['blast_furnace_slag'][1] - $bounds['blast_furnace_slag'][0]);
                    $spVal = $bounds['superplasticizer'][0] + 0.25 * ($bounds['superplasticizer'][1] - $bounds['superplasticizer'][0]);
                } else {
                    $wVal = $bounds['water'][0] + 0.12 * ($bounds['water'][1] - $bounds['water'][0]);
                    $faVal = $bounds['fly_ash'][0] + 0.15 * ($bounds['fly_ash'][1] - $bounds['fly_ash'][0]);
                    $slVal = $bounds['blast_furnace_slag'][0] + 0.50 * ($bounds['blast_furnace_slag'][1] - $bounds['blast_furnace_slag'][0]);
                    $spVal = $bounds['superplasticizer'][0] + 0.45 * ($bounds['superplasticizer'][1] - $bounds['superplasticizer'][0]);
                }
                $caVal = $bounds['coarse_aggregate'][0] + 0.60 * ($bounds['coarse_aggregate'][1] - $bounds['coarse_aggregate'][0]);
                $fnaVal = $bounds['fine_aggregate'][0] + 0.40 * ($bounds['fine_aggregate'][1] - $bounds['fine_aggregate'][0]);
                $addCandidate([$cVal, $wVal, $faVal, $slVal, $caVal, $fnaVal, $spVal]);
            }
        }

        // Deterministic seeded LCG random sampling up to evaluationBudget
        $lcgState = ($seed & 0x7fffffff) ?: 42;
        $nextRand = function () use (&$lcgState): float {
            $lcgState = (int)(($lcgState * 48271) % 2147483647);
            return $lcgState / 2147483647.0;
        };

        $attempts = 0;
        while (count($candidates) < $evaluationBudget && $attempts < $evaluationBudget * 4) {
            $attempts++;
            $vec = [];
            foreach (self::DESIGN_VARIABLES as $idx => $v) {
                $u = $nextRand();
                if ($idx === 1) $u = pow($u, 1.35);
                if ($idx === 6) $u = pow($u, 1.40);
                $low = $bounds[$v][0];
                $high = $bounds[$v][1];
                $vec[] = $low + $u * ($high - $low);
            }
            $addCandidate($vec);
        }

        $penalty = 1000.0;
        $strengthCache = [];
        $evalCount = 0;
        $cacheHits = 0;

        $bestFeasibleMix = null;
        $bestFeasibleObj = INF;
        $bestFeasibleRawObj = INF;
        $bestFeasibleStrength = 0.0;
        $bestFeasibleCost = 0.0;
        $bestFeasibleCo2 = 0.0;

        $bestAnyMix = null;
        $bestAnyObj = INF;
        $bestAnyRawObj = INF;
        $bestAnyStrength = 0.0;
        $bestAnyCost = 0.0;
        $bestAnyCo2 = 0.0;

        $warnings = [];

        foreach ($candidates as $cand) {
            $cacheKey = implode('|', array_map(fn($v) => number_format($v, 2, '.', ''), $cand));
            $mixDict = [
                'cement' => $cand[0],
                'water' => $cand[1],
                'fly_ash' => $cand[2],
                'blast_furnace_slag' => $cand[3],
                'coarse_aggregate' => $cand[4],
                'fine_aggregate' => $cand[5],
                'superplasticizer' => $cand[6],
                'age' => $ageDays,
            ];

            if (isset($strengthCache[$cacheKey])) {
                $cacheHits++;
                $predStrength = $strengthCache[$cacheKey];
            } else {
                if ($evalCount >= $evaluationBudget) {
                    break;
                }
                $evalCount++;
                $predRes = $this->predictor->predict($mixDict);
                $predStrength = (float)$predRes['predicted_strength_mpa'];
                $strengthCache[$cacheKey] = $predStrength;
            }

            $costRes = CostEstimator::estimate($mixDict, $unitCosts, false);
            $co2Res = CarbonEstimator::estimate($mixDict, $emissionFactors, false);
            if (!($costRes['is_complete'] ?? true) || !($co2Res['is_complete'] ?? true)) {
                throw new OptimizationException(
                    "Missing price or emission factor for an active ingredient: optimization requires complete factor tables and never assumes missing factors are zero."
                );
            }

            $costVal = (float)$costRes['total'];
            $co2Val = (float)$co2Res['total'];
            $normCo2 = $co2Val / $co2Reference;
            $normCost = $costVal / $costReference;
            $normObj = $alpha * $normCo2 + $beta * $normCost;
            $rawObj = $alpha * $co2Val + $beta * $costVal;

            $isFeasible = true;
            $violPen = 0.0;

            foreach (self::DESIGN_VARIABLES as $idx => $v) {
                $val = $cand[$idx];
                $low = $bounds[$v][0];
                $high = $bounds[$v][1];
                if ($val < $low - 1e-6) {
                    $isFeasible = false;
                    $violPen += $penalty * ($low - $val);
                } elseif ($val > $high + 1e-6) {
                    $isFeasible = false;
                    $violPen += $penalty * ($val - $high);
                }
            }

            if ($predStrength + 1e-6 < $targetStrengthMpa) {
                $isFeasible = false;
                $violPen += $penalty * ($targetStrengthMpa - $predStrength);
            }

            $wc = $mixDict['cement'] > 0 ? $mixDict['water'] / $mixDict['cement'] : 999.0;
            if ($wc > $maxWcRatio + 1e-4) {
                $isFeasible = false;
                $violPen += $penalty * 100.0 * ($wc - $maxWcRatio);
            }

            $binder = $mixDict['cement'] + $mixDict['fly_ash'] + $mixDict['blast_furnace_slag'];
            $wb = $binder > 0 ? $mixDict['water'] / $binder : 999.0;
            if ($wb < 0.20 - 1e-4) {
                $isFeasible = false;
                $violPen += $penalty * 100.0 * (0.20 - $wb);
            } elseif ($wb > 1.00 + 1e-4) {
                $isFeasible = false;
                $violPen += $penalty * 100.0 * ($wb - 1.00);
            }
            if ($maxWbRatio !== null && $wb > $maxWbRatio + 1e-4) {
                $isFeasible = false;
                $violPen += $penalty * 100.0 * ($wb - $maxWbRatio);
            }

            $totalObj = $normObj + $violPen;

            if ($isFeasible && ($normObj < $bestFeasibleObj - 1e-9 || (abs($normObj - $bestFeasibleObj) <= 1e-9 && $predStrength > $bestFeasibleStrength))) {
                $bestFeasibleObj = $normObj;
                $bestFeasibleRawObj = $rawObj;
                $bestFeasibleMix = $mixDict;
                $bestFeasibleStrength = $predStrength;
                $bestFeasibleCost = $costVal;
                $bestFeasibleCo2 = $co2Val;
            }

            if ($totalObj < $bestAnyObj - 1e-9) {
                $bestAnyObj = $totalObj;
                $bestAnyRawObj = $rawObj;
                $bestAnyMix = $mixDict;
                $bestAnyStrength = $predStrength;
                $bestAnyCost = $costVal;
                $bestAnyCo2 = $co2Val;
            }
        }

        if ($bestFeasibleMix !== null) {
            $finalMix = $bestFeasibleMix;
            $finalStrength = $bestFeasibleStrength;
            $finalCost = $bestFeasibleCost;
            $finalCo2 = $bestFeasibleCo2;
            $finalObj = $bestFeasibleObj;
            $finalRawObj = $bestFeasibleRawObj;
            $success = true;
            $isOptimum = false;
            $solverStatus = "best_candidate_found";
            $statusLabel = "Best feasible candidate found within search budget";
            $failureReason = null;
        } else {
            $finalMix = $bestAnyMix ?? [
                'cement' => $candidates[0][0],
                'water' => $candidates[0][1],
                'fly_ash' => $candidates[0][2],
                'blast_furnace_slag' => $candidates[0][3],
                'coarse_aggregate' => $candidates[0][4],
                'fine_aggregate' => $candidates[0][5],
                'superplasticizer' => $candidates[0][6],
                'age' => $ageDays,
            ];
            $finalStrength = $bestAnyStrength;
            $finalCost = $bestAnyCost;
            $finalCo2 = $bestAnyCo2;
            $finalObj = ($alpha * ($finalCo2 / $co2Reference)) + ($beta * ($finalCost / $costReference));
            $finalRawObj = $bestAnyRawObj;
            $success = false;
            $isOptimum = false;
            $solverStatus = "no_feasible_candidate_found";
            $statusLabel = "No feasible candidate found within the search budget";
            $failureReason = sprintf(
                "No feasible candidate found within the search budget (%d evaluations). Best predicted strength %.2f MPa vs target %.2f MPa.",
                $evalCount,
                $finalStrength,
                $targetStrengthMpa
            );
            $warnings[] = $failureReason . " An unsuccessful bounded search does not prove mathematical infeasibility.";
        }

        $warnings[] = sprintf(
            "Normalized weighted-sum objective: J = alpha*(CO2/%.2f) + beta*(Cost/%.2f) with dimensionless weights alpha=%.2f, beta=%.2f.",
            $co2Reference,
            $costReference,
            $alpha,
            $beta
        );

        $mixClean = [
            'cement' => round((float)$finalMix['cement'], 2),
            'water' => round((float)$finalMix['water'], 2),
            'fine_aggregate' => round((float)$finalMix['fine_aggregate'], 2),
            'coarse_aggregate' => round((float)$finalMix['coarse_aggregate'], 2),
            'fly_ash' => round((float)$finalMix['fly_ash'], 2),
            'blast_furnace_slag' => round((float)$finalMix['blast_furnace_slag'], 2),
            'superplasticizer' => round((float)$finalMix['superplasticizer'], 2),
            'age' => $ageDays,
        ];

        $wcRatio = $mixClean['cement'] > 0 ? round($mixClean['water'] / $mixClean['cement'], 4) : 0.0;
        $binderTotal = $mixClean['cement'] + $mixClean['fly_ash'] + $mixClean['blast_furnace_slag'];
        $wbRatio = $binderTotal > 0 ? round($mixClean['water'] / $binderTotal, 4) : 0.0;

        return [
            "success" => $success,
            "is_optimum" => $isOptimum,
            "solver_status" => $solverStatus,
            "status_label" => $statusLabel,
            "failure_reason" => $failureReason,
            "mix" => $mixClean,
            "predicted_strength_mpa" => round($finalStrength, 2),
            "water_cement_ratio" => $wcRatio,
            "water_binder_ratio" => $wbRatio,
            "co2_kg_per_m3" => round($finalCo2, 3),
            "cost_per_m3" => round($finalCost, 2),
            "objective_value" => round($finalObj, 4),
            "raw_weighted_objective" => round($finalRawObj, 4),
            "normalized_co2" => round($finalCo2 / $co2Reference, 6),
            "normalized_cost" => round($finalCost / $costReference, 6),
            "co2_reference_kg_per_m3" => $co2Reference,
            "cost_reference_per_m3" => $costReference,
            "search_method" => self::SEARCH_METHOD_ID,
            "seed" => $seed,
            "evaluation_budget" => $evaluationBudget,
            "evaluations_used" => $evalCount,
            "cache_hits" => $cacheHits,
            "search_completed" => true,
            "optimality_scope" => $success
                ? "heuristic_bounded_sample_no_global_guarantee"
                : "unsuccessful_bounded_search_not_proof_of_infeasibility",
            "warnings" => $warnings,
        ];
    }
}
