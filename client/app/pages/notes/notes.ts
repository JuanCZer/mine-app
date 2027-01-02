import { HttpErrorResponse } from '@angular/common/http';
import { I18nService } from '../../core/i18n/i18n.service';
import {
  Component,
  DestroyRef,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { distinctUntilChanged, firstValueFrom, Subject, takeUntil } from 'rxjs';
import { NoteWorkflowPanel } from '../../components/notes/note-workflow';
import {
  CoordinatePreview,
  PreviewCoordinates,
} from '../../components/coordinate-preview/coordinate-preview';
import { Note } from '../../core/models/note.model';
import { emptyNoteWorkflow } from '../../core/models/note-workflow.model';
import { NotesService } from '../../core/services/notes.service';

@Component({
  selector: 'app-notes',
  imports: [ReactiveFormsModule, NoteWorkflowPanel, CoordinatePreview],
  templateUrl: './notes.html',
  styleUrl: './notes.less',
})
export class NotesPage implements OnInit {
  readonly i18n = inject(I18nService);
  get dictionary() {
    return this.i18n.dictionary();
  }
  private readonly destroyRef = inject(DestroyRef);
  private readonly cancelLoad = new Subject<void>();
  private loadSerial = 0;
  readonly selected = signal<Note | null>(null);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly saving = signal(false);
  readonly workflowBusy = signal(false);
  readonly baseDirty = signal(false);
  readonly phaseDirty = signal(false);
  readonly resetToken = signal(0);
  readonly draftVersion = signal(0);
  readonly previewCoordinates = signal<PreviewCoordinates | null>(null);
  readonly message = this.i18n.message();
  readonly error = this.i18n.message();
  readonly busy = computed(() => this.saving() || this.workflowBusy() || this.loading());
  readonly baseLocked = computed(
    () => !!this.selected()?.workflow?.phases.some((phase) => phase.validatedAt),
  );
  readonly draftNote = computed<Note>(() => {
    this.draftVersion();
    const values = this.form.getRawValue();
    return {
      id: 'new-incident-draft',
      title: values.title,
      content: values.content,
      state: values.state,
      altitude: values.altitude,
      longitude: values.longitude,
      createdAt: '',
      updatedAt: '',
      workflow: emptyNoteWorkflow(),
      revision: 0,
    };
  });
  readonly form = new FormGroup({
    title: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)],
    }),
    content: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(10000)],
    }),
    state: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)],
    }),
    altitude: new FormControl<number | null>(null, [
      Validators.required,
      Validators.min(-90),
      Validators.max(90),
    ]),
    longitude: new FormControl<number | null>(null, [
      Validators.required,
      Validators.min(-180),
      Validators.max(180),
    ]),
  });
  constructor(
    private readonly notesService: NotesService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
  ) {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.baseDirty.set(true);
      this.draftVersion.update((value) => value + 1);
      const preview = this.previewCoordinates();
      const { altitude, longitude } = this.form.getRawValue();
      if (preview && (preview.latitude !== altitude || preview.longitude !== longitude)) {
        this.previewCoordinates.set(null);
      }
    });
  }
  ngOnInit() {
    this.route.queryParamMap
      .pipe(
        distinctUntilChanged(
          (a, b) => a.get('note') === b.get('note') && a.get('new') === b.get('new'),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((query) => {
        const id = query.get('note');
        if (
          !this.loading() &&
          !this.loadFailed() &&
          (id ? id === this.selected()?.id : query.get('new') === '1' && !this.selected())
        )
          return;
        void this.load(query);
      });
  }
  updateCoordinatePreview() {
    // The existing API calls its latitude field "altitude"; preserve that contract.
    const { altitude: latitude, longitude } = this.form.getRawValue();
    const valid =
      typeof latitude === 'number' &&
      Number.isFinite(latitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      typeof longitude === 'number' &&
      Number.isFinite(longitude) &&
      longitude >= -180 &&
      longitude <= 180;
    const previous = this.previewCoordinates();
    if (valid && previous?.latitude === latitude && previous.longitude === longitude) return;
    this.previewCoordinates.set(valid ? { latitude, longitude } : null);
  }
  async load(query = this.route.snapshot.queryParamMap) {
    if (!this.canLeave()) {
      this.syncLocation(this.selected()?.id ?? null);
      return;
    }
    const serial = ++this.loadSerial;
    const stale = () => this.destroyRef.destroyed || this.loadSerial !== serial;
    this.cancelLoad.next();
    this.baseDirty.set(false);
    this.phaseDirty.set(false);
    this.selected.set(null);
    this.loading.set(true);
    this.loadFailed.set(false);
    this.error.set('');
    this.message.set('');
    const id = query.get('note');
    try {
      if (!id && query.get('new') === '1') {
        this.resetNote();
        return;
      }
      const request = id ? this.notesService.get(id) : this.notesService.latest();
      const note = await firstValueFrom(
        request.pipe(takeUntil(this.cancelLoad), takeUntilDestroyed(this.destroyRef)),
      );
      if (stale()) return;
      if (!note) {
        this.resetNote();
        return;
      }
      this.resetToken.update((value) => value + 1);
      this.phaseDirty.set(false);
      this.selectNote(note);
    } catch (error) {
      if (stale()) return;
      this.loadFailed.set(true);
      if (error instanceof HttpErrorResponse && error.status === 404 && id)
        this.error.set({ key: 'workflow.notes.notFound' });
      else if (error instanceof HttpErrorResponse && error.status === 401)
        this.error.set({ key: 'api.errors.authentication_required' });
      else this.error.set(this.i18n.errorRef(error));
    } finally {
      if (!stale()) this.loading.set(false);
    }
  }
  newNote() {
    if (this.busy() || !this.canLeave()) return;
    this.resetNote();
  }
  private resetNote() {
    this.loadFailed.set(false);
    this.error.set('');
    this.resetToken.update((value) => value + 1);
    this.selected.set(null);
    this.form.enable({ emitEvent: false });
    this.form.reset(
      { title: '', content: '', state: '', altitude: null, longitude: null },
      { emitEvent: false },
    );
    this.updateCoordinatePreview();
    this.baseDirty.set(false);
    this.draftVersion.update((value) => value + 1);
    this.phaseDirty.set(false);
    this.message.set('');
    this.syncLocation(null);
  }
  private selectNote(note: Note, preserveDraft = false) {
    this.selected.set(note);
    if (!preserveDraft) {
      this.form.reset(
        {
          title: note.title,
          content: note.content,
          state: note.state ?? '',
          altitude: note.altitude,
          longitude: note.longitude,
        },
        { emitEvent: false },
      );
      this.updateCoordinatePreview();
      this.baseDirty.set(false);
      this.draftVersion.update((value) => value + 1);
    }
    if (this.baseLocked()) this.form.disable({ emitEvent: false });
    else this.form.enable({ emitEvent: false });
    this.syncLocation(note.id);
  }
  private syncLocation(id: string | null) {
    const query = this.route.snapshot.queryParamMap;
    const create = id ? null : '1';
    if (query.get('note') === id && query.get('new') === create) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { note: id, new: create },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
  async save() {
    if (this.form.invalid || this.busy() || this.baseLocked()) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.message.set('');
    this.error.set('');
    try {
      const current = this.selected();
      const version = this.draftVersion();
      const context = this.resetToken();
      const input = { ...this.form.getRawValue(), expectedRevision: current?.revision ?? 0 };
      const saved = current
        ? await firstValueFrom(this.notesService.update(current.id, input))
        : await firstValueFrom(this.notesService.create(input));
      if (context !== this.resetToken() || current?.id !== this.selected()?.id) return;
      const newerDraft = version !== this.draftVersion();
      this.updated(saved, newerDraft);
      this.message.set(
        newerDraft
          ? { key: 'workflow.notes.newerDraft' }
          : current
            ? { key: 'workflow.notes.updated' }
            : { key: 'workflow.notes.created' },
      );
    } catch (error) {
      this.error.set(this.i18n.errorRef(error));
    } finally {
      this.saving.set(false);
    }
  }
  updated(note: Note, preserveDraft = this.baseDirty()) {
    this.selectNote(note, preserveDraft);
  }
  canLeave() {
    if (this.saving() || this.workflowBusy()) return false;
    return (
      (!this.baseDirty() && !this.phaseDirty()) ||
      confirm(this.dictionary.workflow.notes.confirmLeave)
    );
  }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) {
    if (this.baseDirty() || this.phaseDirty() || this.saving() || this.workflowBusy()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }
}
