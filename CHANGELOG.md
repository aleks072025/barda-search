# Release notes

## 0.1.1 · 2027-01-01

### SQLite column resolution

Long queries can switch to a compact plan that expands a JSON array with SQLite's `json_each`. In 0.1.0, passing a bare column such as `value` to `sqlite()` could accidentally compare each search term to the JSON data itself. A row containing only *Баку* could match a query requiring *Bərdə* and several products. Columns named `id` or `key` could also lose legitimate matches.

The compact plan now projects the JSON element under a fresh name before filtering. The [regression test](test/sqlite.test.js) covers bare names, table aliases and mixed case. Existing qualified columns such as `a.search_text` continue to work. No changes to the public API or stored search keys are needed.

### Catalogue coverage

Added 27 spellings in six existing dictionary groups for phones, laptops, books, children, repairs and services. For example, *ремонт телефонов* now finds *Telefon təmiri*. Review the results if your catalogue includes both repair services and products. Filter by category when the distinction matters.

### Reproduce the checks

- `npm test` runs the core and SQLite tests with Node.js 24.
- `npm run evaluate` reports misses and extra matches on the [labelled catalogue](test/relevance.test.js). The dataset helped guide this release.
- `node test/d1-local.mjs` runs the optional local D1 check with Miniflare 4 installed. It exercises both qualified and bare columns.

## 0.1.0 · 2027-01-01

Initial JavaScript and SQLite search, AZ/RU catalogue dictionary, TypeScript declarations and browser example. [Original source](https://github.com/aleks072025/barda-search/tree/4bbc6b648d95c0ef253577c03fb583afcb7d63ee).
