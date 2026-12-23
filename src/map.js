// Kartknappen och kartpanelen.
(function () {
  'use strict';

  const D = globalThis.SkistarData;
  const loadedKey = D.searchKey(location.href);
  const cache = new Map();
  const RADII = [[250, '250 m'], [500, '500 m'], [1000, '1 km'], [0, 'Valda orter']];
  const min = (values, unit) => [[0, 'Alla'], ...values.map((v) => [v, `minst ${v}${unit}`])];
  const max = (values, text) => [[0, 'Alla'], ...values.map((v) => [v, `högst ${text(v)}`])];
  const FILTERS = [
    ['bedrooms', 'Sovrum', min([1, 2, 3, 4, 5, 6], '')],
    ['beds', 'Bäddar', min([2, 4, 5, 6, 7, 8, 10, 12, 14], '')],
    ['lift', 'Till lift', max([50, 100, 200, 300, 500, 1000], (v) => `${v} m`)],
    ['size', 'Yta', min([30, 45, 60, 75, 90, 120], ' m²')],
    ['price', 'Pris', max([3000, 5000, 7500, 10000, 15000, 20000, 30000], (v) => v.toLocaleString('sv-SE'))],
  ];
  const TYPES = [[2, 'Lägenhet'], [1, 'Stuga'], [4, 'Hotell'], [8, 'Camping']];
  const CHECKS = [['sauna', 'Bastu'], ['fireplace', 'Kamin/öppen spis'], ['pets', 'Husdjur tillåtet']];
  let filter = {}; // behålls medan sidan är öppen
  let radius = 500;
  let panel = null;

  function el(tag, props, ...children) {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...children.filter((c) => c != null));
    return e;
  }

  // Sidan byter sökning utan att laddas om. Då är den inbäddade listan
  // gammal, och samma adress som användaren har öppen hämtas en gång till.
  async function getData() {
    const key = D.searchKey(location.href);
    if (cache.has(key)) return cache.get(key);
    let raw = key === loadedKey ? D.fromDocument(document) : null;
    if (!raw) {
      const res = await fetch(location.href, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(`SkiStar svarade ${res.status}`);
      raw = D.extractJson(await res.text());
    }
    if (!raw) throw new Error('Hittade inget sökresultat på sidan');
    const data = D.parse(raw);
    cache.set(key, data);
    return data;
  }

  function unitUrl(unit, period) {
    const u = new URL(location.href);
    u.searchParams.delete('sid');
    u.searchParams.delete('pid');
    if (unit.resortId) u.searchParams.set('r', unit.resortId);
    u.searchParams.set('ln', period.days);
    u.searchParams.set('aid', unit.productId);
    return u.href;
  }

  const kr = (n, currency) => `${Math.round(n).toLocaleString('sv-SE')} ${currency === 'SEK' ? 'kr' : currency}`;

  function unitRow(unit, ctx) {
    const facts = [
      `${unit.bedrooms} sovrum`,
      `${unit.beds} bäddar`,
      unit.size && `${unit.size} m²`,
      `${unit.lift} m till lift`,
    ].filter(Boolean).join(' · ');
    const current = unit.id === ctx.currentId;
    return el('li', { className: current ? 'unit current' : 'unit' },
      el('div', { className: 'row' },
        current
          ? el('strong', { textContent: `${unit.name} (den du tittar på)` })
          : el('a', { href: unitUrl(unit, ctx.period), target: '_blank', rel: 'noopener', textContent: unit.name }),
        el('span', { className: 'price', textContent: kr(unit.price, ctx.currency) })),
      facts ? el('div', { className: 'facts', textContent: facts }) : null);
  }

  function close() {
    if (!panel) return;
    panel.map?.remove();
    panel.root.remove();
    document.removeEventListener('keydown', onKey, true);
    panel = null;
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
  }

  function loadCss(shadow, path) {
    return new Promise((resolve, reject) => {
      const link = el('link', { rel: 'stylesheet', href: chrome.runtime.getURL(path) });
      link.onload = resolve;
      link.onerror = () => reject(new Error(`Kunde inte läsa ${path}`));
      shadow.append(link);
    });
  }

  async function open() {
    if (panel) return close();
    const root = el('div', { id: 'skistar-karta-panel' });
    const shadow = root.attachShadow({ mode: 'open' });
    const status = el('p', { className: 'status', textContent: 'Läser lediga boenden …' });
    const controls = el('div', { className: 'controls' });
    const title = el('h2', { textContent: 'Lediga boenden' });
    const filters = el('div', { className: 'filters' });
    const mapEl = el('div', { className: 'map' });
    const closeBtn = el('button', { className: 'close', type: 'button', title: 'Stäng', textContent: '×' });
    closeBtn.setAttribute('aria-label', 'Stäng kartan');
    closeBtn.onclick = close;
    const dialog = el('div', { className: 'dialog' },
      el('header', {}, el('div', { className: 'heading' }, title, status), controls, closeBtn), filters, mapEl);
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-label', 'Karta med lediga boenden');
    const backdrop = el('div', { className: 'backdrop' }, dialog);
    backdrop.onclick = (e) => { if (e.target === backdrop) close(); };
    backdrop.style.visibility = 'hidden';
    shadow.append(backdrop);
    document.body.append(root);
    document.addEventListener('keydown', onKey, true);
    const mine = (panel = { root, map: null });

    try {
      await Promise.all([loadCss(shadow, 'vendor/leaflet/leaflet.css'), loadCss(shadow, 'src/map.css')]);
      backdrop.style.visibility = '';
      closeBtn.focus();
      const data = await getData();
      if (panel === mine) build(mine, data, { title, status, controls, filters, mapEl });
    } catch (err) {
      backdrop.style.visibility = '';
      status.textContent = `Det gick inte att visa kartan. ${err.message}.`;
    }
  }

  function build(p, data, ui) {
    const params = new URL(location.href).searchParams;
    const product = D.parseProductId(params.get('aid'));
    const place = product && data.places.get(product.id);
    let resorts = place ? [place.resortId] : D.selectedResorts(location.href, data.resorts);
    const inResorts = (u) => resorts.includes(u.resortId);
    const wantedDays = Number(params.get('ln'));
    const periods = data.periods.filter((x) => x.units.length);
    if (!periods.length) {
      ui.status.textContent = 'Inga lediga boenden hittades. Välj ort och ankomstdatum på sidan först.';
      return;
    }
    let period =
      (product && periods.find((x) => x.from === product.from && x.to === product.to)) ||
      periods.find((x) => x.days === wantedDays) ||
      periods.reduce((a, b) => (b.units.filter(inResorts).length > a.units.filter(inResorts).length ? b : a));

    const map = (p.map = L.map(ui.mapEl, { maxZoom: 19 }));
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      referrerPolicy: 'strict-origin-when-cross-origin',
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    }).addTo(map);
    const layer = L.layerGroup().addTo(map);

    const daySelect = el('select', {}, ...periods.map((x) =>
      el('option', { value: x.days, textContent: `${x.days} dygn`, selected: x === period })));
    daySelect.onchange = () => {
      period = periods.find((x) => x.days === Number(daySelect.value));
      draw();
    };
    ui.controls.append(el('label', {}, 'Längd', daySelect));
    let radiusSelect = null;
    if (place) {
      radiusSelect = el('select', {}, ...RADII.map(([m, text]) =>
        el('option', { value: m, textContent: text, selected: m === radius })));
      radiusSelect.onchange = () => {
        radius = Number(radiusSelect.value);
        // Ett avstånd gäller runt boendet, så då räknas bara dess egen ort.
        if (radius) { resorts = [place.resortId]; buildFilters(); }
        draw();
      };
      ui.controls.append(el('label', {}, 'Avstånd', radiusSelect));
    }

    function changeResort(id, on) {
      const next = data.resorts.map((r) => r.id).filter((r) => (r === id ? on : resorts.includes(r)));
      if (next.length) {
        resorts = next;
        // Andra orter ligger utanför alla avstånd, så visa hela de valda orterna.
        if (radiusSelect) { radius = 0; radiusSelect.value = '0'; }
      }
      buildFilters();
      draw();
    }

    function checkbox(text, checked, onchange) {
      const box = el('input', { type: 'checkbox', checked });
      box.onchange = () => onchange(box.checked);
      return el('label', {}, box, text);
    }

    function buildFilters() {
      const change = (key, value) => { filter[key] = value; draw(false); };
      const clear = el('button', { type: 'button', className: 'clear', textContent: 'Rensa filter' });
      clear.onclick = () => { filter = {}; buildFilters(); draw(false); };
      ui.filters.replaceChildren(
        el('fieldset', {}, el('legend', { textContent: 'Ort' }), ...data.resorts.map((r) =>
          checkbox(r.name, resorts.includes(r.id), (on) => changeResort(r.id, on)))),
        ...FILTERS.map(([key, text, options]) => {
          const select = el('select', {}, ...options.map(([v, t]) =>
            el('option', { value: v, textContent: t, selected: v === (filter[key] || 0) })));
          select.onchange = () => change(key, Number(select.value));
          return el('label', {}, text, select);
        }),
        el('fieldset', {}, el('legend', { textContent: 'Typ' }), ...TYPES.map(([type, text]) =>
          checkbox(text, !!filter.types?.includes(type), (on) => {
            const others = (filter.types || []).filter((t) => t !== type);
            change('types', on ? [...others, type] : others);
          }))),
        ...CHECKS.map(([key, text]) => checkbox(text, !!filter[key], (on) => change(key, on))),
        clear);
    }

    // Boendet användaren tittar på visas alltid, även om det inte matchar filtren.
    function draw(fit = true) {
      layer.clearLayers();
      const all = period.units.filter((u) => inResorts(u) &&
        (!place || !radius || u.id === place.id || D.distance(place, u) <= radius));
      const units = all.filter((u) => u.id === place?.id || D.matches(u, filter));
      const filtered = Object.values(filter).some((v) => (Array.isArray(v) ? v.length : v));
      // Boendet kan vara ledigt även när dess ort är avmarkerad.
      const available = place && period.units.some((u) => u.id === place.id);
      const listed = place && all.some((u) => u.id === place.id);
      const self = listed ? 1 : 0;
      const where = data.resorts.filter((r) => resorts.includes(r.id)).map((r) => r.name).join(', ');
      const count = filtered ? `${units.length - self} av ${all.length - self}` : `${all.length - self}`;
      const ctx = { period, currency: data.currency, currentId: place?.id };

      ui.title.textContent = place ? place.name : `Lediga boenden i ${where}`;
      let text = place
        ? `${count} andra lediga ${radius ? `inom ${RADII.find((r) => r[0] === radius)[1]}` : `i ${where}`}`
        : `${count} lediga`;
      if (filtered) text += ' matchar filtren';
      text += `, ${period.from} till ${period.to}.`;
      if (place && !available) text += ` ${place.name} är inte ledigt för ${period.days} dygn.`;
      if (product && !place) text += ' Boendet du tittar på finns inte i sökresultatet.';
      ui.status.textContent = text;

      const bounds = L.latLngBounds([]);
      for (const list of D.groupByPoint(units)) {
        const current = list.some((u) => u.id === place?.id);
        const lowest = Math.min(...list.map((u) => u.price));
        const label = list.length > 1 ? `${list.length} st fr. ${kr(lowest, data.currency)}` : kr(lowest, data.currency);
        addMarker(list[0], label, current, () =>
          el('ul', { className: 'units' }, ...list.map((u) => unitRow(u, ctx))));
        bounds.extend([list[0].lat, list[0].lon]);
      }
      if (place && inResorts(place)) {
        bounds.extend([place.lat, place.lon]);
        const shown = units.some((u) => u.lat === place.lat && u.lon === place.lon);
        if (!shown) addMarker(place, 'Ej ledigt', true, () => el('p', { textContent: `${place.name} är inte ledigt för ${period.days} dygn.` }));
      }
      if (fit && bounds.isValid()) map.fitBounds(bounds, { padding: [50, 50], maxZoom: 17, animate: false });
    }

    function addMarker(point, label, current, content) {
      const icon = L.divIcon({
        className: 'pin-wrap', iconSize: [0, 0],
        html: el('span', { className: current ? 'pin current' : 'pin', textContent: label }),
      });
      L.marker([point.lat, point.lon], {
        icon, title: point.name, alt: point.name, riseOnHover: true, zIndexOffset: current ? 1000 : 0,
      }).bindPopup(content, { maxWidth: 320, minWidth: 240, maxHeight: 280 }).addTo(layer);
    }

    buildFilters();
    draw();
  }

  // Knappen läggs efter Meny och Destinationer i SkiStars sidhuvud. Hittas
  // inte raden visas den nere till vänster i stället.
  function addButton() {
    if (document.getElementById('skistar-karta-knapp')) return;
    const host = el('div', { id: 'skistar-karta-knapp' });
    const shadow = host.attachShadow({ mode: 'open' });
    const style = el('style', { textContent: `
      button { box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
        height: 36px; margin-left: 8px; padding: 0 16px; border: 0; border-radius: 18px; background: #ba0c2f;
        color: #fff; cursor: pointer; white-space: nowrap; font: 500 14px/16px Nohemi, Arial, sans-serif; letter-spacing: .28px; }
      button:hover { background: #930d31; }
      button:focus-visible { outline: 3px solid #1a5fb4; outline-offset: 2px; }
      svg { width: 14px; height: 14px; }
      .floating { position: fixed; left: 12px; bottom: 20px; z-index: 2147482000; box-shadow: 0 2px 10px rgba(0,0,0,.35); }
      @media (max-width: 1023px) {
        button:not(.floating) { width: 36px; padding: 0; }
        button:not(.floating) span { display: none; }
      }
      @media print { button { display: none; } }` });
    const button = el('button', { type: 'button', title: 'Visa på karta' });
    button.setAttribute('aria-label', 'Visa på karta');
    button.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" ' +
      'd="M12 1a8 8 0 0 0-8 8c0 6 8 14 8 14s8-8 8-14a8 8 0 0 0-8-8zm0 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6z"/></svg><span>Visa på karta</span>';
    button.onclick = open;
    shadow.append(style, button);

    const left = document.querySelectorAll('.c-site-header__nav-list > .c-site-header__nav-list-item--left');
    if (left.length) {
      left[left.length - 1].after(el('li', {
        className: 'c-site-header__nav-list-item c-site-header__nav-list-item--left',
      }, host));
    } else {
      button.className = 'floating';
      document.body.append(host);
    }
  }

  addButton();
})();
