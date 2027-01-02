import { Component, OnInit, signal, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, of, switchMap, timer } from 'rxjs';
import { NoteSummary } from '../../core/models/note.model';
import { NotesService } from '../../core/services/notes.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { noteProgress } from '../../core/models/note-workflow.model';

@Component({
  selector: 'app-record',
  imports: [RouterLink],
  templateUrl: './record.html',
  styleUrl: './record.less',
})
export class RecordPage implements OnInit {
  readonly i18n = inject(I18nService);
  get dictionary() {
    return this.i18n.dictionary();
  }
  readonly error = this.i18n.message();
  noteProgress(note: NoteSummary) {
    return noteProgress(note, this.dictionary.workflow);
  }
  coordinate(value: number | null) {
    return value === null ? '—' : this.i18n.number(value, { maximumFractionDigits: 8 });
  }
  readonly records = signal<NoteSummary[]>([]);
  readonly loading = signal(true);
  readonly cursor = signal<string | null>(null);
  private query = '';
  private readonly requests = new Subject<{ after: string | null; debounce: boolean }>();

  constructor(notes: NotesService) {
    this.requests
      .pipe(
        switchMap(({ after, debounce }) => {
          this.loading.set(true);
          this.error.set('');
          const load = () => notes.summaries(this.query, after);
          // A new search cancels both the previous timer and any HTTP request immediately.
          return (debounce ? timer(250).pipe(switchMap(load)) : load()).pipe(
            catchError((error) => {
              this.error.set(this.i18n.errorRef(error, 'map.recordsFailed'));
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((page) => {
        this.loading.set(false);
        if (!page) return;
        this.records.update((rows) => [...rows, ...page.items]);
        this.cursor.set(page.nextCursor);
      });
  }

  ngOnInit() {
    this.loadMore();
  }

  search(value: string) {
    const query = value.trim();
    if (this.query === query) return;
    this.query = query;
    this.records.set([]);
    this.cursor.set(null);
    this.requests.next({ after: null, debounce: true });
  }

  loadMore() {
    this.requests.next({ after: this.cursor(), debounce: false });
  }
}
