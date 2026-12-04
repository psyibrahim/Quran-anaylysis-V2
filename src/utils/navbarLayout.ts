export type NavbarDensityTier =
  | 'full'
  | 'no-breadcrumb'
  | 'more-secondary'
  | 'ultra-compact';

export const NAVBAR_TIER_ORDER: NavbarDensityTier[] = [
  'full',
  'no-breadcrumb',
  'more-secondary',
  'ultra-compact',
];

export interface NavbarTierCapabilities {
  showBrandSubtitle: boolean;
  showHomeTextInBadge: boolean;
  showBreadcrumb: boolean;
  showSecondaryInlineButtons: boolean; // Methodology, Appearance, Queries, ToolGuide
  showPrimaryInlineSwitches: boolean;  // Mushaf, Standards
  showMoreButton: boolean;
  standardsLabelMode: 'full' | 'compact' | 'short';
}

/**
 * Estimates the starting layout tier from the measured container width (in CSS px)
 * and active font scale ratio so the top bar picks an appropriate density immediately,
 * before the DOM overflow check verifies `scrollWidth <= clientWidth`.
 */
export function computeInitialNavbarTier(
  containerWidth: number,
  fontScalePercent: number = 120
): NavbarDensityTier {
  if (!Number.isFinite(containerWidth) || containerWidth <= 0) {
    return 'more-secondary';
  }

  // Normalize effective width against font scaling relative to 100% baseline
  const fontFactor = Math.max(0.85, fontScalePercent / 100);
  const normalizedWidth = containerWidth / fontFactor;

  if (normalizedWidth >= 1080) return 'full';
  if (normalizedWidth >= 820) return 'no-breadcrumb';
  if (normalizedWidth >= 430) return 'more-secondary';
  return 'ultra-compact';
}

export function getNextCompactNavbarTier(
  current: NavbarDensityTier
): NavbarDensityTier | null {
  const idx = NAVBAR_TIER_ORDER.indexOf(current);
  if (idx === -1 || idx >= NAVBAR_TIER_ORDER.length - 1) return null;
  return NAVBAR_TIER_ORDER[idx + 1];
}

export function getNavbarTierCapabilities(
  tier: NavbarDensityTier
): NavbarTierCapabilities {
  switch (tier) {
    case 'full':
      return {
        showBrandSubtitle: true,
        showHomeTextInBadge: true,
        showBreadcrumb: true,
        showSecondaryInlineButtons: true,
        showPrimaryInlineSwitches: true,
        showMoreButton: false,
        standardsLabelMode: 'full',
      };
    case 'no-breadcrumb':
      return {
        showBrandSubtitle: false,
        showHomeTextInBadge: true,
        showBreadcrumb: false,
        showSecondaryInlineButtons: true,
        showPrimaryInlineSwitches: true,
        showMoreButton: false,
        standardsLabelMode: 'compact',
      };
    case 'more-secondary':
      return {
        showBrandSubtitle: false,
        showHomeTextInBadge: true,
        showBreadcrumb: false,
        showSecondaryInlineButtons: false,
        showPrimaryInlineSwitches: true,
        showMoreButton: true,
        standardsLabelMode: 'short',
      };
    case 'ultra-compact':
      return {
        showBrandSubtitle: false,
        showHomeTextInBadge: false,
        showBreadcrumb: false,
        showSecondaryInlineButtons: false,
        showPrimaryInlineSwitches: false,
        showMoreButton: true,
        standardsLabelMode: 'short',
      };
  }
}
