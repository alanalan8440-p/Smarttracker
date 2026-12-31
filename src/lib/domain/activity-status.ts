import type { OccurrenceStatus } from '@/types/database';

/**
 * Computes effective live display status for an occurrence without mutating historical DB rows.
 */
export function computeEffectiveStatus(params: {
  storedStatus: OccurrenceStatus;
  scheduledStartUtc: string;
  scheduledEndUtc: string;
  completedQuantity: number;
  targetQuantity: number;
  isActive?: boolean;
  now?: Date;
}): OccurrenceStatus {
  if (params.isActive === false) return 'paused';
  if (
    params.storedStatus === 'completed' ||
    params.storedStatus === 'skipped' ||
    params.storedStatus === 'paused'
  ) {
    return params.storedStatus;
  }
  if (params.completedQuantity >= params.targetQuantity) {
    return 'completed';
  }

  const nowMs = (params.now ?? new Date()).getTime();
  const startMs = new Date(params.scheduledStartUtc).getTime();
  const endMs = new Date(params.scheduledEndUtc).getTime();
  const dueSoonWindowMs = 30 * 60_000;

  if (nowMs > endMs + 60 * 60_000) {
    return 'missed';
  }
  if (nowMs >= startMs && nowMs <= endMs + 60 * 60_000) {
    return 'in_progress';
  }
  if (params.completedQuantity > 0) {
    return 'in_progress';
  }
  if (startMs - nowMs <= dueSoonWindowMs && startMs > nowMs) {
    return 'due_soon';
  }
  return 'upcoming';
}

