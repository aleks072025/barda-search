import { wordChars } from './normalize.js';

const boundary = '[^' + wordChars + ']';
// D1 limits GLOB patterns to 50 bytes. Replace occurrences with a fixed
// sentinel before checking boundaries. Its digits are word characters, so
// adjacent occurrences ("ev" in "evev") do not create fake word boundaries.
// Scrub any pre-existing separator in a document without merging its words.
const marker = "' || '0' || char(31) || '0' || '";
const exact = "'*" + boundary + marker + boundary + "*'";
const prefix = "'*" + boundary + marker + "*'";

export function sqlite(terms, column) {
  if (typeof column !== 'string' || !/^[a-z_]\w*(?:\.[a-z_]\w*)?$/i.test(column)) {
    throw new TypeError('Expected column or table.column');
  }
  const key = column.split('.').map(name => '"' + name + '"').join('.');
  function marked(value) {
    return "(' ' || replace(replace(" + key + ", char(31), ' '), " + value +
      ", '0' || char(31) || '0') || ' ')";
  }
  const compact = terms.reduce((n, t) => n + t.options.length * 2, 0) > 84;
  const params = [];
  const parts = terms.map(({ options }) => {
    // Use one parameter per term for long queries. Keep normal searches
    // free of JSON processing. A missing term yields NULL in both cases.
    if (compact) {
      params.push(JSON.stringify(options.map(o => [o.value, o.mode, o.cost])));
      const item = (n) => "json_extract(__bs_arg.value, '$[" + n + "]')";
      return '(SELECT min(' + item(2) + ') FROM json_each(?) AS __bs_arg WHERE ' +
        'instr(' + key + ', ' + item(0) + ') > 0 AND (' + item(1) + " = 'literal' OR " +
        marked(item(0)) + ' GLOB (CASE WHEN ' + item(1) + " = 'prefix' THEN " + prefix +
        ' ELSE ' + exact + ' END)))';
    }
    const clauses = options.map(option => {
      params.push(option.value);
      let hit = 'instr(' + key + ', ?) > 0';
      if (option.mode !== 'literal') {
        params.push(option.value);
        hit += ' AND ' + marked('?') + ' GLOB ' + (option.mode === 'prefix' ? prefix : exact);
      }
      return 'WHEN ' + hit + ' THEN ' + option.cost;
    });
    return '(CASE ' + clauses.join(' ') + ' END)';
  });
  // Adding penalties requires every term to match and gives lower costs priority.
  return { sql: parts.length ? '(' + parts.join(' + ') + ')' : '0', params };
}
