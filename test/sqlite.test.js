import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { prepare, fold, groups } from '../src/index.js';

function setup(t,docs) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec('CREATE TABLE docs(id INTEGER PRIMARY KEY, search_text TEXT NOT NULL)');
  const insert = db.prepare('INSERT INTO docs VALUES (?,?)');
  docs.forEach((s,i) => insert.run(i, fold(s)));
  return (q) => {
    const { sql,params } = prepare(q).sqlite('d.search_text');
    return db.prepare('SELECT '+sql+' AS cost FROM docs d ORDER BY id').all(...params).map(r=>r.cost);
  };
}

test('SQL and in-memory scoring agree on the whole built-in lexicon', t => {
  const cases = groups.flat();
  const docs = ['','---','_','?','%','a*','BƏRDƏ, iş masası','BERDE.AZ', 'бардак',
    'Bardaq','телевизор','100%','Салам, Şirin!','Şəkidə 14','A14','КРАСНЫЙ ВЕЛОСИПЕД',
    'x/BerDe','Bakıxanov', '12-13', ...cases.map(x=>'('+x+')')];
  const costs = setup(t,docs);
  for (const q of [...cases,'','abc','salam','14','a14','teelfon','машнна','самсу','Barda, stul',
    'Bərdə İş','X-BerDe','_','%','*','?','[','100%','a*','---','Салам Şirin']) {
    const p = prepare(q);
    assert.deepEqual(costs(q),docs.map(s=>p.score(s)),q);
  }
});
test('all values are bound, with no executable input from column names or text', t => {
  const q = "x%' OR 1=1 --";
  const docs = ['test',q,'_', 'barda', "'% *"];
  const costs = setup(t,docs);
  assert.deepEqual(costs(q),[null,0,null,null,null]);
  assert.ok(!prepare(q).sqlite().sql.includes("x%'"));
  for (const invalid of ['x;DROP TABLE docs','a.b.c', 'x)--','x\n','data[1]',{}]) {
    assert.throws(()=>prepare('x').sqlite(invalid),TypeError);
  }
});
test('long plans stay parameter-bounded with SQLite JSON and preserve all required terms', t => {
  const line = 'Bərdə телефон машина квартира стул чёрный велосипед мастер авто';
  const docs = [line, 'Bərdə телефон', line + ' extra','привет'];
  const costs = setup(t,docs);
  const p = prepare(line);
  assert.match(p.sqlite().sql,/json_each/);
  assert.deepEqual(costs(line),docs.map(s=>p.score(s)));
  const max = Array.from({length:80},(_,i)=>String.fromCodePoint(0x410+i)).join(' ');
  assert.ok(prepare(max).sqlite().params.length<=84);
  assert.deepEqual(costs(max),docs.map(()=>null));
});
test('SQLite filtering happens before pagination and keeps a stable tie break', t => {
  const db = new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec("CREATE TABLE catalogue(id INTEGER, active INTEGER, search_text TEXT)");
  for (const [i,s] of ['Bərdə','Барда','Barda','Барда','Барда'].entries()) {
    db.prepare('INSERT INTO catalogue VALUES (?,?,?)').run(i,Number(i!==1),fold(s));
  }
  const {sql,params} = prepare('Барда').sqlite();
  const page = db.prepare('WITH hits AS (SELECT id,' + sql + ' AS cost FROM catalogue WHERE active=?) '+
    'SELECT id FROM hits WHERE cost IS NOT NULL ORDER BY cost,id LIMIT ? OFFSET ?');
  assert.deepEqual(page.all(...params,1,2,0).map(r=>r.id),[3,4]);
  assert.deepEqual(page.all(...params,1,2,2).map(r=>r.id),[0,2]);
});

test('fixed-size patterns handle long and adjacent words without sentinel collisions', t => {
  const x = 'абвгд'.repeat(16);
  const docs = ['ev', 'evev', 'e ev.', '0\u001f0', 'aev', '0\u001f0ev', 'a\u001fev', x, x+x, 'в'+x];
  const costs = setup(t,docs);
  for (const q of [x, 'ev', 'дом', x.slice(0,40), 'велосипед', 'a'.repeat(80)]) {
    const p = prepare(q);
    assert.deepEqual(costs(q),docs.map(s=>p.score(s)));
  }
});

test('compact SQL keeps the caller column in scope even when json_each uses its name', t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const line = 'Bərdə телефон машина квартира стул чёрный велосипед мастер авто';
  const p = prepare(line);
  const documents = [line, 'Баку', '', line.replace('стул', 'stul'), line.replace('мастер', '')];
  const columns = ['value','KEY','type','id','path','fullkey','json','root','parent','atom',
    '__bs_item','__bs_item_1','__bs_arg','search_text'];
  for (const name of columns) {
    for (const alias of ['', 'd', '__bs_arg', '__BS_ITEM']) {
      const field = alias ? alias + '.' + name : name;
      const {sql,params} = p.sqlite(field);
      assert.match(sql,/json_each/);
      const stmt = db.prepare('SELECT '+sql+' AS cost FROM (SELECT ? AS "'+name+'") AS ' + (alias || 'docs'));
      for (const d of documents) {
        assert.equal(stmt.get(...params,fold(d)).cost, p.score(d), field + ' / ' + d);
      }
    }
  }
});
