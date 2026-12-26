import { I18nService } from '../../core/i18n/i18n.service';
import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  untracked,
  ViewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CatalogItem } from '../../core/models/catalog.model';
import { Evidence, Sensor } from '../../core/models/detection.model';
import { NoteEvidence } from '../../core/models/note-workflow.model';

@Component({
  selector: 'app-evidence-panel',
  imports: [ReactiveFormsModule, NgTemplateOutlet],
  templateUrl: './evidence-panel.html',
  styleUrl: './evidence-panel.less',
})
export class EvidencePanel {
  readonly i18n = inject(I18nService);
  get dictionary() {
    return this.i18n.dictionary();
  }
  readonly evidence = input<NoteEvidence[]>([]);
  readonly editable = input(false);
  readonly modalMode = input(false);
  readonly active = input(true);
  readonly sectionNumber = input<string | null>(null);
  @ViewChild('evidenceDialog') private dialog?: ElementRef<HTMLDialogElement>;
  private trigger?: HTMLElement;
  readonly allowRemove = input(false);
  readonly draftMode = input(false);
  readonly removed = output<string>();
  readonly draftChange = output<boolean>();
  readonly added = output<Pick<Evidence, 'sensor' | 'reference' | 'summary'>>();
  readonly sensorOptions = input<readonly CatalogItem[]>([]);
  readonly catalogReady = input(true);
  readonly selectableSensors = computed(() => {
    const current = this.form.controls.sensor.value;
    const seen = new Set<string>();
    return this.sensorOptions().filter((item) => {
      if (seen.has(item.code)) return false;
      seen.add(item.code);
      return item.active || item.code === current;
    });
  });
  readonly form = new FormGroup({
    sensor: new FormControl<Sensor>('', { nonNullable: true, validators: Validators.required }),
    reference: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(300)],
    }),
    summary: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(2000)],
    }),
  });
  constructor() {
    effect(() => {
      if (!this.modalMode()) return;
      if (!this.editable() || !this.active()) untracked(() => this.close());
    });
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() =>
        this.draftChange.emit(
          !!(
            this.form.controls.sensor.value ||
            this.form.controls.reference.value ||
            this.form.controls.summary.value
          ),
        ),
      );
  }
  submit() {
    if (!this.editable() || !this.active() || !this.form.valid || !this.catalogReady()) return;
    if (this.modalMode() && !this.dialog?.nativeElement.open) return;
    const trigger = this.trigger;
    this.added.emit(this.form.getRawValue());
    if (this.modalMode()) {
      this.reset();
      if (trigger?.isConnected && this.active()) trigger.focus();
    }
  }
  open(trigger?: HTMLElement) {
    if (!this.editable() || !this.active() || !this.catalogReady()) return;
    const dialog = this.dialog?.nativeElement;
    if (!dialog || dialog.open) return;
    this.trigger =
      trigger ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : undefined);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    dialog.querySelector<HTMLSelectElement>('select')?.focus();
  }
  cancel() {
    const trigger = this.trigger;
    this.reset();
    if (trigger?.isConnected && this.active()) trigger.focus();
  }
  reset() {
    this.form.reset({ sensor: '', reference: '', summary: '' });
    this.close();
  }
  private close() {
    const dialog = this.dialog?.nativeElement;
    if (dialog?.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
    this.trigger = undefined;
  }
  optionLabel(item: CatalogItem): string {
    return item.active
      ? item.label
      : this.i18n.text('workflow.editor.inactive', { name: item.label });
  }
  sensorLabel(code: string) {
    const item = this.sensorOptions().find((option) => option.code === code);
    return item ? this.optionLabel(item) : code;
  }
}
