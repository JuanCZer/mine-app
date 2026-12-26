import { es, WorkflowDictionary } from '../../core/i18n/workflow-dictionary';
import { Note } from '../../core/models/note.model';
import { DETECTION_LAYERS, DetectionStage } from '../../core/models/detection.model';
import { NotePhaseData, notePhaseIssues } from '../../core/models/note-workflow.model';

type RequirementKey = keyof WorkflowDictionary['issues'];
type PhaseOneSectionId = '1.1' | '1.2' | '1.3' | '1.4' | '1.5';

export interface PendingPhaseSection {
  id: string;
  title: string;
}

export interface PhaseRequirementSummary {
  sections: PendingPhaseSection[];
  generalDataPending: boolean;
}

// Reuse the existing validator with stable identifiers as copy. This avoids
// duplicating its conditions or grouping by translated message text.
const requirementDictionary: WorkflowDictionary = {
  ...es,
  issues: Object.fromEntries(
    Object.keys(es.issues).map((key) => [key, key]),
  ) as WorkflowDictionary['issues'],
};

const sections: readonly { id: PhaseOneSectionId; requirements: readonly RequirementKey[] }[] = [
  { id: '1.1', requirements: ['initialRecord'] },
  {
    id: '1.2',
    requirements: [
      'baseline',
      'comparison',
      'indicationPlatform',
      'platformCompliance',
      'flightDuration',
      'lidarPointRate',
      'payload',
      'missionSpeed',
      'wind',
      'terrainModel',
      'observedAt',
      'collectionSource',
    ],
  },
  {
    id: '1.3',
    requirements: [
      'differentialAnalysis',
      'surfaceVariation',
      'signatures',
      'depressionDepth',
      'terrainNotes',
      'alternativeCauses',
    ],
  },
  { id: '1.4', requirements: ['lidarEvidence'] },
  {
    id: '1.5',
    requirements: ['actionableAlert', 'personnelNotExposed', 'coordinateTransferred'],
  },
];

const evidenceRequirements: Record<
  Exclude<DetectionStage, 'indications'>,
  readonly RequirementKey[]
> = {
  reconnaissance: ['velesEvidence'],
  surveillance: ['eoIrEvidence', 'identityEvidence'],
  mitigation: ['mitigationEvidence'],
};

export function phaseRequirementSummary(
  note: Note,
  stage: DetectionStage,
  data: NotePhaseData,
  dictionary: WorkflowDictionary,
): PhaseRequirementSummary {
  const pending = new Set(notePhaseIssues(note, stage, data, requirementDictionary));
  if (stage === 'indications') {
    const titles: Record<PhaseOneSectionId, string> = {
      '1.1': dictionary.notes.identityHeading,
      '1.2': dictionary.presentation.records,
      '1.3': dictionary.presentation.details,
      '1.4': dictionary.evidence.heading,
      '1.5': dictionary.indications.result,
    };
    return {
      sections: sections
        .filter((section) => section.requirements.some((key) => pending.has(key)))
        .map(({ id }) => ({ id, title: titles[id] })),
      generalDataPending: false,
    };
  }

  // The remaining phases contain one information form and one evidence panel.
  // Repeated evidence messages belong to the same panel, including messages
  // whose original copy interpolates a sensor name.
  const number = DETECTION_LAYERS.findIndex((layer) => layer.id === stage) + 1;
  const evidenceKeys = new Set<string>(evidenceRequirements[stage]);
  const result: PendingPhaseSection[] = [];
  if ([...pending].some((key) => key !== 'initialRecord' && !evidenceKeys.has(key))) {
    result.push({ id: `${number}.1`, title: dictionary.presentation.phaseData });
  }
  if ([...pending].some((key) => evidenceKeys.has(key))) {
    result.push({ id: `${number}.2`, title: dictionary.evidence.heading });
  }
  return { sections: result, generalDataPending: pending.has('initialRecord') };
}
