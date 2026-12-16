# Hreflang Check

Check return links across XML sitemaps, including language versions split across files. The checker runs on local input and never requests the URLs it finds.

**[Try the browser version](https://www.ravflow.com/tools/hreflang-check/)** · [简体中文](https://www.ravflow.com/zh-cn/tools/hreflang-check/) · [繁體中文](https://www.ravflow.com/zh-tw/tools/hreflang-check/)

## What the two examples show

The English page lists both itself and the Chinese page. In [missing-return.xml](examples/missing-return.xml) the Chinese page only lists itself. Check the example, then compare it with [valid.xml](examples/valid.xml). The correction is a single line in the Chinese URL row.

```xml
<xhtml:link rel="alternate" hreflang="en" href="https://example.com/guide/"/>
```

If you supply only the English sitemap, an absent Chinese target is a warning. A missing return link is an error only when both URL rows are available to compare. This distinction matters for large sites that split sitemaps by market.

## Run locally

Requires Node.js 20 or newer. Install the locked XML parser once. Checks work offline.

```sh
git clone https://github.com/ravflow/hreflang-check.git
cd hreflang-check
npm ci --ignore-scripts
npm test
node cli.mjs examples/valid.xml
node cli.mjs --json examples/missing-return.xml
```

The final command intentionally returns exit code 1. For a multilingual build, pass all related **URL sitemaps** together. Do not pass a sitemap index.

```sh
node cli.mjs --strict path/to/en.xml path/to/zh.xml
node cli.mjs --json path/to/sitemap-0.xml > report.json
```

| Exit | Meaning |
| --- | --- |
| 0 | No errors. Review any warnings. |
| 1 | Errors found, or warnings when using `--strict`. |
| 2 | Unreadable, malformed, unsupported or oversized input. |

In the browser, import the ES module and supply XML text. For Node.js, pass a synchronous XML parser as the second argument as shown in [cli.mjs](cli.mjs).

```js
import { check } from './check.mjs';

const report = check([englishXml, chineseXml]);
console.table(report.issues);
```

## Reading the report

| Finding | Next step |
| --- | --- |
| `return` | Add a link from the target row back to the source URL, using the correct language tag. |
| `self` | Check that an annotated URL lists itself among its alternates. |
| `duplicateUrl`, `location` | Keep one absolute HTTP(S) location per row. Only the first occurrence of a repeated location is used. |
| `annotation`, `language`, `target` | Check the XHTML namespace, alternate relation, tag format and absolute URL. |
| `conflict`, `inconsistent` | Compare the URLs assigned to the same language within and between rows. |
| `outside` | Add the file containing the target. Cross-domain versions may live in separate sitemaps. |
| `fallbackOnly` | Review a return made only through `x-default` when the other page links here and lists itself with a language. An intentional fallback-only selector does not need a language. |
| `duplicate`, `none`, `sitemapNamespace` | Review repeated links, missing XML annotations or an undeclared sitemap namespace. |

## Reproduce a fallback-only return

In [fallback-only.xml](examples/fallback-only.xml) the English page identifies itself as `en`. The Chinese page points to the English URL only through `x-default`. A URL-only check sees a link in both directions, but one language label is gone. The checker flags that row for review. To test the difference, add the English link shown above to the Chinese row while keeping `x-default`.

This warning describes the XML, not how a particular search engine will handle it. A distinct language selection page without an explicit language of its own does not trigger the warning.

## Scope and limits

- UTF-8 XML only. Up to 32 files, 4 MiB combined, 10,000 URL rows and 40,000 alternate link elements per check. DTDs and custom entity declarations are rejected.
- Checks common two-letter language formats, optional script and region subtags, and `x-default`. It does not verify code assignments. `x-default` is optional.
- Uses the standard URL parser. Path case, trailing slashes and query parameters matter. No URL fetching, HTML checks, redirect validation, canonical checks or indexing predictions.
- Sites can provide language annotations via HTML or HTTP headers instead. A sitemap without hreflang is not proof that translations are missing.
- Reports may include your URLs. Redact private details before sharing a report or opening an issue.

See [Google’s localized version guidelines](https://developers.google.com/search/docs/specialty/international/localized-versions) and the [Sitemaps protocol](https://www.sitemaps.org/protocol.html).

Built by [RavFlow](https://www.ravflow.com/about/). The checker, CLI, tests and examples in this repository are MIT licensed. The hosted site design, logo and other assets are separate.
