/* Read locally supplied text, Search Console CSV archives and XML workbooks. */
const ReportReader = (() => {
  'use strict';
  const MAX_FILE = 16 * 1024 * 1024;
  const MAX_UNPACKED = 48 * 1024 * 1024;

  function decode(bytes) {
    if (bytes[0] === 255 && bytes[1] === 254) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 254 && bytes[1] === 255) return new TextDecoder('utf-16be').decode(bytes);
    try { return new TextDecoder('utf-8', { fatal:true }).decode(bytes); }
    catch { return new TextDecoder('windows-1251').decode(bytes); }
  }

  // Read central directory metadata only. Files are never written to disk.
  function directory(bytes) {
    const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const u32 = n => view.getUint32(n,true);
    const u16 = n => view.getUint16(n,true);
    let footer = bytes.length - 22;
    while (footer >= 0 && footer >= bytes.length - 65557 && u32(footer) !== 0x06054b50) footer--;
    if (footer < 0 || u32(footer) !== 0x06054b50) throw Error('archive');
    const count = u16(footer+10);
    if (count > 300) throw Error('large');
    let cursor = u32(footer+16);
    const files = new Map();
    let remaining = MAX_UNPACKED;
    for (let i=0; i<count; i++) {
      if (u32(cursor) !== 0x02014b50) throw Error('archive');
      const length = u16(cursor+28);
      const name = decode(bytes.subarray(cursor+46,cursor+46+length));
      const size = u32(cursor+24);
      const packed = u32(cursor+20);
      const offset = u32(cursor+42);
      const method = u16(cursor+10);
      if (u16(cursor+8) & 1) throw Error('archive');
      cursor += 46 + length + u16(cursor+30) + u16(cursor+32);
      if (!name || name.includes('..') || name.startsWith('/') || name.startsWith('__MACOSX/')) continue;
      if (files.has(name)) throw Error('archive');
      files.set(name,async () => {
        if (size > remaining) throw Error('large');
        remaining -= size;
        if (u32(offset) !== 0x04034b50) throw Error('archive');
        const start = offset + 30 + u16(offset+26) + u16(offset+28);
        if (start+packed > bytes.length) throw Error('archive');
        const source = bytes.subarray(start,start+packed);
        if (method === 0 && size === packed) return decode(source);
        if (method !== 8 || typeof DecompressionStream === 'undefined') throw Error('archive');
        const stream = new Blob([source]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
        const result = new Uint8Array(size);
        let at = 0;
        for (;;) {
          const { value, done } = await stream.read();
          if (done) break;
          if (at + value.length > size) {
            await stream.cancel();
            throw Error('large');
          }
          result.set(value,at);
          at += value.length;
        }
        if (at !== size) throw Error('archive');
        return decode(result);
      });
    }
    return files;
  }
  function xml(source) {
    if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw Error('archive');
    const doc = new DOMParser().parseFromString(source,'application/xml');
    if (doc.querySelector('parsererror')) throw Error('archive');
    return doc;
  }
  function columnIndex(address) {
    const match = address?.match(/^[A-Z]+/);
    if (!match) return null;
    let col = 0;
    for (const letter of match[0]) col = col*26 + letter.charCodeAt(0)-64;
    return col-1;
  }
  function sheetRows(doc, strings) {
    const result = [];
    for (const row of doc.getElementsByTagNameNS('*','row')) {
      const fields = [];
      for (const c of row.getElementsByTagNameNS('*','c')) {
        const col = columnIndex(c.getAttribute('r')) ?? fields.length;
        if (col >= 200) throw Error('columns');
        const v = c.getElementsByTagNameNS('*','v')[0]?.textContent ?? '';
        const type = c.getAttribute('t');
        if (type === 's') fields[col] = strings[Number(v)] ?? '';
        else if (type === 'inlineStr') fields[col] = c.getElementsByTagNameNS('*','is')[0]?.textContent ?? '';
        else fields[col] = v;
      }
      if (fields.some(Boolean)) result.push(fields);
      if (result.length > SearchData.MAX_ROWS + 30) throw Error('rows');
    }
    return result;
  }

  async function workbook(files, add) {
    const book = xml(await files.get('xl/workbook.xml')());
    const rels = xml(await files.get('xl/_rels/workbook.xml.rels')());
    const targets = new Map([...rels.getElementsByTagNameNS('*','Relationship')].map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));
    const shared = files.get('xl/sharedStrings.xml');
    const strings = shared ? [...xml(await shared()).getElementsByTagNameNS('*','si')].map(n=>n.textContent) : [];
    for (const sheet of book.getElementsByTagNameNS('*','sheet')) {
      if (sheet.getAttribute('state') && sheet.getAttribute('state') !== 'visible') continue;
      const id = sheet.getAttribute('r:id') || [...sheet.attributes].find(a=>a.localName==='id')?.value;
      const target = targets.get(id);
      if (!target) continue;
      const path = target.startsWith('/') ? target.slice(1) : 'xl/'+target.replace(/^\.\//,'');
      if (!files.has(path)) continue;
      add(sheetRows(xml(await files.get(path)()), strings),sheet.getAttribute('name'));
    }
  }

  async function read(file) {
    if (!file || !file.size) throw Error('empty');
    if (file.size > MAX_FILE) throw Error('large');
    const data = new Uint8Array(await file.arrayBuffer());
    const tables = [];
    let trend = null, seen = 0;
    function add(rows,name) {
      seen += rows.length;
      if (seen > SearchData.MAX_ROWS + 300) throw Error('rows');
      const table = SearchData.readTable(rows,name);
      if (!table || !table.rows.length) return;
      if (table.kind === 'date') trend ??= table.rows;
      else tables.push(table);
    }
    if (data[0]===80 && data[1]===75) {
      try {
        const files = directory(data);
        if (files.has('xl/workbook.xml')) await workbook(files,add);
        else {
          for (const [name,readText] of files) {
            if (/\.(csv|tsv|txt)$/i.test(name)) add(SearchData.csvRows(await readText()), name.split('/').pop());
          }
        }
      } catch (e) {
        if (['rows','columns','quotes','large'].includes(e.message)) throw e;
        throw Error('archive');
      }
    } else {
      if (data[0] === 0xd0 && data[1] === 0xcf || /\.xls$/i.test(file.name)) throw Error('xls');
      add(SearchData.csvRows(decode(data)),file.name);
    }
    if (!tables.length) throw Error('format');
    const order = {pair:0,page:1,query:2};
    tables.sort((a,b)=>order[a.kind]-order[b.kind]);
    return { name:file.name, tables, trend };
  }
  return { read };
})();
