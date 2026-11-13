/**
 * Unified 7-Stop Graded Heatmap Palette
 * 
 * Derived directly from the scholarly 28 x 114 Letters Matrix (LettersLab.tsx)
 * Represents the official visual standard for all graded numerical data,
 * letter frequencies, verse densities, and similarity heatmaps across Surah Fingerprint Lab.
 */

export interface GradedHeatmapStop {
  level: number; // 0 to 6
  bg: string;
  text: string;
  border: string;
  className: string;
  label: string;
}

export const HEATMAP_7_STOPS_LIGHT: readonly GradedHeatmapStop[] = [
  {
    level: 0,
    bg: '#F7F4EA',
    text: '#7B8885',
    border: '#DED8C9',
    className: 'bg-[#F7F4EA] text-[#7B8885] border-[#DED8C9]',
    label: '0٪'
  },
  {
    level: 1,
    bg: '#EDF5F4',
    text: '#1A5C5C',
    border: '#D8E7E4',
    className: 'bg-[#EDF5F4] text-[#1A5C5C] border-[#D8E7E4]',
    label: '< 2٪'
  },
  {
    level: 2,
    bg: '#DCEAE7',
    text: '#1A5C5C',
    border: '#CADED9',
    className: 'bg-[#DCEAE7] text-[#1A5C5C] border-[#CADED9]',
    label: '2-5٪'
  },
  {
    level: 3,
    bg: '#BBD9D2',
    text: '#164D4D',
    border: '#A8CCC4',
    className: 'bg-[#BBD9D2] text-[#164D4D] font-medium border-[#A8CCC4]',
    label: '5-8٪'
  },
  {
    level: 4,
    bg: '#76B0A5',
    text: '#0A2626',
    border: '#629E92',
    className: 'bg-[#76B0A5] text-[#0A2626] font-semibold border-[#629E92]',
    label: '8-12٪'
  },
  {
    level: 5,
    bg: '#2E756C',
    text: '#F4F0E7',
    border: '#205851',
    className: 'bg-[#2E756C] text-[#F4F0E7] font-bold border-[#205851]',
    label: '12-16٪'
  },
  {
    level: 6,
    bg: '#1A5C5C',
    text: '#F4F0E7',
    border: '#B8935F',
    className: 'bg-[#1A5C5C] text-[#F4F0E7] font-bold border-[#B8935F]',
    label: '> 16٪'
  }
] as const;

export const HEATMAP_7_STOPS_DARK: readonly GradedHeatmapStop[] = [
  {
    level: 0,
    bg: '#131F1E',
    text: '#556965',
    border: '#1E2E2C',
    className: 'bg-[#131F1E] text-[#556965] border-[#1E2E2C]',
    label: '0٪'
  },
  {
    level: 1,
    bg: '#152827',
    text: '#86A8A4',
    border: '#1D3A38',
    className: 'bg-[#152827] text-[#86A8A4] border-[#1D3A38]',
    label: '< 2٪'
  },
  {
    level: 2,
    bg: '#183937',
    text: '#A6C9C4',
    border: '#204947',
    className: 'bg-[#183937] text-[#A6C9C4] border-[#204947]',
    label: '2-5٪'
  },
  {
    level: 3,
    bg: '#1D4E4A',
    text: '#C2E3DF',
    border: '#245D58',
    className: 'bg-[#1D4E4A] text-[#C2E3DF] font-medium border-[#245D58]',
    label: '5-8٪'
  },
  {
    level: 4,
    bg: '#23635E',
    text: '#F4F0E7',
    border: '#2E7A74',
    className: 'bg-[#23635E] text-[#F4F0E7] font-semibold border-[#2E7A74]',
    label: '8-12٪'
  },
  {
    level: 5,
    bg: '#2B7470',
    text: '#F4F0E7',
    border: '#38918C',
    className: 'bg-[#2B7470] text-[#F4F0E7] font-bold border-[#38918C]',
    label: '12-16٪'
  },
  {
    level: 6,
    bg: '#358A85',
    text: '#F4F0E7',
    border: '#C5A16A',
    className: 'bg-[#358A85] text-[#F4F0E7] font-bold border-[#C5A16A]',
    label: '> 16٪'
  }
] as const;

/**
 * Returns all 7 stops for the specified theme
 */
export function getHeatmapStops(isLight: boolean): readonly GradedHeatmapStop[] {
  return isLight ? HEATMAP_7_STOPS_LIGHT : HEATMAP_7_STOPS_DARK;
}

/**
 * Returns a specific stop by its 0-6 level
 */
export function getHeatmapStop(level: number, isLight: boolean): GradedHeatmapStop {
  const stops = getHeatmapStops(isLight);
  const clamped = Math.max(0, Math.min(6, Math.round(level)));
  return stops[clamped];
}

/**
 * Letter-percentage specific color lookup (identical to LettersLab.tsx thresholds)
 */
export function getHeatmapColorByPercentage(percentage: number, isLight: boolean): GradedHeatmapStop {
  const stops = getHeatmapStops(isLight);
  if (percentage === 0) return stops[0];
  if (percentage < 2) return stops[1];
  if (percentage < 5) return stops[2];
  if (percentage < 8) return stops[3];
  if (percentage < 12) return stops[4];
  if (percentage < 16) return stops[5];
  return stops[6];
}

/**
 * Continuous / Ratio-based color lookup for min-max scaled distributions (0.0 to 1.0)
 * Suitable for cluster densities, verse word frequencies, and normalized similarities.
 */
export function getHeatmapColorByRatio(ratio: number, isLight: boolean, isZero = false): GradedHeatmapStop {
  const stops = getHeatmapStops(isLight);
  if (isZero || ratio <= 0) return stops[0];
  const clamped = Math.max(0, Math.min(1, ratio));

  if (clamped < 0.17) return stops[1];
  if (clamped < 0.34) return stops[2];
  if (clamped < 0.51) return stops[3];
  if (clamped < 0.68) return stops[4];
  if (clamped < 0.85) return stops[5];
  return stops[6];
}

/**
 * Hex colors array for D3 interpolators or linear gradient stops
 */
export function getHeatmapInterpolationColors(isLight: boolean): string[] {
  const stops = getHeatmapStops(isLight);
  return stops.map(s => s.bg);
}
