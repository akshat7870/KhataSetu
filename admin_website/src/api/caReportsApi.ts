import { apiClient } from './client';
import type {
  AuditLogEntry,
  BalanceSheetReport,
  Gstr1Report,
  Gstr2bReport,
  Gstr3bReport,
  ProfitAndLossReport,
} from '../types';

export type CaReportSlug =
  | 'gstr-1'
  | 'gstr-2b'
  | 'gstr-3b'
  | 'balance-sheet'
  | 'profit-and-loss'
  | 'sales'
  | 'purchases'
  | 'ledgers';

export async function fetchGstr1Report(fromDate?: string, toDate?: string): Promise<Gstr1Report> {
  const response = await apiClient.get<Gstr1Report>('/ca/reports/gstr-1', {
    params: { from_date: fromDate || undefined, to_date: toDate || undefined },
  });

  return response.data;
}

export async function fetchGstr2bReport(fromDate?: string, toDate?: string): Promise<Gstr2bReport> {
  const response = await apiClient.get<Gstr2bReport>('/ca/reports/gstr-2b', {
    params: { from_date: fromDate || undefined, to_date: toDate || undefined },
  });

  return response.data;
}

export async function fetchGstr3bReport(fromDate?: string, toDate?: string): Promise<Gstr3bReport> {
  const response = await apiClient.get<Gstr3bReport>('/ca/reports/gstr-3b', {
    params: { from_date: fromDate || undefined, to_date: toDate || undefined },
  });

  return response.data;
}

export async function fetchBalanceSheetReport(): Promise<BalanceSheetReport> {
  const response = await apiClient.get<BalanceSheetReport>('/ca/reports/balance-sheet');

  return response.data;
}

export async function fetchProfitAndLossReport(
  fromDate?: string,
  toDate?: string
): Promise<ProfitAndLossReport> {
  const response = await apiClient.get<ProfitAndLossReport>('/ca/reports/profit-and-loss', {
    params: { from_date: fromDate || undefined, to_date: toDate || undefined },
  });

  return response.data;
}

export async function fetchAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
  const response = await apiClient.get<{ audit_logs: AuditLogEntry[] }>('/ca/audit-logs', {
    params: { limit },
  });

  return response.data.audit_logs;
}

export async function downloadCaReportExcel(
  reportSlug: CaReportSlug,
  fromDate?: string,
  toDate?: string
): Promise<void> {
  const response = await apiClient.get<Blob>(`/ca/reports/${reportSlug}`, {
    params: {
      format: 'excel',
      from_date: fromDate || undefined,
      to_date: toDate || undefined,
    },
    responseType: 'blob',
  });

  const downloadUrl = URL.createObjectURL(response.data);
  const anchor = document.createElement('a');
  anchor.href = downloadUrl;
  anchor.download = `${reportSlug}-report.csv`;
  anchor.click();
  URL.revokeObjectURL(downloadUrl);
}
