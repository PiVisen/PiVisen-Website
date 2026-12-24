# PiVisen AI website

The company website for **PiVisen AI** — live at <https://pivisen.com>, hosted on Vercel.

Plain HTML, CSS and JavaScript. No framework and no build step: Vercel publishes the files exactly as they are in this repository. Every push to `main` goes live; every pull request gets a preview link.

## Files at a glance

| Path | What it is |
|---|---|
| `index.html`, `services.html`, `projects.html` (PiLENS), `technologies.html`, `about.html`, `contact.html` | The main pages. Clean URLs: `/services`, `/projects`, … |
| `blog.html` | Blog index (`/blog`) with featured post, categories and search |
| `blog/<slug>.html` | One file per article (`/blog/<slug>`) |
| `blog/_template.html` | Copy this to start a new article (it is not published) |
| `privacy.html` | Privacy notice (`/privacy`), linked from the footer and the contact form |
| `404.html` | "Page not found" page |
| `assets/css/style.css` | All styles, in 18 numbered sections listed at the top of the file. Colours, fonts and spacing are variables in section 2 |
| `assets/js/main.js` | Menu, back-to-top button, scroll reveal, contact form, blog search, 3D tilt, video button (numbered sections) |
| `assets/js/town.js` | The living 3D town behind the first screen of every page (own WebGL 2 engine, no library) |
| `assets/js/home.js` | The sentence and place buttons of the home page story |
| `assets/town/v1/` | The town, its baked day and night light, and the people (made in Blender, see `tools/3d/README.md`) |
| `assets/images/` | Images (WebP), icons (`icons.svg`), logo and favicons |
| `assets/video/` | The pitch video on the PiLENS page and its captions |
| `tools/partials/` | The shared header, footer and blog-post layout |
| `tools/update_site.py` | Helper that copies the header/footer into every page and rebuilds the blog lists, `feed.xml` and `sitemap.xml` |
| `sitemap.xml`, `feed.xml`, `robots.txt`, `site.webmanifest` | SEO files (sitemap and feed are generated) |
| `vercel.json` | Clean URLs, cache and security headers, `/products` → `/projects` redirect |
| `AUDIT.md`, `CHANGES.md` | Review of the old site and the list of removed claims |

## How to edit text

1. Open the page in any editor (VS Code, or the pencil icon on GitHub).
2. Change the words between the tags, e.g. `<p>Your new sentence.</p>`. Keep the tags themselves.
3. If you change a page's main topic, also update its `<title>` (max 60 characters) and `<meta name="description">` (max 160 characters) at the top.
4. Commit to a branch and open a pull request — Vercel posts a preview link so you can check before merging.

**Header and footer:** they are identical on every page. Edit `tools/partials/header.html` or `tools/partials/footer.html`, then run `python3 tools/update_site.py` to copy the change into every page. (If you can't run Python, edit the same block in every `.html` file — it sits between `<!-- @header -->` and `<!-- /@header -->`.)

**After changing CSS, JS or icons, always run `python3 tools/update_site.py`.** It adds a new version number (`?v=...`) to the `style.css`, the scripts, `icons.svg` and the picture links on every page. Without it, visitors' browsers may keep showing the old design.

**Honesty rule:** only publish numbers, clients and results we can prove. See `CHANGES.md`.

**Common edits on the home page (`index.html`):**
- *The story*: five chapters (`<section class="chapter" data-chapter="...">`), each with its own camera view in `VIEWS` in `assets/js/town.js`.
- *The sentences*: the three `.ask` buttons in the `rule` chapter. Each one plays a scene in the town, so change the words only if the scene still fits.
- *The places*: the six `.place` buttons in the `day` chapter. Each one flies to a building.
- *Core values*: the "Our core values" section. Keep it in step with the values on `about.html`.
- *FAQ*: each question is a `<details class="faq-item">`. If you change a question, update the matching entry in the `FAQPage` JSON-LD at the top of the file.

**The 3D town:** every page shows a still picture first (`assets/images/town/`). The moving town loads after the page is ready, and stays off for visitors who prefer reduced motion or save data, and on computers without WebGL 2. Visitors can pause it with the round button. If you change files in `assets/town/v1/`, put them in a new folder (`v2`) and change the path at the top of `town.js`, because browsers keep these files for a year. Add `#3d` to an address to start the town at once while testing.

**Tilt:** any element with `data-tilt` leans towards the mouse; this is switched off for visitors who prefer reduced motion.

**Colours and fonts:** change the variables at the top of `assets/css/style.css` (for example `--accent`). Everything else follows.

**Contact form:** it sends through EmailJS (service `service_ll6ox79`, template `template_bc0wtu9`). The settings are at the top of section 4 in `assets/js/main.js`. Each message includes these template variables: `from_name`, `from_email`, `subject`, `message` (and the same values as `user_name`, `user_email`, `project_type`, `project_details`, plus `company` and `reply_to`).

## How to add a blog post

You need Python 3 (already installed on macOS and Linux; on Windows install it from python.org).

1. **Copy the template.** Duplicate `blog/_template.html` and rename it to the web address you want, using lowercase words and hyphens, e.g. `blog/ai-for-pharmacies.html` → `https://pivisen.com/blog/ai-for-pharmacies`.
2. **Fill in the POST DETAILS block** at the top of the file:

   ```json
   {
     "title": "How AI helps pharmacies protect stock",
     "seoTitle": "AI for Pharmacies | PiVisen AI",
     "summary": "One or two sentences, under 160 characters.",
     "date": "2026-11-02T09:00:00+05:00",
     "author": "PiVisen AI Team",
     "category": "Security",
     "readingTime": 4,
     "cover": "/assets/images/blog/cover-ai-camera-alerts.webp",
     "coverAlt": "What the cover image shows"
   }
   ```

   * `category` must be one of: `AI`, `Computer Vision`, `Edge AI`, `Security`, `Software`, `Company News`.
   * `author` can be `PiVisen AI Team`, `Huzaifa Asad`, `M Tauqeer Zafar` or `Manaheel Hashim` (the author box updates automatically).
   * **Delete the line `"draft": true`** when the post is ready to publish. Drafts are hidden from the blog, feed and sitemap.
   * Optional: `"featured": true` shows the post at the top of the blog page; `"updated"` (a date) marks a later edit; `"ctaTitle"` / `"ctaText"` change the box at the end.
3. **Write the article** between `<!-- @body ... -->` and `<!-- /@body -->`. Use `<h2>` for section headings (they become the "On this page" list), `<p>` for paragraphs, `<ul><li>` for lists. `<p class="callout">` makes a highlighted box.
4. **Cover image (optional):** add three files to `assets/images/blog/`: `cover-name.webp` (1200×675), `cover-name-640.webp` (640×360) and `cover-name.jpg` (1200×675, the picture people see when the link is shared on LinkedIn or WhatsApp). No stock photos of real people. If a photo is not our own, add it to `credits.html`.
   **Photos inside the article (optional):** save them the same way as `photo-name.webp` and `photo-name-640.webp`, then use:

   ```html
   <figure>
     <div class="figure-media"><img src="/assets/images/blog/photo-name.webp" srcset="/assets/images/blog/photo-name-640.webp 640w, /assets/images/blog/photo-name.webp 1200w" sizes="(min-width: 768px) 720px, 100vw" width="1200" height="675" alt="What the photo shows" loading="lazy" /></div>
     <figcaption>One short sentence.</figcaption>
   </figure>
   ```
5. **Run the helper** from the repository folder:

   ```bash
   python3 tools/update_site.py
   ```

   It builds the full page (SEO tags, structured data, share buttons, related posts, previous/next) and updates `blog.html`, the home page's latest articles, `feed.xml` and `sitemap.xml`. It tells you if a field is missing or a title/summary is too long.
6. **Commit and open a pull request.** Check the Vercel preview, then merge.

## Security headers

`vercel.json` sends a strict Content-Security-Policy and other security headers with every page. The browser only runs scripts, styles, fonts and images from pivisen.com itself, and the contact form may only send to EmailJS. Two rules follow from that:

- **No inline `style="..."` attributes.** The browser ignores them. Add a class in `style.css` instead.
- **No new inline `<script>` code.** Put it in a `.js` file under `assets/js/`. The one inline line in each page's `<head>` is allowed by its hash.

`python3 tools/update_site.py` checks every page for both and tells you what to fix. If you add something from another site (a video, a map, a chat widget or analytics), its address must be added to the policy in `vercel.json`, or the browser will block it.

## Run it locally

Any static server works, e.g. `npx serve .` then open <http://localhost:3000>. Note: clean URLs such as `/about` need a server that maps them to `about.html` (`npx serve` does this).
