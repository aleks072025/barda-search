import { prepare, createSearch, groups, type Query } from 'barda-search';

const p: Query = createSearch({ groups, prefix: false })('Барда');
const hits: number[] = p.search([{ id: 1, name: 'Bərdə' }], item => item.name).map(item => item.id);
const names: string[] = prepare('Bərdə').search(['Барда']);
const expected: number | null = p.score('Bərdə');
const boundParameters: string[] = p.sqlite('d.search_text').params;
void [hits, names, expected, boundParameters];
