import { DatabaseSync } from 'node:sqlite';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import { fold, prepare } from '../src/index.js';

const places = ['Bərdə', 'Гянджа', 'Bakı', 'Şəki', 'Барда', 'Ağdam', 'Bərdədə'];
const items = ['telefon', 'велосипед', 'Mənzil', 'smartfon', 'стол', 'Кресло', 'avtomobil', 'stul'];
const rows = Array.from({ length: 5000 }, (_,i) =>
  places[i % places.length] + ' · ' + items[i % items.length] + ' · elan ' + i);
const db = new DatabaseSync(':memory:');
const measure = run => {
  run();
  const values = Array.from({length:7}, () => {
    const start = performance.now();
    const count = run();
    return { ms:performance.now()-start, count };
  }).sort((a,b) => a.ms - b.ms);
  return values[3];
};
try {
  db.exec('CREATE TABLE docs (search_text TEXT NOT NULL)');
  const insert = db.prepare('INSERT INTO docs VALUES (?)');
  db.exec('BEGIN');
  for (const row of rows) insert.run(fold(row));
  db.exec('COMMIT');
  const results = [];
  for (const q of ['Берде','телефон Барда','Şəki велосипед','Брада телеофн','нетсовпадений']) {
    const query = prepare(q);
    const { sql, params } = query.sqlite();
    const stmt = db.prepare('SELECT count(*) AS n FROM docs WHERE '+sql+' IS NOT NULL');
    const js = measure(() => rows.filter(row => query.matches(row)).length);
    const sqlite = measure(() => stmt.get(...params).n);
    assert.equal(sqlite.count,js.count);
    results.push({q,hits:js.count,jsMs:+js.ms.toFixed(2),sqliteMs:+sqlite.ms.toFixed(2)});
  }
  console.log(JSON.stringify({node:process.version,rows:rows.length,repetitions:7,median:results},null,2));
} finally { db.close(); }
