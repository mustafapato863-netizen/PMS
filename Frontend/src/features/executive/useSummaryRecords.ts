import { useQuery } from '@tanstack/react-query';
import { ApiError, apiFetch } from '../../lib/apiClient';
import { isRateLimitError } from '../../lib/rateLimit';
import { performanceSessionKey } from '../../lib/performanceSessionKey';
import { mapScopedPerformanceRecord } from '../../hooks/usePerformanceData';

/**
 * A request that was dropped (the server restarted a worker, the connection reset or timed out) or that
 * got a 5xx is worth one more try: the retry reaches the other worker or the warm cache. Rate limits,
 * 4xx answers and malformed payloads are final.
 */
export function isTransientSummaryFailure(error: unknown): boolean {
  if (isRateLimitError(error)) return false;
  if (error instanceof ApiError) return error.status >= 500;
  if (error instanceof DOMException) return error.name === 'TimeoutError' || error.name === 'AbortError';
  return error instanceof TypeError;
}

export const SUMMARY_RECORDS_RETRY_DELAY_MS = 1_500;

/** Uses the canonical employee and management scoring sources with server-side access scope. */
export function useSummaryRecords(enabled: boolean, employeeId?: string) {
  return useQuery({
    queryKey: ['performance', 'summary-records', employeeId ?? 'all', performanceSessionKey()],
    queryFn: async ({ signal }) => {
      const query = employeeId ? `?employee_id=${encodeURIComponent(employeeId)}` : '';
      const response = await apiFetch<{ success: boolean; data: Parameters<typeof mapScopedPerformanceRecord>[0][]; message?: string }>(`/api/performance/summary-records${query}`, { signal });
      if (!response.success || !Array.isArray(response.data)) throw new Error(response.message || 'Summary evidence could not be loaded.');
      return response.data.map(mapScopedPerformanceRecord);
    },
    enabled,
    retry: (failureCount, error) => failureCount < 2 && isTransientSummaryFailure(error),
    retryDelay: SUMMARY_RECORDS_RETRY_DELAY_MS,
    staleTime: 2 * 60_000,
  });
}
