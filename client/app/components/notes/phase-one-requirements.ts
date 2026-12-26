import { es, WorkflowDictionary } from '../../core/i18n/workflow-dictionary';
import { Note } from '../../core/models/note.model';
import { NotePhaseData, notePhaseIssues } from '../../core/models/note-workflow.model';

type RequirementKey = keyof WorkflowDictionary['issues'];
export type PhaseOneSectionId = '1.1' | '1.2' | '1.3' | '1.4' | '1.5';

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

export function phaseOnePendingSections(note: Note, data: NotePhaseData): PhaseOneSectionId[] {
  const pending = new Set(notePhaseIssues(note, 'indications', data, requirementDictionary));
  return sections
    .filter((section) => section.requirements.some((key) => pending.has(key)))
    .map((section) => section.id);
}
