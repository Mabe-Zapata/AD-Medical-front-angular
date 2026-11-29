import { describe, expect, it } from 'vitest';

import { filterOptions, type SearchOption } from './option-search';

const OPTIONS: SearchOption[] = [
  { value: '1', label: 'Dra. Ana Pérez' },
  { value: '2', label: 'Dr. Mario Medina' },
  { value: '3', label: 'Dra. Ana Lucía Vega' },
  { value: '4', label: 'Dr. Luis Ortega' },
  { value: '5', label: 'Dra. Ángela Mora' },
  { value: '6', label: 'Dr. Pablo Mena' },
  { value: '7', label: 'Dra. Rosa Núñez' },
];

describe('filterOptions', () => {
  it('returns at most five options when the query is empty', () => {
    expect(filterOptions(OPTIONS, '')).toHaveLength(5);
    expect(filterOptions(OPTIONS, '  ').map((o) => o.value)).toEqual(['1', '2', '3', '4', '5']);
  });

  it('never returns more than five, even when many options match', () => {
    expect(filterOptions(OPTIONS, 'dr')).toHaveLength(5);
  });

  it('matches without accents and without case', () => {
    expect(filterOptions(OPTIONS, 'angela').map((o) => o.value)).toEqual(['5']);
    expect(filterOptions(OPTIONS, 'NUNEZ').map((o) => o.value)).toEqual(['7']);
  });

  it('puts options where a word starts with the query before those where it is inside a word', () => {
    const inside: SearchOption[] = [
      { value: 'a', label: 'Dra. Bolana Ruiz' },
      { value: 'b', label: 'Dr. Ana Mora' },
    ];
    expect(filterOptions(inside, 'ana').map((o) => o.value)).toEqual(['b', 'a']);
    expect(filterOptions(OPTIONS, 'ana').map((o) => o.value)).toEqual(['1', '3']);
    expect(filterOptions(OPTIONS, 'ortega').map((o) => o.value)).toEqual(['4']);
  });

  it('returns nothing when no option matches', () => {
    expect(filterOptions(OPTIONS, 'zzz')).toEqual([]);
  });

  it('honours a smaller limit when the caller asks for one', () => {
    expect(filterOptions(OPTIONS, '', 2)).toHaveLength(2);
  });
});
