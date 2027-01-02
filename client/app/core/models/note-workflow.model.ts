import { phaseLimits, withinLimits } from './phase-number';
import { resolveEventTime } from './event-time';
import { es as esWorkflow, WorkflowDictionary } from '../i18n/workflow-dictionary';
import {
  CaseEvent,
  DetectionStage,
  DETECTION_LAYERS,
  emptyReview,
  Sensor,
  Soil,
  Season,
  StageReview,
} from './detection.model';
import type { Note } from './note.model';

export type IndicationCollectionSource = string;
export type IndicationSignature = string;

export interface IndicationIntake {
  platform: string;
  blueUasNdaaCompliant: boolean;
  flightDurationMin: number | null;
  lidarPointRate: number | null;
  payloadLb: number | null;
  missionSpeedMph: number | null;
  windKnots: number | null;
  terrainModelReference: string;
  differentialAnalysisCompleted: boolean;
  surfaceVariationMm: number | null;
  actionableAlertGenerated: boolean;
  personnelNotExposed: boolean;
  coordinateTransferredToVeles: boolean;
  eventTimeZone: string;
  observedAt: string;
  collectionSource: IndicationCollectionSource;
  signatures: IndicationSignature[];
  alternativeCauses: string;
  depressionDepthCm: number | null;
}

export type RiskLevel = string;
export type HumanActivity = string;
export type EnvironmentDecision = string;
export type SurveillanceDeployment = string;
export type ProtectionLevel = string;
export type NeutralizationResult = string;
export type RouteResult = string;
export type RadioTechnology = string;
export type SurveillanceMethod = string;

export interface ReconnaissanceIntake {
  magneticReadingNt: number | null;
  gprDepthCm: number | null;
  rtkAccuracyCm: number | null;
  localizationAccuracyCm: number | null;
  probability: RiskLevel;
  priority: RiskLevel;
  georeferencedPointReference: string;
  riskMapReference: string;
  aiClassificationReference: string;
  fusionCompleted: boolean;
}

export interface SurveillanceIntake {
  eventTimeZone: string;
  observationStartedAt: string;
  observationEndedAt: string;
  radioTechnologies: RadioTechnology[];
  methods: SurveillanceMethod[];
  deployment: SurveillanceDeployment;
  coveredChannels: number | null;
  duplicatedChannelConfiguration: boolean;
  activeDeviceCount: number | null;
  humanActivity: HumanActivity;
  environmentDecision: EnvironmentDecision;
}

export interface MitigationIntake {
  coordinateReceived: boolean;
  platform: string;
  protectionLevel: ProtectionLevel;
  personnelProtectionConfirmed: boolean;
  equipmentProtectionConfirmed: boolean;
  detectionAssets: number | null;
  interrogationAssets: number | null;
  gprCoverageOverlap: boolean;
  safetyMarginM: number | null;
  remoteInterrogationCompleted: boolean;
  artifactType: string;
  orientation: string;
  activationMechanism: string;
  eodHandoffReference: string;
  neutralizationResult: NeutralizationResult;
  routeResult: RouteResult;
  techintComposition: string;
  techintManufacture: string;
  techintSignature: string;
  catalogFeedbackReference: string;
}
export interface NoteEvidence {
  id: string;
  sensor: Sensor;
  reference: string;
  summary: string;
  recordedAt?: string | null;
  recordedBy?: { userId: string; displayName?: string | null } | null;
}
export interface NotePhaseData {
  review: StageReview;
  soil: Soil;
  season: Season;
  terrainNotes: string;
  evidence: NoteEvidence[];
  indications: IndicationIntake;
  reconnaissance: ReconnaissanceIntake;
  surveillance: SurveillanceIntake;
  mitigation: MitigationIntake;
}
export interface CatalogSelectionSnapshot {
  field: string;
  catalogKey: string;
  code: string;
  label: string;
  version: number;
}
export interface CatalogValidationSnapshot {
  version: number;
  selections: CatalogSelectionSnapshot[];
}
export interface NotePhase {
  stage: DetectionStage;
  data: NotePhaseData;
  validatedAt: string | null;
  validatedBy: string | null;
  catalogSnapshot?: CatalogValidationSnapshot | null;
}
export interface NoteWorkflow {
  status: 'open' | 'closed' | 'discarded';
  currentStage: DetectionStage | null;
  phases: NotePhase[];
  history: CaseEvent[];
}

export const emptyPhaseData = (): NotePhaseData => ({
  review: emptyReview(),
  soil: 'unknown',
  season: 'unknown',
  terrainNotes: '',
  evidence: [],
  indications: {
    platform: '',
    blueUasNdaaCompliant: false,
    flightDurationMin: null,
    lidarPointRate: null,
    payloadLb: null,
    missionSpeedMph: null,
    windKnots: null,
    terrainModelReference: '',
    differentialAnalysisCompleted: false,
    surfaceVariationMm: null,
    actionableAlertGenerated: false,
    personnelNotExposed: false,
    coordinateTransferredToVeles: false,
    eventTimeZone: '',
    observedAt: '',
    collectionSource: '',
    signatures: [],
    alternativeCauses: '',
    depressionDepthCm: null,
  },
  reconnaissance: {
    magneticReadingNt: null,
    gprDepthCm: null,
    rtkAccuracyCm: null,
    localizationAccuracyCm: null,
    probability: '',
    priority: '',
    georeferencedPointReference: '',
    riskMapReference: '',
    aiClassificationReference: '',
    fusionCompleted: false,
  },
  surveillance: {
    eventTimeZone: '',
    observationStartedAt: '',
    observationEndedAt: '',
    radioTechnologies: [],
    methods: [],
    deployment: '',
    coveredChannels: null,
    duplicatedChannelConfiguration: false,
    activeDeviceCount: null,
    humanActivity: '',
    environmentDecision: '',
  },
  mitigation: {
    coordinateReceived: false,
    platform: '',
    protectionLevel: '',
    personnelProtectionConfirmed: false,
    equipmentProtectionConfirmed: false,
    detectionAssets: null,
    interrogationAssets: null,
    gprCoverageOverlap: false,
    safetyMarginM: null,
    remoteInterrogationCompleted: false,
    artifactType: '',
    orientation: '',
    activationMechanism: '',
    eodHandoffReference: '',
    neutralizationResult: '',
    routeResult: '',
    techintComposition: '',
    techintManufacture: '',
    techintSignature: '',
    catalogFeedbackReference: '',
  },
});
export const emptyNoteWorkflow = (): NoteWorkflow => ({
  status: 'open',
  currentStage: 'indications',
  phases: DETECTION_LAYERS.map((layer) => ({
    stage: layer.id,
    data: emptyPhaseData(),
    validatedAt: null,
    validatedBy: null,
  })),
  history: [],
});

export interface PhaseIssue {
  key: keyof WorkflowDictionary['issues'];
  sensor?: string;
}

export function notePhaseIssueDetails(
  note: Note,
  stage: DetectionStage,
  data: NotePhaseData,
): PhaseIssue[] {
  const issues: PhaseIssue[] = [];
  if (
    !note.title.trim() ||
    !note.content.trim() ||
    !note.state?.trim() ||
    note.altitude === null ||
    !Number.isFinite(note.altitude) ||
    Math.abs(note.altitude) > 90 ||
    note.longitude === null ||
    !Number.isFinite(note.longitude) ||
    Math.abs(note.longitude) > 180
  )
    issues.push({ key: 'initialRecord' });
  phaseRules[stage](data, issues);
  return issues;
}

const phaseRules: Record<DetectionStage, (data: NotePhaseData, issues: PhaseIssue[]) => void> = {
  indications(data, issues) {
    const indications = data.indications ?? emptyPhaseData().indications;
    if (!data.review.baseline.trim()) issues.push({ key: 'baseline' });
    if (!data.review.comparison.trim()) issues.push({ key: 'comparison' });
    if (indications.platform !== 'if1200a') issues.push({ key: 'indicationPlatform' });
    if (!indications.blueUasNdaaCompliant) issues.push({ key: 'platformCompliance' });
    if (!withinLimits(indications.flightDurationMin, phaseLimits.flightDurationMin))
      issues.push({ key: 'flightDuration' });
    if (!withinLimits(indications.lidarPointRate, phaseLimits.lidarPointRate))
      issues.push({ key: 'lidarPointRate' });
    if (!withinLimits(indications.payloadLb, phaseLimits.payloadLb))
      issues.push({ key: 'payload' });
    if (!withinLimits(indications.missionSpeedMph, phaseLimits.missionSpeedMph))
      issues.push({ key: 'missionSpeed' });
    if (!withinLimits(indications.windKnots, phaseLimits.windKnots)) issues.push({ key: 'wind' });
    if (!indications.terrainModelReference.trim()) issues.push({ key: 'terrainModel' });
    if (!indications.differentialAnalysisCompleted) issues.push({ key: 'differentialAnalysis' });
    if (!withinLimits(indications.surfaceVariationMm, phaseLimits.surfaceVariationMm))
      issues.push({ key: 'surfaceVariation' });
    if (!indications.actionableAlertGenerated) issues.push({ key: 'actionableAlert' });
    if (!indications.personnelNotExposed) issues.push({ key: 'personnelNotExposed' });
    if (!indications.coordinateTransferredToVeles) issues.push({ key: 'coordinateTransferred' });
    if (resolveEventTime(indications.observedAt, indications.eventTimeZone) === null)
      issues.push({ key: 'observedAt' });
    if (!indications.collectionSource) issues.push({ key: 'collectionSource' });
    if (!indications.signatures.length) issues.push({ key: 'signatures' });
    if (
      indications.signatures.includes('surface-removal') &&
      !withinLimits(indications.depressionDepthCm, phaseLimits.depressionDepthCm)
    )
      issues.push({ key: 'depressionDepth' });
    if (!data.terrainNotes.trim()) issues.push({ key: 'terrainNotes' });
    if (!indications.alternativeCauses.trim()) issues.push({ key: 'alternativeCauses' });
    if (!data.evidence.some((entry) => entry.sensor === 'LiDAR'))
      issues.push({ key: 'lidarEvidence' });
  },
  reconnaissance(data, issues) {
    const reconnaissance = data.reconnaissance ?? emptyPhaseData().reconnaissance;
    if (!['confirmed', 'false-positive'].includes(data.review.finding))
      issues.push({ key: 'finding' });
    const sensors = new Set(data.evidence.map((entry) => entry.sensor));
    for (const sensor of ['GPR', 'Magnetometría', 'RGB', 'IR'] as const)
      if (!sensors.has(sensor)) issues.push({ key: 'velesEvidence', sensor });
    if (!withinLimits(reconnaissance.magneticReadingNt, phaseLimits.magneticReadingNt))
      issues.push({ key: 'magneticReading' });
    if (!withinLimits(reconnaissance.gprDepthCm, phaseLimits.gprDepthCm))
      issues.push({ key: 'gprDepth' });
    if (!withinLimits(reconnaissance.rtkAccuracyCm, phaseLimits.rtkAccuracyCm))
      issues.push({ key: 'rtkAccuracy' });
    if (!withinLimits(reconnaissance.localizationAccuracyCm, phaseLimits.localizationAccuracyCm))
      issues.push({ key: 'localizationAccuracy' });
    if (!reconnaissance.probability || !reconnaissance.priority) issues.push({ key: 'risk' });
    if (!reconnaissance.georeferencedPointReference.trim())
      issues.push({ key: 'georeferencedPoint' });
    if (!reconnaissance.riskMapReference.trim()) issues.push({ key: 'riskMap' });
    if (!reconnaissance.aiClassificationReference.trim()) issues.push({ key: 'aiClassification' });
    if (!reconnaissance.fusionCompleted) issues.push({ key: 'fusion' });
  },
  surveillance(data, issues) {
    const surveillance = data.surveillance ?? emptyPhaseData().surveillance;
    const sensors = new Set(data.evidence.map((entry) => entry.sensor));
    const start = resolveEventTime(surveillance.observationStartedAt, surveillance.eventTimeZone);
    const end = resolveEventTime(surveillance.observationEndedAt, surveillance.eventTimeZone);
    if (start === null || end === null || end < start) issues.push({ key: 'observationPeriod' });
    if (!surveillance.radioTechnologies.length) issues.push({ key: 'radioTechnologies' });
    if (!surveillance.methods.includes('imsi-imei-tmsi-capture'))
      issues.push({ key: 'identityCapture' });
    if (!surveillance.methods.includes('uav-camera-feed')) issues.push({ key: 'uavCamera' });
    if (
      !surveillance.methods.some(
        (method) =>
          method === 'precision-mapping' || method === 'silent-call-df' || method === 'target-api',
      )
    )
      issues.push({ key: 'geolocationMethod' });
    if (!surveillance.deployment) issues.push({ key: 'deployment' });
    if (
      (surveillance.deployment === 'uav' || surveillance.deployment === 'combined') &&
      !withinLimits(surveillance.coveredChannels, phaseLimits.coveredChannels)
    )
      issues.push({ key: 'uavChannels' });
    if (
      surveillance.duplicatedChannelConfiguration &&
      !withinLimits(surveillance.coveredChannels, { ...phaseLimits.coveredChannels, min: 4 })
    )
      issues.push({ key: 'duplicatedChannels' });
    if (!withinLimits(surveillance.activeDeviceCount, phaseLimits.activeDeviceCount))
      issues.push({ key: 'activeDevices' });
    if (!surveillance.humanActivity) issues.push({ key: 'humanActivity' });
    if (surveillance.environmentDecision !== 'clear-for-mitigation')
      issues.push({ key: 'environmentDecision' });
    if (!sensors.has('EO/IR')) issues.push({ key: 'eoIrEvidence' });
    if (!sensors.has('IMSI/IMEI/TMSI')) issues.push({ key: 'identityEvidence' });
  },
  mitigation(data, issues) {
    const mitigation = data.mitigation ?? emptyPhaseData().mitigation;
    const sensors = new Set(data.evidence.map((entry) => entry.sensor));
    if (!mitigation.coordinateReceived) issues.push({ key: 'coordinateReceived' });
    if (mitigation.platform !== 'husky-route-clearance') issues.push({ key: 'mitigationPlatform' });
    if (!mitigation.protectionLevel) issues.push({ key: 'protectionLevel' });
    if (!mitigation.personnelProtectionConfirmed || !mitigation.equipmentProtectionConfirmed)
      issues.push({ key: 'protectionConfirmed' });
    if (!withinLimits(mitigation.detectionAssets, phaseLimits.detectionAssets))
      issues.push({ key: 'detectionAssets' });
    if (!withinLimits(mitigation.interrogationAssets, phaseLimits.interrogationAssets))
      issues.push({ key: 'interrogationAssets' });
    if (!mitigation.gprCoverageOverlap) issues.push({ key: 'gprOverlap' });
    if (!withinLimits(mitigation.safetyMarginM, phaseLimits.safetyMarginM))
      issues.push({ key: 'safetyMargin' });
    if (!mitigation.remoteInterrogationCompleted) issues.push({ key: 'remoteInterrogation' });
    if (
      !mitigation.artifactType.trim() ||
      !mitigation.orientation.trim() ||
      !mitigation.activationMechanism.trim()
    )
      issues.push({ key: 'artifactDetails' });
    if (!mitigation.eodHandoffReference.trim()) issues.push({ key: 'eodHandoff' });
    if (mitigation.neutralizationResult !== 'neutralized') issues.push({ key: 'neutralization' });
    if (!mitigation.routeResult) issues.push({ key: 'routeResult' });
    if (
      !mitigation.techintComposition.trim() ||
      !mitigation.techintManufacture.trim() ||
      !mitigation.techintSignature.trim()
    )
      issues.push({ key: 'techintDetails' });
    if (!mitigation.catalogFeedbackReference.trim()) issues.push({ key: 'catalogFeedback' });
    for (const sensor of ['GPR', 'EOD', 'TECHINT'] as const)
      if (!sensors.has(sensor)) issues.push({ key: 'mitigationEvidence', sensor });
  },
};

export function notePhaseIssues(
  note: Note,
  stage: DetectionStage,
  data: NotePhaseData,
  dictionary: WorkflowDictionary = esWorkflow,
): string[] {
  return notePhaseIssueDetails(note, stage, data).map(({ key, sensor }) => {
    const label = sensor === 'Magnetometría' ? dictionary.issues.magnetometrySensor : sensor;
    return label ? dictionary.issues[key].replace('{sensor}', label) : dictionary.issues[key];
  });
}

export function noteProgress(
  workflow: Pick<NoteWorkflow, 'status' | 'currentStage'>,
  dictionary: WorkflowDictionary = esWorkflow,
): string {
  if (workflow?.status === 'closed') return dictionary.progress.closed;
  if (workflow?.status === 'discarded') return dictionary.progress.discarded;
  const number =
    DETECTION_LAYERS.findIndex((layer) => layer.id === (workflow?.currentStage ?? 'indications')) +
    1;
  return dictionary.progress.pending.replace('{phase}', String(number));
}
