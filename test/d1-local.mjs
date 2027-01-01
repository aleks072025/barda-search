// Optional local adapter check. No Cloudflare login or remote database.
import assert from 'node:assert/strict';
import { Miniflare } from 'miniflare';
import { fold, prepare } from '../src/index.js';

const mf = new Miniflare({
  modules: true, script: 'export default { fetch() { return new Response("OK"); } }',
  compatibilityDate: '2026-05-01', d1Databases: ['DB'],
  outboundService: { network: { allow: [] } }
});
const long = 'Bərdə телефон машина квартира стул чёрный велосипед мастер авто';
const catalogue = [
  'Bərdədə telefon', 'Телефон Барда', 'Telefon təmiri', 'Квартира Гянджа',
  'Баку', long, long.replace('стул', 'stul'), 'Телефон Баку', 'Samsung A140',
  'Bardaq', 'Домкрат', '50%', 'Qırmızı velosiped', 'б'.repeat(80)
];
const queries = [
  'телеофн Берде', 'Барда', 'Baku', 'Gəncə mənzil', 'ремонт телефонов',
  'велосипед', 'A14', 'дом', '%', 'б'.repeat(80), long, 'q'.repeat(160),
  'телефон', '14'
];
try {
  const db = await mf.getD1Database('DB');
  await db.prepare('CREATE TABLE docs (id INTEGER PRIMARY KEY, value TEXT NOT NULL)').run();
  const add = db.prepare('INSERT INTO docs(id,value) VALUES(?,?)');
  await db.batch(catalogue.map((s, i) => add.bind(i, fold(s))));
  let comparisons = 0;
  for (const column of ['value', 'd.value']) {
    for (const q of queries) {
      const plan = prepare(q), {sql, params} = plan.sqlite(column);
      const query = db.prepare('SELECT ' + sql + ' AS cost FROM docs d ORDER BY id');
      const {results} = await query.bind(...params).all();
      assert.deepEqual(results.map(r => r.cost), catalogue.map(s => plan.score(s)), q);
      comparisons += results.length;
    }
  }
  console.log('Local D1 matched JavaScript on ' + comparisons + ' scores including non-matches.');
} finally {
  await mf.dispose();
}
