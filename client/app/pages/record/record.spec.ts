import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { I18nService } from '../../core/i18n/i18n.service';
import { RecordPage } from './record';

describe('RecordPage', () => {
  const url = '/api/notes/summaries/page';
  const record = {
    id: 'a',
    title: 'Registro original',
    content: 'Notas del usuario',
    state: 'Área propia',
    altitude: 19.432123,
    longitude: -99,
    updatedAt: '2026-11-25T12:00:00Z',
    status: 'open',
    currentStage: 'surveillance',
  };
  beforeEach(() => localStorage.removeItem('mine.ui.language'));
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    localStorage.removeItem('mine.ui.language');
  });
  function render() {
    TestBed.configureTestingModule({
      imports: [RecordPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(RecordPage);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const request = () => http.expectOne((req) => req.url === url);
    const search = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    const type = (term: string) => {
      search.value = term;
      search.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    return { fixture, request, search, type };
  }
  it('preserves search and user data when switching language without refetching', async () => {
    const { fixture, request, search, type } = render();
    request().flush({ items: [], nextCursor: null });
    expect(fixture.nativeElement.querySelector('.intro a').getAttribute('href')).toBe(
      '/incidencias?new=1',
    );
    type('original');
    const filtered = await vi.waitFor(request);
    expect(filtered.request.params.get('q')).toBe('original');
    filtered.flush({ items: [record], nextCursor: null });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('1 REGISTRO');
    TestBed.inject(I18nService).setLanguage('en');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('1 RECORD');
    expect(fixture.nativeElement.textContent).toContain('Incident tracking.');
    expect(fixture.nativeElement.textContent).toContain('Notas del usuario');
    expect(search.value).toBe('original');
  });
  it('mantiene la búsqueda y el avance de fase con el listado anterior', async () => {
    const { fixture, request, type } = render();
    const http = TestBed.inject(HttpTestingController);
    const first = { ...record, workflow: { status: 'open', currentStage: 'surveillance' } };
    const older = {
      ...record,
      id: 'b',
      title: 'Prueba antigua',
      workflow: { status: 'closed', currentStage: null },
    };
    request().flush(null, { status: 404, statusText: 'Not Found' });
    http.expectOne('/api/notes').flush([first, older]);
    expect(fixture.componentInstance.records().map((row) => row.id)).toEqual(['a', 'b']);
    expect(fixture.componentInstance.records()[1].status).toBe('closed');
    expect(fixture.componentInstance.records()[1]).not.toHaveProperty('workflow');
    expect(fixture.componentInstance.cursor()).toBeNull();
    type('ANTIGUA');
    (await vi.waitFor(request)).flush(null, { status: 404, statusText: 'Not Found' });
    http.expectOne('/api/notes').flush([first, older]);
    expect(fixture.componentInstance.records().map((row) => row.id)).toEqual(['b']);
  });

  it('no mezcla la siguiente página con el listado anterior cuando el cursor falla', () => {
    const { fixture, request } = render();
    request().flush({ items: [record], nextCursor: 'page-2' });
    fixture.componentInstance.loadMore();
    request().flush(null, { status: 404, statusText: 'Not Found' });
    TestBed.inject(HttpTestingController).expectNone('/api/notes');
    expect(fixture.componentInstance.records()).toHaveLength(1);
    expect(fixture.componentInstance.error()).not.toBe('');
  });

  it('appends pages and cancels an older request on a new search', async () => {
    const { fixture, request, type } = render();
    request().flush({ items: [record], nextCursor: 'next' });
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.load-more').click();
    const more = request();
    expect(more.request.params.get('after')).toBe('next');
    more.flush({ items: [{ ...record, id: 'b' }], nextCursor: 'last' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(2);
    fixture.nativeElement.querySelector('.load-more').click();
    const stale = request();
    type('antigua');
    expect(stale.cancelled).toBe(true);
    const latest = await vi.waitFor(request);
    expect(latest.request.params.has('after')).toBe(false);
    expect(latest.request.params.get('q')).toBe('antigua');
    latest.flush({ items: [{ ...record, id: 'old', title: 'Antigua' }], nextCursor: null });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Antigua');
    expect(fixture.nativeElement.textContent).not.toContain('Registro original');
  });
});
