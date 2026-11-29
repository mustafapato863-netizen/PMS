import { describe, expect, it } from 'vitest';
import { ApiError } from '../../lib/apiClient';
import { RateLimitError } from '../../lib/rateLimit';
import { isTransientSummaryFailure } from './useSummaryRecords';

describe('isTransientSummaryFailure', () => {
  it('retries a dropped connection, a timeout and a 5xx answer', () => {
    expect(isTransientSummaryFailure(new TypeError('Failed to fetch'))).toBe(true);
    expect(isTransientSummaryFailure(new DOMException('Request timed out', 'TimeoutError'))).toBe(true);
    expect(isTransientSummaryFailure(new ApiError('Bad gateway', 502))).toBe(true);
    expect(isTransientSummaryFailure(new ApiError('Server error', 500))).toBe(true);
  });

  it('does not retry rate limits, client errors or other failures', () => {
    expect(isTransientSummaryFailure(new RateLimitError(30))).toBe(false);
    expect(isTransientSummaryFailure(new ApiError('Forbidden', 403))).toBe(false);
    expect(isTransientSummaryFailure(new ApiError('Not found', 404))).toBe(false);
    expect(isTransientSummaryFailure(new Error('Summary evidence could not be loaded.'))).toBe(false);
  });
});
