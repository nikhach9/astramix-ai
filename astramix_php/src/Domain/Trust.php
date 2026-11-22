<?php
declare(strict_types=1);

namespace AstraMix\Domain;

class Trust
{
    public const RMSE_METRIC = 5.75;
    public const MAE_METRIC = 4.04;
    public const CONFIDENCE_DISCLAIMER = "Aggregate validation error from held-out grouped recipe testing provides context only; it is not a calibrated per-recipe confidence interval or probability guarantee, and min/max range checks alone do not prove joint in-distribution validity.";

    private static ?array $cachedEnvelope = null;
    private static ?array $cachedMetadata = null;

    public static function loadModelMetadata(?string $path = null): array
    {
        if (self::$cachedMetadata !== null && $path === null) {
            return self::$cachedMetadata;
        }
        $metaPath = $path ?? (dirname(__DIR__, 2) . '/data/models/model_metadata.json');
        if (file_exists($metaPath)) {
            $content = file_get_contents($metaPath);
            if ($content !== false) {
                $decoded = json_decode($content, true);
                if (is_array($decoded)) {
                    if ($path === null) {
                        self::$cachedMetadata = $decoded;
                    }
                    return $decoded;
                }
            }
        }
        return [];
    }

    public static function getActiveValidationMetrics(?string $path = null): array
    {
        $meta = self::loadModelMetadata($path);
        $sel = $meta['selected_model_metrics'] ?? [];
        $rmse = isset($sel['rmse_mpa']) ? round((float)$sel['rmse_mpa'], 2) : self::RMSE_METRIC;
        $mae = isset($sel['mae_mpa']) ? round((float)$sel['mae_mpa'], 2) : self::MAE_METRIC;
        $r2 = isset($sel['r2']) ? round((float)$sel['r2'], 4) : 0.8957;
        $version = (string)($meta['model_version'] ?? $meta['project_version'] ?? 'v0.2-grouped');
        return [
            'rmse_mpa' => $rmse,
            'mae_mpa' => $mae,
            'r2' => $r2,
            'model_version' => $version,
        ];
    }

    public static function loadTrainingEnvelope(?string $path = null): array
    {
        if (self::$cachedEnvelope !== null && $path === null) {
            return self::$cachedEnvelope;
        }

        $envelopePath = $path ?? (dirname(__DIR__, 2) . '/data/models/training_envelope_v0_1.json');
        if (file_exists($envelopePath)) {
            $content = file_get_contents($envelopePath);
            if ($content !== false) {
                $decoded = json_decode($content, true);
                if (is_array($decoded)) {
                    if ($path === null) {
                        self::$cachedEnvelope = $decoded;
                    }
                    return $decoded;
                }
            }
        }

        // Safe fallback matching processed dataset
        $fallback = [
            "cement" => ["min" => 102.0, "max" => 540.0],
            "blast_furnace_slag" => ["min" => 0.0, "max" => 359.4],
            "fly_ash" => ["min" => 0.0, "max" => 200.1],
            "water" => ["min" => 121.75, "max" => 247.0],
            "superplasticizer" => ["min" => 0.0, "max" => 32.2],
            "coarse_aggregate" => ["min" => 801.0, "max" => 1145.0],
            "fine_aggregate" => ["min" => 594.0, "max" => 992.6],
            "age" => ["min" => 1.0, "max" => 365.0],
        ];
        if ($path === null) {
            self::$cachedEnvelope = $fallback;
        }
        return $fallback;
    }

    public static function checkTrainingEnvelope(array $mix, ?array $envelope = null): array
    {
        $envelope = $envelope ?? self::loadTrainingEnvelope();
        $warnings = [];

        $normalized = $mix;
        if (isset($normalized["ageDays"]) && !isset($normalized["age"])) {
            $normalized["age"] = $normalized["ageDays"];
        }

        foreach ($envelope as $feature => $bounds) {
            if (isset($normalized[$feature])) {
                $val = (float)$normalized[$feature];
                $minVal = (float)$bounds["min"];
                $maxVal = (float)$bounds["max"];
                if ($val < $minVal || $val > $maxVal) {
                    $warnings[] = "Input value for {$feature}={$val} is outside the training range [{$minVal}, {$maxVal}]. Prediction may be less reliable.";
                }
            }
        }

        return $warnings;
    }

    public static function checkSplitComparisonNotes(array $mix): array
    {
        $notes = [];
        $schema = InputSchema::loadVersionedInputSchema();
        $features = $schema["features"] ?? InputSchema::ACTIVE_FEATURE_BOUNDS;

        foreach ($features as $fieldName => $spec) {
            if (!isset($mix[$fieldName])) {
                continue;
            }
            $val = (float)$mix[$fieldName];
            $trainBounds = $spec["train_split_bounds"] ?? [];
            $tMin = (float)($trainBounds["min"] ?? $spec["min"]);
            $tMax = (float)($trainBounds["max"] ?? $spec["max"]);
            if ($val < $tMin || $val > $tMax) {
                $notes[] = "{$spec['label']} ({$fieldName}={$val} {$spec['unit']}) is within the 1,030-row UCI reference range [{$spec['min']}, {$spec['max']}], and at the edge of the 824-row training split [{$tMin}, {$tMax}].";
            }
        }
        return $notes;
    }

    public static function buildPredictionWarnings(array $mix): array
    {
        $envelope = self::loadTrainingEnvelope();
        $warnings = self::checkTrainingEnvelope($mix, $envelope);
        $metrics = self::getActiveValidationMetrics();
        return [
            "warnings" => $warnings,
            "is_out_of_distribution" => count($warnings) > 0,
            "estimated_error_rmse_mpa" => $metrics["rmse_mpa"],
            "estimated_error_mae_mpa" => $metrics["mae_mpa"],
            "confidence_note" => self::CONFIDENCE_DISCLAIMER,
        ];
    }
}
