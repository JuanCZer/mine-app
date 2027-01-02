import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NotesPage } from './notes';
import { emptyNoteWorkflow } from '../../core/models/note-workflow.model';
import { of } from 'rxjs';
import { CatalogsService } from '../../core/services/catalogs.service';

describe('navegación entre incidencias en la misma ruta', () => {
  afterEach(() => vi.restoreAllMocks());
  it('respeta el último enlace, restaura la URL al cancelar y abre un alta limpia', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'incidencias', component: NotesPage }]),
        {
          provide: CatalogsService,
          useValue: { reload: () => of({ catalogs: {} }), selectable: () => [] },
        },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    const note = (id: string) => ({
      id,
      title: id,
      content: 'C',
      state: 'S',
      altitude: null,
      longitude: null,
      workflow: emptyNoteWorkflow(),
    });
    const page = await harness.navigateByUrl('/incidencias?note=a', NotesPage);
    http.expectOne('/api/notes/a').flush(note('a'));
    await vi.waitFor(() => expect(page.selected()?.id).toBe('a'));
    await harness.navigateByUrl('/incidencias?note=b', NotesPage);
    const b = http.expectOne('/api/notes/b');
    await harness.navigateByUrl('/incidencias?note=c', NotesPage);
    expect(b.cancelled).toBe(true);
    http.expectOne('/api/notes/c').flush(note('c'));
    await vi.waitFor(() => expect(page.selected()?.id).toBe('c'));
    page.form.controls.title.setValue('pendiente');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await router.navigateByUrl('/incidencias?new=1');
    await vi.waitFor(() => expect(router.url).toBe('/incidencias?note=c'));
    expect(page.form.controls.title.value).toBe('pendiente');
    confirm.mockReturnValue(true);
    await router.navigateByUrl('/incidencias?new=1');
    expect(page.selected()).toBeNull();
    expect(page.form.controls.title.value).toBe('');
    http.verify();
  });
});
