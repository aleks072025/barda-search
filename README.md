# Barda Search

**Azerbaijani and Russian catalogue search for JavaScript, SQLite and Cloudflare D1.**

A seller writes *Bərdədə qırmızı velosiped*. A buyer types *красный велосипед Барда*. Barda Search can match those words in any order, keep the seller’s original spelling and run locally.

[Azərbaycanca](#azərbaycanca) · [По-русски](#по-русски) · [Browser example](examples/index.html) · [SQLite example](examples/catalog.js)

| Search | Catalogue text | Result |
| --- | --- | --- |
| `Barda` | Bərdə | Place-name alias |
| `Берде телеофн` | Bərdədə smartfon | Alias and one adjacent swap |
| `квартира Gəncə` | 2 otaqlı mənzil, Гянджа | All terms match |
| `Ширин` | Şirin | Transliteration |
| `дом` | домкрат | No match |
| `Barda` | Bardaq | No match |
| `14` | A140 | No match |

## Run it

Use Node.js 24 for the test suite and the SQLite example. No install step is needed in the checkout. The library uses standard ES modules, includes TypeScript declarations and has no runtime dependencies.

```sh
npm test
npm run example
npm run bench
```

To try the interactive example, serve the repository root on localhost with `python3 -m http.server 8000 --bind 127.0.0.1`. Open [the example](http://127.0.0.1:8000/examples/index.html) and switch between RU and AZ. All listings are fictional. Toggle literal matching to see which results the dictionary adds.

## Use it in memory

```js
import { prepare } from './src/index.js';

const ads = [
  { title: 'Telefon', city: 'Bərdə' },
  { title: 'Telefon', city: 'Bakı' },
  { title: 'Смартфон', city: 'Барда' }
];

const q = prepare('телеофн Берде');
const hits = q.search(ads, row => row.title + ' ' + row.city);
console.log(hits.map(item => item.city)); // ['Bərdə', 'Барда']
console.log(q.matches('Telefon, Bakı')); // false
```

For use in another project, run `npm pack` here and install the generated tarball with `npm install /path/to/barda-search-0.1.0.tgz` in that project. Use `import { prepare } from 'barda-search'` in your application.

## Query semantics

- `prepare(text)` returns an immutable plan. Reuse it across rows. Every term is required. Whitespace, commas, most sentence separators, parentheses, slashes and dashes separate terms. The empty query matches all rows. Queries accept at most 160 Unicode code points and reject NUL.
- `q.score(text)` returns the sum of the best costs per term, or `null` if any term is missing. A normalized word or literal costs 0, dictionary alias 1, transliteration 2, spelling correction 3 and prefix 4. `q.search(rows, getText)` orders by ascending cost, retaining input order on ties. `q.terms` exposes the spellings under consideration.
- `fold(text)` lowercases, collapses whitespace, strips decomposed marks and folds `ı/İ` to `i` and `ə` to `e`. This also merges `ё/е` and `й/и`. Use the key for search only. Never use it to identify an account or decide that two products are identical.
- The dictionary covers selected place names, inflections and catalogue terms. Unknown alphabetic words of three or more letters get an alternate script spelling and an optional prefix. `transliterate(text, 'latin' | 'cyrillic')` is a lossy spelling aid. Neither script conversion nor the dictionary translates arbitrary sentences.
- Spelling correction tries a single insertion, deletion, substitution or adjacent swap against one unambiguous dictionary group. Both sides must have five or more characters. Known tokens, identifiers with digits and a known word plus a trailing letter are protected. Put short or irregular forms in a group explicitly.
- Input such as `%`, `_`, `?` and `*` is literal. Whole-word boundaries use folded Latin, Cyrillic and digits. Test new scripts and aliases against local counterexamples.

## Use it with SQLite or D1

Store `fold(title + ' ' + description)` in a non-null `search_text` column whenever a row is written. Keep the original display fields. Build the query only after validating your application's input.

```js
import { prepare } from './src/index.js';

const { sql, params } = prepare('Барда telefon').sqlite('a.search_text');
const statement = db.prepare(
  'WITH hits AS (SELECT id, ' + sql + ' AS cost FROM ads a WHERE active = ?) ' +
  'SELECT id FROM hits WHERE cost IS NOT NULL ORDER BY cost, id LIMIT ? OFFSET ?'
);
const rows = statement.all(...params, 1, 20, 0); // node:sqlite
// On D1 use await statement.bind(...params, 1, 20, 0).all() instead.
```

All search values use bound parameters. Use a developer-chosen column identifier. Keep visibility, ownership and category predicates in SQL before pagination. Use a deterministic tie breaker. The adapter reserves space for application filters by switching to SQLite JSON functions for large plans. Boundary patterns have fixed size to work within [D1 limits](https://developers.cloudflare.com/d1/platform/limits/).

The adapter scans the rows in scope. For a large corpus, narrow the candidate set first and measure using representative text. `npm run bench` compares counts and median filtering times over 5,000 synthetic rows in memory. It excludes network latency and ranking overhead.

## Tailor the dictionary

```js
import { createSearch, groups } from './src/index.js';

const prepareLocal = createSearch({
  groups: [...groups, ['nar', 'гранат']],
  typos: false,
  prefix: false
});
console.log(prepareLocal('гранат').matches('Nar')); // true
```

The `groups` option replaces the defaults. Each group contains 1–64 single words of up to 64 folded characters each. A folded key may appear in only one group. Use `groups: []` to omit all built-in aliases.

## Azərbaycanca

Barda Search elanları Azərbaycan və rus dillərində tapır. Məsələn, `Барда велосипед` sorğusu ilə `Bərdədə velosiped` elanını tapmaq olar. İstifadəçinin yazdığı mətn dəyişmir. Axtarış cihazda və ya öz verilənlər bazanızda işləyir. Yeni sözləri `src/terms.js` faylına əlavə edin və `npm test` ilə yoxlayın.

## По-русски

Библиотека ищет объявления по русским и азербайджанским словам, исправляет часть опечаток и учитывает разные написания городов. Для запроса `квартира Гянджа` подойдёт объявление `Gəncə, mənzil`. Словарь можно дополнить для своей предметной области. Содержимое каталога остаётся у вас.

## Contributing

Include the original query, a synthetic example that should match and a similar counterexample that must stay out. Add a regression test for changes to spelling rules. For changes to ranking or boundaries, verify the in-memory and SQL paths return identical costs. Keep personal contact details and real user records out of examples.

## License

[MIT](LICENSE)
