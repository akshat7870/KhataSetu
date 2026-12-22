<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Tax Invoice {{ $invoice->invoice_number }}</title>
    <style>
        body { font-family: DejaVu Sans, sans-serif; font-size: 12px; color: #1f2937; margin: 24px; }
        .header { border-bottom: 2px solid #111827; padding-bottom: 12px; margin-bottom: 16px; }
        .company-name { font-size: 20px; font-weight: bold; color: #111827; }
        .muted { color: #4b5563; font-size: 11px; }
        .grid { width: 100%; margin-bottom: 16px; border-collapse: collapse; }
        .grid td { vertical-align: top; width: 50%; padding: 4px 0; }
        table.items { width: 100%; border-collapse: collapse; margin-top: 10px; }
        table.items th, table.items td { border: 1px solid #d1d5db; padding: 6px 8px; text-align: left; }
        table.items th { background-color: #f3f4f6; font-weight: bold; }
        .right { text-align: right; }
        .totals { width: 45%; margin-left: auto; margin-top: 16px; border-collapse: collapse; }
        .totals td { padding: 5px 8px; border-bottom: 1px solid #e5e7eb; }
        .totals tr.grand td { font-weight: bold; font-size: 13px; border-top: 2px solid #111827; border-bottom: 2px solid #111827; }
        .footer { margin-top: 28px; font-size: 10px; color: #6b7280; text-align: center; }
    </style>
</head>
<body>
    <div class="header">
        <div class="company-name">{{ $invoice->company?->name ?? 'Khata Setu' }}</div>
        <div class="muted">
            @if ($invoice->company?->gstin) GSTIN: {{ $invoice->company->gstin }} | @endif
            State Code: {{ $invoice->company?->state_code ?? '-' }}
            @if ($invoice->company?->phone) | Phone: {{ $invoice->company->phone }} @endif
        </div>
        @if ($invoice->company?->address)
            <div class="muted">{{ $invoice->company->address }}</div>
        @endif
    </div>

    <table class="grid">
        <tr>
            <td>
                <strong>Billed To:</strong><br>
                {{ $invoice->customer?->name }}<br>
                @if ($invoice->customer?->gstin) GSTIN: {{ $invoice->customer->gstin }}<br> @endif
                @if ($invoice->customer?->billing_address) {{ $invoice->customer->billing_address }}<br> @endif
                Place of Supply State: {{ $invoice->place_of_supply_state_code ?? '-' }}
            </td>
            <td class="right">
                <strong>TAX INVOICE</strong><br>
                Invoice No: <strong>{{ $invoice->invoice_number }}</strong><br>
                Date: {{ optional($invoice->invoice_date)->format('Y-m-d') }}<br>
                Tax Type: {{ $invoice->is_inter_state ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)' }}
            </td>
        </tr>
    </table>

    <table class="items">
        <thead>
            <tr>
                <th>#</th>
                <th>Item</th>
                <th>HSN/SAC</th>
                <th class="right">Qty</th>
                <th class="right">Rate</th>
                <th class="right">Taxable</th>
                <th class="right">GST %</th>
                @if ($invoice->is_inter_state)
                    <th class="right">IGST</th>
                @else
                    <th class="right">CGST</th>
                    <th class="right">SGST</th>
                @endif
                <th class="right">Total</th>
            </tr>
        </thead>
        <tbody>
            @foreach ($invoice->items as $index => $item)
                <tr>
                    <td>{{ $index + 1 }}</td>
                    <td>{{ $item->product_name }}</td>
                    <td>{{ $item->hsn_sac_code ?? '-' }}</td>
                    <td class="right">{{ $item->quantity }}</td>
                    <td class="right">{{ $item->unit_price }}</td>
                    <td class="right">{{ $item->taxable_amount }}</td>
                    <td class="right">{{ $item->gst_percent }}%</td>
                    @if ($invoice->is_inter_state)
                        <td class="right">{{ $item->igst_amount }}</td>
                    @else
                        <td class="right">{{ $item->cgst_amount }}</td>
                        <td class="right">{{ $item->sgst_amount }}</td>
                    @endif
                    <td class="right">{{ $item->line_total }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>

    <table class="totals">
        <tr>
            <td>Subtotal</td>
            <td class="right">INR {{ $invoice->subtotal_amount }}</td>
        </tr>
        <tr>
            <td>Discount</td>
            <td class="right">INR {{ $invoice->discount_amount }}</td>
        </tr>
        <tr>
            <td>Taxable Value</td>
            <td class="right">INR {{ $invoice->taxable_amount }}</td>
        </tr>
        @if ($invoice->is_inter_state)
            <tr>
                <td>IGST</td>
                <td class="right">INR {{ $invoice->igst_amount }}</td>
            </tr>
        @else
            <tr>
                <td>CGST</td>
                <td class="right">INR {{ $invoice->cgst_amount }}</td>
            </tr>
            <tr>
                <td>SGST</td>
                <td class="right">INR {{ $invoice->sgst_amount }}</td>
            </tr>
        @endif
        <tr class="grand">
            <td>Grand Total</td>
            <td class="right">INR {{ $invoice->total_amount }}</td>
        </tr>
        <tr>
            <td>Paid Amount</td>
            <td class="right">INR {{ $invoice->paid_amount }}</td>
        </tr>
    </table>

    <div class="footer">
        Generated via Khata Setu Cloud Billing & GST Accounting
    </div>
</body>
</html>
