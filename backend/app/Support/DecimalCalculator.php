<?php

namespace App\Support;

/**
 * Exact fixed-point arithmetic helper for DECIMAL(12,2) billing and GST calculations.
 * Uses bcmath internally to avoid binary floating-point rounding drift.
 */
class DecimalCalculator
{
    private const INTERNAL_SCALE = 6;

    public static function format(string|int|float $value): string
    {
        return self::roundHalfUp(self::normalize($value), 2);
    }

    public static function add(string|int|float $leftOperand, string|int|float $rightOperand): string
    {
        $sum = bcadd(self::normalize($leftOperand), self::normalize($rightOperand), self::INTERNAL_SCALE);

        return self::roundHalfUp($sum, 2);
    }

    public static function subtract(string|int|float $leftOperand, string|int|float $rightOperand): string
    {
        $difference = bcsub(self::normalize($leftOperand), self::normalize($rightOperand), self::INTERNAL_SCALE);

        return self::roundHalfUp($difference, 2);
    }

    public static function multiply(string|int|float $leftOperand, string|int|float $rightOperand): string
    {
        $product = bcmul(self::normalize($leftOperand), self::normalize($rightOperand), self::INTERNAL_SCALE);

        return self::roundHalfUp($product, 2);
    }

    public static function percentage(string|int|float $baseAmount, string|int|float $percent): string
    {
        $scaled = bcmul(self::normalize($baseAmount), self::normalize($percent), self::INTERNAL_SCALE);
        $percentageValue = bcdiv($scaled, '100', self::INTERNAL_SCALE);

        return self::roundHalfUp($percentageValue, 2);
    }

    public static function divideByTwo(string|int|float $amount): string
    {
        $quotient = bcdiv(self::normalize($amount), '2', self::INTERNAL_SCALE);

        return self::roundHalfUp($quotient, 2);
    }

    public static function compare(string|int|float $leftOperand, string|int|float $rightOperand): int
    {
        return bccomp(self::normalize($leftOperand), self::normalize($rightOperand), 2);
    }

    private static function normalize(string|int|float $value): string
    {
        if (is_string($value)) {
            $trimmed = trim($value);

            return $trimmed === '' ? '0.00' : $trimmed;
        }

        return number_format((float) $value, self::INTERNAL_SCALE, '.', '');
    }

    private static function roundHalfUp(string $decimalString, int $precision): string
    {
        $isNegative = str_starts_with($decimalString, '-');
        $absoluteValue = ltrim($decimalString, '+-');
        $offset = '0.'.str_repeat('0', $precision).'5';
        $adjusted = bcadd($absoluteValue, $offset, $precision + 1);
        $truncated = bcadd($adjusted, '0', $precision);

        if ($isNegative && bccomp($truncated, '0', $precision) !== 0) {
            return '-'.$truncated;
        }

        return $truncated;
    }
}
