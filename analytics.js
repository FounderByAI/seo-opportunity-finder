/* Data model and calculations. CTR is a fraction everywhere except in the UI. */
const SearchData = (() => {
  'use strict';
  const defaults = { target: 4, minimum: 100, drop: 20, rankDrop: 2, share: 10 };
  const clean = value => String(value ?? '').replace(/^\uFEFF/, '').trim();
  const normalized = value => clean(value).toLowerCase().replace(/ё/g, 'е').replace(/[_\s.-]+/g, ' ');
  const MAX_ROWS = 100000;

  function csvRows(source) {
    const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const header = text.match(/^sep=([,;\t|])\s*\n/i);
    const start = header ? header[0].length : 0;
    const sample = text.slice(start, start + 4096).split('\n').filter(Boolean).slice(0, 5);
    function delimiterScore(sep) {
      return Math.max(0, ...sample.map(line => line.replace(/"(?:[^"]|"")*"/g, '').split(sep).length));
    }
    const sep = header?.[1] || [',', ';', '\t', '|'].sort((a,b) => delimiterScore(b) - delimiterScore(a))[0];
    const rows = [];
    let row = [], value = '', quoted = false;
    for (let i = start; i <= text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i+1] === '"') { value += '"'; i++; }
        else if (c === '"') quoted = false;
        else if (c === undefined) throw Error('quotes');
        else value += c;
      } else if (c === '"' && !value.trim()) {
        value = '';
        quoted = true;
      } else if (c === sep || c === '\n' || c === undefined) {
        row.push(value.trim());
        value = '';
        if (row.length > 200) throw Error('columns');
        if (c !== sep) {
          if (row.some(Boolean)) rows.push(row);
          row = [];
          if (rows.length > MAX_ROWS + 30) throw Error('rows');
        }
      } else {
        value += c;
      }
    }
    return rows;
  }

  function number(value, integer = false) {
    let v = clean(value).replace(/[\s\u00a0\u202f']/g, '');
    if (!v) return null;
    if (integer && /^\d{1,3}(,\d{3})+$/.test(v)) v = v.replaceAll(',','');
    else v = v.replace(',', '.');
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(v)) return null;
    const n = Number(v);
    if (!Number.isFinite(n) || n > Number.MAX_SAFE_INTEGER || (integer && !Number.isInteger(n))) return null;
    return n;
  }

  function dateKey(input) {
    const s = clean(input);
    if (!s) return '';
    if (/^\d{5}(?:\.0+)?$/.test(s)) return new Date((Number(s)-25569)*86400000).toISOString().slice(0,10);
    const iso = s.match(/^(\d{4})[-/.]?(\d{2})[-/.]?(\d{2})(?:T.*)?$/);
    const local = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
    if (!iso && !local) return '';
    const parts = iso ? iso.slice(1) : [local[3], local[2], local[1]];
    const key = parts.map(v => v.padStart(2,'0')).join('-');
    const parsed = Date.parse(key + 'T00:00:00Z');
    return Number.isFinite(parsed) && new Date(parsed).toISOString().startsWith(key) ? key : '';
  }

  function dimension(label) {
    if (/^(date|day|дата|день|stat date)$/.test(label)) return 'date';
    if (/^(хост|host|домен|domain)$/.test(label)) return 'host';
    if (/^(top |search |popular |most popular |популярные |самые популярные |поисковые |поисковый |ключевые |топ )?(queries|query|query text|search term|keyword|keywords|фраза|фразы|слова|запросы?|текст запроса)$/.test(label)) return 'query';
    if (/^(top |landing |most popular |популярные |самые популярные |целевые |целевая |адрес |топ )?(page|pages|page url|url|url страницы|url адрес|url адрес страницы|страниц[аы]|страница входа|landing page url|url path|path|адрес страницы|ссылка)$/.test(label)) return 'page';
    return '';
  }

  function metric(label) {
    if (/(?:clicks?|клик[иа]?|переходы|переходов)/.test(label) && !/position|позици|ctr|rate/.test(label)) return 'clicks';
    if (/impressions?|shows?|показы|показов|показ$/.test(label) && !/position|позици|ctr|rate/.test(label)) return 'impressions';
    if (/position|позици[яи]|avg rank|средняя поз/.test(label) && !/click|клика|клику/.test(label)) return 'position';
    return '';
  }

  function columns(row) {
    const dims = {}, current = {}, previous = {};
    for (let i = 0; i < row.length; i++) {
      const label = normalized(row[i]);
      const name = dimension(label);
      if (name) { dims[name] ??= i; continue; }
      if (/change|diff|изменени|разниц|дельта|разность/.test(label)) continue;
      const key = metric(label);
      if (!key) continue;
      const old = /previous|prior|last year|предыдущ|прошл|прошедш|ранее/.test(label);
      if (old || key in current) previous[key] ??= i;
      else current[key] = i;
    }
    if (!('clicks' in current && 'impressions' in current)) return null;
    const kind = 'page' in dims ? ('query' in dims ? 'pair' : 'page') :
      'query' in dims ? 'query' : 'date' in dims ? 'date' : '';
    if (!kind) return null;
    return { dims, kind, current, previous: 'clicks' in previous && 'impressions' in previous ? previous : null };
  }

  function readTable(rows, name = '') {
    const header = rows.slice(0,20).findIndex(row => columns(row));
    if (header < 0) return null;
    const { dims, kind, current, previous } = columns(rows[header]);
    if (rows.length - header - 1 > MAX_ROWS) throw Error('rows');
    const table = { name, kind, rows: [], previous: [], skipped: 0 };
    function metrics(row, map) {
      const clicks = number(row[map.clicks],true);
      const impressions = number(row[map.impressions],true);
      if (clicks === null || impressions === null || (impressions === 0 && clicks > 0)) return null;
      const position = number(row[map.position]);
      return { clicks, impressions, position: position && position > 0 ? position : null };
    }
    for (let i = header + 1; i < rows.length; i++) {
      const raw = rows[i];
      const query = clean(raw[dims.query]);
      const host = clean(raw[dims.host]);
      let page = clean(raw[dims.page]);
      if (host && page.startsWith('/')) page = host.replace(/\/$/,'') + page;
      const date = dateKey(raw[dims.date]);
      const keys = { page, query, date };
      const now = metrics(raw,current);
      const before = previous && metrics(raw,previous);
      if ((kind === 'date' && !date) || ('page' in dims && !page) || ('query' in dims && !query) ||
          /^(итого|всего|total|grand total)$/i.test(query || page) || (page.length + query.length > 8192)) {
        table.skipped++;
        continue;
      }
      if (now) table.rows.push({...keys,...now});
      else table.skipped++;
      if (before) table.previous.push({...keys,...before,date:''});
    }
    return table;
  }

  function total() {
    return {clicks:0, impressions:0, weighted:0, ranked:0};
  }
  function add(target, row) {
    target.clicks += row.clicks;
    target.impressions += row.impressions;
    if (row.position !== null) {
      target.weighted += row.impressions * row.position;
      target.ranked += row.impressions;
    }
  }
  function finish(bucket) {
    bucket.ctr = bucket.impressions ? bucket.clicks / bucket.impressions : null;
    bucket.position = bucket.ranked ? bucket.weighted / bucket.ranked : null;
    return bucket;
  }
  function summarize(rows) {
    const totals = total();
    for (const row of rows) add(totals,row);
    return finish(totals);
  }
  function aggregate(rows, mode) {
    const map = new Map();
    for (const item of rows) {
      const page = mode === 'page' || mode === 'pair' ? item.page : '';
      const query = mode === 'query' || mode === 'pair' ? item.query : '';
      const date = mode === 'date' ? item.date : '';
      if (mode === 'date' && !date) continue;
      const id = JSON.stringify([page,query.toLowerCase(),date]);
      if (!map.has(id)) map.set(id, {id,page,query,date,...total()});
      add(map.get(id),item);
    }
    for (const row of map.values()) finish(row);
    return map;
  }
  const byVolume = (a,b) => b.impressions-a.impressions;
  function analyze(table, previous, mode, options) {
    const grouped = aggregate(table.rows,mode);
    const prior = aggregate(previous,mode);
    const collisions = new Map();
    const pairs = table.kind === 'pair' ? (mode === 'pair' ? grouped : aggregate(table.rows,'pair')) : null;
    if (pairs) {
      const byQuery = new Map();
      for (const item of pairs.values()) {
        const word = item.query.toLowerCase();
        if (!byQuery.has(word)) byQuery.set(word, []);
        byQuery.get(word).push(item);
      }
      for (const [word, items] of byQuery) {
        if (items.length < 2) continue;
        const volume = items.reduce((sum,r)=>sum+r.impressions,0);
        const significant = items.filter(r => r.impressions > 0 && r.impressions*100 >= volume*options.share);
        if (significant.length < 2 || volume < options.minimum) continue;
        const group = {query:items[0].query, pages:significant.sort(byVolume)};
        const keys = mode === 'query' ? [JSON.stringify(['',word,''])] :
          significant.map(r=> mode === 'page' ? JSON.stringify([r.page,'','']) : r.id);
        for (const key of keys) {
          if (!collisions.has(key)) collisions.set(key,[]);
          collisions.get(key).push(group);
        }
      }
    }
    const rows = [...grouped.values()];
    let potential = 0;
    for (const row of rows) {
      row.before = prior.get(row.id);
      row.conflicts = collisions.get(row.id) || [];
      row.signals = [];
      const substantial = row.impressions >= options.minimum && row.impressions > 0;
      row.gain = substantial ? Math.max(0,Math.round(row.impressions * options.target / 100 - row.clicks)) : 0;
      potential += row.gain;
      const old = row.before;
      row.lost = old ? Math.max(0,old.clicks-row.clicks) : null;
      const falling = old && Math.max(old.impressions,row.impressions) >= options.minimum && (
        (old.clicks > 0 && row.lost > 0 && row.lost*100 >= options.drop*old.clicks) ||
        (old.position !== null && row.position !== null && row.position-old.position >= options.rankDrop-1e-9)
      );
      if (row.conflicts.length) row.signals.push('overlap');
      if (falling) row.signals.push('decline');
      if (substantial && row.position > 3 && row.position <= 10) row.signals.push('near');
      if (substantial && row.ctr < options.target / 100) row.signals.push('low');
      if (!row.signals.length) row.signals.push('neutral');
    }
    const absent = [...prior.values()].filter(r => !grouped.has(r.id));
    return {
      rows, absent, potential, totals: summarize(table.rows),
      prior: previous.length ? summarize(previous) : null,
      hasPosition: rows.some(r=>r.position !== null)
    };
  }
  function trend(rows) {
    return [...aggregate(rows,'date').values()].sort((a,b) => a.date.localeCompare(b.date));
  }
  function csvCell(value) {
    if (value == null) return '';
    let str = String(value);
    if (typeof value === 'string' && /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/.test(str)) str = "'" + str;
    return '"' + str.replaceAll('"','""') + '"';
  }
  function exportRows(headers, data) {
    return '\uFEFF' + [headers,...data].map(line => line.map(csvCell).join(',')).join('\r\n');
  }
  return { defaults, readTable, csvRows, analyze, summarize, trend, exportRows, MAX_ROWS };
})();
if (typeof module !== 'undefined') module.exports = SearchData;
