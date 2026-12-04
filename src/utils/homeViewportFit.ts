/**
 * Computes a clean zoom scale factor so the Home and Sub-Labs layouts fit
 * completely within the available single-screen viewport height without vertical scrolling.
 */
export function computeHomeFitScale({
  availableHeight,
  naturalHeight,
  minScale = 0.55,
  safetyMarginPx = 6,
}: {
  availableHeight: number;
  naturalHeight: number;
  minScale?: number;
  safetyMarginPx?: number;
}): number {
  if (!Number.isFinite(availableHeight) || !Number.isFinite(naturalHeight) || availableHeight <= 0 || naturalHeight <= 0) {
    return 1;
  }

  const targetHeight = Math.max(1, availableHeight - safetyMarginPx);
  if (naturalHeight <= targetHeight) {
    return 1;
  }

  const rawScale = targetHeight / naturalHeight;
  const clamped = Math.max(minScale, Math.min(1, rawScale));
  return Math.floor(clamped * 1000) / 1000;
}
