const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../analytics.js');
const Sample = require('../sample.js');
const table = text => S.readTable(S.csvRows(text));
const analyze = (data, old=data.previous, mode=data.kind, options={}) =>
  S.analyze(data,old,mode,{...S.defaults,...options});

test('Yandex query + URL report, host, Russian decimal and semicolon CSV',()=>{
  const data = table('Дата;Хост;URL;Запрос;Регион;Клики;Показы;Позиция\n2026-03-01;shop.example;/a;кофе;Город;70;1000;3,5\n2026-03-02;shop.example;/a;кофе;Город;15;500;6,5');
  const r=analyze(data);
  assert.equal(data.kind,'pair');
  assert.equal(r.rows[0].page,'shop.example/a');
  assert.equal(r.rows[0].position,4.5);
  assert.equal(r.totals.ctr,85/1500);
  assert.equal(S.trend(data.rows).length,2);
});
test('CSV quoting, leading BOM, tabs and embedded newlines',()=>{
  const data=table('\uFEFFTop queries,Clicks,Impressions,CTR,Position\r\n"coffee, ""tea""\nmore",5,"1,250",0.4%,7.8');
  assert.equal(data.rows[0].query,'coffee, "tea"\nmore');
  assert.equal(data.rows[0].impressions,1250);
  assert.equal(table('Top pages\tClicks\tImpressions\n/a\t3\t7').kind,'page');
  assert.throws(()=>S.csvRows('a,"broken'),/quotes/);
});
test('page and query exports stay separate and do not imply cannibalization',()=>{
  const q=table('Популярные запросы,Клики,Показы,Позиция\ntea,4,300,4\nTEA,8,300,9');
  assert.equal(analyze(q).rows.length,1);
  assert.equal(analyze(q).rows[0].conflicts.length,0);
  assert.equal(table('Самые популярные страницы;Клики;Показы\n/one;9;123').kind,'page');
  assert.equal(table('Country,Clicks,Impressions\nUK,5,50'),null);
});
test('CTR gap uses the selected threshold and counts each row once',()=>{
  const data=table('Query,Clicks,Impressions,Position\ntea,10,1000,7\ncoffee,50,1000,5\nmilk,0,20,7');
  const r=analyze(data);
  assert.equal(r.potential,30);
  assert.deepEqual(r.rows[0].signals,['near','low']);
  assert.deepEqual(r.rows[2].signals,['neutral']);
  assert.equal(analyze(data,[],'query',{target:6}).potential,60);
});
test('a second URL must qualify by its share after grouping all dates',()=>{
  const d=table('Query,Page,Clicks,Impressions\ntea,/a,1,400\nTea,/a,2,500\ntea,/b,1,100\ntea,/c,0,1');
  assert.equal(analyze(d).rows[0].conflicts.length,0);
  const a=analyze(d,[],'page',{share:9});
  assert.equal(a.rows[0].conflicts[0].pages.length,2);
  assert.equal(a.rows[2].conflicts.length,0);
  assert.equal(analyze(d,[],'query',{share:9}).rows.length,1);
});
test('two-period export and click loss, absence and new pages',()=>{
  const d=table('Page,Last 28 days Clicks,Previous 28 days Clicks,Last 28 days Impressions,Previous 28 days Impressions,Last 28 days Position,Previous 28 days Position\n/a,4,14,1000,700,7,3');
  const r=analyze(d);
  assert.equal(r.rows[0].lost,10);
  assert.ok(r.rows[0].signals.includes('decline'));
  const other=table('Page,Clicks,Impressions\n/b,30,500');
  const report=analyze(d,other.rows);
  assert.equal(report.absent.length,1);
  assert.equal(report.rows[0].lost,null);
  assert.ok(!report.rows[0].signals.includes('decline'));
});
test('rank decline, no position, top-3 boundary, zero impressions',()=>{
  const d=table('Query,Clicks,Impressions,Position\nfoo,18,200,3\nbar,0,0,\nbaz,1,300,');
  const old=table('Query,Clicks,Impressions,Position\nfoo,17,200,1');
  const r=analyze(d,old.rows);
  assert.deepEqual(r.rows[0].signals,['decline']);
  assert.equal(r.rows[1].ctr,null);
  assert.equal(r.rows[2].position,null);
  assert.equal(r.rows[2].gain,11);
});
test('incorrect metrics and total footers never enter the sums',()=>{
  const d=table('Query,Clicks,Impressions\ntea,10,1500\nfee,NA,27\nx,-1,30\nTotal,10,1500');
  assert.equal(d.skipped,3);
  assert.equal(analyze(d).totals.impressions,1500);
});
test('CSV guards spreadsheets against formulas and escapes quotes',()=>{
  const csv=S.exportRows(['Query','Clicks'],[['=1+2',0],[' @f',2],['a"b',3]]);
  assert.ok(csv.includes("\"'=1+2\""));
  assert.ok(csv.includes("\"' @f\""));
  assert.ok(csv.includes('"a""b"'));
});
test('sample chart, row-level totals and comparison period agree',()=>{
  const sample=Sample();
  const r=analyze(sample);
  assert.equal(r.rows.length,24);
  assert.equal(r.totals.clicks,12359);
  assert.equal(r.rows.filter(row=>row.conflicts.length).length,4);
  assert.equal(S.trend(sample.rows).reduce((sum,r)=>sum+r.clicks,0),r.totals.clicks);
  assert.equal(r.prior.clicks,10905);
});
