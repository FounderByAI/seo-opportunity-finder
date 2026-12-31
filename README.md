# SEO Opportunity Finder

Find pages and queries with low CTR, rankings close to the top three, traffic declines or competing URLs. The app reads search reports in your browser and turns them into a prioritized CSV with suggested follow-up checks.

**[Open the live demo](https://founderbyai.github.io/seo-opportunity-finder/)** · [Download for offline use](https://github.com/FounderByAI/seo-opportunity-finder/archive/refs/heads/main.zip)

[![SEO Opportunity Finder with a synthetic coffee website report](docs/preview.png)](https://founderbyai.github.io/seo-opportunity-finder/)

## Start with an export

1. Choose **Import data**. Upload one report and, optionally, a comparable earlier report for the same property, search engine, filters and period length.
2. Select the worksheet if the file has several reports. You can group combined data by page, query or both. Dated rows can be split into two equal calendar periods, excluding the middle day when the number of days is odd.
3. Select a metric to switch the chart. Without dates you get a ranking of the top results. A separate chart sheet in a search export is marked as a site-wide series.
4. Sort and filter the table. Click a row to compare metrics, inspect matching URLs and see the calculation. **Export CSV** includes all filtered rows in their current order across all pages.

To try the importer without sharing real data, expand **Which export should I use?** and download the fictional sample. Select the two-period split to reproduce the demo.

### Supported reports

- **[Google Search Console](https://support.google.com/webmasters/answer/12919797?hl=en)** — export the Search results performance report to Excel or a CSV ZIP. Individual Pages and Queries tables work too. Use one dimension at a time. A page list and a query list have no reliable row-by-row correspondence. For competing URL analysis, use a combined export with page and query dimensions from the [Search Analytics API](https://developers.google.com/webmaster-tools/v1/searchanalytics/query) or another source.
- **Yandex Webmaster** — export advanced search query analytics by URL as CSV. Localized headers, Windows-1251, semicolon delimiters and decimal commas are supported.
- **Custom data** — include Page or Query plus Clicks and Impressions. Position and Date are optional. The app also recognizes paired current/previous metric columns. For example:

```csv
Date,Query,Page,Clicks,Impressions,Position
2026-05-01,coffee ratio,https://coffee.example/guides/ratio,8,900,5.4
2026-05-01,coffee ratio,https://coffee.example/recipes/ratio,4,300,8.2
```

Files can be CSV, TSV, XLSX or a ZIP of CSV tables. Convert legacy XLS files to XLSX or CSV first. Limits per upload are 16 MiB, 48 MiB of decompressed content, 100,000 rows and 200 columns. Use a current browser with native raw deflate support for compressed files.

## How to interpret the results

| Signal | Default rule |
| --- | --- |
| Low CTR | At least 100 impressions and CTR below 4%. |
| Near top 3 | Average position above 3 and at most 10, with at least 100 impressions. |
| Declining | A matched row loses at least 20% of clicks or 2 positions. At least one period must meet the impression threshold. |
| Cannibalization | Two or more URLs each have at least 10% of impressions for the same query. Investigate intent and dates before changing a page. |

Adjust the thresholds under **Settings**. CTR is computed from totals. Positions are weighted by impressions for rows with valid positions. Missing rows are listed separately because search engines can truncate or anonymize exports. Metrics describe the loaded data.

**Potential clicks** are a scenario at constant impressions. For each eligible row, round impressions × target CTR minus actual clicks to the nearest whole click, with a minimum of zero. Sum the results once per row in the selected grouping. Changing the grouping can change this estimate. A common target CTR is a starting point for investigation, not a traffic forecast.

## Privacy and development

Open the extracted `index.html` to work offline. No build, credentials or installation are needed. The app processes files in memory, uses no analytics or third-party assets and blocks outgoing connections in its content security policy. Reload to clear your session. Exported CSVs contain your data and stay on your device. Use synthetic data when reporting issues.

Run the calculation and import tests with Node.js 22 or later.

```sh
node --test test/analytics.test.cjs
```

[MIT License](LICENSE)

Built by [Evgeny](https://github.com/FounderByAI) · [X](https://x.com/FounderByAI) · [Telegram](https://t.me/FounderByAI)
