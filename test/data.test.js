const assert = require('node:assert');
const D = require('../src/data.js');
const { data, html } = require('./fixture.js');

assert.deepStrictEqual(D.extractJson(html), data);
assert.strictEqual(D.extractJson('<p>ingen data</p>'), null);

const base = 'https://www.skistar.com/sv/boka-online/Catalog2/?';
assert.strictEqual(D.searchKey(base + 'r=2&an=2&ad=2027-01-17&ln=7'), D.searchKey(base + 'ad=2027-01-17&an=2&aid=1_x'));
assert.notStrictEqual(D.searchKey(base + 'an=2&ad=2027-01-17'), D.searchKey(base + 'an=2&ad=2027-01-24'));

assert.deepStrictEqual(D.parseProductId('19976_270117_270121_3_K_1001'), { id: 19976, from: '2027-01-17', to: '2027-01-21' });
assert.deepStrictEqual(D.parseProductId('24418_20270127_7_1001_DPP'), { id: 24418, from: '2027-01-27', to: '2027-02-03' });
assert.deepStrictEqual(D.parseProductId('PP_5_6198_2027-01-17__2027-01-21_22231'), { id: 22231, from: '2027-01-17', to: '2027-01-21' });
assert.strictEqual(D.parseProductId(null), null);

const parsed = D.parse(data);
assert.deepStrictEqual(parsed.resorts, [{ id: 1, name: 'Sälen' }, { id: 2, name: 'Åre' }]);
assert.deepStrictEqual(D.selectedResorts(base + 'r=2', parsed.resorts), [2]);
assert.deepStrictEqual(D.selectedResorts(base + 'r=2&r=1', parsed.resorts), [1, 2]);
assert.deepStrictEqual(D.selectedResorts(base + 'r=a', parsed.resorts), [1, 2]);
assert.deepStrictEqual(parsed.periods.map((p) => p.days), [4, 7]);
const week = parsed.periods[1].units;
assert.strictEqual(week.length, 6);
assert.strictEqual(week[0].resort, 'Åre');
assert.strictEqual(week[5].resort, 'Sälen');

const near = week.filter((u) => D.distance(week[0], u) <= 500).map((u) => u.name);
assert.deepStrictEqual(near, ['Vargen 6C', 'Vargen 4C', 'Vargen 4B', 'Vargen 14C']);
// Utelämnade värden får SkiStars standardvärden.
assert.deepStrictEqual([week[0].beds, week[0].bedrooms, week[0].type], [6, 2, 2]);
const names = (f) => week.filter((u) => u.resort === 'Åre' && D.matches(u, f)).map((u) => u.name);
assert.strictEqual(names({}).length, 5);
assert.deepStrictEqual(names({ beds: 7 }), ['Vargen 14C', 'Hällfjällsvägen 10B']);
assert.deepStrictEqual(names({ bedrooms: 3 }), ['Vargen 14C']);
assert.deepStrictEqual(names({ beds: 7, lift: 50 }), ['Hällfjällsvägen 10B']);
assert.deepStrictEqual(names({ sauna: true, pets: true }), ['Vargen 14C']);
assert.deepStrictEqual(names({ fireplace: true }), []);
assert.deepStrictEqual(names({ price: 5200, size: 45 }), ['Vargen 6C', 'Vargen 4C']);
assert.deepStrictEqual(names({ types: [1] }), ['Vargen 4B']);
assert.deepStrictEqual(names({ types: [1, 4] }), ['Vargen 4B', 'Hällfjällsvägen 10B']);
assert.strictEqual(names({ types: [] }).length, 5);
const shared = D.groupByPoint(week).find((g) => g.length > 1);
assert.deepStrictEqual(shared.map((u) => u.name), ['Vargen 4B', 'Vargen 4C']);
console.log('Alla kontroller gick igenom.');
