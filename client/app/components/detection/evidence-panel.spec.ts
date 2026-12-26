import { ComponentFixture, TestBed } from '@angular/core/testing';
import { I18nService } from '../../core/i18n/i18n.service';
import { EvidencePanel } from './evidence-panel';

describe('EvidencePanel modal', () => {
  let fixture: ComponentFixture<EvidencePanel>;
  let component: EvidencePanel;
  let added = vi.fn();
  let dirty: boolean;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [EvidencePanel] });
    localStorage.setItem('mine.ui.language', 'es');
    fixture = TestBed.createComponent(EvidencePanel);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('editable', true);
    fixture.componentRef.setInput('modalMode', true);
    fixture.componentRef.setInput('sensorOptions', [
      { id: 'source', code: 'source', label: 'Fuente de prueba', active: true, sortOrder: 1 },
    ]);
    added = vi.fn();
    dirty = false;
    component.added.subscribe(added);
    component.draftChange.subscribe((value) => (dirty = value));
    fixture.detectChanges();
  });

  afterEach(() => localStorage.removeItem('mine.ui.language'));

  function open() {
    const trigger = fixture.nativeElement.querySelector(
      'button[aria-haspopup="dialog"]',
    ) as HTMLButtonElement;
    expect(trigger).not.toBeNull();
    trigger.click();
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
  }

  function fill() {
    component.form.setValue({
      sensor: 'source',
      reference: 'REF-01',
      summary: 'Descripción de prueba',
    });
    fixture.detectChanges();
  }

  it('abre el formulario dentro del modal y cancelar descarta todos sus campos sin emitir una evidencia', () => {
    const dialog = open();
    expect(dialog.open).toBe(true);
    expect(dialog.querySelectorAll('[formControlName]')).toHaveLength(3);
    fill();
    expect(dirty).toBe(true);
    const cancel = [...dialog.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Cancelar',
    )!;
    cancel.click();
    fixture.detectChanges();
    expect(dialog.open).toBe(false);
    expect(added).not.toHaveBeenCalled();
    expect(dirty).toBe(false);
    expect(component.form.getRawValue()).toEqual({ sensor: '', reference: '', summary: '' });
    expect(open().open).toBe(true);
    expect(component.form.pristine).toBe(true);
  });

  it('Escape cancela y el idioma cambia sin perder el contenido del modal', () => {
    const dialog = open();
    fill();
    TestBed.inject(I18nService).setLanguage('en');
    fixture.detectChanges();
    expect(component.form.controls.reference.value).toBe('REF-01');
    expect(dialog.textContent).toContain('Cancel');
    const escape = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(escape);
    fixture.detectChanges();
    expect(escape.defaultPrevented).toBe(true);
    expect(dialog.open).toBe(false);
    expect(dirty).toBe(false);
    expect(added).not.toHaveBeenCalled();
  });

  it('acepta una sola evidencia válida, limpia el formulario y cierra el modal', () => {
    const dialog = open();
    fill();
    dialog
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(added).toHaveBeenCalledExactlyOnceWith({
      sensor: 'source',
      reference: 'REF-01',
      summary: 'Descripción de prueba',
    });
    expect(dialog.open).toBe(false);
    expect(dirty).toBe(false);
    component.submit();
    expect(added).toHaveBeenCalledTimes(1);
  });

  it('no acepta un formulario incompleto y conserva su contenido si la edición se deshabilita temporalmente', () => {
    const dialog = open();
    component.form.controls.reference.setValue('REF incompleta');
    component.submit();
    expect(added).not.toHaveBeenCalled();
    fixture.componentRef.setInput('editable', false);
    fixture.detectChanges();
    expect(dialog.open).toBe(false);
    expect(dirty).toBe(true);
    expect(component.form.controls.reference.value).toBe('REF incompleta');
    component.submit();
    expect(added).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('button[aria-haspopup="dialog"]')).toBeNull();
  });

  it('devuelve el foco al botón de apertura aunque el clic no lo hubiera enfocado', () => {
    const dialog = open();
    expect(document.activeElement).toBe(dialog.querySelector('select'));
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(document.activeElement).toBe(
      fixture.nativeElement.querySelector('button[aria-haspopup="dialog"]'),
    );
  });

  it('cierra al cambiar de fase y conserva el formulario hasta cancelar o cambiar de incidencia', () => {
    const dialog = open();
    fill();
    fixture.componentRef.setInput('active', false);
    fixture.detectChanges();
    expect(dialog.open).toBe(false);
    expect(component.form.controls.reference.value).toBe('REF-01');
    fixture.componentRef.setInput('active', true);
    fixture.detectChanges();
    expect(open().open).toBe(true);
    component.reset();
    expect(dialog.open).toBe(false);
    expect(component.form.controls.reference.value).toBe('');
    expect(dirty).toBe(false);
    expect(added).not.toHaveBeenCalled();
  });

  it('muestra la autoría recibida y no inventa el registro de una evidencia histórica', () => {
    fixture.componentRef.setInput('evidence', [
      {
        id: 'a',
        sensor: 'source',
        reference: 'REF-A',
        summary: 'A',
        recordedAt: '2026-11-27T18:30:00Z',
        recordedBy: { userId: 'other', displayName: 'Autor original' },
      },
      { id: 'b', sensor: 'source', reference: 'REF-B', summary: 'B' },
    ]);
    fixture.detectChanges();
    const content = fixture.nativeElement.textContent;
    expect(content).toContain('Autor original');
    expect(content).toContain('Sin dato de registro');
    expect(fixture.nativeElement.querySelector('time')?.getAttribute('datetime')).toBe(
      '2026-11-27T18:30:00Z',
    );
  });
});
