import { normalizeSearch } from './text';

/** One choice of an autocomplete: what is stored (value) and what the person reads (label). */
export interface SearchOption {
  readonly value: string;
  readonly label: string;
}

/** The autocomplete never offers more than this many results, however long the catalog is. */
export const MAX_SUGGESTIONS = 5;

/**
 * The options that match what the person typed, at most [limit] of them.
 *
 * Matching ignores accents and case. Options where a word starts with the query come first, then the
 * ones where the query only appears inside a word. An empty query offers the first options as they come.
 */
export function filterOptions(
  options: readonly SearchOption[],
  query: string,
  limit: number = MAX_SUGGESTIONS,
): SearchOption[] {
  const needle = normalizeSearch(query);
  if (needle === '') return options.slice(0, limit);
  const ranked: { option: SearchOption; rank: number; index: number }[] = [];
  options.forEach((option, index) => {
    const label = normalizeSearch(option.label);
    if (!label.includes(needle)) return;
    const startsAWord = label.split(/[\s.,-]+/).some((word) => word.startsWith(needle));
    ranked.push({ option, rank: startsAWord ? 0 : 1, index });
  });
  ranked.sort((a, b) => a.rank - b.rank || a.index - b.index);
  return ranked.slice(0, limit).map((entry) => entry.option);
}
