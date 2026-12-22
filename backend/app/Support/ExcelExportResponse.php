<?php

namespace App\Support;

use Symfony\Component\HttpFoundation\StreamedResponse;

class ExcelExportResponse
{
    /**
     * Stream a UTF-8 CSV response with Excel MIME headers for direct opening in Excel.
     *
     * @param  list<string>  $headers
     * @param  list<list<string|int|float|null>>  $rows
     */
    public static function download(string $filename, array $headers, array $rows): StreamedResponse
    {
        return response()->streamDownload(function () use ($headers, $rows): void {
            $outputHandle = fopen('php://output', 'w');

            if ($outputHandle === false) {
                return;
            }

            // Write UTF-8 BOM so Microsoft Excel preserves currency symbols and Unicode text.
            fwrite($outputHandle, "\xEF\xBB\xBF");
            fputcsv($outputHandle, $headers);

            foreach ($rows as $row) {
                fputcsv($outputHandle, $row);
            }

            fclose($outputHandle);
        }, $filename, [
            'Content-Type' => 'application/vnd.ms-excel; charset=UTF-8',
        ]);
    }
}
