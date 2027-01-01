import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { prepare, fold } from '../src/index.js';

// Fictional listings only. IDs are stable so expectations can be reviewed
// without asking either matching engine to generate the answers.
const rows = [
  [1, 'tech', 'Telefon iPhone 14 · Bərdə'],
  [2, 'tech', 'Смартфон Samsung A54 · Барда'],
  [3, 'tech', 'Telefon iPhone 14 · Bakı'],
  [4, 'tech', 'Smartfon Xiaomi 13 · Bərdədə'],
  [5, 'tech', 'Чехол iPhone 14 · Барда'],
  [6, 'tech', 'Ноутбук Lenovo · Гянджа'],
  [7, 'tech', 'Noutbuk Lenovo · Gəncədə'],
  [8, 'housing', '2 otaqlı mənzil · kirayə · Gəncə'],
  [9, 'housing', 'Квартира 3 комнаты · Гянджа'],
  [10, 'housing', 'Kirayə ev · Bərdə'],
  [11, 'housing', 'Дом с садом · Шеки'],
  [12, 'transport', 'Qırmızı velosiped · Bərdə'],
  [13, 'transport', 'Велосипед детский красный · Барда'],
  [14, 'transport', 'Yaşıl velosiped · Şəkidə'],
  [15, 'transport', 'Qara avtomobil BMW · Bakı'],
  [16, 'transport', 'Домкрат · Барда'],
  [17, 'goods', 'Bardaq · Bakı'],
  [18, 'goods', 'Masa və stullar · Bərdə'],
  [19, 'goods', 'Белый стол · Барда'],
  [20, 'goods', 'Qırmızı xalça · Ağdam'],
  [21, 'goods', 'Диван · Сумгаит'],
  [22, 'goods', 'Uşaq kitabları · Gəncə'],
  [23, 'services', 'Telefon təmiri · Bərdə'],
  [24, 'services', 'Ремонт ноутбуков · Баку'],
  [25, 'services', 'Çatdırılma xidməti · Şəki'],
  [26, 'services', 'Вакансия водителя · Тертер'],
  [27, 'goods', 'Şirin · şokolad · Bakı'],
  [28, 'tech', 'Samsung A140 · Баку'],
  [29, 'tech', 'Телефон Nokia · Баку'],
  [30, 'goods', 'Кровать детская · Барда'],
  [31, 'housing', 'Mənzil satılır · Bərdə'],
  [32, 'tech', 'Fotoaparat Canon · Gəncə'],
  // Excluded fixtures would match popular queries if visibility were ignored.
  [33, 'tech', 'Telefon Samsung · Bərdə', 'draft'],
  [34, 'housing', '2 otaqlı mənzil · Gəncə', 'archived'],
  [35, 'transport', 'Красный велосипед · Барда', 'pending']
].map(([id, category, text, state = 'active']) => ({id, category, text, state}));

// Judgements are about intent within a category. Include gaps, model
// numbers, different word orders, close distractors and empty result sets.
const cases = [
  ['tech', 'телефон Барда', [1,2,4]],
  ['tech', 'телеофн Берде', [1,2,4]],
  ['tech', 'Bərdə telefon', [1,2,4]],
  ['tech', 'Samsung A54', [2]],
  ['tech', 'самсунг A54 Барда', [2]],
  ['tech', 'телефон Баку', [3,29]],
  ['tech', 'iPhone 14 Bakı', [3]],
  ['tech', 'чехол айфон Барда', [5]],
  ['tech', 'telefon 14', [1,3]],
  ['tech', 'ноутбук Gəncə', [6,7]],
  ['tech', 'noutbuk Lenovo', [6,7]],
  ['tech', 'фотоаппарат Гянджа', [32]],
  ['housing', 'квартира Гянджа', [8,9]],
  ['housing', '2 комнатная квартира Гянджа', [8]],
  ['housing', 'kirayə Gəncə', [8]],
  ['housing', 'аренда дома Барда', [10]],
  ['housing', 'дом Шеки', [11]],
  ['housing', 'квартира Барда', [31]],
  ['transport', 'красный велосипед Барда', [12,13]],
  ['transport', 'uşaq velosipedi', [13]],
  ['transport', 'зелёный велосипед Шеки', [14]],
  ['transport', 'qara avtomobil Bakı', [15]],
  ['transport', 'чёрная машина Баку', [15]],
  ['goods', 'стол Барда', [18,19]],
  ['goods', 'стулья Берде', [18]],
  ['goods', 'стакан Баку', [17]],
  ['goods', 'ковер Агдам', [20]],
  ['goods', 'divan Sumqayıt', [21]],
  ['goods', 'детские книги Гянджа', [22]],
  ['goods', 'Ширин', [27]],
  ['goods', 'uşaq çarpayısı', [30]],
  ['services', 'ремонт телефонов Барда', [23]],
  ['services', 'noutbuk təmiri Bakı', [24]],
  ['services', 'доставка Шеки', [25]],
  ['services', 'iş Tərtər', [26]],
  ['tech', 'смартфон A14', []],
  ['tech', 'Samsung 14', []],
  ['transport', 'дом', []],
  ['goods', 'Barda Bakı', []],
  ['housing', 'дом Баку', []],
  ['tech', 'телефон Гянджа', []],
  ['tech', 'iphone 15', []],
  // These require inference beyond the words in the title.
  ['tech', 'камера Canon', [32]],
  ['housing', 'двушка в Гяндже', [8]],
  ['tech', 'телефон Lenovo', []],
  ['goods', 'шоколад Баку', [27]],
  ['services', 'работа шофёр', [26]],
  ['goods', 'мебель Барда', [18,19,30]]
];

// Same normalizer, one token per word, all terms required and no word order.
// Neither a literal substring search nor an external translation service.
function exactWords(query, title) {
  const tokens = s => fold(s).match(/[a-z0-9а-ӿ]+/gu) ?? [];
  const words = new Set(tokens(title));
  return tokens(query).every(t => words.has(t));
}

function measure(judgements) {
  let tp=0, fp=0, fn=0, exactSets=0;
  const differences=[];
  for (const {query, expected, actual} of judgements) {
    const missing=expected.filter(x=>!actual.includes(x));
    const extra=actual.filter(x=>!expected.includes(x));
    tp+=expected.length-missing.length;
    fn+=missing.length;
    fp+=extra.length;
    if (missing.length || extra.length) differences.push({query, missing, extra});
    else exactSets++;
  }
  const ratio=(n,d)=>d ? +(n/d).toFixed(4) : null;
  return {tp,fp,fn,precision:ratio(tp,tp+fp),recall:ratio(tp,tp+fn),exactSets,differences};
}

test('published catalogue evaluation and SQLite ranking stay reproducible', t => {
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('CREATE TABLE ads (id INTEGER PRIMARY KEY, category TEXT, state TEXT, search_text TEXT NOT NULL)');
  const add=db.prepare('INSERT INTO ads VALUES(?,?,?,?)');
  for(const row of rows) add.run(row.id,row.category,row.state,fold(row.text));
  const baseline=[],results=[];
  let pairs=0;
  for (const [category,query,expected] of cases) {
    const scope=rows.filter(r=>r.state==='active' && r.category===category);
    assert.equal(new Set(expected).size,expected.length);
    assert.ok(expected.every(id=>scope.some(row=>row.id===id)), query);
    pairs+=scope.length;
    const plan=prepare(query);
    const ranked=plan.search(scope,row=>row.text).map(r=>({id:r.id,cost:plan.score(r.text)}));
    const {sql,params}=plan.sqlite('a.search_text');
    const page=db.prepare('WITH hits AS (SELECT id,'+sql+' AS cost FROM ads a WHERE category=? AND state=?) '+
      'SELECT id,cost FROM hits WHERE cost IS NOT NULL ORDER BY cost,id LIMIT ? OFFSET ?');
    const sqlResults=[];
    for (let offset=0;offset<=scope.length;offset+=2) {
      const current=page.all(...params,category,'active',2,offset);
      sqlResults.push(...current.map(({id,cost})=>({id,cost})));
      if (current.length<2) break;
    }
    assert.deepEqual(sqlResults,ranked,query);
    baseline.push({query,expected,actual:scope.filter(r=>exactWords(query,r.text)).map(r=>r.id)});
    results.push({query,expected,actual:ranked.map(r=>r.id)});
  }
  const exact=measure(baseline), barda=measure(results);
  if (process.argv.includes('--report')) {
    console.log(JSON.stringify({active:rows.filter(r=>r.state==='active').length,queries:cases.length,
      pairs,baseline:exact,barda},null,2));
  }
  assert.ok(barda.tp>=49, 'Review any drop in labelled recall');
  assert.ok(barda.tp>exact.tp);
  assert.ok(barda.exactSets>exact.exactSets);
  assert.ok(barda.fp===0,'Review any new false positives in the labelled examples');
  for (const {query,actual,expected} of results) if(!expected.length) assert.deepEqual(actual,[],query);
});
