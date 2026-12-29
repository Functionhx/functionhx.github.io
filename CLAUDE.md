# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`AGENTS.md` holds the site-identity and content rules and takes precedence. This
file covers commands and the cross-file architecture.

## Commands

```bash
bundle install && npm ci          # setup
bundle exec jekyll serve          # http://localhost:4000/
```

Full validation (same order CI uses):

```bash
python3 scripts/validate_content.py     # source contracts; needs PyYAML
npm run lint:prettier                   # enforced in CI
bundle exec jekyll build
python3 scripts/check_built_site.py _site
```

Tests are independent Node scripts, each run on its own — there is no runner and
no watch mode. `npm run` with the script name is how you run "a single test":

```bash
npm run test:spark-writer        # node test/spark_writer.mjs
node test/inline_editor.mjs      # equivalent, and how to run any one directly
```

CI (`.github/workflows/deploy.yml`) runs only `validate_content.py`,
`lint:prettier`, `test:github-auth-vault`, `test:dialog-interactions`,
`test:search-access`, the build, and `check_built_site.py`. Every other
`test:*` script is manual — run the ones covering what you touched.
`npm run test:visual` is currently dead: `test/visual/` does not exist.

## Validation is a contract system, not just a linter

This is the most important thing to know before editing anything under
`assets/js/`, `assets/css/`, `_includes/`, `deploy/`, or `_config.yml`.

`scripts/validate_content.py` asserts that **exact string literals** are present
(and sometimes absent) in specific files: API call shapes in
`inline-editor.js`, `content-creator.js`, `spark-writer.js`,
`spark-vault-client.js`, `site-settings.js`, `github-auth-vault.js`,
`deployment-monitor.js`, `spark-vault/worker.mjs`, nginx config, Liquid
includes, and SHA-256 hashes of brand image assets. `test/style_contract.js`
does the same for CSS (`max-width` values, `::backdrop` rules, media queries).

Consequences:

- Renaming a variable, changing `method: "PUT"`, or reformatting a fetch call
  fails CI even when behavior is unchanged.
- Some checks are **negative**: e.g. `spark-writer.js` must _not_ contain
  `/git/trees`, `method: "PATCH"`, or a bearer-token header, because private
  Spark must never write directly to the public repo.
- When a contract genuinely needs to change, change the validator in the same
  commit and treat it as a deliberate decision, not a test fix.

`scripts/check_built_site.py` validates the rendered `_site`: the exact route
list, `html lang="zh-CN"`, browser titles ending in `· Function` /
`· Magic`, required control IDs, the no-JS navigation fallback, absence of the
global footer, that the retired `/cv/` routes are never regenerated, and that
`function.css` / `function.js` load on every page, and that no `/en/` output,
English search index, English sitemap entry, or hreflang alternate is generated.

## Chinese-only model

The site is Chinese-only (owner decision 2026-09-24). Every record is a
`<slug>-zh.md` file with `lang: zh` and a `translation_key`; `validate_content.py`
rejects `lang: en`, and `REQUIRED_ROUTES` in it pins the permalinks of every
top-level page — adding a new top-level section means editing that table. The
site design lives in `assets/css/function*.css`, `assets/js/function.js`, and
`_includes/home-zh.liquid`. Some shared includes still branch on
`page_lang == 'en'`; those branches are unreachable.

`_plugins/private_content_guard.rb` aborts the build if any record has
`private: true`, `published: false`, `draft: true`, or an owner/draft
`visibility`. Unfinished work cannot sit in this repo; it belongs in the
encrypted vault.

## Content Security Policy

`_plugins/content_security_policy.rb` replaces the theme's permissive CSP `<meta>` after the
files are written (after jekyll-minifier, so hashes match the served bytes). Each page gets
`script-src 'self'` + the exact external script files it references + a `sha256` for each of
its inline scripts; no `'unsafe-inline'`, no blanket `https:`. Consequences:

- Inline event attributes (`onclick=`, `onload=`, `onerror=` …) are blocked and **fail the
  build**. Use a `data-*` attribute handled by the delegated listener the plugin injects
  (`data-async-style`, `data-back-to-top`, `data-hide-repo-on-error`, …) or a script file.
- Inline `<script>` blocks are fine — they are hashed automatically.
- A new third-party script host must be referenced as a `<script src>` in the page (it is
  then allowed per file); scripts injected at runtime from other hosts need an entry in the
  plugin (see `BADGE_SOURCES`).
- `check_built_site.py` re-computes every hash and rejects weak `script-src` values.

The Tencent mirror adds HSTS, `frame-ancestors`, `nosniff` etc. as real headers through
`deploy/nginx/functionhx-security-headers.conf` (installed to `/etc/nginx/snippets/`). nginx
drops inherited `add_header`s in any location that sets its own, so every such location
re-includes the snippet; `validate_content.py` enforces that.

## Headless homepage (terminal + agent)

`_plugins/headless_site.rb` generates, after every build, two browser-free versions of the site from
the same content (posts, `_projects`, `_news`; demo projects with `translation_key: demo-*` and any
record with `headless: false` are excluded; identity and what each audience may see live in
`_data/headless.yml`):

- **Terminal, for humans** — `/cli.py` is an interactive curses TUI (stdlib only, Python 3.6+;
  tabs, `/` command palette, reader, search, scannable WeChat QR). Visitors start it with
  `curl -sL functionhx.github.io/sh | sh` (or `… | sh -s install` for a `functionhx` command):
  `/sh` (source `terminal/sh`, POSIX sh) fetches the latest `cli.py` — mirror first, then GitHub
  Pages — and runs it with the keyboard on `/dev/tty`. `cli.py`'s source is `terminal/cli.py`
  (excluded from the build; the plugin injects the content at the `DATA = None` placeholder).
  `/cli` is the static ANSI card (`python3 cli.py --card`, so the build needs `python3`).
- **Agent, for machines** — `/llms.txt` is the trunk; `/agent/*.md` are branches that link back
  to it; every post / project / news item / section page gets a leaf at `<url>index.html.md`;
  `/llms-full.txt` and `/api/*.json` complete it. No ANSI codes, Chinese only (the academic
  homepage link is the one English exception).

The WeChat QR is drawn from `_data/terminal_qr.yml` (module matrix + the PNG's SHA-256, made by
`scripts/terminal_qr.py`, which round-trip-decodes it); `validate_content.py` fails if the PNG
changes without regenerating it. Every HTML page starts with a comment naming both entry points
and carries `<link rel="alternate">` to its Markdown leaf. On the Tencent mirror nginx negotiates:
`Accept: text/markdown` → leaf, `Accept: application/json` on `/` → `/api/profile.json`,
curl/wget/HTTPie/xh → `/cli` on `/` (also over plain HTTP) and the leaf elsewhere; set
`mirror_negotiation: true` in `_data/headless.yml` once that config is live. `check_built_site.py`
verifies the whole tree (links resolve, JSON parses, no ANSI in agent files, no demo content, the
TUI compiles and prints).

## Site pets

Five pets, one on screen at a time; visitors switch in the panel («换一只»). ƒ-01 (`f01`, the default) is
the site's own original character and uses no company logo; 大肥鱼 (`deepseek`), 陶陶 (`claude`), 薄荷
(`chatgpt`) and 双双 (`gemini`) are licensed fan characters that each see themselves as part of their own
company. Body, perception, memory and actions run locally in `assets/js/pet.js` (dependency-free; `pet.css`);
only questions the visitor types go to the brain, `pet-brain/` — a Cloudflare Worker holding the model keys,
with per-IP limits, a daily token budget, retrieval over `/llms-full.txt` (answers cite sources) and no
content logging.

- **Data.** Shared lines, menu and roster: `_data/pet.yml` → `/assets/pet/lines.json`. Each pet's personality,
  palette, signature moves, costumes and `sprites`: `_data/pets/<id>.yml` → `/assets/pet/<id>/lines.json`
  (`_plugins/pet_lines.rb`). Brain personas and the shared, numbered safety rules: `pet-brain/persona.mjs`.
  The roster, `_data/pets/*.yml` and `PETS` in the persona must list the same ids (`validate_content.py`).
- **Models.** `PROVIDERS` in `worker.mjs`: each pet's own company's model when its key + model name are set
  (Anthropic Messages API; OpenAI / Gemini / DeepSeek via the OpenAI-compatible API), otherwise — or when that
  provider errors or hits its `<ID>_DAILY_TOKEN_BUDGET` — **DeepSeek stands in**. The prompt then says it is a
  stand-in and the browser labels the answer «AI 生成 · DeepSeek 代班»; a pet must never claim a model that did
  not answer. `GET /health` reports who answers each pet, and the panel names that provider in its disclosure.
- **Art.** Licensed frames are imported with `scripts/pet_sprites.py <id> <folder>` (normalises to 256 px cells,
  bottom-aligned, WebP strips + `assets/pet/<id>/pet.json`), or from one 3×3 action sheet with `--sheet 3x3`
  (solid background keyed out; one still pose per state, animated by CSS; prompts in `assets/pet/PROMPTS.md`); registering `sprites:` in the pet's yml requires
  `assets/pet/<id>/LICENSE.md` (uploaded by the owner). A pet without registered art only appears in `?pet=on`
  previews, drawn by the built-in placeholder. Missing states fall back via `FALLBACK` in `pet.js`.
  Character masters live in `assets/pet/<id>/source/` (excluded from the build). See `assets/pet/README.md`.
- `_includes/pet.liquid` emits only a config JSON (roster with lines / sprites URLs) and `pet-loader.js`, which
  loads the pet after `load` + idle and **waits for `prerenderingchange`** (Speculation Rules prerender `/` and
  `/blog/`, which would otherwise count a visit nobody made). `?pet=on|off|reset` overrides the site switch
  for one browser. `_config.yml` `pet.enabled` stays `false` until the default pet's art is registered.
- Restraint is part of the design: at most 2 unprompted lines per visit across all pets (1 for visitors who
  prefer quiet), 30 s apart, never while skimming; closing a bubble silences it for the visit. Idle quirks
  (eating tokens, reading, splitting …) are silent.
- Memory is `localStorage` only (`functionhx:pet:memory`, v2: shared visitor facts + per-pet `pets.<id>`
  nickname / costume), never the visitor's own words; "你记得我什么" shows it, "忘记我" deletes it. Letter
  questions are answered locally and never sent.
- `validate_content.py` forbids credentials / GitHub / IndexedDB / clipboard use in `pet.js` and checks the
  persona's safety rules. Tests: `npm run test:pet` (Playwright, fake brain, a fake registered sprite set) and
  `npm run test:pet-brain` (mocked providers + KV); both are manual, not in CI.

## Article sticky notes and phone reading

- **Author notes** are written right after the paragraph they annotate: `> [!便利贴] …` (colour word
  optional: 黄 / 粉 / 绿 / 蓝; `validate_content.py` rejects others). `_plugins/sticky_notes.rb` turns them
  into `<aside class="sticky-note">` for posts; the Agent leaf degrades them to `> 便利贴（作者）：`.
  After adding notes with new characters, build and run `scripts/subset_sticky_font.py` (LXGW WenKai
  subset, face "Function Sticky"); `check_built_site.py` prints how many are pending.
- **Reader notes** (`assets/js/sticky-notes.js`) live only in `localStorage` (`functionhx:sticky-notes`),
  anchored by quote + 32 characters of context; the script must not make network requests or touch
  credentials (`validate_content.py`). An owner's note marked 公开 is handed to the inline editor via
  `sessionStorage` (`functionhx:sticky-publish`) and inserted into the Markdown for review — never
  committed directly. Layout: right margin (wide), between paragraphs (medium / no JS), folded (phones).
- **Phones** (≤820px): the article rail is replaced by the bottom reading dock and contents sheet in
  `post.liquid` / `post.js`; the dock writes `<html data-floor-inset>` so the pet stands on it.
  `npm run test:mobile-layout` and `npm run test:sticky-notes` cover both (manual, not in CI).
- **Publish timezone** is `publish_timezone` in `_data/site_ui.yml` (default `Asia/Shanghai`, choices in
  `_data/publish_timezones.yml`), applied by `_plugins/publish_timezone.rb`; never set `timezone` in
  `_config.yml`.

## Podcast mirror in 见山 (/notes/)

博客 / 论文札记 / 见山 share one section template, `_includes/writing-feed.liquid` (wide container, compact header, a single-column index separated by hairlines; the filter row from `blog-cards.js` appears from 4 items, tag filters from 10 posts, and phones get a bottom sheet; 见山 `categories` name a field — 算法 / 具身智能 / 随笔 … — one per post, and an optional `cover:` shows a thumbnail beside the title); each page picks its posts with `feed_kinds` (`writing`, `paper-note`, `note`), so a post appears in exactly one of them. The podcast is one card in 见山 (`feed_podcasts` in `_pages/notes-zh.md`, card: `_includes/listen-lane-card.liquid`, ordered by `added`); the card opens `/notes/podcast/` (`_pages/notes-podcast-zh.md`), which holds the player. Audio series mirrored for listening in mainland China (the page calls itself 「…官方镜像站」 and never shows the mirror domain and links the official source). **Audio never enters git or `_site`**: `scripts/listen_import.py
<slug> <folder> --title … --author … --official …` transcodes to 64 kbit/s mono AAC in `build/listen/<slug>/`
(ignored and excluded) and writes `_data/listen/<slug>.yml`; the files are then rsynced by hand to the Tencent
server's `/var/www/media/listen/<slug>/` (outside the release directory that every deploy replaces), served by the
`location ^~ /media/listen/` block in `deploy/nginx` (only `.m4a`, as an attachment with `?download=1`, plus the
full-series `.zip` named by `archive` in the yml; Range supported). `_includes/listen-series.liquid`
renders the episode list as plain links to the mirror's files; `assets/js/listen.js` plays them in-page only when
the page's origin is `_data/listen_hosts.yml` `mirror`, and elsewhere (GitHub Pages) rewrites each episode to the
mirror page's `#ep-NNN` and shows where to listen. Progress lives in `localStorage` (`functionhx:listen:<slug>`).

## Zhihu syndication

`scripts/zhihu.py` (stdlib only) copies a published post to a Zhihu column. First publication uses Zhihu's
official Publish OpenAPI (`zhihu/ZhihuPublisher` protocol, HMAC-signed, 50/day, **no drafts**): it writes a
local preview and sends only after the owner types 「发布」. The official API cannot edit, so later changes
go through the web-session draft endpoint (`PATCH /api/articles/<id>/draft`, cookie) and the owner clicks
「发布更新」 on Zhihu; the script must never call a web publish endpoint (`validate_content.py`). The body is
converted from the built `_site` page into Zhihu's HTML whitelist; images require the official
`zhihu-mediacloud-uploader` SDK. Credentials come from env vars, the macOS Keychain (`functionhx-zhihu`) or
`~/.zhihu/openapi-credentials.json`, and are never written or printed. `_data/syndication.json` records
`permalink → zhihu.url/id/fingerprint`; posts with a record show 「同步于知乎」 and the Agent leaf links it.
`npm run test:zhihu` runs everything against local mock servers.

## Theme override ledger

The theme runtime comes from the pinned `al_folio_core` gem. Local files in
`_includes/` and `_layouts/` that shadow gem files are recorded in
`.al-folio-overrides.yml` with upstream and local SHA-256 hashes. Editing such a
file means updating its `local_sha256`; the ledger is how a gem upgrade
surfaces which overrides drifted.

## Owner-only browser subsystems

A large part of `assets/js/` is an in-page editing suite that only activates
after owner verification (`owner-unlock.js`, `github-auth-vault.js`,
`owner-ui.js`, gated by `data-owner-verified` / `data-owner-mode` attributes on
`<html>`). It is dependency-free browser JavaScript and must stay that way.

- `inline-editor.js` / `content-creator.js` — edit and create pages, posts and
  sections in place, committing to this repo via the GitHub Contents/Git APIs
  with a fine-grained token encrypted in IndexedDB.
- `site-settings.js` — the settings panel. Two kinds of change, two paths:
  - **Appearance** (font, loading copy, season effect, wind strength, away-title delay, navigation
    spacing, easter-egg hints and the sealed letter) applies **instantly**: the panel
    auto-saves `settings.json` on the `site-settings` branch, and every page reads it
    through `runtime-settings.js` (GitHub contents API, cached in localStorage and
    applied from the head script before first paint). Nothing here needs a rebuild. A
    quiet background commit later syncs the same values into `_data/site_ui.yml` /
    `_data/eggs.yml` on `main` so the built-in fallback catches up (used when the API
    is unreachable, e.g. mainland China, and on a visitor's very first load).
  - **Structure** (showing/hiding sections, creating a section) changes generated
    pages, so it still goes through "保存并发布" as a commit to `main`.
    Anything new that is purely presentational should join the first path: add it to
    `sanitize()` in `runtime-settings.js` (allow-list: the file is public and only the
    owner can write it, but pages still trust only known fields and values), to
    `liveSettingsFromForm()` / `adoptLiveSettings()` in `site-settings.js`, and keep a
    baked default in `_data/site_ui.yml` with a check in `validate_content.py`.
- `spark-writer.js` + `spark-vault-client.js` — the Spark flow, which uses a
  _different_ credential path (GitHub App + opaque encrypted session) and never
  touches the public repo directly.
- `deployment-monitor.js` — follows the Actions run for the commit just made.

## Out-of-repo services

Three services live in this repo but are excluded from the Jekyll build. The
first two run on the owner's Tencent Cloud server:

- `magic-search/server.py` — semantic ranking over the build-time index.
  `_plugins/magic_search_generator.rb` generates `assets/search/index-zh.json`
  at build time; the browser runs local BM25 and merges remote rankings when
  available, so search must degrade gracefully when the service is offline.
- `spark-vault/` — zero-knowledge store for private Spark entries, committing
  ciphertext to a separate private repository. Read `spark-vault/README.md`
  before touching anything in it; its security boundary (per-note data keys,
  passphrase + passkey wrapping, the decoy quick gate) is deliberate.
- `letter-mailer/` — a Cloudflare Worker (not Tencent: mainland servers cannot
  reach Gmail) that emails the six-digit PIN for the homepage letter easter egg
  after checking the secret phrase. Gmail credentials, the phrase and the PIN
  live only in Worker secrets; see `letter-mailer/README.md`.

## Performance plumbing

- `_plugins/async_external_styles.rb` rewrites the built HTML: third-party
  stylesheets load asynchronously (with a `<noscript>` fallback), Google Fonts is
  replaced by a `<meta>` that `site-preferences.js` loads only for fonts that need
  it, and MathJax becomes `async` and is moved after `mathjax-setup.js`. Never add
  a render-blocking or synchronous third-party resource back to `<head>`.
- Icon fonts (Font Awesome, Academicons, Scholar Icons), vanilla-back-to-top and the Latin
  heading serif are self-hosted in `assets/third-party/<name>-<version>/`, wired through
  `_config.yml` `third_party_libraries` and `_layouts/default.liquid`. Do not name the directory
  `vendor` (`.gitignore` swallows it). Upgrading means a new directory plus the `?v=` in the
  config URL. The easter-egg fonts still come from jsDelivr and fall back to system fonts.
- Font Awesome ships as a **subset** of the icons the site uses (`css/subset.min.css` +
  `webfonts/*-subset.woff2`, ~13 KB instead of ~320 KB). After using a new `fa-…` icon, build and
  run `python3 scripts/subset_fontawesome.py` (needs `pip install fonttools brotli`; it also
  rewrites the `?v=` in `_config.yml`). `check_built_site.py` fails on icons missing from the subset.
- Noto Serif SC (headings) is a self-hosted **subset** of the characters the built site renders in
  the serif (`assets/fonts/noto-serif-sc/`, generated by `scripts/subset_serif_font.py`). Its
  `@font-face` is declared after the jsDelivr unicode-range slices, so new characters (a new post
  title) still render from the CDN until the script is rerun; `check_built_site.py` prints how
  many are pending. Rerun it after publishing posts with new title characters.
- `_plugins/unused_icon_styles.rb` drops the Academicons / Scholar Icons stylesheets from pages
  that use none of their classes; `_plugins/image_aspect_ratio.rb` adds `aspect-ratio` (read from
  the image file) to local `<img>`s without numeric width/height to prevent layout shift;
  `_plugins/css_bundles.rb` merges adjacent same-origin head stylesheets into
  `/assets/css/bundles/<md5>.css` (only strictly adjacent ones, so cascade order is unchanged;
  links with `id`/`media`/`data-*` are left alone). Blocking stylesheets went from 13 to ~5.
- Non-critical stylesheets load with `media="print" data-async-style` (eggs.css, external CSS);
  the CSP plugin's delegated listener flips them to `all` once loaded.
- A CSP `<meta>` stops Chrome's preload scanner, so every parser-blocking script used to cost one
  round trip in series (≈4 s DOMContentLoaded at GitHub Pages latency, and the page loader stays up
  until DOMContentLoaded). `_plugins/preload_hints.rb` therefore writes `<link rel="preload">` for
  the page's same-origin stylesheets and scripts at the top of `<head>`. Do not "fix" this by making
  the body scripts `defer`: `function.js` (hero reveal) and `site-preferences.js` (font) must run
  before first paint, otherwise the page paints fully and then flashes.
- `eggs.js` times the "在等你回来" tab title in `away-timer-worker.js`: main-thread timers in a
  background tab are aligned to ~1 s, so a 0.5 s setting would show after 1 s. It must stay a
  same-origin file (the site CSP allows workers only from `'self'`) and the
  code falls back to a plain timer if the Worker cannot start.
- `deploy/nginx/fanyuchen.com.cn.conf` caches any `/assets/…?v=<hash>` URL for a year
  (`immutable`); URLs without `?v=` are revalidated. The file is applied to the server by hand,
  CI does not deploy it.
- `_layouts/default.liquid` carries Speculation Rules (hover prerender of site
  links); `navigation-performance.js` keeps hover prefetch for other browsers and
  registers the Service Worker.
- `sw.js` (root, Liquid front matter, excluded from Prettier) caches versioned
  `/assets/…?v=` files cache-first, other `/assets/` files stale-while-revalidate,
  and site pages network-first with a 0.6 s fallback to cache, and pre-fetches the navbar pages into the page cache after load. It only touches
  routes listed at build time, so other projects under the same origin
  (`/contrail/` …) are untouched. Emergency stop: set `KILL_SWITCH = true` and
  deploy; per-browser debugging: `?sw=off` / `?sw=on`.

## Deployment

Pushing to `main` builds once and deploys to two targets: GitHub Pages, and a
Tencent Cloud mirror at `fanyuchen.com.cn` published as an atomic symlink swap
and then verified by comparing the commit SHA in `/healthz.json`. The mirror job
is `continue-on-error`; a green Pages deploy does not prove the mirror updated.
