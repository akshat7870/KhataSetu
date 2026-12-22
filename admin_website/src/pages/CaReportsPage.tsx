import { useCallback, useEffect, useState } from 'react';
import { Download, FileJson, FileSpreadsheet, ShieldAlert } from 'lucide-react';
import {
  downloadCaReportExcel,
  fetchAuditLogs,
  fetchBalanceSheetReport,
  fetchGstr1Report,
  fetchGstr2bReport,
  fetchGstr3bReport,
  fetchProfitAndLossReport,
  type CaReportSlug,
} from '../api/caReportsApi';
import { DashboardLayout } from '../components/DashboardLayout';
import type {
  AuditLogEntry,
  BalanceSheetReport,
  Gstr1Report,
  Gstr2bReport,
  Gstr3bReport,
  ProfitAndLossReport,
} from '../types';

type ReportTabKey =
  | 'gstr-1'
  | 'gstr-2b'
  | 'gstr-3b'
  | 'balance-sheet'
  | 'profit-and-loss'
  | 'audit-logs';

const REPORT_TABS: Array<{ key: ReportTabKey; label: string }> = [
  { key: 'gstr-1', label: 'GSTR-1' },
  { key: 'gstr-2b', label: 'GSTR-2B' },
  { key: 'gstr-3b', label: 'GSTR-3B' },
  { key: 'balance-sheet', label: 'Balance Sheet' },
  { key: 'profit-and-loss', label: 'Profit & Loss' },
  { key: 'audit-logs', label: 'Audit Logs' },
];

function triggerJsonDownload(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const downloadUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = downloadUrl;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(downloadUrl);
}

export function CaReportsPage() {
  const [activeTab, setActiveTab] = useState<ReportTabKey>('gstr-1');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const [gstr1, setGstr1] = useState<Gstr1Report | null>(null);
  const [gstr2b, setGstr2b] = useState<Gstr2bReport | null>(null);
  const [gstr3b, setGstr3b] = useState<Gstr3bReport | null>(null);
  const [balanceSheet, setBalanceSheet] = useState<BalanceSheetReport | null>(null);
  const [profitAndLoss, setProfitAndLoss] = useState<ProfitAndLossReport | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const loadSelectedReport = useCallback(async () => {
    setIsLoading(true);
    try {
      if (activeTab === 'gstr-1') {
        setGstr1(await fetchGstr1Report(fromDate, toDate));
      } else if (activeTab === 'gstr-2b') {
        setGstr2b(await fetchGstr2bReport(fromDate, toDate));
      } else if (activeTab === 'gstr-3b') {
        setGstr3b(await fetchGstr3bReport(fromDate, toDate));
      } else if (activeTab === 'balance-sheet') {
        setBalanceSheet(await fetchBalanceSheetReport());
      } else if (activeTab === 'profit-and-loss') {
        setProfitAndLoss(await fetchProfitAndLossReport(fromDate, toDate));
      } else if (activeTab === 'audit-logs') {
        setAuditLogs(await fetchAuditLogs(100));
      }
    } finally {
      setIsLoading(false);
    }
  }, [activeTab, fromDate, toDate]);

  useEffect(() => {
    void loadSelectedReport();
  }, [loadSelectedReport]);

  const handleDownloadJson = () => {
    const payloadMap: Record<ReportTabKey, unknown> = {
      'gstr-1': gstr1,
      'gstr-2b': gstr2b,
      'gstr-3b': gstr3b,
      'balance-sheet': balanceSheet,
      'profit-and-loss': profitAndLoss,
      'audit-logs': auditLogs,
    };

    triggerJsonDownload(`${activeTab}.json`, payloadMap[activeTab]);
  };

  const handleDownloadExcel = async () => {
    if (activeTab === 'audit-logs') {
      return;
    }

    await downloadCaReportExcel(activeTab as CaReportSlug, fromDate, toDate);
  };

  return (
    <DashboardLayout pageTitle="CA Portal: GST & Financial Reports">
      <div className="space-y-5">
        {/* Tabs & Export Controls */}
        <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap gap-2">
            {REPORT_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  activeTab === tab.key
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600">From Date</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(event) => setFromDate(event.target.value)}
                  className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">To Date</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(event) => setToDate(event.target.value)}
                  className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => void loadSelectedReport()}
                className="rounded-lg bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-900"
              >
                Apply Filter
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FileJson className="h-4 w-4 text-indigo-600" />
                <span>JSON</span>
              </button>

              {activeTab !== 'audit-logs' ? (
                <button
                  type="button"
                  onClick={() => void handleDownloadExcel()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <Download className="h-3.5 w-3.5" />
                  <span>Excel (.csv)</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* Report Content */}
        {isLoading ? (
          <div className="h-48 animate-pulse rounded-xl bg-slate-200" />
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            {activeTab === 'gstr-1' && gstr1 ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Taxable</p>
                    <p className="font-bold">INR {gstr1.summary.taxable_amount}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">CGST</p>
                    <p className="font-bold">INR {gstr1.summary.cgst_amount}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">SGST</p>
                    <p className="font-bold">INR {gstr1.summary.sgst_amount}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">IGST</p>
                    <p className="font-bold">INR {gstr1.summary.igst_amount}</p>
                  </div>
                  <div className="rounded-lg bg-indigo-50 p-3">
                    <p className="text-xs text-indigo-700">Total Outward</p>
                    <p className="font-bold text-indigo-900">INR {gstr1.summary.total_amount}</p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold text-slate-600 uppercase">
                      <tr>
                        <th className="px-3 py-2">Type</th>
                        <th className="px-3 py-2">Invoice No</th>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Customer</th>
                        <th className="px-3 py-2">GSTIN</th>
                        <th className="px-3 py-2 text-right">Taxable</th>
                        <th className="px-3 py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[...gstr1.b2b.map((r) => ({ ...r, supply: 'B2B' })), ...gstr1.b2c.map((r) => ({ ...r, supply: 'B2C' }))].map(
                        (row, index) => (
                          <tr key={`${row.invoice_number}-${index}`}>
                            <td className="px-3 py-2 font-semibold">{row.supply}</td>
                            <td className="px-3 py-2">{row.invoice_number}</td>
                            <td className="px-3 py-2">{row.invoice_date}</td>
                            <td className="px-3 py-2">{row.customer_name}</td>
                            <td className="px-3 py-2">{row.customer_gstin ?? '-'}</td>
                            <td className="px-3 py-2 text-right">{row.taxable_amount}</td>
                            <td className="px-3 py-2 text-right font-semibold">{row.total_amount}</td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            {activeTab === 'gstr-2b' && gstr2b ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">Taxable Inward</p>
                    <p className="font-bold">INR {gstr2b.summary.taxable_amount}</p>
                  </div>
                  <div className="rounded-lg bg-emerald-50 p-3">
                    <p className="text-xs text-emerald-700">CGST ITC</p>
                    <p className="font-bold text-emerald-900">INR {gstr2b.summary.cgst_itc}</p>
                  </div>
                  <div className="rounded-lg bg-emerald-50 p-3">
                    <p className="text-xs text-emerald-700">SGST ITC</p>
                    <p className="font-bold text-emerald-900">INR {gstr2b.summary.sgst_itc}</p>
                  </div>
                  <div className="rounded-lg bg-emerald-50 p-3">
                    <p className="text-xs text-emerald-700">IGST ITC</p>
                    <p className="font-bold text-emerald-900">INR {gstr2b.summary.igst_itc}</p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold text-slate-600 uppercase">
                      <tr>
                        <th className="px-3 py-2">Bill No</th>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Supplier</th>
                        <th className="px-3 py-2">GSTIN</th>
                        <th className="px-3 py-2 text-right">Taxable</th>
                        <th className="px-3 py-2 text-right">CGST ITC</th>
                        <th className="px-3 py-2 text-right">SGST ITC</th>
                        <th className="px-3 py-2 text-right">IGST ITC</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {gstr2b.eligible_itc_invoices.map((row, index) => (
                        <tr key={`${row.bill_number}-${index}`}>
                          <td className="px-3 py-2 font-medium">{row.bill_number}</td>
                          <td className="px-3 py-2">{row.bill_date}</td>
                          <td className="px-3 py-2">{row.supplier_name}</td>
                          <td className="px-3 py-2">{row.supplier_gstin ?? '-'}</td>
                          <td className="px-3 py-2 text-right">{row.taxable_amount}</td>
                          <td className="px-3 py-2 text-right">{row.cgst_itc}</td>
                          <td className="px-3 py-2 text-right">{row.sgst_itc}</td>
                          <td className="px-3 py-2 text-right">{row.igst_itc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            {activeTab === 'gstr-3b' && gstr3b ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-900">Outward Tax Liability</h3>
                  <div className="mt-3 space-y-1.5 text-sm">
                    <div className="flex justify-between"><span>Taxable</span><span>INR {gstr3b.outward_tax_liability.taxable_amount}</span></div>
                    <div className="flex justify-between"><span>CGST</span><span>INR {gstr3b.outward_tax_liability.cgst}</span></div>
                    <div className="flex justify-between"><span>SGST</span><span>INR {gstr3b.outward_tax_liability.sgst}</span></div>
                    <div className="flex justify-between"><span>IGST</span><span>INR {gstr3b.outward_tax_liability.igst}</span></div>
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                  <h3 className="text-sm font-semibold text-emerald-900">Eligible Input Tax Credit</h3>
                  <div className="mt-3 space-y-1.5 text-sm">
                    <div className="flex justify-between"><span>Taxable</span><span>INR {gstr3b.eligible_input_tax_credit.taxable_amount}</span></div>
                    <div className="flex justify-between"><span>CGST ITC</span><span>INR {gstr3b.eligible_input_tax_credit.cgst}</span></div>
                    <div className="flex justify-between"><span>SGST ITC</span><span>INR {gstr3b.eligible_input_tax_credit.sgst}</span></div>
                    <div className="flex justify-between"><span>IGST ITC</span><span>INR {gstr3b.eligible_input_tax_credit.igst}</span></div>
                  </div>
                </div>

                <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
                  <h3 className="text-sm font-semibold text-indigo-900">Net Tax Payable</h3>
                  <div className="mt-3 space-y-1.5 text-sm">
                    <div className="flex justify-between"><span>CGST</span><span>INR {gstr3b.net_tax_payable.cgst}</span></div>
                    <div className="flex justify-between"><span>SGST</span><span>INR {gstr3b.net_tax_payable.sgst}</span></div>
                    <div className="flex justify-between"><span>IGST</span><span>INR {gstr3b.net_tax_payable.igst}</span></div>
                    <div className="flex justify-between border-t border-indigo-200 pt-2 font-bold text-indigo-900">
                      <span>Total Net Tax</span>
                      <span>INR {gstr3b.net_tax_payable.total_tax}</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {activeTab === 'balance-sheet' && balanceSheet ? (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-900 uppercase">Assets</h3>
                  <div className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between"><span>Cash Balance</span><span>INR {balanceSheet.assets.cash_balance}</span></div>
                    <div className="flex justify-between"><span>Bank Balance</span><span>INR {balanceSheet.assets.bank_balance}</span></div>
                    <div className="flex justify-between"><span>Accounts Receivable</span><span>INR {balanceSheet.assets.accounts_receivable}</span></div>
                    <div className="flex justify-between"><span>Inventory Valuation</span><span>INR {balanceSheet.assets.inventory_valuation}</span></div>
                    <div className="flex justify-between border-t border-slate-200 pt-2 font-bold">
                      <span>Total Assets</span>
                      <span>INR {balanceSheet.assets.total_assets}</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-900 uppercase">Liabilities & Equity</h3>
                  <div className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between"><span>Customer Advances</span><span>INR {balanceSheet.liabilities.customer_advances}</span></div>
                    <div className="flex justify-between"><span>Net GST Payable</span><span>INR {balanceSheet.liabilities.net_gst_payable}</span></div>
                    <div className="flex justify-between font-medium"><span>Total Liabilities</span><span>INR {balanceSheet.liabilities.total_liabilities}</span></div>
                    <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-emerald-700">
                      <span>Retained Earnings</span>
                      <span>INR {balanceSheet.equity.retained_earnings}</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {activeTab === 'profit-and-loss' && profitAndLoss ? (
              <div className="max-w-lg space-y-3 rounded-xl border border-slate-200 p-5 text-sm">
                <h3 className="text-base font-semibold text-slate-900">Profit & Loss Statement</h3>
                <div className="flex justify-between">
                  <span className="text-slate-600">Sales Revenue (Taxable)</span>
                  <span className="font-semibold text-emerald-700">
                    INR {profitAndLoss.income.sales_revenue}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Purchases Cost (Taxable)</span>
                  <span className="font-semibold text-rose-700">
                    INR {profitAndLoss.expenses.purchases_cost}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold">
                  <span>Net Profit</span>
                  <span>INR {profitAndLoss.net_profit}</span>
                </div>
              </div>
            ) : null}

            {activeTab === 'audit-logs' ? (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-slate-600 uppercase">
                    <tr>
                      <th className="px-3 py-2">Timestamp</th>
                      <th className="px-3 py-2">User</th>
                      <th className="px-3 py-2">Action</th>
                      <th className="px-3 py-2">Entity</th>
                      <th className="px-3 py-2">Changes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                          <ShieldAlert className="mx-auto mb-1 h-5 w-5 text-slate-400" />
                          No audit log entries recorded yet.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((logEntry) => (
                        <tr key={logEntry.id}>
                          <td className="px-3 py-2 text-slate-500">
                            {new Date(logEntry.created_at).toLocaleString()}
                          </td>
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {logEntry.user?.name ?? `User #${logEntry.user_id ?? '-'}`}
                          </td>
                          <td className="px-3 py-2">
                            <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                              {logEntry.action}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {logEntry.auditable_type ? `${logEntry.auditable_type} #${logEntry.auditable_id}` : '-'}
                          </td>
                          <td className="max-w-xs truncate px-3 py-2 font-mono text-[11px] text-slate-500">
                            {JSON.stringify(logEntry.new_values ?? logEntry.old_values ?? {})}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
