#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 RavFlow
import { readFile, stat } from 'node:fs/promises';
import { DOMParser } from '@xmldom/xmldom';
import { check, InvalidInput, limits } from './check.mjs';

const args = process.argv.slice(2);
const json = args.includes('--json');
const strict = args.includes('--strict');
const files = args.filter(x => !['--json', '--strict'].includes(x));
if (args.includes('--help') || files.length === 0) {
  console.log('Usage: node cli.mjs [--json] [--strict] sitemap.xml [more.xml ...]');
  process.exitCode = args.includes('--help') ? 0 : 2;
} else {
  try {
    if (files.length > limits.files) throw new InvalidInput('files');
    let bytes = 0;
    const inputs = [];
    for (const file of files) {
      const info = await stat(file);
      if (!info.isFile()) throw new InvalidInput('file');
      bytes += info.size;
      if (bytes > limits.bytes) throw new InvalidInput('size');
      inputs.push(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(file)));
    }
    const parser = new DOMParser({ onError() { throw new Error('xml'); } });
    const report = check(inputs, source => parser.parseFromString(source, 'application/xml'));
    if (json) console.log(JSON.stringify(report, null, 2));
    else {
      const count = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's');
      console.log([count(report.pages, 'row'), report.annotated + ' annotated',
        count(report.errors, 'error'), count(report.warnings, 'warning')].join(' | '));
      for (const issue of report.issues) console.log(JSON.stringify(issue));
    }
    process.exitCode = report.errors || (strict && report.warnings) ? 1 : 0;
  } catch (error) {
    const detail = { error: error.code || 'read', file: error.file || undefined };
    console.error(json ? JSON.stringify(detail) : 'Invalid input: ' + JSON.stringify(detail));
    process.exitCode = 2;
  }
}
