# Barda Search

**Azerbaijani and Russian catalogue search for JavaScript, SQLite and Cloudflare D1.**

A seller writes *Bərdədə qırmızı velosiped*. A buyer types *красный велосипед Барда*. Barda Search can match those words in any order, keep the seller’s original spelling and run locally.

[Azərbaycanca](#azərbaycanca) · [По-русски](#по-русски) · [Browser example](examples/index.html) · [SQLite example](examples/catalog.js) · [Release notes](CHANGELOG.md)

Barda Search grew out of a private classifieds pilot in Azerbaijan. A short query may mix an Azerbaijani place name, a Russian product name and a model number. The same query plan can run on a device and in a catalogue database without sending listings to a remote search service. The library has no runtime dependencies.

**0.1.1** fixes column resolution in long SQLite searches and adds common word forms such as *ремонт телефонов* ↔ *Telefon təmiri*. The dictionary now contains 347 spellings in 70 groups.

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
npm run evaluate
npm run bench
```

To try the interactive example, serve the repository root on localhost with `python3 -m http.server 8000 --bind 127.0.0.1`. Open [the example](http://127.0.0.1:8000/examples/index.html) and switch between RU and AZ. All listings are fictional. Toggle literal matching to see which results the dictionary adds.

## What does the dictionary change?

Run `npm run evaluate` with Node.js 24. The [dataset and scoring code](test/relevance.test.js) use 48 hand-written queries over 32 fictional active listings. Three additional records are intentionally hidden. Both methods filter by visibility and category first. A match is one query–listing pair. An exact set contains all and only the expected IDs for a query, ignoring rank.

| Method | Expected pairs found | Extra pairs | Recall | Exact result sets |
| --- | ---: | ---: | ---: | ---: |
| Normalized whole words, any order, all required | 13 / 55 | 0 | 23.6% | 14 / 48 |
| Barda Search 0.1.1 | 49 / 55 | 0 | 89.1% | 44 / 48 |

The test also compares the order and cost of results in JavaScript and SQLite with two results per page. The baseline uses the same case and accent folding. It has no aliases, spelling correction, transliteration or prefix completion.

These are development examples used to improve the dictionary. They cannot estimate production accuracy or adoption. Six relevant pairs are still missing across four queries. For instance, *двушка в Гяндже* requires interpreting a colloquial housing term, and *мебель Барда* requires a category hierarchy. The report lists each miss by ID.

The first version powers search in a private pilot. Version 0.1.1 was exercised in a local copy of that application. The repository contains synthetic fixtures only.

### Optional D1 check

With a local installation of Miniflare 4, run `node test/d1-local.mjs`. For example, in a disposable checkout use `npm install --no-save --package-lock=false miniflare@4`. This check compares 392 scores, including non-matches, between JavaScript and the local D1 emulator. It requires no cloud credentials or remote database.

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

For use in another project, run `npm pack` here and install the generated tarball with `npm install /path/to/barda-search-0.1.1.tgz` in that project. Use `import { prepare } from 'barda-search'` in your application.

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

Barda Search elanları Azərbaycan və rus dillərində tapır. Məsələn, `Барда велосипед` sorğusu ilə `Bərdədə velosiped` elanını tapmaq olar. İstifadəçinin yazdığı mətn dəyişmir. Axtarış cihazda və ya öz verilənlər bazanızda işləyir. “ремонт телефонов” sorğusu “Telefon təmiri” elanını tapır. Sınaq nümunələrini yoxlamaq üçün `npm run evaluate` əmrini icra edin. Yeni sözləri `src/terms.js` faylına əlavə edin və `npm test` ilə yoxlayın.

## По-русски

Библиотека ищет объявления по русским и азербайджанским словам, исправляет часть опечаток и учитывает разные написания городов. Для запроса `квартира Гянджа` подойдёт объявление `Gəncə, mənzil`. По запросу «ремонт телефонов» найдётся «Telefon təmiri». Команда `npm run evaluate` показывает, какие объявления найдены и какие пропущены. Словарь можно дополнить для своей предметной области. Содержимое каталога остаётся у вас.

## Contributing

Include the original query, a synthetic example that should match and a similar counterexample that must stay out. Add a regression test for changes to spelling rules. For changes to ranking or boundaries, verify the in-memory and SQL paths return identical costs. Keep personal contact details and real user records out of examples.

## License

[MIT](LICENSE)
