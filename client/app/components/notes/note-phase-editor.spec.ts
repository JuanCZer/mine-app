import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Note } from '../../core/models/note.model';
import { emptyNoteWorkflow, NotePhase } from '../../core/models/note-workflow.model';
import { NotePhaseEditor } from './note-phase-editor';
import { I18nService } from '../../core/i18n/i18n.service';
import { AuthService } from '../../core/services/auth.service';

const catalog = (code: string, label = code, active = true) => ({
  id: code,
  code,
  label,
  sortOrder: 1,
  active,
});

describe('NotePhaseEditor catalogs', () => {
  let fixture: ComponentFixture<NotePhaseEditor>;
  let component: NotePhaseEditor;
  let http: HttpTestingController;
  let phase: NotePhase;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [NotePhaseEditor],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            user: () => ({
              id: 'current-user',
              displayName: 'Usuario de prueba',
              username: 'test',
            }),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(NotePhaseEditor);
    component = fixture.componentInstance;
    phase = structuredClone(emptyNoteWorkflow().phases[0]);
    phase.data.soil = 'legacy-soil';
    const note: Note = {
      id: 'note-1',
      title: 'Incidencia',
      content: 'Cambio',
      state: 'Corredor',
      altitude: 19,
      longitude: -99,
      createdAt: '',
      updatedAt: '',
      workflow: emptyNoteWorkflow(),
    };
    fixture.componentRef.setInput('note', note);
    fixture.componentRef.setInput('phase', phase);
    fixture.componentRef.setInput('editable', true);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('mine.ui.language');
  });

  function flushIndications(activeSoil = true) {
    http
      .expectOne((request) => request.params.get('stage') === 'indications')
      .flush({
        version: 1,
        catalogs: {
          sensors: [catalog('LiDAR')],
          soils: [
            catalog('legacy-soil', 'Suelo histórico', false),
            ...(activeSoil ? [catalog('active-soil', 'Suelo actual')] : []),
          ],
          seasons: [catalog('dry', 'Seca')],
          platforms: [catalog('if1200a', 'IF1200A')],
          indicationSources: [catalog('if1200a-lidar', 'LiDAR')],
          indicationSignatures: [catalog('surface-removal', 'Remoción')],
        },
      });
  }

  function pendingSectionNumbers(): string[] {
    return [...fixture.nativeElement.querySelectorAll('.pending-sections li')].map((row: Element) =>
      row.getAttribute('data-section')!,
    );
  }

  it('resume los requisitos de Fase 1 en secciones únicas y visibles', async () => {
    flushIndications();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.issues().length).toBeGreaterThan(4);
    expect(pendingSectionNumbers()).toEqual(['1.2', '1.3', '1.4', '1.5']);
    expect(fixture.nativeElement.querySelector('.pending-count').textContent).toContain(
      '4 secciones pendientes',
    );
    expect(fixture.nativeElement.querySelector('.validation details')).toBeNull();
    expect(fixture.nativeElement.querySelector('.validation').textContent).not.toContain(
      component.dictionary.workflow.issues.baseline,
    );

    component.form.controls.baseline.setValue('Referencia de prueba');
    fixture.detectChanges();
    expect(pendingSectionNumbers()).toEqual(['1.2', '1.3', '1.4', '1.5']);
  });

  it('incluye una sola fila 1.1 cuando los datos generales tienen pendientes', async () => {
    flushIndications();
    await fixture.whenStable();
    const original = component.note();
    fixture.componentRef.setInput('note', { ...original, title: '', content: '' });
    fixture.detectChanges();
    expect(pendingSectionNumbers()).toEqual(['1.1', '1.2', '1.3', '1.4', '1.5']);

    fixture.componentRef.setInput('note', original);
    fixture.detectChanges();
    expect(pendingSectionNumbers()).toEqual(['1.2', '1.3', '1.4', '1.5']);
  });

  it('retira y reincorpora una sección según sus requisitos sin guardar datos', async () => {
    flushIndications();
    await fixture.whenStable();
    component.form.patchValue({
      actionableAlertGenerated: true,
      personnelNotExposed: true,
      coordinateTransferredToVeles: true,
    });
    fixture.detectChanges();
    expect(pendingSectionNumbers()).toEqual(['1.2', '1.3', '1.4']);

    component.form.controls.personnelNotExposed.setValue(false);
    fixture.detectChanges();
    expect(pendingSectionNumbers()).toEqual(['1.2', '1.3', '1.4', '1.5']);
    http.expectNone((request) => request.method !== 'GET');
  });

  it('traduce el resumen de secciones sin alterar el borrador ni su agrupación', async () => {
    flushIndications();
    await fixture.whenStable();
    component.form.controls.baseline.setValue('Borrador de prueba');
    const before = structuredClone(component.draft());
    TestBed.inject(I18nService).setLanguage('en');
    fixture.detectChanges();

    expect(pendingSectionNumbers()).toEqual(['1.2', '1.3', '1.4', '1.5']);
    expect(fixture.nativeElement.querySelector('.pending-count').textContent).toContain(
      '4 pending sections',
    );
    expect(fixture.nativeElement.querySelector('.pending-sections').textContent).toContain(
      'LiDAR surveys',
    );
    expect(component.draft()).toEqual(before);
  });

  it.each([2, 3, 4])(
    'agrupa los requisitos de Fase %i por sus bloques y conserva el borrador',
    async (number) => {
      flushIndications();
      await fixture.whenStable();
      const next = structuredClone(emptyNoteWorkflow().phases[number - 1]);
      fixture.componentRef.setInput('phase', next);
      fixture.detectChanges();
      http
        .expectOne((request) => request.params.get('stage') === next.stage)
        .flush({ version: 1, catalogs: {} });
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component.issues().length).toBeGreaterThan(2);
      expect(pendingSectionNumbers()).toEqual([`${number}.1`, `${number}.2`]);
      expect(fixture.nativeElement.querySelector('.validation details')).toBeNull();
      expect(fixture.nativeElement.querySelector('.pending-count').textContent).toContain(
        '2 secciones pendientes',
      );
      expect(
        fixture.nativeElement.querySelector('.phase-body > .section-number').textContent.trim(),
      ).toBe(`${number}.1`);
      expect(
        fixture.nativeElement
          .querySelector('app-evidence-panel .section-number')
          .textContent.trim(),
      ).toBe(`${number}.2`);

      const originalNote = component.note();
      fixture.componentRef.setInput('note', { ...originalNote, title: '', content: '' });
      fixture.detectChanges();
      expect(pendingSectionNumbers()).toEqual([`${number}.1`, `${number}.2`]);
      expect(fixture.nativeElement.querySelector('.pending-count').textContent).toContain(
        '2 secciones pendientes',
      );
      expect(fixture.nativeElement.querySelector('.general-data-notice').textContent).toContain(
        'Completa los datos generales de la incidencia en la Fase 1.',
      );
      fixture.componentRef.setInput('note', originalNote);
      fixture.detectChanges();
      expect(pendingSectionNumbers()).toEqual([`${number}.1`, `${number}.2`]);
      expect(fixture.nativeElement.querySelector('.general-data-notice')).toBeNull();

      const before = structuredClone(component.draft());
      TestBed.inject(I18nService).setLanguage('en');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.pending-count').textContent).toContain(
        '2 pending sections',
      );
      expect(fixture.nativeElement.querySelector('.pending-sections').textContent).toContain(
        'Phase information',
      );
      expect(pendingSectionNumbers()).toEqual([`${number}.1`, `${number}.2`]);
      expect(component.draft()).toEqual(before);
      http.expectNone((request) => request.method !== 'GET');
    },
  );

  it('añade al borrador la autoría y hora de aceptación sin guardar por HTTP', async () => {
    flushIndications();
    await fixture.whenStable();
    const before = Date.now();
    component.addEvidence({
      sensor: 'LiDAR',
      reference: 'REF-TEST',
      summary: 'Descripción de prueba',
    });
    const entry = component.draft().evidence[0];
    expect(entry).toMatchObject({
      recordedBy: { userId: 'current-user', displayName: 'Usuario de prueba' },
    });
    expect(Date.parse(entry.recordedAt!)).toBeGreaterThanOrEqual(before);
    expect(Date.parse(entry.recordedAt!)).toBeLessThanOrEqual(Date.now());
    expect(component.dirty()).toBe(true);
    http.expectNone((request) => request.method !== 'GET');
  });

  it('separa las referencias pendientes de los datos guardables y conserva el borrador al traducir', async () => {
    flushIndications();
    await fixture.whenStable();
    component.form.controls.baseline.setValue('Referencia existente');
    fixture.detectChanges();
    const before = structuredClone(component.draft());
    const pending = fixture.nativeElement.querySelector('app-reference-review') as HTMLElement;
    expect(pending).not.toBeNull();
    expect(pending.closest('form')).toBeNull();
    expect(fixture.nativeElement.querySelector('form form')).toBeNull();
    TestBed.inject(I18nService).setLanguage('en');
    fixture.detectChanges();
    expect(pending.textContent).toContain('Pending definition');
    expect(component.draft()).toEqual(before);
  });

  it('muestra la selección histórica inactiva sin hacerla seleccionable de nuevo', async () => {
    flushIndications();
    await fixture.whenStable();
    fixture.detectChanges();
    const option = [...fixture.nativeElement.querySelectorAll('option')].find(
      (candidate: HTMLOptionElement) => candidate.value === 'legacy-soil',
    ) as HTMLOptionElement;
    expect(option.textContent).toContain('(inactivo)');
    expect(option.disabled).toBe(true);
    expect(component.form.controls.soil.value).toBe('legacy-soil');
  });

  it('permite conservar una selección histórica aunque ya no queden alternativas activas', async () => {
    flushIndications(false);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.catalogsReady()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Suelo histórico (inactivo)');
  });

  it('normaliza firmas nulas del API antes de renderizar la fase', async () => {
    flushIndications();
    await fixture.whenStable();
    const phaseWithNullSignatures = structuredClone(phase);
    phaseWithNullSignatures.data.indications.signatures = null as never;
    fixture.componentRef.setInput('phase', phaseWithNullSignatures);

    expect(() => fixture.detectChanges()).not.toThrow();
    expect(component.form.controls.signatures.value).toEqual([]);
    expect(component.draft().indications.signatures).toEqual([]);
  });

  it('deduplica multiselecciones y conserva el borrador si falla una recarga', async () => {
    flushIndications();
    await fixture.whenStable();
    component.toggleSignature('surface-removal', true);
    component.toggleSignature('surface-removal', true);
    expect(component.form.controls.signatures.value).toEqual(['surface-removal']);
    component.form.controls.alternativeCauses.setValue('Borrador que debe persistir');

    const retry = component.loadCatalogs('indications', true);
    http
      .expectOne((request) => request.params.get('stage') === 'indications')
      .flush('fallo', {
        status: 503,
        statusText: 'Unavailable',
      });
    await retry;
    expect(component.draft().indications.alternativeCauses).toBe('Borrador que debe persistir');
    expect(component.catalogsError()).toContain('El borrador se conserva');
  });

  it('ignora una respuesta tardía y conserva el catálogo de la solicitud más reciente', async () => {
    const latest = component.loadCatalogs('indications', true);
    const requests = http.match((request) => request.params.get('stage') === 'indications');
    expect(requests).toHaveLength(2);

    requests[1].flush({
      version: 2,
      catalogs: {
        sensors: [catalog('LiDAR')],
        soils: [catalog('legacy-soil', 'Etiqueta vigente')],
        seasons: [catalog('dry', 'Seca')],
        platforms: [catalog('if1200a', 'IF1200A')],
        indicationSources: [catalog('if1200a-lidar', 'LiDAR')],
        indicationSignatures: [catalog('surface-removal', 'Remoción')],
      },
    });
    await latest;
    requests[0].flush({
      version: 1,
      catalogs: {
        sensors: [catalog('LiDAR')],
        soils: [catalog('legacy-soil', 'Etiqueta obsoleta')],
        seasons: [catalog('dry', 'Seca')],
        platforms: [catalog('if1200a', 'IF1200A')],
        indicationSources: [catalog('if1200a-lidar', 'LiDAR')],
        indicationSignatures: [catalog('surface-removal', 'Remoción')],
      },
    });

    expect(component.form.controls.soil.value).toBe('legacy-soil');
    expect(component.options('soils', 'legacy-soil')[0].label).toBe('Etiqueta vigente');
  });

  it('muestra la etiqueta congelada de una fase validada sin cambiar su código', async () => {
    phase.validatedAt = '2026-10-16T12:00:00Z';
    phase.catalogSnapshot = {
      version: 7,
      selections: [
        {
          field: 'soil',
          catalogKey: 'soils',
          code: 'legacy-soil',
          label: 'Etiqueta al validar',
          version: 7,
        },
      ],
    };
    fixture.componentRef.setInput('phase', phase);
    fixture.detectChanges();
    flushIndications();
    await fixture.whenStable();

    expect(component.form.controls.soil.value).toBe('legacy-soil');
    expect(component.options('soils', 'legacy-soil')[0].label).toBe('Etiqueta al validar');
  });

  it('traduce catálogos conocidos y mantiene etiquetas congeladas y valores originales', async () => {
    phase = structuredClone(phase);
    phase.validatedAt = '2026-11-25T12:00:00Z';
    phase.catalogSnapshot = {
      version: 7,
      selections: [
        {
          field: 'season',
          catalogKey: 'seasons',
          code: 'dry',
          label: 'Temporada al validar',
          version: 7,
        },
      ],
    };
    phase.data.season = 'dry';
    fixture.componentRef.setInput('phase', phase);
    fixture.detectChanges();
    flushIndications();
    await fixture.whenStable();
    expect(component.form.controls.season.value).toBe('dry');
    TestBed.inject(I18nService).setLanguage('en');
    fixture.detectChanges();

    expect(component.options('seasons', 'dry')[0].label).toBe('Temporada al validar');
    expect(
      component.options('soils', 'legacy-soil').find((item) => item.code === 'legacy-soil')?.label,
    ).toBe('Suelo histórico');
    expect(component.options('indicationSignatures')[0].label).toBe(
      'Surface removal or depression',
    );
    expect(component.catalogs().indicationSignatures![0].label).toBe('Remoción');
    expect(component.form.controls.season.value).toBe('dry');
    http.expectNone('/api/catalogs');
  });

  it('retraduce un error de catálogo visible y conserva el borrador', async () => {
    component.form.controls.baseline.setValue('Mi borrador');
    http
      .expectOne((request) => request.params.get('stage') === 'indications')
      .flush('fallo', { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    expect(component.catalogsError()).toContain('El borrador se conserva');
    TestBed.inject(I18nService).setLanguage('en');
    fixture.detectChanges();
    expect(component.catalogsError()).toContain('Your draft is retained');
    expect(component.form.controls.baseline.value).toBe('Mi borrador');
    http.expectNone('/api/catalogs');
  });
});
