import { NotesService } from '../../core/services/notes.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { NotesPage } from './notes';

describe('NotesPage link selection', () => {
  let http: HttpTestingController;
  const note = {
    id: 'old',
    title: 'Anterior',
    content: 'C',
    state: 'S',
    altitude: 1,
    longitude: 1,
  };
  function open(params: Record<string, string>) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(params) } },
        },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.runInInjectionContext(
      () =>
        new NotesPage(
          TestBed.inject(NotesService),
          TestBed.inject(Router),
          TestBed.inject(ActivatedRoute),
        ),
    );
  }
  beforeEach(() => localStorage.removeItem('mine.ui.language'));
  afterEach(() => http.verify());

  it('starts empty from History without loading an existing incident, then creates once', async () => {
    const page = open({ new: '1' });
    const loading = page.load();
    for (const req of http.match('/api/notes')) req.flush([note]);
    await loading;
    expect(page.selected()).toBeNull();
    expect(page.form.controls.title.value).toBe('');
    page.form.setValue({ title: 'Nueva', content: 'C', state: 'S', altitude: 0, longitude: 0 });
    const saving = page.save();
    await page.save();
    http
      .expectOne({ method: 'POST', url: '/api/notes' })
      .flush({ ...note, id: 'new-id', title: 'Nueva' });
    await saving;
    expect(page.selected()?.id).toBe('new-id');
  });

  it('opens only the most recent detail on the default route', async () => {
    const page = open({});
    const loading = page.load();
    http
      .expectOne('/api/notes/summaries/page?limit=1')
      .flush({ items: [{ id: note.id }], nextCursor: 'next' });
    await vi.waitFor(() => http.expectOne('/api/notes/old')).then((req) => req.flush(note));
    await loading;
    expect(page.selected()?.id).toBe('old');
  });

  it('abre la última incidencia sin otra descarga si la API local aún no tiene resúmenes', async () => {
    const page = open({});
    const loading = page.load();
    http
      .expectOne('/api/notes/summaries/page?limit=1')
      .flush(null, { status: 404, statusText: 'Not Found' });
    http.expectOne({ method: 'GET', url: '/api/notes' }).flush([note, { ...note, id: 'second' }]);
    await loading;
    expect(page.loadFailed()).toBe(false);
    expect(page.selected()?.id).toBe(note.id);
    expect(page.form.controls.title.value).toBe(note.title);
  });

  it('inicia el editor vacío cuando la API anterior no devuelve incidencias', async () => {
    const page = open({});
    const loading = page.load();
    http
      .expectOne('/api/notes/summaries/page?limit=1')
      .flush(null, { status: 404, statusText: 'Not Found' });
    http.expectOne('/api/notes').flush([]);
    await loading;
    expect(page.loadFailed()).toBe(false);
    expect(page.selected()).toBeNull();
    expect(page.form.controls.title.value).toBe('');
  });

  for (const status of [401, 403, 429, 500, 503]) {
    it('mantiene el error ' + status + ' de resúmenes sin solicitar otro listado', async () => {
      const page = open({});
      const loading = page.load();
      http
        .expectOne('/api/notes/summaries/page?limit=1')
        .flush(null, { status, statusText: 'Error' });
      await loading;
      http.expectNone('/api/notes');
      expect(page.loadFailed()).toBe(true);
      expect(page.error()).not.toBe('');
    });
  }

  it('no sustituye una incidencia desaparecida por otra del listado', async () => {
    const page = open({});
    const loading = page.load();
    http
      .expectOne('/api/notes/summaries/page?limit=1')
      .flush({ items: [{ id: note.id }], nextCursor: null });
    const request = await vi.waitFor(() => http.expectOne('/api/notes/old'));
    request.flush(null, { status: 404, statusText: 'Not Found' });
    await loading;
    expect(page.loadFailed()).toBe(true);
    expect(page.selected()).toBeNull();
    http.expectNone('/api/notes');
  });

  it('loads the exact incident beyond the first page without requesting the list', async () => {
    const page = open({ note: 'old' });
    const loading = page.load();
    http.expectOne('/api/notes/old').flush(note);
    await loading;
    expect(page.selected()?.id).toBe('old');
    expect(page.form.controls.title.value).toBe('Anterior');
  });

  for (const [status, text] of [
    [404, 'incidencia solicitada'],
    [401, 'sesión activa'],
    [503, 'operación'],
  ] as const) {
    it('keeps the requested id on ' + status + ' and supports retry', async () => {
      const page = open({ note: 'old' });
      const loading = page.load();
      http.expectOne('/api/notes/old').flush({}, { status, statusText: 'Error' });
      await loading;
      expect(page.selected()).toBeNull();
      expect(page.error()).toContain(text);
      const retry = page.load();
      http.expectOne('/api/notes/old').flush(note);
      await retry;
      expect(page.selected()?.id).toBe('old');
      expect(page.error()).toBe('');
    });
  }
});
