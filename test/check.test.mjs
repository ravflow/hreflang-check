import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { DOMParser } from '@xmldom/xmldom';
import { check, limits } from '../check.mjs';

const parse = source => new DOMParser({ onError() { throw Error('xml'); } }).parseFromString(source, 'application/xml');
const run = (...files) => check(files, parse);
const codes = (...files) => run(...files).issues.map(x => x.code);
const example = file => readFileSync(new URL('../examples/' + file + '.xml', import.meta.url), 'utf8');
const valid = example('valid');
const en = 'https://example.org/en/';
const fr = 'https://example.org/fr/';
const start = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:x="http://www.w3.org/1999/xhtml">';
const map = (...rows) => start + rows.join('') + '</urlset>';
const link = (lang, href) => '<x:link rel="alternate" hreflang="' + lang + '" href="' + href + '"/>';
const row = (url, ...links) => '<url><loc>' + url + '</loc>' + links.join('') + '</url>';
const pair = link('en', en) + link('fr', fr);

test('a complete pair needs no x-default', () => {
  assert.deepEqual(codes(valid), []);
  assert.equal(run(valid).fallback, 0);
});
test('the example identifies the exact missing return link', () => {
  const report = run(example('missing-return'));
  assert.deepEqual(report.issues, [{severity:'error',code:'return',url:'https://example.com/guide/',lang:'zh-hans',target:'https://example.com/zh/guide/'}]);
});
test('matches across multiple files, not just adjacent rows', () => {
  const a = map(row(en, pair)), b = map(row(fr, pair));
  assert.deepEqual(codes(a), ['outside']);
  assert.equal(run(a).errors, 0);
  assert.deepEqual(codes(b, a), []);
});
test('x-default and a locale may share one URL', () => {
  const links = pair + link('x-default', en);
  const r = run(map(row(en, links), row(fr, links)));
  assert.equal(r.fallback, 2);
  assert.equal(r.languages.length, 2);
  assert.equal(r.issues.length, 0);
});
test('case-normalized language duplicates and conflicts are distinct', () => {
  assert.deepEqual(codes(map(row(en, pair, link('EN', en), link('fr', en)), row(fr, pair))), ['duplicate','conflict']);
});
test('disagreeing labels produce a distinct finding', () => {
  assert(codes(map(row(en, pair), row(fr, link('fr', en),link('en', fr)))).includes('inconsistent'));
});
test('annotated pages must link to themselves', () => {
  assert.deepEqual(codes(map(row(en, link('fr',fr)),row(fr, pair))), ['self']);
});
test('keeps trailing slash and case significant', () => {
  assert(codes(map(row(en, link('en', en.slice(0,-1))))).includes('outside'));
  assert(codes(map(row(en, link('en', en.toUpperCase())))).includes('outside'));
});
test('unescapes XML entities in query strings', () => {
  const u = en + '?a=1&amp;b=2';
  assert.deepEqual(codes(map(row(u, link('EN-us',u)))), []);
});
test('duplicate rows and incomplete locations', () => {
  assert.deepEqual(codes(map(row(en,link('en',en)),row(en),row('/fr/'),'<url/>')), ['duplicateUrl','location','location']);
});
test('reports invalid language formats and relative targets', () => {
  assert.deepEqual(codes(map(row(en, link('en',en),link('en_US',fr),link('fr','/fr')))), ['language','target']);
});
test('identifies incorrect namespaces', () => {
  assert(codes(map(row(en, pair)).replace('http://www.w3.org/1999/xhtml','urn:example')).includes('annotation'));
  assert(codes('<urlset>'+row(en)+'</urlset>').includes('sitemapNamespace'));
});
test('counts only sitemap rows, not image locations or unrelated links', () => {
  const url = row(en, '<img:loc xmlns:img="urn:image">logo.png</img:loc>', '<x:link rel="stylesheet"/>');
  assert.deepEqual(codes(map(url)), ['none']);
});
test('rejects invalid, oversized or unsupported input', () => {
  for (const [source, code] of [['', 'empty'],['<urlset>', 'xml'],['<sitemapindex/>','index'],[map(),'emptySet'],['<html/>','root'],['<!DOCTYPE urlset>'+valid,'doctype'],['x'.repeat(limits.bytes+1),'size']]) {
    assert.throws(()=>run(source),{code});
  }
  assert.throws(()=>run(),{code:'files'});
  assert.throws(()=>run(...Array(limits.files+1).fill(valid)),{code:'files'});
});
test('CLI returns meaningful exit codes and machine-readable reports', () => {
  const cli = (...args) => spawnSync(process.execPath, ['cli.mjs','--json',...args], {encoding:'utf8',cwd:new URL('../', import.meta.url)});
  assert.equal(cli('examples/valid.xml').status,0);
  const bad = cli('examples/missing-return.xml');
  assert.equal(bad.status,1);
  assert.equal(JSON.parse(bad.stdout).errors,1);
  assert.equal(cli('missing-file.xml').status,2);
});

test('a fallback pointing to the same URL can hide a missing language return', () => {
  const complete = pair + link('x-default', en);
  const incomplete = link('fr', fr) + link('x-default', en);
  const r = run(map(row(en, complete)), map(row(fr, incomplete)));
  assert.deepEqual(r.issues, [
    {severity:'warning', code:'fallbackOnly', url:fr, lang:'x-default', target:en},
  ]);
  assert.equal(r.errors, 0);
  assert.deepEqual(codes(map(row(fr, complete), row(en, complete))), []);
});
test('a genuine x-default language selector needs no explicit language', () => {
  const selector = 'https://example.org/choose/';
  const tags = link('x-default', selector) + pair;
  assert.deepEqual(codes(map(row(selector, tags), row(en, tags), row(fr, tags))), []);
});
test('an out-of-file fallback is not also a fallback-only return', () => {
  const tags = link('fr', fr) + link('x-default', en);
  assert.deepEqual(codes(map(row(fr, tags))), ['outside']);
});
test('a fallback target without a link to this page only gets the ordinary return error', () => {
  const tags = link('fr', fr) + link('x-default', en);
  assert.deepEqual(codes(map(row(en, link('en', en)), row(fr, tags))), ['return']);
});
test('a fallback and explicit locale in reverse XML order are accepted', () => {
  const tags = link('x-default', en) + pair;
  assert.deepEqual(codes(map(row(fr, tags), row(en, tags))), []);
});

test('documented fallback example is actionable and strict mode surfaces it in CI', () => {
  const sample = example('fallback-only');
  assert.deepEqual(codes(sample), ['fallbackOnly']);
  const mark = '    <loc>https://example.com/zh/guide/</loc>';
  const corrected = sample.replace(mark, mark + '\n    <xhtml:link rel="alternate" hreflang="en" href="https://example.com/guide/"/>');
  assert.deepEqual(codes(corrected), []);
  for (const strict of [false, true]) {
    const r = spawnSync(process.execPath,
      ['cli.mjs', '--json', ...(strict ? ['--strict'] : []), 'examples/fallback-only.xml'],
      {encoding: 'utf8', cwd: new URL('../', import.meta.url)});
    assert.equal(r.status, strict ? 1 : 0);
    assert.equal(JSON.parse(r.stdout).warnings, 1);
  }
});

test('the walkthrough uses real files and changes one link', () => {
  const english = example('split/en');
  const incomplete = example('split/zh-missing');
  const repaired = example('split/zh-fixed');
  const added = '    <xhtml:link rel="alternate" hreflang="en" href="https://example.com/guide/"/>\n';
  assert.equal(repaired.replaceAll('\r\n', '\n').replace(added, ''), incomplete.replaceAll('\r\n', '\n'));
  for (const [files, code, errors, warnings] of [
    [[english], 'outside', 0, 1],
    [[english, incomplete], 'return', 1, 0],
    [[english, repaired], undefined, 0, 0],
  ]) {
    const r = run(...files);
    assert.equal(r.issues[0]?.code, code);
    assert.deepEqual([r.errors, r.warnings], [errors, warnings]);
    assert.deepEqual(codes(...files), codes(...files.slice().reverse()));
  }
});

test('Google reserved region examples are review items, even with a script', () => {
  for (const label of ['en-UK', 'es-EU', 'en-un', 'zh-Hant-UK']) {
    const r = run(map(row(en, link(label, en))));
    assert.deepEqual([r.self, r.errors, r.warnings], [1, 0, 1]);
    assert.equal(r.issues[0].code, 'regionIgnored');
    assert.equal(r.issues[0].lang, label.toLowerCase());
  }
});

test('do not confuse language codes or fallback with region codes', () => {
  for (const label of ['uk', 'eu', 'uk-UA', 'en-GB', 'zh-Hant-TW', 'x-default']) {
    assert.deepEqual(codes(map(row(en, link(label, en)))), []);
  }
});

test('a region warning does not erase a separate missing return', () => {
  const r = run(map(row(en, link('en', en), link('fr-EU', fr)), row(fr, link('fr', fr))));
  assert.deepEqual([r.errors, r.warnings], [1, 1]);
  assert.deepEqual(r.issues.map(i => i.code), ['regionIgnored', 'return']);
});

test('bidirectional pairs do not require a complete three-language matrix', () => {
  const es = 'https://example.org/es/';
  const spanish = link('es', es);
  assert.deepEqual(codes(
    map(row(en, pair + spanish)),
    map(row(fr, pair)),
    map(row(es, link('en', en) + spanish)),
  ), []);
});
