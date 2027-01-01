import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fold, transliterate, createSearch, prepare, groups } from '../src/index.js';

test('normalization works on pasted text and decomposed characters', () => {
  assert.equal(fold('  BƏRDƏ\t  I ı İ i   ŞÇĞÜÖ  ЁЙ  '), 'berde i i i i scguo еи');
  assert.equal(fold('GÖY ÇAY DƏSTİ'.normalize('NFD')), 'goy cay desti');
  assert.equal(fold(fold('İŞ MASASI')), 'is masasi');
});
test('all Bərdə spellings work in both directions', () => {
  const values = ['Bərdə', 'Berde', 'Barda', 'BƏRDƏ', 'Bərdədə', 'БАРДА', 'Берде', 'Бярдя', 'Барде'];
  for (const q of values) for (const city of values) {
    assert.ok(prepare(q).matches('(' + city + '), AZ'), q + ' / ' + city);
  }
});
test('ordinary place names and common Russian inflections', () => {
  for (const [q,s] of [['Baku','Bakıda'],['Гянджа','Gəncə'],['Sheki','Şəki'],
                       ['Tərtər','Тертере'],['Мингечаур','Mingəçevir'],['Şuşa','Шуше']]) {
    assert.equal(prepare(q).matches(s),true);
  }
});
test('literal words do not bleed into other concepts', () => {
  for (const [a,b] of [['Барда','бардак'],['бардак','Барда'],['Barda','Bardaq'],
                       ['дом','домкрат'],['ev','sevimli'],['Ağ','ağac'],['14','140'],['14','A14']]) {
    assert.equal(prepare(a).matches(b),false,a + ' / ' + b);
  }
});
test('transliteration for words beyond dictionary entries', () => {
  assert.equal(transliterate('Джамал'), 'camal');
  assert.equal(transliterate('Şirin', 'cyrillic'), 'ширин');
  assert.ok(prepare('Şirin').matches('Ширин'));
  assert.ok(prepare('салам').matches('Salam!'));
  assert.ok(prepare('salam').matches('Салам'));
  assert.throws(() => transliterate('Salam','other'), RangeError);
});
test('mixed scripts, aliases and order-independent terms', () => {
  assert.ok(prepare('красный велосипед Барда').matches('Bərdə • Velosiped, qırmızı'));
  assert.ok(prepare('Gəncə noutbuk').matches('Ноутбук. Гянджа'));
  assert.ok(prepare('авто').matches('Maşın'));
  assert.ok(!prepare('авто чёрный').matches('Maşın'));
});
test('one insertion, deletion, substitution or adjacent swap in a known word', () => {
  for (const q of ['teleffon','telfon','telefen','teelfon','телеофн','Брада']) {
    assert.ok(prepare(q).matches('Телефон, Bərdə'),q);
  }
  assert.ok(!prepare('tlffon').matches('Телефон'));
  assert.ok(!createSearch({typos:false})('teelfon').matches('Telefon'));
});
test('no spelling correction of short inputs, ambiguous words or model IDs', () => {
  const custom = createSearch({groups:[['kitab','книга'],['kitap','альбом'],['p1000','alpha']]});
  assert.equal(custom('kitaz').matches('книга'),false);
  assert.equal(custom('kitaz').matches('альбом'),false);
  assert.equal(custom('p1001').matches('p1000'),false);
  assert.equal(prepare('evi').matches('квартира'),false);
  assert.equal(prepare('evv').matches('дом'),false);
});
test('prefix completion can be disabled', () => {
  assert.ok(prepare('велос').matches('велосипед'));
  assert.ok(!createSearch({prefix:false})('велос').matches('велосипед'));
  assert.ok(!prepare('ело').matches('велосипед'));
});
test('rank by exactness with stable ties, no mutation or hidden rewriting', () => {
  const docs = Object.freeze([{s:'телефон'}, {s:'telefon'}, {s:'telefon, Bakı'}, {s:'нет'}]);
  assert.deepEqual(prepare('telefon').search(docs,d=>d.s),[docs[1], docs[2], docs[0]]);
  assert.equal(prepare('telefon').score('Telefon'),0);
  assert.equal(prepare('teelfon').score('Телефон'),3);
  assert.equal(prepare('телефон').score('нет'),null);
  assert.deepEqual(prepare('  ').search(['а','б']),['а','б']);
});
test('symbols are data and cannot become universal matches', () => {
  for (const part of ['_','%','*','?','[ab]',"'",'C++','A_1','100%','---','😀']) {
    assert.equal(prepare(part).matches('salam'),false,part);
    assert.ok(prepare(part).matches('var '+part),part);
  }
  assert.ok(!prepare('\u0301').matches('salam'));
});
test('custom dictionary and defensive bounds', () => {
  const custom = createSearch({groups:[...groups,['nar','гранат']]});
  assert.ok(custom('гранат').matches('Nar'));
  assert.ok(!prepare('гранат').matches('Nar'));
  assert.throws(() => createSearch({groups:[['A','B'],['a','C']]}),/Duplicate/);
  assert.throws(() => createSearch({groups:[['a b']]}),TypeError);
  assert.throws(() => prepare('z'.repeat(161)),RangeError);
  assert.throws(() => prepare('a\0b'),RangeError);
  assert.throws(() => prepare(null),TypeError);
  assert.ok(Object.isFrozen(prepare('барда').terms[0].options[0]));
});
test('each dictionary group is closed under search', () => {
  for (const row of groups) for (const from of row) {
    const query = prepare(from);
    for(const to of row) assert.ok(query.matches(to),from+' / '+to);
  }
});

test('ordinary catalogue inflections work in both directions', () => {
  for (const [a,b] of [
    ['ремонт телефонов','Telefon təmiri'], ['ремонт ноутбуков','Noutbuk təmiri'],
    ['детские книги', 'Uşaq kitabları'], ['услуги','xidməti'],
    ['ремонт смартфонов','Smartfonların təmiri']
  ]) {
    assert.ok(prepare(a).matches(b),a);
    assert.ok(prepare(b).matches(a),b);
  }
  assert.ok(!prepare('ремонт телефона').matches('Noutbuk təmiri'));
  assert.ok(!prepare('детская книга').matches('Uşaq çarpayısı'));
});
