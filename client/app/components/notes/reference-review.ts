import { Component, inject } from '@angular/core';
import { I18nService } from '../../core/i18n/i18n.service';

@Component({
  selector: 'app-reference-review',
  template: `
    <section [attr.aria-label]="dictionary.heading">
      <h4>{{ dictionary.heading }}</h4>
      <p>{{ dictionary.intro }}</p>
      <details>
        <summary>
          {{ i18n.format(dictionary.expand, { count: i18n.number(dictionary.items.length) }) }}
        </summary>
        <dl>
          @for (item of dictionary.items; track $index) {
            <div>
              <dt>{{ item.label }}</dt>
              <dd>{{ item.note }}</dd>
              <dd class="status">{{ dictionary.status }}</dd>
            </div>
          }
        </dl>
      </details>
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    section {
      padding: 20px;
      border: 1px dashed var(--line-strong);
      border-radius: 10px;
      background: var(--surface-input);
    }
    h4 {
      margin: 0;
      color: var(--text);
      font-size: 16px;
    }
    p,
    dd {
      color: var(--text-secondary);
      font-size: 12px;
      line-height: 1.65;
    }
    p {
      margin: 10px 0 12px;
    }
    summary {
      padding: 10px 0;
      color: var(--accent-hover);
      font-size: 12px;
      line-height: 1.6;
      cursor: pointer;
    }
    summary:focus-visible {
      outline: 3px solid var(--focus);
      outline-offset: 4px;
      border-radius: 4px;
    }
    dl {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      margin: 12px 0 0;
    }
    dl > div {
      padding: 14px;
      border: 1px solid var(--line);
      border-radius: 8px;
      overflow-wrap: anywhere;
    }
    dt {
      color: var(--text);
      font-size: 13px;
      font-weight: 600;
    }
    dd {
      margin: 6px 0 0;
    }
    .status {
      color: var(--warning);
      font-size: 11px;
    }
    @container note-editor (max-width: 640px) {
      dl {
        grid-template-columns: 1fr;
      }
    }
    @media (max-width: 640px) {
      dl {
        grid-template-columns: 1fr;
      }
      section {
        padding: 16px;
      }
    }
  `,
})
export class ReferenceReview {
  readonly i18n = inject(I18nService);
  get dictionary() {
    return this.i18n.dictionary().workflow.referenceReview;
  }
}
