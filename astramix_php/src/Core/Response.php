<?php
declare(strict_types=1);

namespace AstraMix\Core;

class Response
{
    private int $statusCode;
    private array $headers;
    private string $body;

    public function __construct(string $body = "", int $statusCode = 200, array $headers = [])
    {
        $this->body = $body;
        $this->statusCode = $statusCode;
        $this->headers = $headers;
    }

    public static function json(mixed $data, int $statusCode = 200, array $headers = []): self
    {
        $headers['Content-Type'] = 'application/json; charset=utf-8';
        $encoded = json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
        if ($encoded === false) {
            $encoded = json_encode(['error' => 'JSON encoding failed: ' . json_last_error_msg()]);
            $statusCode = 500;
        }
        return new self($encoded, $statusCode, $headers);
    }

    public static function error(string $message, int $statusCode = 400, string $errorCode = "AstraMixError", mixed $details = null): self
    {
        $payload = [
            "detail" => $message,
            "error_code" => $errorCode,
        ];
        if ($details !== null) {
            $payload["details"] = $details;
        }
        return self::json($payload, $statusCode);
    }

    public function setHeader(string $name, string $value): self
    {
        $this->headers[$name] = $value;
        return $this;
    }

    /**
     * Resolve CORS origin against an explicit allowlist.
     * Prevents wildcard or arbitrary-origin reflection on production API responses.
     */
    public static function resolveAllowedOrigin(?string $requestOrigin = null): ?string
    {
        $origin = trim((string)($requestOrigin ?? ($_SERVER['HTTP_ORIGIN'] ?? '')));
        if ($origin === '') {
            return null;
        }

        $allowed = [
            'https://astramix-ai.com',
            'https://www.astramix-ai.com',
        ];

        $extra = getenv('ASTRAMIX_CORS_ORIGINS');
        if (is_string($extra) && trim($extra) !== '') {
            foreach (explode(',', $extra) as $item) {
                $clean = rtrim(trim($item), '/');
                if ($clean !== '' && $clean !== '*') {
                    $allowed[] = $clean;
                }
            }
        }

        $host = strtolower((string)($_SERVER['HTTP_HOST'] ?? ''));
        if (
            str_starts_with($host, 'localhost')
            || str_starts_with($host, '127.0.0.1')
            || str_starts_with($host, '[::1]')
        ) {
            $allowed = array_merge($allowed, [
                'http://localhost:3000',
                'http://127.0.0.1:3000',
                'http://localhost:8080',
                'http://127.0.0.1:8080',
                'http://localhost:8088',
                'http://127.0.0.1:8088',
            ]);
        }

        $normalized = rtrim($origin, '/');
        return in_array($normalized, $allowed, true) ? $normalized : null;
    }

    public function send(): void
    {
        // Emit CORS headers only for explicitly allowlisted origins
        if (!isset($this->headers['Access-Control-Allow-Origin'])) {
            $allowedOrigin = self::resolveAllowedOrigin();
            header("Vary: Origin");
            if ($allowedOrigin !== null) {
                header("Access-Control-Allow-Origin: $allowedOrigin");
                header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");
                header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Admin-Token, X-Requested-With");
            }
        }

        http_response_code($this->statusCode);
        foreach ($this->headers as $name => $val) {
            header("$name: $val");
        }
        echo $this->body;
    }

    public function getStatusCode(): int
    {
        return $this->statusCode;
    }

    public function getBody(): string
    {
        return $this->body;
    }
}
