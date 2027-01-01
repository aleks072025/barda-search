export type Dictionary = readonly (readonly string[])[];
export type Options = {
  /** Replaces the built-in groups. Extend them with [...groups, ['a', 'b']]. */
  groups?: Dictionary;
  typos?: boolean;
  prefix?: boolean;
};
export type Spelling = Readonly<{
  value: string;
  cost: number;
  kind: 'exact' | 'alias' | 'script' | 'typo' | 'prefix' | 'literal';
  mode: 'word' | 'literal' | 'prefix';
}>;
export type Query = Readonly<{
  terms: readonly Readonly<{ raw: string; options: readonly Spelling[] }>[];
  /** A lower cost ranks higher. Null means no match. */
  score(document: string): number | null;
  matches(document: string): boolean;
  search(rows: Iterable<string>): string[];
  search<T>(rows: Iterable<T>, select: (row: T) => string): T[];
  /** Evaluate against a non-null column previously normalized with fold(). */
  sqlite(column?: string): { sql: string; params: string[] };
}>;
export const groups: Dictionary;
export function fold(value: string): string;
export function transliterate(value: string, target?: 'latin' | 'cyrillic'): string;
export function createSearch(options?: Options): (query: string) => Query;
export const prepare: (query: string) => Query;
