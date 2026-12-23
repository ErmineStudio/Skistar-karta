// Påhittade priser i samma format som SkiStars sida.
const unit = (Id, n, lat, lon, SubAreaId, tb, sz, extra) =>
  ({ Id, n, lat, lon, SubAreaId, tb, sz, l: 30, c: 0, ...extra });
const units = [
  unit(1, 'Vargen 6C', 63.38955, 13.1493, 1262, undefined, 49),
  unit(2, 'Vargen 4C', 63.389664, 13.14955, 1262, 4, 49),
  unit(3, 'Vargen 4B', 63.389664, 13.14955, 1262, 4, 49, { at: 1 }),
  unit(4, 'Vargen 14C', 63.3891, 13.1493, 1262, 8, 69, { br: 3, c: 8 + 4, l: 200 }),
  unit(5, 'Hällfjällsvägen 10B', 63.393787, 13.128173, 18643, 7, 76, { at: 4 }),
  unit(6, 'Röda Byn 11:3', 61.171756, 13.006301, 1133, 7, 50),
];
const day = (d, e, code, ids) => ({
  Id: d, d, n: `${d} Dygn`, s: '2027-01-17', e: `2027-01-${e}`,
  g: [{ g: '1', p: ids.map((a) => ({ a, i: `${a}_270117_2701${e}_${code}_1001`, p: 5000 + a * 100 })) }],
});
const data = {
  Resorts: [
    { I: 1, Dn: 'Sälen', As: [{ I: 1130, Dn: 'Tandådalen' }] },
    { I: 2, Dn: 'Åre', As: [{ I: 1239, Dn: 'Björnen' }] },
  ],
  CurrencySymbol: 'SEK',
  Odd: 'klammer } och citat \\" i text',
  SearchProductsResponse: {
    Days: [day(7, 24, '1_S', [1, 2, 3, 4, 5, 6]), day(4, 21, '3_K', [2, 5]), { ...day(7, 24, '1_S', [1]), d: -1 }],
    ReferenceData: {
      Accommodations: units,
      SubAreas: [{ i: 1262, a: 1239, n: 'Vargen' }, { i: 18643, a: 1239, n: 'Hällfjällsvägen' }, { i: 1133, a: 1130, n: 'Röda Byn' }],
    },
  },
};
const html = `<!doctype html><html lang="sv"><meta charset="utf-8"><title>Test</title><body><h1>Vargen 6C</h1>
<div id="accommodationsearch-container"></div><script>
if (typeof accommodationsearch2 !== 'undefined') {
  accommodationsearch2.run(document.getElementById('accommodationsearch-container'), ${JSON.stringify(data)});
}</script></body></html>`;
module.exports = { data: JSON.parse(JSON.stringify(data)), html };
