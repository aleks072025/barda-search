import { groups } from './terms.js';
import { fold, transliterate, includesTerm, isWord, oneEdit } from './normalize.js';
import { sqlite } from './sqlite.js';

export { groups, fold, transliterate };

// Treat model numbers and wildcard-like input as data. Punctuation used
// between words splits a query. Combining marks alone must not match all rows.
function tokenize(query) {
  if (typeof query !== 'string') throw new TypeError('Expected a query string');
  if (query.length > 512 || [...query].length > 160 || query.includes('\0')) {
    throw new RangeError('Queries must be at most 160 code points without NUL');
  }
  const text = query.normalize('NFC').trim();
  if (!text) return [];
  const tokens = text.split(/[\s,./:;!()–—-]+/u).filter(Boolean);
  return tokens.length ? tokens : [text];
}

export function createSearch({ groups: dictionary = groups, typos = true, prefix = true } = {}) {
  const aliases = new Map(), buckets = new Map();
  for (const row of dictionary) {
    if (!Array.isArray(row) || !row.length || row.length > 64) {
      throw new TypeError('A group needs 1 to 64 spellings');
    }
    const family = [...new Set(row.map(fold))];
    for (const value of family) {
      if (!isWord.test(value) || value.length > 64) throw new TypeError('Expected a single word: ' + value);
      if (aliases.has(value)) throw new TypeError('Duplicate group key: ' + value);
      aliases.set(value, family);
      if (value.length < 5 || /\d/u.test(value)) continue;
      if (!buckets.has(value.length)) buckets.set(value.length, []);
      buckets.get(value.length).push(value);
    }
  }

  function correctedFamily(key) {
    if (!typos || key.length < 5 || key.length > 65 || /\d/u.test(key)) return;
    // A longer word with the same beginning may have unrelated meaning.
    // In particular, "бардак" should never be corrected to "Барда".
    if (aliases.has(key.slice(0, -1))) return;
    let found;
    for (let length = key.length - 1; length <= key.length + 1; length++) {
      for (const other of buckets.get(length) ?? []) {
        if (!oneEdit(key, other)) continue;
        const family = aliases.get(other);
        // No arbitrary tie-breaking between different concepts.
        if (found && found !== family) return;
        found = family;
      }
    }
    return found;
  }

  function expand(raw) {
    const key = fold(raw);
    const options = [];
    const seen = new Set();
    function add(value, kind, cost, mode = 'word') {
      if (!value || seen.has(mode + ':' + value)) return;
      seen.add(mode + ':' + value);
      options.push(Object.freeze({ value, kind, cost, mode }));
    }
    if (!isWord.test(key)) {
      add(key || raw, 'literal', 0, 'literal');
    } else {
      add(key, 'exact', 0);
      const known = aliases.get(key);
      if (known) {
        for (const alt of known) add(alt, 'alias', 1);
      } else {
        if (key.length >= 3 && !/\d/.test(key)) {
          for (const target of ['latin', 'cyrillic']) {
            const alt = fold(transliterate(raw, target));
            if (isWord.test(alt) && alt.length >= 3) add(alt, 'script', 2);
          }
        }
        const family = correctedFamily(key);
        if (family) for (const alt of family) add(alt, 'typo', 3);
        if (prefix && key.length >= 3 && !/\d/.test(key)) add(key, 'prefix', 4, 'prefix');
      }
    }
    return Object.freeze({ raw, options: Object.freeze(options) });
  }

  return function prepare(query) {
    const terms = Object.freeze([...new Set(tokenize(query))].map(expand));
    function score(document) {
      const key = fold(document);
      let sum = 0;
      for (const term of terms) {
        const hit = term.options.find(option => includesTerm(key, option));
        if (!hit) return null;
        sum += hit.cost;
      }
      return sum;
    }
    function search(rows, select = row => row) {
      const hits = [];
      for (const row of rows) {
        const cost = score(select(row));
        if (cost !== null) hits.push({ row, cost });
      }
      return hits.sort((a, b) => a.cost - b.cost).map(hit => hit.row);
    }
    return Object.freeze({
      terms, score, search,
      matches: document => score(document) !== null,
      sqlite: (column = 'search_text') => sqlite(terms, column)
    });
  };
}

export const prepare = createSearch();
