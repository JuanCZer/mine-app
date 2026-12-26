import { TestBed } from '@angular/core/testing';
import { I18nService } from '../../core/i18n/i18n.service';
import { ReferenceReview } from './reference-review';

describe('ReferenceReview', () => {
  afterEach(() => localStorage.removeItem('mine.ui.language'));

  it('presenta referencias traducibles sin campos de captura ni servicios HTTP', () => {
    localStorage.removeItem('mine.ui.language');
    TestBed.configureTestingModule({ imports: [ReferenceReview] });
    const fixture = TestBed.createComponent(ReferenceReview);
    const language = TestBed.inject(I18nService);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;

    expect(element.textContent).toContain('Pendientes de definición');
    expect(element.textContent).toContain('No se capturan ni se guardan');
    expect(element.querySelectorAll('dt')).toHaveLength(21);
    expect(
      element.querySelectorAll('input, select, textarea, form, [contenteditable]'),
    ).toHaveLength(0);

    language.setLanguage('en');
    fixture.detectChanges();
    expect(element.textContent).toContain('Pending definition');
    expect(element.textContent).toContain('These items are not collected or saved');
    expect(element.querySelectorAll('dt')).toHaveLength(21);
    expect(element.querySelector('summary')?.textContent).toContain('21');
  });
});
