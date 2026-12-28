# Migration tracker: old Hugo site to the new site

Status: **done** = content now lives in ``; **next** = planned, not yet moved; **keep** = stays in the root as-is; **drop** = not migrated; **check** = needs a look.
**Cutover done (2026-12-12):** the contents of `` now live at the repo root, so `index.html` is the landing page. Old Hugo files were deleted; a full backup is at `..\malaydhamelia.github.io-backup-2026-12-12.zip` (outside the repo). Paths below are relative to the repo root; "new" paths are the final locations.

## Content

| # | Old location | New location | Status | Notes |
|---|---|---|---|---|
| 1 | `publications/index.html` | `content/work/publications.md` | **done** | Four papers, 2015-2019. |
| 2 | `about/index.html` reading lists | `content/about/bookmarks.md` | **done** | Six bookmarks replace the samples. Authors for Lost Garden (Daniel Cook) and Ribbonfarm (Venkatesh Rao) were added by me; check them. |
| 3 | `about/index.html` prose | none | **drop** | New `about/original.md` (faculty voice) kept as decided. |
| 4 | `about/` margin notes (colophon, workspace) | none | **drop** | Left out as decided. `colophon/` and `workspace/` stay in the root. |
| 5 | `now/index.html` | `content/posts/now-2021.md` | **done** | Archived as a post. **Date 2021-01-01 is a guess**; correct it in the file and `posts.json`. `content/about/now.md` is still the placeholder. |
| 6 | `2020/07/20/now-no.1` | `content/posts/now-no-1.md` | **done** | |
| 7 | `2018/08/26/is-behaviour-change-a-wicked-problem` | `content/posts/is-behaviour-change-a-wicked-problem.md` | **done** | 13 margin notes. |
| 8 | `2020/07/29/resources-to-hack-the-research-workflow` | `content/posts/resources-to-hack-the-research-workflow.md` | **done** | Changelog is a code block. |
| 9 | `bfm/aeon-laughter` | `content/posts/laughter-is-vital.md` | **done** | Tagged `bfm`. |
| 10 | `play/mouse-anxiety` | none | **drop** | Removed at your request (was migrated, then deleted). |
| 11 | `play/ad-ventura` | `content/projects/ad-ventura.md` | **done** | Two images downloaded to `assets/img/ad-ventura/`. The Garrett model image is still hotlinked from researchgate (download blocked, 403). Links to `depository_/` in the root. |
| 12 | `play/kasa_kaay` | `content/projects/kasa-kaay.md` | **done** | Image copied. Duplicate `2020/08/02/kasa-kaay` and `कसं-काय` not migrated separately. |
| 13 | `play/amabie` | `content/projects/amabie.md` | **done** | The embedded tweet became a quote. The Wikipedia image is still hotlinked (download got 400, then 429 rate-limited). |
| 14 | `play/love-death-robots` | `content/projects/love-death-robots.md` | **done** | `inspi.jpg` is **missing from the repo**, so the image reference is broken. Links to `LDR/` in the root. |
| 15 | `play/vyartha` | `content/projects/vyartha.md` | **done** | Three images copied. |
| 16 | `play/idc_gj` | `content/projects/research-from-idc.md` | **done** | Flourish embeds replaced by links. |
| 17 | `2020/02/29/visualisations-of-research-from-idc` | none | **drop** | Only a Flourish embed; covered by row 16. |
| 18 | `2017/10/15/hello-tuftesque` | none | **drop** | Hugo theme demo post. |
| 19 | `post/2015-07-23-r-rmarkdown_files/` | none | **drop** | Figure for a demo post. |
| 20 | `work/`, `publications/auto*`, `play/auto*`, `work/auto*` | none | **drop** | Lorem Ipsum stubs. |
| 21 | `page/about` ("About This Site") | none | **check** | Not read yet; may belong in `content/about/website.md`. |
| 22 | `MalayResume.pdf` | none | **later** | Removed for now at your request. The original stays in the root. |
| 23 | `index.html` (old landing) | `index.html` | **done** | Replaced by the new landing page at cutover. |

Image paths in migrated Markdown are written `../../assets/img/...` because the site resolves them relative to the `.md` file.

## Registries

| File | Change |
|---|---|
| `content/posts.json` | 5 entries added (rows 5-9). Samples kept. |
| `content/projects.json` | 6 entries added (rows 11-16). Sample kept. |

## Left in the root

| Old location | Status | Notes |
|---|---|---|
| `tiddlies/` (5 TiddlyWiki files) | **keep** | Self-contained apps; `microBlog.html` may feed `content/microblog.md` later. |
| `inlacs/`, `depository_/`, `repository_/`, `temp_inlacs/`, `LDR/`, `annual-online-roast/`, `colophon/`, `workspace/` | **keep** | Standalone pages; the new project pages link to some of them with root-relative paths. |
| `play/` (the original pages) | **keep for now** | Needed for the interactive pieces. Decide at cutover. |
| `tags/`, `categories/`, `page/`, `index.xml`, `sitemap.xml` | **deleted** | Hugo-generated. |
| `busy.json`, `scripts/update-busy.mjs`, `.github/workflows/update-busy.yml` | **keep** | Live calendar automation. The placeholder copies that were in `new/calendar/` were dropped; `assets/js/calendar.js` reads the root `/busy.json`. |

## Open items

1. Preview in the browser (`serve.ps1`) and check every migrated page, especially footnotes and margin images.
2. Fix the date for `now-2021`.
3. Find or drop `inspi.jpg` for Love, Death and Robots.
4. Two images are still hotlinked: Garrett model (researchgate, blocked) and Amabie (Wikimedia, rate-limited). Save them by hand into `assets/img/`, or let me retry later.
5. Résumé: add it and link it from the About page later.
6. Decide what to do with the root-relative link `/LDR/` at cutover.

## Deleted at cutover (all recoverable from the backup zip)

| What | Why |
|---|---|
| `2017/`, `2018/`, `2020/`, `post/`, `play/`, `bfm/`, `work/`, `publications/`, `about/`, `now/`, `page/`, `tags/`, `categories/` | Hugo output; migrated or dropped as listed above. |
| `colophon/`, `workspace/` | Hugo pages; left out of the new site as decided. |
| `css/`, `hugo-tufte-override.css` | Hugo Tufte theme. |
| `images/`, root `.jpg`/`.png` (`JaiMA`, `logo`, `m`, `m2`, `m3`, `jaiMa`, `space`, `amabiko`, `rough_domain`, `collating-12`, `DesignDimensions`, `_theSacred*`, `_theScared`) | Hugo-era images; the ones in use were copied to `assets/img/`. |
| `sketch.js`, `sketch2.js`, `sketch3.js` | p5 sketches for the old play pages. |
| old `index.html`, `index.xml`, `sitemap.xml`, `404.html` | Hugo-generated. The site has no custom 404 page now. |