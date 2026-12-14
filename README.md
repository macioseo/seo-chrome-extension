# 🎬 Maciota Technical SEO — Instant SEO HUD & Audit Extension

An **ultra-lightweight, zero-bloat Chrome Extension (Manifest V3)** for real-time Technical SEO, Core Web Vitals, Internationalization, Structured Data, and Agentic Web auditing — inspired by **cinema subtitles**.

- **Author:** [José SEO Ayres](https://www.linkedin.com/in/joseseoayres/) — Technical SEO Specialist
- **Website:** [maciota.com.br](https://maciota.com.br)
- **Support:** [Buy Me a Coffee](https://buymeacoffee.com/joseayres)
- **Version:** `2.16.0` (Manifest V3)
- **Default Language:** `en-US` (with full `pt-BR` and `Auto` browser language support)

---

## ✨ Why Maciota Technical SEO?

Technical SEO specialists spend all day switching between View Source, DevTools Network, PageSpeed Insights, Schema validators, and spreadsheets. **Maciota Technical SEO** brings an instant, non-intrusive **Shadow DOM Subtitle HUD** directly to every page you visit — keeping idle overhead near zero and lazy-loading heavy diagnostics only when you ask for them.

### Key Capabilities

1. **High-Contrast Subtitle HUD (`Alt + S`)**
   - **Real-time signals at a glance:** HTTP Status & Redirect hops, SSL/TLS & Security Headers, Doctype, `<html lang>` & `hreflang`, Content-Type, OpenGraph/Twitter Cards, Core Web Vitals (`TTFB`, `FCP`, `LCP`, `CLS`, `INP`), `Title`, `Meta Description`, `Canonical`, `Meta Robots`, `Robots.txt`, `Headings`, `Sitemap`, `Schema.org`, `HTML Size`, and `Heavy Assets`.
   - **Accessible & Ergonomic:** Shadow DOM isolation, mixed-case typography (`>= 14px`), WCAG/APCA-conscious light/dark themes (`Radix` scales), `prefers-reduced-motion`, and `forced-colors` support.

2. **Full Technical Audit Dashboard**
   - **Executive Findings Tab:** Aggregates every Error and Warning with actionable *How to Fix* guidance and 1-click jump (`View Card ➔`).
   - **Indexing & Crawlability Matrix:** Compares `<meta name="robots">`, HTTP `X-Robots-Tag`, and `robots.txt` side-by-side, includes an interactive `robots.txt` simulator, and treats non-`200` HTTP codes or `3xx` redirects on `robots.txt` as explicit errors.
   - **Internationalization (`hreflang`):** Validates BCP 47 / ISO codes, `x-default` coverage on non-ccTLD domains, bidirectional Return Links across all declared variants, and exports **every single `hreflang` tag as its own row** (no spreadsheet cell truncation).
   - **Editorial, Breadcrumbs, Schema & Tech Stack:** Word count (HTML vs. rendered JS), E-E-A-T author/date checks, JSON-LD / Microdata extraction with 1-click Google Rich Results & Schema.org validation, and Wappalyzer-style technology detection.
   - **Agentic Web Readiness:** Evaluates `/llms.txt`, `/llms-full.txt`, AI crawler rules (`GPTBot`, `ClaudeBot`, `PerplexityBot`, `OAI-SearchBot`, `Google-Extended`), `Content-Signal`, Google A2A `agent-card.json`, WebMCP, and commerce/auth discovery.

3. **🔬 WebPerf Lab (Lazy-Loaded Advanced Mode)**
   - **0 KB idle overhead** when disabled; when enabled on demand, provides **LCP 4-phase Subparts** (`TTFB`, `Load Delay`, `Load Time`, `Render Delay`), **CLS Session Windows & Culprits**, **Resource Hints / Speculation Rules**, **Webfonts (`document.fonts`)**, **1st vs 3rd-Party breakdown**, and **LoAF (Long Animation Frames)** with `Timing-Allow-Origin` (TAO) awareness.

4. **⚡ Quick Apps Bar & Local Script Runner (`Python`, `.bat`, `npm`)**
   - **Apps Bar (opt-in):** 1-click access to GSC, GA4, PSI, Ahrefs, Semrush, Botify, Screaming Frog CLI, DevTools `4G + CPU 4x/6x` INP throttling, 1-click Lighthouse, On-Page Highlighters, JS/CSS toggles, and User-Agent emulation.
   - **Local Scripts & Commands (`tab-scripts`):** Register custom `Python`, `.bat`, and `npm` audit commands in the Dashboard with dynamic placeholders (`{URL}`, `{ORIGIN}`, `{DOMAIN}`, `{CLIENTE}`, `{URLS}`, `{CONFIG}`) and execute them on demand via Chrome **Native Messaging** (`native-host/`) or export ready-to-run `.bat` launchers.

5. **1-Click Exports & Productivity**
   - **Copy to Excel / Google Sheets** (rich HTML + TSV), **CSV** (configurable `,` or `;` delimiter), **Markdown**, and **Print / PDF**.
   - **Local History & Diff**, **Persistent Auto-Save**, **Pomodoro & Task Tracker**, and **Crosstags**.

---

## 🚀 Installation (Developer / Unpacked Mode)

1. Clone or download this repository.
2. Open `chrome://extensions` in Google Chrome (or Microsoft Edge) and enable **Developer mode**.
3. Click **Load unpacked** and select the project root folder.
4. Press `Alt + S` on any webpage to toggle the HUD.

### Optional: Enable Direct Local Script Execution (`Native Messaging`)
1. Open the extension **Dashboard → Scripts & Commands**.
2. Copy the installer command shown at the top (`native-host\install-host.bat <YOUR_EXTENSION_ID>`).
3. Run it once in the project folder (requires Node.js), then click **Test Connection**.

---

## ❤️ Acknowledgments & Open-Source Love

This project exists thanks to the generosity, research, and open standards shared by incredible engineers and communities across the web. Thank you, with deep appreciation:

- **Joan León & the WebPerf Team — [WebPerf Snippets](https://github.com/nucliweb/webperf-snippets) (MIT License):**  
  Heartfelt thanks for pioneering and open-sourcing the exact Core Web Vitals & `PerformanceObserver` diagnostics (`activationStart` handling in TTFB/LCP, CLS Session Windows, `renderBlockingStatus`, INP p98, LoAF, and 1st/3rd-party attribution) that inspire **WebPerf Lab**.
- **WorkOS / Radix UI — [Radix Colors & Radix Icons](https://github.com/radix-ui) (MIT License):**  
  Thank you for the 12-step WCAG/APCA-conscious color architecture and crisp 15×15px SVG vector icons.
- **Google Search Central, Chrome DevTools, Lighthouse & CrUX Teams ([developers.google.com/search](https://developers.google.com/search), [web.dev](https://web.dev)):**  
  Thank you for continuously documenting crawlability, structured data, internationalization (`hreflang`), and real-world web performance metrics.
- **IETF, W3C & Schema.org ([schema.org](https://schema.org)):**  
  For the open web specifications (`RFC 9309` Robots Exclusion Protocol, `BCP 47` language tags, HTML Living Standard, and JSON-LD vocabularies) that keep the open web interoperable.
- **Cloudflare Agentic Web, [llmstxt.org](https://llmstxt.org), Google A2A & WebMCP Pioneers:**  
  For shaping the emerging standards of AI-ready, machine-readable, and agent-friendly web architecture.
- **Screaming Frog & Internet Archive (Wayback Machine):**  
  For building indispensable tools that inspire fast, practical technical SEO workflows.

---

## 📄 License

MIT License — see [LICENSE](LICENSE).  
Built with care by **[José SEO Ayres](https://www.linkedin.com/in/joseseoayres/)** · **[maciota.com.br](https://maciota.com.br)**
