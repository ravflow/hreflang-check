# RavFlow Hreflang Check

Check hreflang return links across local XML sitemaps without fetching any URLs. An English page links to its Chinese translation. Does that translation link back? With only the English file, the answer is still unknown.

**[Run the two-file example](https://www.ravflow.com/tools/hreflang-check/#split-demo)** · [简体中文说明](README.zh-CN.md) · [简体中文工具](https://www.ravflow.com/zh-cn/tools/hreflang-check/) · [繁體中文工具](https://www.ravflow.com/zh-tw/tools/hreflang-check/)

## One link across two sitemaps

![The English file alone leaves the return unverified. The Chinese file reveals a missing link. Adding the English link restores the pair.](examples/split/return-links.svg)

Keep [en.xml](examples/split/en.xml) in all three runs. In the last run, **replace** the incomplete Chinese file with the corrected one. Loading both Chinese files at once would duplicate a URL.

| Files checked with en.xml | Result | What the XML establishes |
| --- | --- | --- |
| No other file | `outside` · 1 warning | The Chinese URL is a target, but its own entry is unavailable. |
| [zh-missing.xml](examples/split/zh-missing.xml) | `return` · 1 error | The Chinese entry lists only itself. |
| [zh-fixed.xml](examples/split/zh-fixed.xml) | 0 findings | Both pages list themselves and each other. |

The only addition is [line 6 of the Chinese entry](examples/split/zh-fixed.xml#L6).

```xml
<xhtml:link rel="alternate" hreflang="en" href="https://example.com/guide/"/>
```

For a single-sitemap site, compare [missing-return.xml](examples/missing-return.xml) with [valid.xml](examples/valid.xml). The same pair is in one file.

## Run locally

Requires Node.js 20 or newer. Install the locked XML parser once. Checks work offline.

```sh
git clone https://github.com/ravflow/hreflang-check.git
cd hreflang-check
npm ci --ignore-scripts
npm test
```

Run each command separately. The second intentionally exits with code 1. The first exits with code 0 by default and 1 with `--strict`.

```sh
node cli.mjs examples/split/en.xml
node cli.mjs examples/split/en.xml examples/split/zh-missing.xml
node cli.mjs examples/split/en.xml examples/split/zh-fixed.xml
```

For a multilingual build, pass related **URL sitemaps** together. If you have a sitemap index, supply the XML files it lists. Use strict mode when the inputs cover the intended language pairs.

```sh
node cli.mjs --strict path/to/en.xml path/to/zh.xml
node cli.mjs --json path/to/sitemap-0.xml > report.json
```

| Exit | Meaning |
| --- | --- |
| 0 | No errors. Review any warnings. |
| 1 | Errors found, or warnings when using `--strict`. |
| 2 | Unreadable, malformed, unsupported or oversized input. |

Both `outside` and `regionIgnored` are warnings. In strict mode, either can fail a build even if all other checks pass.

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
| `regionIgnored` | Google ignores the region part of tags such as `en-UK`, `fr-EU` and `en-UN`. For British English, use `en-GB`. A standalone `uk` means Ukrainian and `eu` means Basque. |
| `fallbackOnly` | Review a return made only through `x-default` when the other page links here and lists itself with a language. An intentional fallback-only selector does not need a language. |
| `duplicate`, `none`, `sitemapNamespace` | Review repeated links, missing XML annotations or an undeclared sitemap namespace. |

## Reproduce a fallback-only return

In [fallback-only.xml](examples/fallback-only.xml) the English page identifies itself as `en`. The Chinese page points to the English URL only through `x-default`. A URL-only check sees a link in both directions, but one language label is gone. The checker flags that row for review. To test the difference, add the English link shown above to the Chinese row while keeping `x-default`.

This is a review prompt. An intentional language selector with no explicit language of its own does not trigger it.

## Scope and limits

- UTF-8 XML only. Up to 32 files, 4 MiB combined, 10,000 URL rows and 40,000 alternate link elements per check. DTDs and custom entity declarations are rejected.
- Checks common two-letter language formats, optional script and region subtags, and `x-default`. The region warning covers only the three examples in Google’s guidance (UK, EU and UN). There is no full ISO registry lookup. `x-default` is optional.
- Checks declared pairs. Two regional variants may each link back to the original page without linking directly to each other. A clean report cannot establish that every translation is present.
- Uses the standard URL parser. Path case, trailing slashes and query parameters matter. No URL fetching, HTML checks, redirect validation, canonical checks or indexing predictions.
- Sites can provide language annotations via HTML or HTTP headers instead. A sitemap without hreflang is not proof that translations are missing.
- Reports may include your URLs. Redact private details before sharing a report or opening an issue.

See [Google’s localized version guidelines](https://developers.google.com/search/docs/specialty/international/localized-versions) and the [Sitemaps protocol](https://www.sitemaps.org/protocol.html).

Built by [RavFlow](https://www.ravflow.com/about/). The checker, CLI, tests and examples in this repository are MIT licensed. The hosted site design, logo and other assets are separate.
