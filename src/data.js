// Läser och tolkar sökresultatet som SkiStar skickar med i sidans HTML.
// Rör inte sidan och gör inga nätverksanrop.
(function (root) {
  'use strict';

  const MARKER = 'accommodationsearch2.run(';

  // Plockar ut JSON-objektet i anropet accommodationsearch2.run(element, {...}).
  function extractJson(text) {
    const call = text.indexOf(MARKER);
    if (call < 0) return null;
    const start = text.indexOf('{', call);
    if (start < 0) return null;
    let depth = 0, inString = false;
    for (let i = start; i < text.length; i++) {
      const c = text[i];
      if (inString) {
        if (c === '\\') i++;
        else if (c === '"') inString = false;
      } else if (c === '"') inString = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) return JSON.parse(text.slice(start, i + 1));
    }
    return null;
  }

  function fromDocument(doc) {
    for (const s of doc.scripts) {
      if (s.textContent.includes(MARKER)) return extractJson(s.textContent);
    }
    return null;
  }

  // Sökningen (datum och gäster) utan det som bara styr vad som visas.
  function searchKey(href) {
    const p = new URL(href).searchParams;
    for (const k of ['r', 'aid', 'sid', 'pid', 'ln', 'fl']) p.delete(k);
    p.sort();
    return p.toString();
  }

  // Flera valda orter står som r=1&r=2. Utan giltig ort (t.ex. r=a) menas alla.
  function selectedResorts(href, resorts) {
    const ids = new URL(href).searchParams.getAll('r').map(Number);
    const known = resorts.filter((r) => ids.includes(r.id));
    return (known.length ? known : resorts).map((r) => r.id);
  }

  // aid i adressen har tre format:
  //   19976_270117_270121_3_K_1001            boende, ankomst, avresa
  //   24418_20270117_7_1001_DPP               boende, ankomst, antal dygn (hotell, camping)
  //   PP_5_6198_2027-01-17__2027-01-21_22231  paket: ankomst, avresa, boende
  function parseProductId(aid) {
    const id = aid || '';
    let m = /^(\d+)_(\d\d)(\d\d)(\d\d)_(\d\d)(\d\d)(\d\d)_/.exec(id);
    if (m) return { id: Number(m[1]), from: `20${m[2]}-${m[3]}-${m[4]}`, to: `20${m[5]}-${m[6]}-${m[7]}` };
    m = /^(\d+)_(\d{4})(\d\d)(\d\d)_(\d+)_/.exec(id);
    if (m) {
      const to = new Date(Date.UTC(Number(m[2]), Number(m[3]) - 1, Number(m[4]) + Number(m[5])));
      return { id: Number(m[1]), from: `${m[2]}-${m[3]}-${m[4]}`, to: to.toISOString().slice(0, 10) };
    }
    m = /^PP_.*_(\d{4}-\d\d-\d\d)__(\d{4}-\d\d-\d\d)_(\d+)$/.exec(id);
    return m && { id: Number(m[3]), from: m[1], to: m[2] };
  }

  function distance(a, b) {
    const rad = Math.PI / 180;
    const x = Math.sin(((b.lat - a.lat) * rad) / 2);
    const y = Math.sin(((b.lon - a.lon) * rad) / 2);
    const h = x * x + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * y * y;
    return 12742000 * Math.asin(Math.sqrt(h));
  }

  // Gör om SkiStars format till { periods: [{ days, from, to, units }], ... }.
  function parse(data) {
    const res = data.SearchProductsResponse;
    const ref = res.ReferenceData;
    const areas = new Map();
    for (const r of data.Resorts) {
      for (const a of r.As) areas.set(a.I, { area: a.Dn, resortId: r.I, resort: r.Dn });
    }
    const subs = new Map(ref.SubAreas.map((s) => [s.i, s]));
    const places = new Map();
    for (const a of ref.Accommodations) {
      const sub = subs.get(a.SubAreaId);
      places.set(a.Id, {
        id: a.Id, name: a.n, lat: a.lat, lon: a.lon,
        // SkiStar utelämnar de vanligaste värdena. Standardvärdena är desamma som i deras egen kod.
        beds: a.tb ?? 6, size: a.sz ?? 80, bedrooms: a.br ?? 2, lift: a.l ?? 50,
        type: a.at || 2, criteria: a.c || 0,
        subArea: sub && sub.n,
        ...(sub && areas.get(sub.a)),
      });
    }
    const periods = [];
    for (const d of res.Days) {
      if (!(d.d > 0)) continue; // paket med skipass hanteras inte
      const units = new Map();
      for (const g of d.g) {
        for (const p of g.p) {
          const place = places.get(p.a);
          if (!place || !place.lat || !place.lon) continue;
          const old = units.get(p.a);
          if (!old || p.p < old.price) units.set(p.a, { ...place, price: p.p, productId: p.i });
        }
      }
      periods.push({ days: d.d, from: d.s, to: d.e, units: [...units.values()] });
    }
    periods.sort((a, b) => a.days - b.days);
    const resorts = data.Resorts.map((r) => ({ id: r.I, name: r.Dn }));
    return { periods, places, resorts, currency: data.CurrencySymbol || 'SEK' };
  }

  // Bitar i fältet c, enligt SkiStars egen kod.
  const CRITERIA = { fireplace: 2, pets: 4, sauna: 8 };

  // Ett filter som är 0, tomt eller saknas är av. types är en lista där något ska stämma.
  function matches(unit, f) {
    return (!f.bedrooms || unit.bedrooms >= f.bedrooms) &&
      (!f.beds || unit.beds >= f.beds) &&
      (!f.lift || unit.lift <= f.lift) &&
      (!f.size || unit.size >= f.size) &&
      (!f.price || unit.price <= f.price) &&
      (!f.types?.length || f.types.includes(unit.type)) &&
      Object.entries(CRITERIA).every(([k, bit]) => !f[k] || (unit.criteria & bit) !== 0);
  }

  // Boenden i samma hus delar ofta koordinat, så de samlas i en markör.
  function groupByPoint(units) {
    const points = new Map();
    for (const u of units) {
      const k = `${u.lat},${u.lon}`;
      if (!points.has(k)) points.set(k, []);
      points.get(k).push(u);
    }
    for (const list of points.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name, 'sv', { numeric: true }));
    }
    return [...points.values()];
  }

  const api = { extractJson, fromDocument, searchKey, selectedResorts, parseProductId, distance, parse, matches, groupByPoint };
  root.SkistarData = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
