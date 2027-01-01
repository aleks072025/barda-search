import { prepare, fold } from '../src/index.js';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';

const rows = [
  { id: 1, title: 'Bərdədə smartfon', active: 1 },
  { id: 2, title: 'Телефон, Барда', active: 1 },
  { id: 3, title: 'Telefon, Bakı', active: 1 },
  { id: 4, title: 'Телефон, Барда', active: 0 }
];
const query = prepare(process.argv.slice(2).join(' ') || 'телеофн Барда');
const allowed = rows.filter(row => row.active);
const matches = query.search(allowed, row => row.title);
const db = new DatabaseSync(':memory:');
try {
  db.exec('CREATE TABLE ads (id INTEGER, active INTEGER, search_text TEXT NOT NULL)');
  const add = db.prepare('INSERT INTO ads VALUES(?, ?, ?)');
  for (const row of rows) add.run(row.id, row.active, fold(row.title));
  const { sql, params } = query.sqlite('a.search_text');
  const stmt = db.prepare('WITH hits AS (SELECT id, ' + sql +
    ' AS cost FROM ads a WHERE active = ?) ' +
    'SELECT id FROM hits WHERE cost IS NOT NULL ORDER BY cost, id LIMIT ? OFFSET ?');
  const results = stmt.all(...params, 1, 10, 0);
  assert.deepEqual(results.map(r => r.id), matches.map(r => r.id));
  console.table(matches.map(({ id, title }) => ({ id, title, cost: query.score(title) })));
} finally {
  db.close();
}
