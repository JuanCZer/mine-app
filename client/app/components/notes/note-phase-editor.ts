import { phaseLimits } from '../../core/models/phase-number';
import { createPhaseForm, loadDraft, captureDraft } from './note-phase-form';
import { NgTemplateOutlet } from '@angular/common';
import { hasExplicitOffset, resolveEventTime, siteTimeZones } from '../../core/models/event-time';
import { I18nService } from '../../core/i18n/i18n.service';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  ViewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { CatalogItem, CatalogKey } from '../../core/models/catalog.model';
import { DETECTION_LAYERS, detectionLayers, Evidence } from '../../core/models/detection.model';
import { Note } from '../../core/models/note.model';
import {
  emptyPhaseData,
  IndicationSignature,
  NotePhase,
  NotePhaseData,
  notePhaseIssues,
  RadioTechnology,
  SurveillanceMethod,
} from '../../core/models/note-workflow.model';
import { CatalogsService } from '../../core/services/catalogs.service';
import { AuthService } from '../../core/services/auth.service';
import { EvidencePanel } from '../detection/evidence-panel';
import { ReferenceReview } from './reference-review';
import { phaseRequirementSummary } from './phase-requirements';

@Component({
  selector: 'app-note-phase-editor',
  imports: [NgTemplateOutlet, ReactiveFormsModule, EvidencePanel, ReferenceReview],
  templateUrl: './note-phase-editor.html',
  styleUrls: [
    './note-phase-editor.less',
    './note-phase-confirmations.less',
    './note-phase-validation.less',
  ],
})
export class NotePhaseEditor {
  readonly i18n = inject(I18nService);
  get dictionary() {
    return this.i18n.dictionary();
  }
  private readonly catalogsService = inject(CatalogsService);
  private readonly auth = inject(AuthService);
  readonly note = input.required<Note>();
  readonly phase = input.required<NotePhase>();
  readonly active = input(true);
  readonly editable = input(false);
  readonly validationBlockedReason = input('');
  readonly busy = input(false);
  readonly basePending = input(false);
  readonly basePendingMessage = input('');
  readonly resetToken = input(0);
  readonly contextKey = input<number | null>(null);
  readonly saved = output<NotePhaseData>();
  readonly validated = output<void>();
  readonly dirtyChange = output<boolean>();
  readonly draft = signal<NotePhaseData>(emptyPhaseData());
  private readonly reviewDirty = signal(false);
  readonly pendingEvidence = signal(false);
  readonly dirty = computed(() => this.reviewDirty() || this.pendingEvidence());
  readonly definition = computed(() =>
    detectionLayers(this.dictionary.workflow).find((layer) => layer.id === this.phase().stage)!,
  );
  readonly phaseNumber = computed(
    () => DETECTION_LAYERS.findIndex((layer) => layer.id === this.phase().stage) + 1,
  );
  readonly issues = computed(() =>
    notePhaseIssues(this.note(), this.phase().stage, this.draft(), this.dictionary.workflow),
  );
  readonly requirementSummary = computed(() =>
    phaseRequirementSummary(
      this.note(),
      this.phase().stage,
      this.draft(),
      this.dictionary.workflow,
    ),
  );
  readonly pendingSections = computed(() => this.requirementSummary().sections);
  readonly validationLabel = computed(() =>
    this.phase().stage === 'mitigation'
      ? this.dictionary.workflow.editor.validateClose
      : this.phase().stage === 'reconnaissance' && this.draft().review.finding === 'false-positive'
        ? this.dictionary.workflow.editor.validateFalsePositive
        : this.i18n.text('workflow.editor.validatePhase', { phase: this.phaseNumber() }),
  );
  readonly catalogs = signal<Partial<Record<CatalogKey, CatalogItem[]>>>({});
  readonly catalogsLoading = signal(true);
  readonly catalogsError = this.i18n.message();
  private catalogRequest = 0;
  private readonly catalogContext = computed(
    () => `${this.resetToken()}:${this.contextKey() ?? this.note().id}:${this.phase().stage}`,
  );
  readonly stageKeys = computed<readonly CatalogKey[]>(() => {
    const common: CatalogKey[] = ['sensors'];
    switch (this.phase().stage) {
      case 'indications':
        return [
          ...common,
          'soils',
          'seasons',
          'platforms',
          'indicationSources',
          'indicationSignatures',
        ];
      case 'reconnaissance':
        return [...common, 'riskLevels', 'findings'];
      case 'surveillance':
        return [
          ...common,
          'radioTechnologies',
          'surveillanceMethods',
          'surveillanceDeployments',
          'humanActivities',
          'environmentDecisions',
        ];
      case 'mitigation':
        return [
          ...common,
          'platforms',
          'protectionLevels',
          'neutralizationResults',
          'routeResults',
        ];
    }
  });
  readonly catalogsReady = computed(
    () =>
      !this.catalogsLoading() &&
      !this.catalogsError() &&
      this.stageKeys().every((key) => this.catalogIsUsable(key)),
  );
  readonly evidenceSensors = computed(() =>
    this.options(
      'sensors',
      this.draft().evidence.map((item) => item.sensor),
    ),
  );
  @ViewChild(EvidencePanel) evidencePanel?: EvidencePanel;
  private loadedKey = '';
  private loadedContext = '';
  readonly siteTimeZones = siteTimeZones;
  readonly hasExplicitOffset = hasExplicitOffset;
  readonly timeWarning = computed(() => {
    const { indications, surveillance } = this.draft();
    const first = this.phase().stage === 'indications';
    const zone = first ? indications.eventTimeZone : surveillance.eventTimeZone;
    const values = first
      ? [indications.observedAt]
      : [surveillance.observationStartedAt, surveillance.observationEndedAt];
    const times = values.map((value) => resolveEventTime(value, zone));
    if (values.some((value, index) => value && times[index] === null)) {
      const ui = this.dictionary.workflow.presentation;
      return zone ? ui.invalidSiteTime : ui.chooseZone;
    }
    const [start, end] = times;
    return start != null && end != null && start > end
      ? this.dictionary.api.errors['event_period_inverted']
      : '';
  });
  readonly limits = phaseLimits;
  readonly form = createPhaseForm();

  constructor() {
    const { signatures, depressionDepthCm, deployment, coveredChannels } = this.form.controls;
    signatures.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      depressionDepthCm.updateValueAndValidity({ onlySelf: true, emitEvent: false });
    });
    deployment.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      coveredChannels.updateValueAndValidity({ onlySelf: true, emitEvent: false });
    });
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.capture();
      this.reviewDirty.set(true);
    });
    effect(() => this.dirtyChange.emit(this.dirty()));
    effect(() => {
      const phase = this.phase();
      const context = `${this.resetToken()}:${this.contextKey() ?? this.note().id}:${phase.stage}`;
      const key = `${context}:${phase.validatedAt}:${JSON.stringify(phase.data)}`;
      if (key === this.loadedKey) return;
      const preserveDraft =
        context === this.loadedContext && !phase.validatedAt && untracked(this.dirty);
      this.loadedKey = key;
      this.loadedContext = context;
      // Creating the incident returns empty server phases; local drafts still belong to this session.
      if (preserveDraft) return;
      const { data, values } = loadDraft(phase.stage, phase.data);
      this.form.reset(values, { emitEvent: false });
      this.draft.set(data);
      this.reviewDirty.set(false);
      this.pendingEvidence.set(false);
      this.evidencePanel?.reset();
    });
    effect(() => {
      if (!this.active()) return;
      this.catalogContext();
      // Editors stay mounted to retain drafts. Refresh on entry, independently of form or locale changes.
      untracked(() => void this.loadCatalogs(this.phase().stage, true));
    });
    effect(() => {
      if (this.editable() && !this.busy()) this.form.enable({ emitEvent: false });
      else this.form.disable({ emitEvent: false });
    });
  }
  addEvidence(input: Pick<Evidence, 'sensor' | 'reference' | 'summary'>) {
    const user = this.auth.user();
    this.draft.update((data) => ({
      ...data,
      evidence: [
        ...data.evidence,
        {
          ...input,
          id: crypto.randomUUID(),
          recordedAt: new Date().toISOString(),
          recordedBy: user
            ? { userId: user.id, displayName: user.displayName || user.username }
            : null,
        },
      ],
    }));
    this.reviewDirty.set(true);
    this.evidencePanel?.reset();
  }
  removeEvidence(id: string) {
    this.draft.update((data) => ({
      ...data,
      evidence: data.evidence.filter((entry) => entry.id !== id),
    }));
    this.reviewDirty.set(true);
  }
  save() {
    if (
      !this.busy() &&
      !this.basePending() &&
      !this.pendingEvidence() &&
      this.catalogsReady() &&
      this.form.valid &&
      this.editable()
    )
      this.saved.emit(this.draft());
  }
  validate() {
    if (
      !this.busy() &&
      !this.validationBlockedReason() &&
      !this.basePending() &&
      !this.dirty() &&
      !this.issues().length &&
      this.catalogsReady() &&
      this.editable()
    )
      this.validated.emit();
  }
  markSaved() {
    this.reviewDirty.set(false);
  }
  toggleSignature(signature: IndicationSignature, checked: boolean) {
    const selected = this.form.controls.signatures.value;
    this.form.controls.signatures.setValue(
      checked
        ? [...new Set([...selected, signature])]
        : selected.filter((item) => item !== signature),
    );
  }
  toggleRadioTechnology(technology: RadioTechnology, checked: boolean) {
    const selected = this.form.controls.radioTechnologies.value;
    this.form.controls.radioTechnologies.setValue(
      checked
        ? [...new Set([...selected, technology])]
        : selected.filter((item) => item !== technology),
    );
  }
  toggleSurveillanceMethod(method: SurveillanceMethod, checked: boolean) {
    const selected = this.form.controls.methods.value;
    this.form.controls.methods.setValue(
      checked ? [...new Set([...selected, method])] : selected.filter((item) => item !== method),
    );
  }
  async loadCatalogs(stage = this.phase().stage, reload = false) {
    const requestId = ++this.catalogRequest;
    this.catalogsLoading.set(true);
    this.catalogsError.set('');
    const keys = this.stageKeys();
    try {
      const response = await firstValueFrom(
        reload
          ? this.catalogsService.reload(keys, { stage, includeInactive: true })
          : this.catalogsService.load(keys, { stage, includeInactive: true }),
      );
      if (requestId !== this.catalogRequest || stage !== this.phase().stage) return;
      this.catalogs.set(response.catalogs);
    } catch {
      if (requestId !== this.catalogRequest) return;
      this.catalogsError.set({ key: 'workflow.editor.catalogsError' });
    } finally {
      if (requestId === this.catalogRequest) this.catalogsLoading.set(false);
    }
  }
  options(key: CatalogKey, selected: string | readonly string[] = []): CatalogItem[] {
    const selectedCodes = new Set(typeof selected === 'string' ? [selected] : selected);
    const historical = new Map(
      (this.phase().catalogSnapshot?.selections ?? [])
        .filter((item) => item.catalogKey === key && selectedCodes.has(item.code))
        .map((item) => [item.code, item]),
    );
    const current = this.catalogs()[key] ?? [];
    const merged = current.map((item) => {
      const frozen = historical.get(item.code);
      return {
        ...item,
        label: frozen?.label ?? this.i18n.catalogLabel(key, item.code, item.label),
      };
    });
    for (const frozen of historical.values()) {
      if (merged.some((item) => item.code === frozen.code)) continue;
      merged.push({
        id: `snapshot:${frozen.catalogKey}:${frozen.code}`,
        code: frozen.code,
        label: frozen.label,
        sortOrder: Number.MAX_SAFE_INTEGER,
        active: false,
      });
    }
    return this.catalogsService.selectable(merged, selected);
  }
  optionLabel(item: CatalogItem): string {
    return item.active
      ? item.label
      : this.i18n.text('workflow.editor.inactive', { name: item.label });
  }
  validatedStamp(): string {
    const phase = this.phase();
    return this.i18n.format(
      phase.validatedBy
        ? this.dictionary.workflow.editor.validatedByStamp
        : this.dictionary.workflow.editor.validatedStamp,
      { name: phase.validatedBy ?? '', date: this.i18n.date(phase.validatedAt) },
    );
  }
  private catalogIsUsable(key: CatalogKey): boolean {
    const items = this.catalogs()[key] ?? [];
    if (items.some((item) => item.active)) return true;
    const selected = this.selectedCatalogCodes(key).filter(Boolean);
    return (
      selected.length > 0 && selected.every((code) => items.some((item) => item.code === code))
    );
  }
  private selectedCatalogCodes(key: CatalogKey): string[] {
    const value = this.form.getRawValue();
    switch (key) {
      case 'sensors':
        return this.draft().evidence.map((item) => item.sensor);
      case 'soils':
        return [value.soil];
      case 'seasons':
        return [value.season];
      case 'platforms':
        return [this.phase().stage === 'indications' ? value.indicationPlatform : value.platform];
      case 'indicationSources':
        return [value.collectionSource];
      case 'indicationSignatures':
        return value.signatures;
      case 'riskLevels':
        return [value.probability, value.priority];
      case 'findings':
        return [value.finding];
      case 'radioTechnologies':
        return value.radioTechnologies;
      case 'surveillanceMethods':
        return value.methods;
      case 'surveillanceDeployments':
        return [value.deployment];
      case 'humanActivities':
        return [value.humanActivity];
      case 'environmentDecisions':
        return [value.environmentDecision];
      case 'protectionLevels':
        return [value.protectionLevel];
      case 'neutralizationResults':
        return [value.neutralizationResult];
      case 'routeResults':
        return [value.routeResult];
      default:
        return [];
    }
  }
  private capture() {
    const stage = this.phase().stage;
    const value = this.form.getRawValue();
    this.draft.update((data) => captureDraft(stage, data, value));
  }
}
