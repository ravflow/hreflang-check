# RavFlow Hreflang Check

用本机的 XML 站点地图检查多语言页面之间的回链。英文页指向中文页，手里却只有英文站点地图。这时可以确认英文链接的目标，还无法判断中文页是否指了回来。

[打开双文件演示](https://www.ravflow.com/zh-cn/tools/hreflang-check/#split-demo) · [繁體中文工具](https://www.ravflow.com/zh-tw/tools/hreflang-check/) · [English](README.md)

## 两份文件，三种结果

![只有英文文件时需要核对。加入中文文件后确认缺少回链。补上一行后两个页面互相指向。](examples/split/return-links.svg)

三次检查都保留 [en.xml](examples/split/en.xml)。第三次用修正版**替换**原来的中文文件。两个中文文件同时放入会产生重复网址。

| 与 en.xml 一起检查的文件 | 结果 | 如何判断 |
| --- | --- | --- |
| 无 | `outside`，1 项待核对 | 能看到指向中文页的链接，还看不到中文页自己的记录。 |
| [zh-missing.xml](examples/split/zh-missing.xml) | `return`，1 个错误 | 中文页的记录中只有自引用，缺少指向英文页的链接。 |
| [zh-fixed.xml](examples/split/zh-fixed.xml) | 0 个问题 | 两页都列出了自身和对方。 |

修正版仅在[中文页记录的第 6 行](examples/split/zh-fixed.xml#L6)加了这一条链接。

```xml
<xhtml:link rel="alternate" hreflang="en" href="https://example.com/guide/"/>
```

如果所有语言都在同一份站点地图里，可以直接对比 [missing-return.xml](examples/missing-return.xml) 和 [valid.xml](examples/valid.xml)。

## 命令行复验

使用 Node.js 20 或更高版本。首次安装依赖后可以离线检查。

```sh
git clone https://github.com/ravflow/hreflang-check.git
cd hreflang-check
npm ci --ignore-scripts
npm test
```

逐条运行下面三条命令。默认退出码依次为 0、1、0。第二条故意保留了回链错误。

```sh
node cli.mjs examples/split/en.xml
node cli.mjs examples/split/en.xml examples/split/zh-missing.xml
node cli.mjs examples/split/en.xml examples/split/zh-fixed.xml
```

检查自己的站点时，请提供索引中列出的子地图 XML。计划在持续集成中使用 `--strict` 时，先确认已选齐相关语言的文件。

```sh
node cli.mjs --strict path/to/en.xml path/to/zh.xml
node cli.mjs --json path/to/sitemap-0.xml > report.json
```

| 退出码 | 含义 |
| --- | --- |
| 0 | 无错误。默认模式下仍可能有待核对项。 |
| 1 | 有错误，或在 `--strict` 模式下有待核对项。 |
| 2 | 文件读取失败、XML 无法解析、格式不支持或输入超限。 |

`outside` 和 `regionIgnored` 都属于待核对项。单独出现其中一项时，默认退出码为 0，使用 `--strict` 时为 1。

## 如何处理容易误判的情况

- **只剩默认链接**。在 [fallback-only.xml](examples/fallback-only.xml) 中，英文页用 `en` 标明了自己，中文页只用 `x-default` 指向英文页。工具会给出 `fallbackOnly` 提醒。若还需要声明英文版本，保留默认链接，在中文页记录中补上上面的 `en` 链接。独立的语言选择页可以没有自己的语言标签。
- **地区代码**。Google 会忽略作为地区代码使用的 `UK`、`EU` 和 `UN`。例如 `en-UK` 会触发 `regionIgnored`，英国英语应写作 `en-GB`。单独的 `uk` 是乌克兰语，`eu` 是巴斯克语。工具检查常用标签格式和上述三个地区示例，未核验整个 ISO 注册表。
- **并非所有页面都有译文**。工具只核对已声明的配对。例如，中文页和法文页都与英文页互链，两者之间没有直接声明配对，也可以通过检查。零问题无法证明译文齐全。

[英文文档的结果对照表](README.md#reading-the-report)还列出了自引用、语言冲突、重复网址和命名空间等问题。

## 检查边界

- 浏览器和命令行都在本机处理输入，不请求文件中的网址。工具不检查线上响应、重定向、HTML、规范网址或搜索引擎收录。站点也可以通过 HTML 或 HTTP 响应头声明语言关系。
- 仅支持 UTF-8 编码的 URL 站点地图。每次最多 32 份、合计 4 MiB、10,000 条网址、40,000 条语言链接。不接受 DTD 和自定义实体声明。
- 路径大小写、末尾斜杠和查询参数可能改变结果。导出的 JSON 包含网址，对外分享前请移除敏感信息。

参考 [Google 多语言页面指南](https://developers.google.com/search/docs/specialty/international/localized-versions?hl=zh-cn) 和 [Sitemaps 协议](https://www.sitemaps.org/protocol.html)。本仓库采用 [MIT 许可](LICENSE)。
