import { emptyPhaseData } from '../../core/models/note-workflow.model';
import { captureDraft, createPhaseForm, loadDraft } from './note-phase-form';

describe('adaptadores del editor de fases', () => {
  for (const stage of ['indications', 'reconnaissance', 'surveillance', 'mitigation'] as const) {
    it('conserva datos, evidencias y campos no editados de ' + stage, () => {
      const input = emptyPhaseData();
      input.indications.eventTimeZone = 'America/Monterrey';
      input.indications.observedAt = '2026-09-20T10:30';
      input.indications.platform = 'if1200a';
      input.reconnaissance.riskMapReference = 'REF-2';
      input.surveillance.eventTimeZone = 'America/New_York';
      input.surveillance.observationStartedAt = '2026-09-21T11:00';
      input.mitigation.platform = 'husky-route-clearance';
      input.mitigation.artifactType = 'texto-4';
      input.review.reviewer = 'operator';
      const form = createPhaseForm();
      const loaded = loadDraft(stage, input);
      form.reset(loaded.values, { emitEvent: false });
      const result = captureDraft(stage, loaded.data, form.getRawValue());
      expect(result).toEqual(input);
      form.controls.terrainNotes.setValue('cambio');
      expect(captureDraft(stage, loaded.data, form.getRawValue())).toEqual({
        ...input,
        terrainNotes: 'cambio',
      });
      expect(input.terrainNotes).toBe('');
    });
  }
});
