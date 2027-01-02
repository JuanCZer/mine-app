import { of } from 'rxjs';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { I18nService } from '../../core/i18n/i18n.service';
import { emptyNoteWorkflow } from '../../core/models/note-workflow.model';
import { Note } from '../../core/models/note.model';
import { NotesPage } from './notes';

// WebGL and external Mapbox requests are unavailable in the DOM test environment.
const sdk = vi.hoisted(() => ({
  Map: vi.fn(),
  Marker: vi.fn(),
  NavigationControl: vi.fn(),
  accessToken: '',
  workerUrl: '',
  version: 'test-version',
}));
vi.mock('mapbox-gl/dist/mapbox-gl-csp.js', () => ({ default: sdk }));

describe('Coordinate preview in section 1.1', () => {
  let fixture: ComponentFixture<NotesPage>;
  let page: NotesPage;
  let http: HttpTestingController;
  let handlers: Record<string, () => void>;
  let markerElement: HTMLElement;
  let map: {
    on: ReturnType<typeof vi.fn>;
    addControl: ReturnType<typeof vi.fn>;
    jumpTo: ReturnType<typeof vi.fn>;
    resize: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
  };
  let marker: {
    setLngLat: ReturnType<typeof vi.fn>;
    addTo: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
    getElement: () => HTMLElement;
  };

  beforeEach(async () => {
    localStorage.removeItem('mine.ui.language');
    vi.clearAllMocks();
    handlers = {};
    markerElement = document.createElement('div');
    map = {
      on: vi.fn((name, handler) => {
        handlers[name] = handler;
        return map;
      }),
      addControl: vi.fn(),
      jumpTo: vi.fn(),
      resize: vi.fn(),
      remove: vi.fn(),
    };
    marker = {
      setLngLat: vi.fn().mockReturnThis(),
      addTo: vi.fn().mockReturnThis(),
      remove: vi.fn(),
      getElement: () => markerElement,
    };
    sdk.Map.mockImplementation(function (options) {
      expect(sdk.workerUrl).toContain('/assets/mapbox/mapbox-gl-csp-worker.js?v=test-version');
      const zoom = document.createElement('button');
      zoom.type = 'button';
      zoom.className = 'mapboxgl-ctrl-zoom-in';
      options.container.append(zoom);
      return map;
    });
    sdk.Marker.mockImplementation(function () {
      return marker;
    });
    sdk.NavigationControl.mockImplementation(function () {
      return {};
    });
    TestBed.configureTestingModule({
      imports: [NotesPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap({})),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(NotesPage);
    page = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/notes/summaries/page?limit=1').flush({ items: [], nextCursor: null });
    await vi.waitFor(() => expect(page.loading()).toBe(false));
    await render();
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
    vi.restoreAllMocks();
    localStorage.removeItem('mine.ui.language');
  });

  async function render() {
    fixture.detectChanges();
    for (const request of http.match((req) => req.url === '/api/catalogs')) {
      request.flush({ version: 1, catalogs: {} });
    }
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function input(field: 'altitude' | 'longitude') {
    return fixture.nativeElement.querySelector(
      `input[formControlName="${field}"]`,
    ) as HTMLInputElement;
  }

  function type(field: 'altitude' | 'longitude', value: string) {
    input(field).value = value;
    input(field).dispatchEvent(new Event('input'));
  }

  function blur(field: 'altitude' | 'longitude') {
    input(field).dispatchEvent(new Event('blur'));
  }

  async function locate() {
    type('altitude', '19.4326');
    blur('altitude');
    type('longitude', '-99.1332');
    blur('longitude');
    await render();
    await vi.waitFor(() => expect(sdk.Map).toHaveBeenCalledTimes(1));
  }

  it('waits until both coordinates are valid and the last edited field loses focus', async () => {
    expect(fixture.nativeElement.querySelector('app-coordinate-preview')).not.toBeNull();
    type('altitude', '19.4326');
    blur('altitude');
    await render();
    expect(sdk.Map).not.toHaveBeenCalled();
    type('longitude', '-99.1332');
    await render();
    expect(sdk.Map).not.toHaveBeenCalled();
    blur('longitude');
    await render();
    await vi.waitFor(() => expect(sdk.Map).toHaveBeenCalledTimes(1));
    expect(sdk.Map.mock.calls[0][0].center).toEqual([-99.1332, 19.4326]);
    expect(marker.setLngLat).toHaveBeenLastCalledWith([-99.1332, 19.4326]);
    expect(page.selected()).toBeNull();
    http.expectNone((req) => req.method !== 'GET');
  });

  it('removes a stale marker during edits and reuses the map on the next blur', async () => {
    await locate();
    type('altitude', '20');
    await render();
    expect(marker.remove).toHaveBeenCalled();
    expect(marker.setLngLat).not.toHaveBeenCalledWith([-99.1332, 20]);
    blur('altitude');
    await render();
    expect(sdk.Map).toHaveBeenCalledTimes(1);
    expect(marker.setLngLat).toHaveBeenLastCalledWith([-99.1332, 20]);
    const removals = marker.remove.mock.calls.length;
    page.form.controls.title.setValue('Cambio de título');
    await render();
    expect(marker.remove).toHaveBeenCalledTimes(removals);
  });

  it.each(['altitude', 'longitude'] as const)(
    'confirms %s with Enter without submitting the form or moving focus',
    async (field) => {
      page.form.patchValue({ title: 'Preview', content: 'Details', state: 'Area' });
      type('altitude', '19.4326');
      type('longitude', '-99.1332');
      input(field).focus();
      expect(page.form.valid).toBe(true);
      const enter = new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      });
      input(field).dispatchEvent(enter);
      expect(enter.defaultPrevented).toBe(true);
      await render();
      await vi.waitFor(() => expect(marker.setLngLat).toHaveBeenCalledWith([-99.1332, 19.4326]));
      expect(document.activeElement).toBe(input(field));
      expect(page.selected()).toBeNull();
      http.expectNone((req) => req.method !== 'GET');
    },
  );

  it.each([
    ['19.4326', ''],
    ['91', '-99.1332'],
  ])(
    'keeps incomplete or invalid coordinates unconfirmed on Enter (%s, %s)',
    async (latitude, longitude) => {
      type('altitude', latitude);
      type('longitude', longitude);
      const enter = new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
      });
      input('longitude').dispatchEvent(enter);
      expect(enter.defaultPrevented).toBe(true);
      await render();
      expect(sdk.Map).not.toHaveBeenCalled();
      http.expectNone((req) => req.method !== 'GET');
    },
  );

  it.each([
    [null, -99],
    [19, null],
    [NaN, 1],
    [1, Infinity],
    [91, 0],
    [-91, 0],
    [0, 181],
    [0, -181],
  ])('does not locate invalid coordinates (%s, %s)', async (latitude, longitude) => {
    page.form.patchValue({ altitude: latitude, longitude });
    blur('longitude');
    await render();
    expect(sdk.Map).not.toHaveBeenCalled();
  });

  it('accepts zero and the valid range boundaries', async () => {
    type('altitude', '0');
    type('longitude', '0');
    blur('longitude');
    await render();
    await vi.waitFor(() => expect(marker.setLngLat).toHaveBeenCalledWith([0, 0]));
    type('altitude', '-90');
    type('longitude', '180');
    blur('altitude');
    await render();
    expect(marker.setLngLat).toHaveBeenLastCalledWith([180, -90]);
  });

  it('loads saved coordinates even with locked fields, and clears them for a new incident', async () => {
    const workflow = emptyNoteWorkflow();
    workflow.phases[0].validatedAt = '2026-12-26T12:00:00Z';
    Object.assign(TestBed.inject(ActivatedRoute).snapshot, {
      queryParamMap: convertToParamMap({ note: 'saved' }),
    });
    const loading = page.load();
    http.expectOne('/api/notes/saved').flush({
      id: 'saved',
      title: 'Saved',
      content: 'Details',
      state: '',
      altitude: 19,
      longitude: -99,
      revision: 1,
      createdAt: '',
      updatedAt: '',
      workflow,
    } as Note);
    await loading;
    await render();
    await vi.waitFor(() => expect(marker.setLngLat).toHaveBeenCalledWith([-99, 19]));
    expect(input('altitude').disabled).toBe(true);
    page.newNote();
    await render();
    expect(input('altitude').value).toBe('');
    expect(marker.remove).toHaveBeenCalled();
  });

  it('keeps the same map when changing language and releases it on exit', async () => {
    await locate();
    handlers['load']();
    TestBed.inject(I18nService).setLanguage('en');
    await render();
    expect(
      fixture.nativeElement.querySelector('.mapboxgl-ctrl-zoom-in').getAttribute('aria-label'),
    ).toBe('Zoom in');
    expect(markerElement.getAttribute('aria-label')).toBe('Entered coordinates');
    expect(sdk.Map).toHaveBeenCalledTimes(1);
    fixture.destroy();
    expect(map.remove).toHaveBeenCalledTimes(1);
  });

  it('shows a retry action for a map error without saving the form', async () => {
    await locate();
    handlers['error']();
    await render();
    const preview = fixture.nativeElement.querySelector('app-coordinate-preview');
    expect(preview.querySelector('[role="alert"]')).not.toBeNull();
    const retry = preview.querySelector('[role="alert"] button');
    expect(retry.type).toBe('button');
    retry.click();
    await render();
    await vi.waitFor(() => expect(sdk.Map).toHaveBeenCalledTimes(2));
    handlers['load']();
    await render();
    expect(preview.querySelector('[role="alert"]')).toBeNull();
    http.expectNone((req) => req.method !== 'GET');
  });
});
