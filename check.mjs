// SPDX-License-Identifier: MIT
// Copyright (c) 2026 RavFlow
// One engine for native browser XML documents and Node's @xmldom/xmldom.
const SITEMAP = 'http://www.sitemaps.org/schemas/sitemap/0.9';
const XHTML = 'http://www.w3.org/1999/xhtml';
export const limits = { files: 32, bytes: 4194304, pages: 10000, links: 40000 };

export class InvalidInput extends Error {
  constructor(code, file = 0) {
    super(code);
    this.code = code;
    this.file = file;
  }
}

function* children(node) {
  for (let c = node.firstChild; c; c = c.nextSibling) {
    if (c.nodeType === 1) yield c;
  }
}

// Require an explicit absolute URL. Preserve path case, query and trailing slash.
function address(raw) {
  if (!/^https?:\/\/[^/\s]/i.test(raw) || /[\s\\#]/u.test(raw)) return '';
  try {
    const u = new URL(raw);
    return u.username || u.password ? '' : u.href;
  } catch {
    return '';
  }
}

// The three examples in Google Search Central's "Incorrect region codes".
// Check only the final region subtag. The language "uk" is Ukrainian.
const ignoredRegions = new Set(['uk', 'eu', 'un']);

// A format check only. This deliberately does not certify code assignments.
function language(value) {
  return value === 'x-default' || /^[a-z]{2}(-[a-z]{4})?(-[a-z]{2})?$/.test(value);
}

/**
 * @param {string[]} sources One or more UTF-8 urlset XML documents.
 * @param {(source:string) => Document} [parse] Synchronous XML parser.
 */
export function check(sources, parse = source => new DOMParser().parseFromString(source, 'application/xml')) {
  if (!sources.length || sources.length > limits.files) throw new InvalidInput('files');
  const rows = new Map();
  const issues = [];
  const locales = new Set();
  let bytes = 0, pages = 0, links = 0, annotated = 0, self = 0, fallback = 0;
  const add = (severity, code, url, lang = '', target = '') =>
    issues.push({ severity, code, url, lang, target });

  for (const [index, source] of sources.entries()) {
    const fail = code => { throw new InvalidInput(code, index + 1); };
    if (typeof source !== 'string' || !source.trim()) fail('empty');
    bytes += new TextEncoder().encode(source).length;
    if (bytes > limits.bytes) fail('size');
    if (/<!DOCTYPE|<!ENTITY/i.test(source)) fail('doctype');
    let doc;
    try { doc = parse(source); } catch { fail('xml'); }
    const root = doc?.documentElement;
    if (!root || doc.getElementsByTagName('parsererror').length) fail('xml');
    if (root.localName === 'sitemapindex') fail('index');
    if (root.localName !== 'urlset') fail('root');
    if (root.namespaceURI && root.namespaceURI !== SITEMAP) fail('namespace');
    if (!root.namespaceURI) add('warning', 'sitemapNamespace', '#' + (index + 1));
    let fileRows = 0;
    for (const row of children(root)) {
      if (row.localName !== 'url' || row.namespaceURI !== root.namespaceURI) continue;
      fileRows++;
      if (++pages > limits.pages) fail('size');
      const nodes = [...children(row)];
      const locs = nodes.filter(n => n.localName === 'loc' && n.namespaceURI === root.namespaceURI);
      const raw = locs[0]?.textContent.trim() || '';
      const url = address(raw);
      if (locs.length !== 1 || !url) {
        add('error', 'location', raw || '#' + pages);
        continue;
      }
      if (rows.has(url)) {
        add('error', 'duplicateUrl', url);
        continue;
      }
      const byLanguage = new Map(), targets = new Set(), localized = new Set();
      rows.set(url, { byLanguage, targets, localized });
      let count = 0;
      for (const node of nodes) {
        if (node.localName !== 'link') continue;
        const rel = (node.getAttribute('rel') || '').trim().toLowerCase();
        if (rel !== 'alternate' && !node.hasAttribute('hreflang')) continue;
        count++;
        if (++links > limits.links) fail('size');
        const lang = (node.getAttribute('hreflang') || '').trim().toLowerCase();
        const href = (node.getAttribute('href') || '').trim();
        const target = address(href);
        if (node.namespaceURI !== XHTML || rel !== 'alternate') {
          add('error', 'annotation', url, lang, href);
          continue;
        }
        if (!language(lang)) add('error', 'language', url, lang, href);
        if (!target) add('error', 'target', url, lang, href);
        if (!target || !language(lang)) continue;
        if (byLanguage.has(lang)) {
          const duplicate = byLanguage.get(lang) === target;
          add(duplicate ? 'warning' : 'error', duplicate ? 'duplicate' : 'conflict', url, lang, target);
          continue;
        }
        if (lang.includes('-') && ignoredRegions.has(lang.split('-').at(-1))) {
          add('warning', 'regionIgnored', url, lang, target);
        }
        byLanguage.set(lang, target);
        targets.add(target);
        if (lang !== 'x-default') {
          locales.add(lang);
          localized.add(target);
        }
      }
      if (count) {
        annotated++;
        if (targets.has(url)) self++;
        else add('error', 'self', url);
        if (byLanguage.has('x-default')) fallback++;
      }
    }
    if (!fileRows) fail('emptySet');
  }

  if (!annotated && rows.size) add('warning', 'none', '');
  for (const [url, row] of rows) {
    // A fallback selector may legitimately have no language of its own.
    // Warn only when the other row explicitly names itself as a localized
    // page, links here, and our only link back is the generic fallback.
    const fallbackUrl = row.byLanguage.get('x-default');
    const source = rows.get(fallbackUrl);
    if (source && fallbackUrl !== url && !row.localized.has(fallbackUrl)
        && source.localized.has(fallbackUrl) && source.targets.has(url)) {
      add('warning', 'fallbackOnly', url, 'x-default', fallbackUrl);
    }
    const checked = new Set();
    for (const [lang, target] of row.byLanguage) {
      if (target === url) continue;
      const other = rows.get(target);
      if (other && other.byLanguage.has(lang) && other.byLanguage.get(lang) !== target) {
        add('error', 'inconsistent', url, lang, target);
      }
      if (checked.has(target)) continue;
      checked.add(target);
      // Missing rows might live in a different sitemap or on another domain.
      if (!other) add('warning', 'outside', url, lang, target);
      else if (!other.targets.has(url)) add('error', 'return', url, lang, target);
    }
  }
  const errors = issues.filter(issue => issue.severity === 'error').length;
  return {
    pages, unique: rows.size, annotated, self, fallback, links,
    languages: [...locales].sort(), errors, warnings: issues.length - errors, issues,
  };
}
