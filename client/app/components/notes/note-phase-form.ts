import { phaseLimits, PhaseNumberRange, withinLimits } from '../../core/models/phase-number';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import type { DetectionStage, Season, Soil, StageReview } from '../../core/models/detection.model';
import {
  emptyPhaseData,
  NotePhaseData,
  EnvironmentDecision,
  IndicationCollectionSource,
  IndicationSignature,
  HumanActivity,
  MitigationIntake,
  NeutralizationResult,
  ProtectionLevel,
  RadioTechnology,
  RiskLevel,
  RouteResult,
  SurveillanceDeployment,
  SurveillanceMethod,
} from '../../core/models/note-workflow.model';

// Missing numbers are valid in a draft. Hidden values keep the API's draft range.
function numericField(range: PhaseNumberRange | (() => PhaseNumberRange)) {
  return new FormControl<number | null>(null, (control) => {
    const limits = typeof range === 'function' ? range() : range;
    return control.value === null || withinLimits(control.value, limits) ? null : { range: true };
  });
}

export function createPhaseForm() {
  const signatures = new FormControl<IndicationSignature[]>([], { nonNullable: true });
  const deployment = new FormControl<SurveillanceDeployment>('', { nonNullable: true });
  return new FormGroup({
    eventTimeZone: new FormControl('', { nonNullable: true }),
    baseline: new FormControl('', { nonNullable: true, validators: Validators.maxLength(500) }),
    comparison: new FormControl('', { nonNullable: true, validators: Validators.maxLength(500) }),
    finding: new FormControl<StageReview['finding']>('pending', { nonNullable: true }),
    soil: new FormControl<Soil>('unknown', { nonNullable: true }),
    season: new FormControl<Season>('unknown', { nonNullable: true }),
    terrainNotes: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(2000),
    }),
    indicationPlatform: new FormControl<string>('', { nonNullable: true }),
    blueUasNdaaCompliant: new FormControl(false, { nonNullable: true }),
    flightDurationMin: numericField(phaseLimits.flightDurationMin),
    lidarPointRate: numericField(phaseLimits.lidarPointRate),
    payloadLb: numericField(phaseLimits.payloadLb),
    missionSpeedMph: numericField(phaseLimits.missionSpeedMph),
    windKnots: numericField(phaseLimits.windKnots),
    terrainModelReference: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(500),
    }),
    differentialAnalysisCompleted: new FormControl(false, { nonNullable: true }),
    surfaceVariationMm: numericField(phaseLimits.surfaceVariationMm),
    actionableAlertGenerated: new FormControl(false, { nonNullable: true }),
    personnelNotExposed: new FormControl(false, { nonNullable: true }),
    coordinateTransferredToVeles: new FormControl(false, { nonNullable: true }),
    observedAt: new FormControl('', { nonNullable: true, validators: Validators.maxLength(50) }),
    collectionSource: new FormControl<IndicationCollectionSource>('', { nonNullable: true }),
    signatures,
    alternativeCauses: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(2000),
    }),
    depressionDepthCm: numericField(() =>
      signatures.value.includes('surface-removal')
        ? phaseLimits.depressionDepthCm
        : { min: 0, max: 100 },
    ),
    magneticReadingNt: numericField(phaseLimits.magneticReadingNt),
    gprDepthCm: numericField(phaseLimits.gprDepthCm),
    rtkAccuracyCm: numericField(phaseLimits.rtkAccuracyCm),
    localizationAccuracyCm: numericField(phaseLimits.localizationAccuracyCm),
    probability: new FormControl<RiskLevel>('', { nonNullable: true }),
    priority: new FormControl<RiskLevel>('', { nonNullable: true }),
    georeferencedPointReference: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(500),
    }),
    riskMapReference: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(500),
    }),
    aiClassificationReference: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(500),
    }),
    fusionCompleted: new FormControl(false, { nonNullable: true }),
    observationStartedAt: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(50),
    }),
    observationEndedAt: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(50),
    }),
    radioTechnologies: new FormControl<RadioTechnology[]>([], { nonNullable: true }),
    methods: new FormControl<SurveillanceMethod[]>([], { nonNullable: true }),
    deployment,
    coveredChannels: numericField(() =>
      deployment.value === 'uav' || deployment.value === 'combined'
        ? phaseLimits.coveredChannels
        : { ...phaseLimits.coveredChannels, min: 0 },
    ),
    duplicatedChannelConfiguration: new FormControl(false, { nonNullable: true }),
    activeDeviceCount: numericField(phaseLimits.activeDeviceCount),
    humanActivity: new FormControl<HumanActivity>('', { nonNullable: true }),
    environmentDecision: new FormControl<EnvironmentDecision>('', { nonNullable: true }),
    coordinateReceived: new FormControl(false, { nonNullable: true }),
    platform: new FormControl<MitigationIntake['platform']>('', { nonNullable: true }),
    protectionLevel: new FormControl<ProtectionLevel>('', { nonNullable: true }),
    personnelProtectionConfirmed: new FormControl(false, { nonNullable: true }),
    equipmentProtectionConfirmed: new FormControl(false, { nonNullable: true }),
    detectionAssets: numericField(phaseLimits.detectionAssets),
    interrogationAssets: numericField(phaseLimits.interrogationAssets),
    gprCoverageOverlap: new FormControl(false, { nonNullable: true }),
    safetyMarginM: numericField(phaseLimits.safetyMarginM),
    remoteInterrogationCompleted: new FormControl(false, { nonNullable: true }),
    artifactType: new FormControl('', { nonNullable: true, validators: Validators.maxLength(500) }),
    orientation: new FormControl('', { nonNullable: true, validators: Validators.maxLength(500) }),
    activationMechanism: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(500),
    }),
    eodHandoffReference: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(500),
    }),
    neutralizationResult: new FormControl<NeutralizationResult>('', { nonNullable: true }),
    routeResult: new FormControl<RouteResult>('', { nonNullable: true }),
    techintComposition: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(2000),
    }),
    techintManufacture: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(2000),
    }),
    techintSignature: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(2000),
    }),
    catalogFeedbackReference: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(500),
    }),
  });
}

type FormValues = ReturnType<ReturnType<typeof createPhaseForm>['getRawValue']>;

export function loadDraft(stage: DetectionStage, source: NotePhaseData) {
  const defaults = emptyPhaseData();
  const loaded = structuredClone(source);
  const data = {
    ...defaults,
    ...loaded,
    indications: {
      ...defaults.indications,
      ...loaded.indications,
      signatures: loaded.indications?.signatures ?? [],
    },
    reconnaissance: { ...defaults.reconnaissance, ...loaded.reconnaissance },
    surveillance: { ...defaults.surveillance, ...loaded.surveillance },
    mitigation: { ...defaults.mitigation, ...loaded.mitigation },
  };

  const values = {
    ...data.review,
    soil: data.soil,
    season: data.season,
    terrainNotes: data.terrainNotes,
    ...data.indications,
    indicationPlatform: data.indications.platform,
    ...data.reconnaissance,
    ...data.surveillance,
    ...data.mitigation,
    eventTimeZone:
      stage === 'indications' ? data.indications.eventTimeZone : data.surveillance.eventTimeZone,
  };
  return { data, values };
}

export function captureDraft(
  stage: DetectionStage,
  data: NotePhaseData,
  value: FormValues,
): NotePhaseData {
  const next = {
    ...data,
    review: {
      ...data.review,
      baseline: value.baseline,
      comparison: value.comparison,
      finding: value.finding,
    },
    soil: value.soil,
    season: value.season,
    terrainNotes: value.terrainNotes,
  };
  switch (stage) {
    case 'indications':
      return {
        ...next,
        indications: {
          platform: value.indicationPlatform,
          blueUasNdaaCompliant: value.blueUasNdaaCompliant,
          flightDurationMin: value.flightDurationMin,
          lidarPointRate: value.lidarPointRate,
          payloadLb: value.payloadLb,
          missionSpeedMph: value.missionSpeedMph,
          windKnots: value.windKnots,
          terrainModelReference: value.terrainModelReference,
          differentialAnalysisCompleted: value.differentialAnalysisCompleted,
          surfaceVariationMm: value.surfaceVariationMm,
          actionableAlertGenerated: value.actionableAlertGenerated,
          personnelNotExposed: value.personnelNotExposed,
          coordinateTransferredToVeles: value.coordinateTransferredToVeles,
          eventTimeZone: value.eventTimeZone,
          observedAt: value.observedAt,
          collectionSource: value.collectionSource,
          signatures: value.signatures,
          alternativeCauses: value.alternativeCauses,
          depressionDepthCm: value.depressionDepthCm,
        },
      };
    case 'reconnaissance':
      return {
        ...next,
        reconnaissance: {
          magneticReadingNt: value.magneticReadingNt,
          gprDepthCm: value.gprDepthCm,
          rtkAccuracyCm: value.rtkAccuracyCm,
          localizationAccuracyCm: value.localizationAccuracyCm,
          probability: value.probability,
          priority: value.priority,
          georeferencedPointReference: value.georeferencedPointReference,
          riskMapReference: value.riskMapReference,
          aiClassificationReference: value.aiClassificationReference,
          fusionCompleted: value.fusionCompleted,
        },
      };
    case 'surveillance':
      return {
        ...next,
        surveillance: {
          eventTimeZone: value.eventTimeZone,
          observationStartedAt: value.observationStartedAt,
          observationEndedAt: value.observationEndedAt,
          radioTechnologies: value.radioTechnologies,
          methods: value.methods,
          deployment: value.deployment,
          coveredChannels: value.coveredChannels,
          duplicatedChannelConfiguration: value.duplicatedChannelConfiguration,
          activeDeviceCount: value.activeDeviceCount,
          humanActivity: value.humanActivity,
          environmentDecision: value.environmentDecision,
        },
      };
    case 'mitigation':
      return {
        ...next,
        mitigation: {
          coordinateReceived: value.coordinateReceived,
          platform: value.platform,
          protectionLevel: value.protectionLevel,
          personnelProtectionConfirmed: value.personnelProtectionConfirmed,
          equipmentProtectionConfirmed: value.equipmentProtectionConfirmed,
          detectionAssets: value.detectionAssets,
          interrogationAssets: value.interrogationAssets,
          gprCoverageOverlap: value.gprCoverageOverlap,
          safetyMarginM: value.safetyMarginM,
          remoteInterrogationCompleted: value.remoteInterrogationCompleted,
          artifactType: value.artifactType,
          orientation: value.orientation,
          activationMechanism: value.activationMechanism,
          eodHandoffReference: value.eodHandoffReference,
          neutralizationResult: value.neutralizationResult,
          routeResult: value.routeResult,
          techintComposition: value.techintComposition,
          techintManufacture: value.techintManufacture,
          techintSignature: value.techintSignature,
          catalogFeedbackReference: value.catalogFeedbackReference,
        },
      };
  }
}
