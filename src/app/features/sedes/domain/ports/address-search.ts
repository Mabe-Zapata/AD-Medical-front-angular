/** One place the address search found: the label to show and the position on the map. */
export interface AddressSuggestion {
  readonly label: string;
  readonly latitude: number;
  readonly longitude: number;
}

/**
 * Port to the address search used by the sede form. Implementations return an empty list for a
 * query they cannot answer, and throw only for a transport failure the form should report.
 */
export abstract class AddressSearch {
  abstract search(query: string, signal?: AbortSignal): Promise<AddressSuggestion[]>;
}
