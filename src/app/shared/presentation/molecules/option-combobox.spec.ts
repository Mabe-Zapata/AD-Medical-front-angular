import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type SearchOption } from '../../../core/domain/option-search';
import { OptionCombobox } from './option-combobox';

const DOCTORS: SearchOption[] = Array.from({ length: 12 }, (_, index) => ({
  value: `d${index + 1}`,
  label: `Dr. Médico ${index + 1}`,
}));

@Component({
  imports: [OptionCombobox],
  template: `<app-option-combobox id="doctor" [options]="options()" [value]="value()" (valueChange)="chosen.set($event)" />`,
})
class Host {
  readonly options = signal<readonly SearchOption[]>(DOCTORS);
  readonly value = signal('');
  readonly chosen = signal<string | null>(null);
}

describe('OptionCombobox', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<Host>>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Host], providers: [provideZonelessChangeDetection()] });
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
  });

  afterEach(() => TestBed.resetTestingModule());

  function field(): HTMLInputElement {
    return fixture.nativeElement.querySelector('input[role="combobox"]') as HTMLInputElement;
  }

  function type(text: string): void {
    field().value = text;
    field().dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  function suggestions(): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll('datalist option') as NodeListOf<HTMLOptionElement>).map(
      (option) => option.value,
    );
  }

  it('offers at most five matching options, even when the catalog is much longer', () => {
    type('Médico');

    expect(suggestions()).toHaveLength(5);
  });

  it('chooses an option when its exact label is typed, and reports its value', () => {
    type('Dr. Médico 3');

    expect(fixture.componentInstance.chosen()).toBe('d3');
  });

  it('clears the choice when the text is erased', () => {
    type('Dr. Médico 3');
    type('');

    expect(fixture.componentInstance.chosen()).toBe('');
  });

  it('clears the choice when the person types something that is not an option', () => {
    type('Dr. Médico 3');
    type('Dr. Desconocido');

    expect(fixture.componentInstance.chosen()).toBe('');
  });

  it('shows the label of a value set from outside, without replacing the text the person types', () => {
    fixture.componentInstance.value.set('d7');
    fixture.detectChanges();

    expect(field().value).toBe('Dr. Médico 7');
  });
});
