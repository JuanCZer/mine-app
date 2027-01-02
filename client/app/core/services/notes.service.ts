import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { catchError, map, of, switchMap, throwError } from 'rxjs';
import { Note, NoteInput, NotePage, NoteSummary } from '../models/note.model';
import { DetectionStage } from '../models/detection.model';
import { NotePhaseData } from '../models/note-workflow.model';

const API_URL = '/api/notes';
@Injectable({ providedIn: 'root' })
export class NotesService {
  constructor(private readonly http: HttpClient) {}
  latest() {
    return this.listing('', null, 1).pipe(
      switchMap((page) => {
        if (Array.isArray(page)) return of(page[0] ?? null);
        const id = page.items[0]?.id;
        return id ? this.get(id) : of(null);
      }),
    );
  }

  summaries(q = '', after: string | null = null, limit = 100) {
    return this.listing(q, after, limit).pipe(
      map((page): NotePage => {
        if (!Array.isArray(page)) return page;
        const term = q.trim().toLowerCase();
        const items = page
          .filter(
            (note) =>
              !term ||
              [note.title, note.content, note.state].some((value) =>
                value?.toLowerCase().includes(term),
              ),
          )
          .slice(0, limit)
          .map(
            ({
              id,
              title,
              content,
              state,
              altitude,
              longitude,
              updatedAt,
              workflow,
            }): NoteSummary => ({
              id,
              title,
              content,
              state,
              altitude,
              longitude,
              updatedAt,
              status: workflow?.status ?? 'open',
              currentStage: workflow?.currentStage ?? null,
            }),
          );
        return { items, nextCursor: null };
      }),
    );
  }

  private listing(q: string, after: string | null, limit: number) {
    const params: Record<string, string | number> = { limit };
    if (q) params['q'] = q;
    if (after) params['after'] = after;
    return this.http.get<NotePage>(`${API_URL}/summaries/page`, { params }).pipe(
      catchError((error: unknown) => {
        // An older API returns a bare 404 for the missing route. Never retry a
        // detail, an access failure or a continuation against a different list.
        if (
          after === null &&
          error instanceof HttpErrorResponse &&
          error.status === 404 &&
          !error.error?.code
        )
          return this.http.get<Note[]>(API_URL);
        return throwError(() => error);
      }),
    );
  }

  get(id: string) {
    return this.http.get<Note>(`${API_URL}/${encodeURIComponent(id)}`);
  }
  create(note: NoteInput) {
    return this.http.post<Note>(API_URL, note);
  }
  update(id: string, note: NoteInput) {
    return this.http.put<Note>(`${API_URL}/${id}`, note);
  }
  delete(id: string, expectedRevision: number) {
    return this.http.delete<void>(`${API_URL}/${id}`, {
      params: { expectedRevision },
    });
  }
  savePhase(note: Note, stage: DetectionStage, data: NotePhaseData) {
    return this.http.put<Note>(`${API_URL}/${note.id}/phases/${stage}`, {
      expectedRevision: note.revision ?? 0,
      data,
    });
  }
  validatePhase(note: Note, stage: DetectionStage) {
    return this.http.post<Note>(`${API_URL}/${note.id}/phases/${stage}/validate`, {
      expectedRevision: note.revision ?? 0,
    });
  }
}
