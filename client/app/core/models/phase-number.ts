// Ranges for formal validation. An omitted minimum means strictly positive.
export interface PhaseNumberRange {
  min?: number;
  max: number;
  integer?: boolean;
}

export const phaseLimits = {
  flightDurationMin: { max: 43 },
  lidarPointRate: { min: 640000, max: 5000000 },
  payloadLb: { max: 19.1 },
  missionSpeedMph: { max: 56 },
  windKnots: { min: 0, max: 23 },
  surfaceVariationMm: { max: 1000 },
  depressionDepthCm: { min: 5, max: 15 },
  magneticReadingNt: { min: 10, max: 100000 },
  gprDepthCm: { max: 30 },
  rtkAccuracyCm: { min: 1, max: 3 },
  localizationAccuracyCm: { max: 5 },
  coveredChannels: { min: 2, max: 100, integer: true },
  activeDeviceCount: { min: 0, max: 100000, integer: true },
  detectionAssets: { min: 2, max: 100, integer: true },
  interrogationAssets: { min: 1, max: 100, integer: true },
  safetyMarginM: { max: 100000 },
} as const satisfies Record<string, PhaseNumberRange>;

export function withinLimits(value: number | null, range: PhaseNumberRange): boolean {
  return (
    value !== null &&
    Number.isFinite(value) &&
    (range.min === undefined ? value > 0 : value >= range.min) &&
    value <= range.max &&
    (!range.integer || Number.isInteger(value))
  );
}
