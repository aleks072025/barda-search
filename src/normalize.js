// The key is compatible with older catalogue rows. Keep original titles for display.
export function fold(value) {
  if (typeof value !== 'string') throw new TypeError('Expected text');
  return value.toLowerCase().replaceAll('ı', 'i').replaceAll('ə', 'e')
    .normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/gu, ' ').trim();
}

const latin = {
  а:'a', б:'b', в:'v', г:'g', д:'d', е:'e', ё:'yo', ж:'j', з:'z',
  и:'i', й:'y', к:'k', л:'l', м:'m', н:'n', о:'o', п:'p', р:'r',
  с:'s', т:'t', у:'u', ф:'f', х:'x', ц:'ts', ч:'ç', ш:'ş', щ:'şş',
  ъ:'', ы:'ı', ь:'', э:'e', ю:'yu', я:'ya', ә:'ə', ҝ:'g', ғ:'ğ',
  ү:'ü', ө:'ö', һ:'h', җ:'c', ј:'y', дж:'c'
};
const cyrillic = {
  a:'а', b:'б', c:'дж', ç:'ч', d:'д', e:'е', ə:'е', f:'ф', g:'г',
  ğ:'г', h:'х', x:'х', ı:'ы', i:'и', j:'ж', k:'к', q:'г', l:'л',
  m:'м', n:'н', o:'о', ö:'о', p:'п', r:'р', s:'с', ş:'ш', t:'т',
  u:'у', ü:'у', v:'в', w:'в', y:'й', z:'з',
  sh:'ш', ch:'ч', kh:'х', zh:'ж', ya:'я', yu:'ю', yo:'ё', ts:'ц'
};

// Search spellings only. This is deliberately not a reversible transcription.
export function transliterate(value, target = 'latin') {
  if (typeof value !== 'string') throw new TypeError('Expected text');
  const str = value.normalize('NFC').toLowerCase().replaceAll('i\u0307', 'i');
  if (target === 'latin') return str.replace(/дж|[а-яёәҝғүөһҗј]/gu, c => latin[c]);
  if (target === 'cyrillic') {
    return str.replace(/sh|ch|kh|zh|ya|yu|yo|ts|[a-zəçğıöşü]/gu, c => cyrillic[c]);
  }
  throw new RangeError('Expected latin or cyrillic');
}

export const wordChars = 'a-z0-9а-ӿ';
export const isWord = new RegExp('^[' + wordChars + ']+$', 'u');
const edge = new RegExp('[' + wordChars + ']', 'u');

export function includesTerm(key, option) {
  const { value, mode } = option;
  if (mode === 'literal') return key.includes(value);
  let from = 0;
  while (from < key.length) {
    const pos = key.indexOf(value, from);
    if (pos < 0) return false;
    const end = pos + value.length;
    if ((pos === 0 || !edge.test(key[pos - 1])) &&
        (mode === 'prefix' || end === key.length || !edge.test(key[end]))) return true;
    from = pos + 1;
  }
  return false;
}

// Bounded Damerau distance: at most one substitution, insertion, deletion
// or adjacent swap. Keys in the dictionary contain BMP characters only.
export function oneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length > b.length) return oneEdit(b, a);
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.slice(i) === b.slice(i + 1);
  if (i === a.length) return false;
  if (a.slice(i + 1) === b.slice(i + 1)) return true;
  return a[i] === b[i + 1] && a[i + 1] === b[i] &&
    a.slice(i + 2) === b.slice(i + 2);
}
