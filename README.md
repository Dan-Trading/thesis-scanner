# Thesis Scanner

A theme-first **observational arbitrage** research dashboard for B2B and B2C investing — built as a static, browser-only GitHub Pages site. No server, no backend, no API keys, no paid data.

It starts from a **real-world behavioural change** (buying, channel, adoption, hiring, partner, supply-chain, capacity, pricing, policy, community), maps it to companies, surfaces a few reasoned stock expressions, and lets you export a clean research brief into any AI for a different analysis.

## Live scanning (click Run)

The dashboard fetches **fresh data on demand** — nothing here is a static placeholder for signals.

When you click **Run scan** on the Command Centre, your browser pulls directly from free, CORS-friendly public sources:

| Source | Endpoint | What you get | Key needed |
|---|---|---|---|
| SEC EDGAR submissions | `data.sec.gov/submissions/CIK…json` | Recent 8-K / 10-Q / 10-K filings for your tracked tickers | None |
| SEC ticker → CIK map | `www.sec.gov/files/company_tickers.json` | Resolves any US ticker to its filer | None |
| Google News RSS | via free CORS proxy | Fresh news per theme keyword | None |

Live signals appear in the **Signals Ledger** (tagged LIVE) with date, source, and a clickable link to the original filing/article. The previous scan is cached in your browser so results persist until you run again.

> Honest limitation: a static site cannot legally or reliably scrape private social platforms, job databases, or paid alt-data. The "social" layer here is real-world behavioural signal types (purchase, channel, adoption, hiring, supply-chain, capacity, pricing, policy, community) plus the free public sources above. You can add your own manual observations in the Workspace.

## Tracked tickers

Default: `NVDA, AVGO, EQIX, TBRG`. Change them via **Command Centre → Tracked tickers**. Any US-listed ticker that files with the SEC works; sample tickers (e.g. `TBRG`) that aren't real filers are flagged accordingly.

## Privacy

| Layer | Content | Storage |
|---|---|---|
| Public app shell | Code + illustrative themes/companies | Public GitHub repo / Pages |
| Live scan results | Fresh signals from public sources | Browser localStorage only |
| Private workspace | Notes, watchlist, observations | Browser localStorage only — never uploaded |

Click **Workspace → Export** to back up your private data to a file.

## Deployment (GitHub Pages, free)

This repository is already structured for GitHub Pages:

1. Repository → **Settings → Pages**.
2. **Source:** Deploy from a branch.
3. **Branch:** `main` → `/ (root)`.
4. **Save.**

The `.nojekyll` file disables Jekyll so all files are served as-is. After ~1 minute the dashboard is live at:

`https://dan-trading.github.io/thesis-scanner/`

## Project structure

```
index.html              Dashboard layout + navigation
styles.css              Responsive dark UI
app.js                  Views, routing, workspace, AI brief builder
live.js                 Live fetch engine (SEC EDGAR + news)
data/sample-data.js     Illustrative themes, companies, picks, catalysts
.nojekyll               GitHub Pages: serve files as-is
README.md               This file
```

## AI Brief Builder

Select a theme or stock pick (Add to brief) → **AI Brief Builder → Generate**. Produces a source-linked Markdown dossier you can paste into another AI with prompts to stress-test financial materiality, find hidden assumptions, or compare expressions of a theme.

## Disclaimer

Sample companies/tickers are illustrative. This tool is a research aid, not investment advice. Verify all data against primary sources before acting.
