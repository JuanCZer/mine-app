import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { DetectionStage, DETECTION_LAYERS } from '../../core/models/detection.model';
import { Note } from '../../core/models/note.model';
import boundaries from './phase-boundaries.spec.json';
import { emptyNoteWorkflow, notePhaseIssueDetails } from '../../core/models/note-workflow.model';
import { NotePhaseEditor } from './note-phase-editor';
import { NoteWorkflowPanel } from './note-workflow';
import { I18nService } from '../../core/i18n/i18n.service';

describe('Navegación libre de fases', () => {
  let fixture: ComponentFixture<NoteWorkflowPanel>;
  let panel: NoteWorkflowPanel;
  let http: HttpTestingController;
  let note: Note;
  let dirty: boolean;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [NoteWorkflowPanel],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(NoteWorkflowPanel);
    panel = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    note = {
      id: 'incident-1',
      title: 'Incidencia',
      content: 'Observación',
      state: 'Sector',
      altitude: 19,
      longitude: -99,
      createdAt: '',
      updatedAt: '',
      revision: 0,
      workflow: emptyNoteWorkflow(),
    };
    dirty = false;
    panel.dirtyChange.subscribe((value) => (dirty = value));
    panel.updated.subscribe((updated) => {
      note = updated;
      fixture.componentRef.setInput('note', updated);
    });
    fixture.componentRef.setInput('note', note);
    await render();
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('mine.ui.language');
  });

  async function render() {
    fixture.detectChanges();
    for (const request of http.match((req) => req.url === '/api/catalogs')) {
      const catalogs = Object.fromEntries(
        request.request.params
          .get('keys')!
          .split(',')
          .map((key) => [
            key,
            [
              {
                id: key,
                code: key === 'sensors' ? 'GPR' : 'test',
                label: key,
                active: true,
                sortOrder: 1,
              },
            ],
          ]),
      );
      request.flush({ version: 1, catalogs });
    }
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function editor(stage: DetectionStage): NotePhaseEditor {
    return fixture.debugElement
      .queryAll(By.directive(NotePhaseEditor))
      .map((element) => element.componentInstance as NotePhaseEditor)
      .find((component) => component.phase().stage === stage)!;
  }

  async function select(stage: DetectionStage) {
    const index = DETECTION_LAYERS.findIndex((layer) => layer.id === stage);
    const button = fixture.nativeElement.querySelectorAll('.progress-track button')[
      index
    ] as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    button.click();
    await render();
    expect(panel.selected()).toBe(stage);
  }

  it('permite saltar directamente a fase 4 y muestra los requisitos pendientes', async () => {
    await select('mitigation');
    expect(editor('mitigation').form.enabled).toBe(true);
    expect(editor('mitigation').issues().length).toBeGreaterThan(0);
    const body = fixture.nativeElement.querySelector('.progress-track').textContent;
    expect(body).toContain('pendientes');
    expect(body).not.toContain('Bloqueada');
  });

  it('actualiza los catálogos al volver a una fase sin perder borradores ni recargar al escribir o traducir', async () => {
    const first = editor('indications');
    first.form.controls.baseline.setValue('Referencia en edición');
    first.evidencePanel!.form.controls.reference.setValue('Evidencia pendiente');
    await select('reconnaissance');

    panel.select('indications');
    fixture.detectChanges();
    const request = http.expectOne(
      (req) => req.url === '/api/catalogs' && req.params.get('stage') === 'indications',
    );
    expect(first.catalogsLoading()).toBe(true);
    request.flush({
      version: 2,
      catalogs: {
        soils: [
          { id: 'new', code: 'new', label: 'Etiqueta actualizada', active: true, sortOrder: 1 },
        ],
      },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(first.catalogs().soils?.[0].label).toBe('Etiqueta actualizada');
    expect(first.form.controls.baseline.value).toBe('Referencia en edición');
    expect(first.evidencePanel!.form.controls.reference.value).toBe('Evidencia pendiente');
    expect(fixture.nativeElement.textContent).not.toContain('Actualizar catálogos');

    first.form.controls.baseline.setValue('Sigo editando');
    TestBed.inject(I18nService).setLanguage('en');
    fixture.detectChanges();
    http.expectNone((req) => req.url === '/api/catalogs');
  });

  it('traduce fases y pendientes sin perder borradores ni evidencia al cambiar de idioma', async () => {
    const first = editor('indications');
    first.form.controls.baseline.setValue('Mi referencia original');
    first.evidencePanel!.form.controls.reference.setValue('Mi evidencia incompleta');
    await select('reconnaissance');
    await select('surveillance');
    await select('mitigation');
    editor('mitigation').form.controls.artifactType.setValue('Mi artefacto');
    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('en');
    fixture.detectChanges();
    http.expectNone('/api/catalogs');
    await render();

    expect(panel.selected()).toBe('mitigation');
    expect(fixture.nativeElement.querySelector('.progress-track').textContent).toContain(
      'Early indications',
    );
    expect(fixture.nativeElement.querySelector('.progress-track').textContent).toContain(
      'pending requirements',
    );
    expect(editor('mitigation').issues()).toContain(
      'Confirm receipt of the exact VELES coordinate.',
    );
    expect(editor('indications').issues()).toContain('The comparison survey reference is missing.');
    expect(editor('reconnaissance').issues()).toContain(
      'The assessment is pending or inconclusive.',
    );
    expect(editor('surveillance').issues()).toContain(
      'Check the site time zone and the start and end of the surveillance period.',
    );
    expect(editor('mitigation').form.controls.artifactType.value).toBe('Mi artefacto');
    await select('indications');
    expect(editor('indications')).toBe(first);
    expect(first.form.controls.baseline.value).toBe('Mi referencia original');
    expect(first.evidencePanel!.form.controls.reference.value).toBe('Mi evidencia incompleta');
    expect(dirty).toBe(true);
    i18n.setLanguage('es');
    await render();
    expect(fixture.nativeElement.querySelector('.progress-track').textContent).toContain(
      'Indicios tempranos',
    );
    expect(first.form.controls.baseline.value).toBe('Mi referencia original');
    http.expectNone((request) => request.url.startsWith('/api/notes'));
  });

  it('retraduce el aviso de guardado visible sin volver a enviar el borrador', async () => {
    editor('indications').form.controls.baseline.setValue('Referencia conservada');
    await render();
    editor('indications').save();
    const request = http.expectOne('/api/notes/incident-1/phases/indications');
    const saved = structuredClone(note);
    saved.revision = 1;
    saved.workflow!.phases[0].data = request.request.body.data;
    request.flush(saved);
    await vi.waitFor(() => expect(panel.busy()).toBe(false));
    await render();
    expect(panel.message()).toContain('Borrador guardado.');

    TestBed.inject(I18nService).setLanguage('en');
    await render();
    expect(panel.message()).toContain('Draft saved.');
    expect(editor('indications').form.controls.baseline.value).toBe('Referencia conservada');
    http.expectNone((request) => request.url.startsWith('/api/notes'));
  });

  it('indica cómo resolver la hora local sin cambiar un instante histórico', async () => {
    const controls = editor('indications').form.controls;
    const message = () => fixture.nativeElement.querySelector('.site-time-warning')?.textContent;
    controls.observedAt.setValue('2026-03-08T02:30');
    await render();
    expect(message()).toContain('zona');
    controls.eventTimeZone.setValue('America/New_York');
    await render();
    expect(message()).toContain('horario');
    TestBed.inject(I18nService).setLanguage('en');
    await render();
    expect(message()).toContain('clock');
    controls.observedAt.setValue('2026-03-08T08:30Z');
    await render();
    expect(message()).toBeUndefined();
    expect(fixture.nativeElement.querySelector('.saved-instant').textContent).toContain(
      '2026-03-08T08:30Z',
    );
    expect(editor('indications').draft().indications.observedAt).toBe('2026-03-08T08:30Z');
    await select('surveillance');
    const other = editor('surveillance').form.controls;
    other.observationStartedAt.setValue('2026-09-20T17:00Z');
    other.observationEndedAt.setValue('2026-09-20T11:45');
    await render();
    expect(message()).toContain('zone');
    other.eventTimeZone.setValue('America/Monterrey');
    await render();
    expect(message()).toBeUndefined();
  });

  for (const stage of Object.keys(boundaries) as DetectionStage[]) {
    it('comparte límites de campos y requisitos con la API de ' + stage, async () => {
      await select(stage);
      const component = editor(stage);
      const form = component.form;
      form.controls.signatures.setValue(['surface-removal']);
      form.controls.deployment.setValue('combined');
      await render();
      for (const entry of boundaries[stage]) {
        const { field, low, high, key } = entry;
        const control = form.get(field)!;
        const hasIssue = () =>
          notePhaseIssueDetails(note, stage, component.draft()).some((issue) => issue.key === key);
        control.setValue(null);
        expect(control.valid, field + ' acepta borrador vacío').toBe(true);
        expect(hasIssue(), field + ' requerido para validar').toBe(true);
        const input = fixture.nativeElement.querySelector('input[formControlName="' + field + '"]');
        expect(input, field).not.toBeNull();
        for (const value of [low, high]) {
          control.setValue(value);
          expect(control.valid, field + ' ' + value).toBe(true);
          expect(input.validity.valid, field + ' validez nativa ' + value).toBe(true);
          expect(hasIssue(), field + ' ' + value).toBe(false);
        }
        const invalid = [low > 0 ? Math.max(0, low - 1) : -1, high + 1];
        if ('integer' in entry) invalid.push(low + 0.5);
        for (const value of invalid) {
          control.setValue(value);
          expect(control.invalid, field + ' ' + value).toBe(true);
          expect(hasIssue(), field + ' ' + value).toBe(true);
        }
      }
    });
  }

  it('solo exige la profundidad con remoción y cuatro canales con duplicación', async () => {
    const first = editor('indications');
    first.form.controls.signatures.setValue(['surface-removal']);
    first.form.controls.depressionDepthCm.setValue(2);
    await render();
    expect(first.form.invalid).toBe(true);
    first.form.controls.signatures.setValue(['vegetation-change']);
    await render();
    expect(first.form.valid).toBe(true);
    expect(
      notePhaseIssueDetails(note, 'indications', first.draft()).some(
        (i) => i.key === 'depressionDepth',
      ),
    ).toBe(false);
    await select('surveillance');
    const third = editor('surveillance');
    third.form.controls.deployment.setValue('combined');
    third.form.controls.coveredChannels.setValue(1);
    await render();
    expect(third.form.invalid).toBe(true);
    third.form.controls.deployment.setValue('ground');
    await render();
    expect(third.form.valid).toBe(true);
    third.form.controls.deployment.setValue('combined');
    third.form.controls.duplicatedChannelConfiguration.setValue(true);
    for (const channels of [3, 4]) {
      third.form.controls.coveredChannels.setValue(channels);
      expect(
        notePhaseIssueDetails(note, 'surveillance', third.draft()).some(
          (i) => i.key === 'duplicatedChannels',
        ),
      ).toBe(channels < 4);
    }
  });

  it('acepta valores positivos menores a 0.1 y conserva los máximos de la fase 1', () => {
    const first = editor('indications');
    for (const [field, max] of [
      ['flightDurationMin', 43],
      ['payloadLb', 19.1],
      ['missionSpeedMph', 56],
    ] as const) {
      const control = first.form.controls[field];
      for (const value of [0.0001, 0.05, max]) {
        control.setValue(value);
        expect(control.valid).toBe(true);
      }
      for (const value of [-1, 0, max + 0.1]) {
        control.setValue(value);
        expect(control.invalid).toBe(true);
      }
    }
  });

  it('conserva la zona elegida del sitio en cada fase sin usar la del navegador', async () => {
    for (const [stage, zone] of [
      ['indications', 'America/Monterrey'],
      ['surveillance', 'America/New_York'],
    ] as const) {
      await select(stage);
      const current = editor(stage);
      const control = current.form.controls.eventTimeZone;
      expect(control?.value).toBe('');
      control.setValue(zone);
      expect(current.draft()[stage]).toMatchObject({ eventTimeZone: zone });
    }
    await select('indications');
    expect(editor('indications').form.get('eventTimeZone')?.value).toBe('America/Monterrey');
  });

  it('conserva campos inválidos y evidencia a medio escribir al cambiar de fase', async () => {
    const first = editor('indications');
    first.form.controls.baseline.setValue('Borrador local');
    first.form.controls.flightDurationMin.setValue(100);
    first.evidencePanel!.form.controls.reference.setValue('Evidencia sin terminar');
    await render();
    await select('mitigation');
    editor('mitigation').form.controls.artifactType.setValue('Otro borrador');
    await render();
    await select('indications');
    expect(editor('indications').form.controls.baseline.value).toBe('Borrador local');
    expect(editor('indications').form.controls.flightDurationMin.value).toBe(100);
    expect(editor('indications').evidencePanel!.form.controls.reference.value).toBe(
      'Evidencia sin terminar',
    );
    expect(dirty).toBe(true);
    await select('mitigation');
    expect(editor('mitigation').form.controls.artifactType.value).toBe('Otro borrador');
  });

  it('guarda una fase futura incompleta sin borrar cambios de otra fase', async () => {
    editor('indications').form.controls.baseline.setValue('Pendiente local');
    await render();
    await select('mitigation');
    editor('mitigation').form.controls.artifactType.setValue('Parcial');
    await render();
    editor('mitigation').save();
    const request = http.expectOne('/api/notes/incident-1/phases/mitigation');
    expect(request.request.body.expectedRevision).toBe(0);
    expect(request.request.body.data.mitigation.artifactType).toBe('Parcial');
    const updated = structuredClone(note);
    updated.revision = 1;
    updated.workflow!.phases[3].data = request.request.body.data;
    request.flush(updated);
    await vi.waitFor(() => expect(panel.busy()).toBe(false));
    await render();
    expect(dirty).toBe(true);
    expect(editor('mitigation').dirty()).toBe(false);
    await select('indications');
    expect(editor('indications').form.controls.baseline.value).toBe('Pendiente local');
    editor('indications').save();
    const next = http.expectOne('/api/notes/incident-1/phases/indications');
    expect(next.request.body.expectedRevision).toBe(1);
    next.flush({ error: 'La incidencia cambió.' }, { status: 409, statusText: 'Conflict' });
    await vi.waitFor(() => expect(panel.busy()).toBe(false));
    await render();
    await select('surveillance');
    await select('indications');
    expect(editor('indications').form.controls.baseline.value).toBe('Pendiente local');
    expect(dirty).toBe(true);
  });

  it('mantiene la validación formal en orden aunque se pueda editar cualquier fase', async () => {
    await select('surveillance');
    await panel.validate();
    http.expectNone((req) => req.url.endsWith('/validate'));
    expect(editor('surveillance').form.enabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Para validar esta fase');
  });

  it('elimina borradores locales al recargar explícitamente y cambiar de incidencia', async () => {
    editor('indications').form.controls.baseline.setValue('Descartar en recarga');
    await render();
    await select('surveillance');
    editor('surveillance').form.controls.observationStartedAt.setValue('2026-11-23T10:00');
    fixture.componentRef.setInput('resetToken', 1);
    await render();
    await select('indications');
    expect(editor('indications').form.controls.baseline.value).toBe('');
    expect(dirty).toBe(false);
    editor('indications').form.controls.baseline.setValue('No pertenece a otra incidencia');
    fixture.componentRef.setInput('note', { ...note, id: 'incident-2' });
    await render();
    expect(editor('indications').form.controls.baseline.value).toBe('');
    expect(dirty).toBe(false);
  });

  it('permite consultar borradores posteriores de una incidencia descartada sin editarlos', async () => {
    note.workflow!.status = 'discarded';
    note.workflow!.currentStage = null;
    note.workflow!.phases[0].validatedAt = '2026-11-23T10:00:00Z';
    note.workflow!.phases[1].validatedAt = '2026-11-23T11:00:00Z';
    note.workflow!.phases[3].data.mitigation.artifactType = 'Borrador conservado';
    fixture.componentRef.setInput('note', structuredClone(note));
    await render();
    await select('mitigation');
    expect(editor('mitigation').form.disabled).toBe(true);
    expect(editor('mitigation').form.controls.artifactType.value).toBe('Borrador conservado');
    await panel.save(editor('mitigation').draft());
    http.expectNone((req) => req.url.startsWith('/api/notes/'));
  });
});
