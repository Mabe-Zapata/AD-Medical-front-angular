import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  computed,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { filterOptions, MAX_SUGGESTIONS, type SearchOption } from '../../../core/domain/option-search';
import { normalizeSearch } from '../../../core/domain/text';

/**
 * Autocomplete for long catalogs (doctors, sedes, consultorios, patients). The person types, and at most
 * five matching options are offered in a datalist. Picking one, or typing its exact label, emits its
 * value. Clearing the text, or typing something that is not an option, emits an empty value, so the form
 * never keeps a choice the person can no longer see.
 */
@Component({
  selector: 'app-option-combobox',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <input
      #field
      class="input"
      type="text"
      role="combobox"
      autocomplete="off"
      maxlength="120"
      [attr.id]="id()"
      [attr.name]="id()"
      [attr.list]="listId()"
      [attr.aria-controls]="listId()"
      [attr.aria-autocomplete]="'list'"
      [placeholder]="placeholder()"
      (input)="onInput($event)"
    />
    <datalist [attr.id]="listId()">
      @for (option of suggestions(); track option.value) {
        <option [value]="option.label"></option>
      }
    </datalist>
    <p class="hint">Escribe para buscar. Se muestran hasta {{ maxResults }} resultados.</p>
  `,
})
export class OptionCombobox {
  readonly id = input.required<string>();
  readonly options = input<readonly SearchOption[]>([]);
  readonly value = input<string>('');
  readonly placeholder = input('Escribe para buscar');
  readonly maxResults = MAX_SUGGESTIONS;

  /** Emitted with the chosen option's value, or '' when the choice is cleared. */
  readonly valueChange = output<string>();

  protected readonly listId = computed(() => `${this.id()}-options`);
  private readonly query = signal('');
  protected readonly suggestions = computed(() => filterOptions(this.options(), this.query(), this.maxResults));
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  /** The value this component last reported or was given, so its own changes are not written back. */
  private current = '';

  constructor() {
    // Only a value that came from outside rewrites the text: the person's own typing is never replaced.
    effect(() => {
      const incoming = this.value();
      const options = this.options();
      untracked(() => {
        if (incoming === this.current) return;
        this.current = incoming;
        const label = options.find((option) => option.value === incoming)?.label ?? '';
        this.field().nativeElement.value = label;
        this.query.set('');
      });
    });
  }

  protected onInput(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.query.set(text);
    const needle = normalizeSearch(text);
    const exact = needle === '' ? undefined : this.options().find((option) => normalizeSearch(option.label) === needle);
    if (exact) {
      this.choose(exact.value);
      this.query.set('');
      return;
    }
    if (this.current !== '') this.choose('');
  }

  private choose(value: string): void {
    if (value === this.current) return;
    this.current = value;
    this.valueChange.emit(value);
  }
}
