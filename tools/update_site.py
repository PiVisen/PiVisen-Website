#!/usr/bin/env python3
"""
PiVisen AI — site helper (Python 3.8+, standard library only).

The website is plain HTML. Vercel serves the files exactly as they are in
the repository; nothing has to run before a deploy. This helper only saves
copy-and-paste work when you change shared parts or add a blog post:

  1. Copies tools/partials/header.html and footer.html into every page
     (between the <!-- @header --> and <!-- @footer --> markers) and marks
     the current page in the menu.
  2. Rebuilds every blog post in blog/ from its "POST DETAILS" block and its
     article body, using tools/partials/post.html as the layout
     (SEO tags, JSON-LD, contents list, related posts, previous/next).
  3. Rebuilds the post list on blog.html, the "Latest articles" on the home
     page, feed.xml (RSS) and sitemap.xml.
  4. Adds a version (?v=...) to the CSS, the scripts, icons.svg, the blog
     images and the 3D pictures (assets/scene/ has one version for the
     whole folder; the scripts read it from <body data-v="...">), so
     visitors always get the latest files after a change.
  5. Checks every page against the Content-Security-Policy in vercel.json:
     an inline <script> must have its hash listed there, and inline
     style="..." attributes are not allowed (the browser would block them).

Run it after every change to CSS, JS or icons, not only for blog posts.

Run it from the repository root:
    python3 tools/update_site.py
"""
import base64
import datetime as dt
import hashlib
import html
import json
import re
import subprocess
import sys
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://pivisen.com"
PARTIALS = ROOT / "tools" / "partials"
BLOG_DIR = ROOT / "blog"
CATEGORIES = ["AI", "Computer Vision", "Edge AI", "Security", "Software", "Company News"]
PAGES = [  # (file, url path) in the order they appear in the sitemap
    ("index.html", "/"),
    ("services.html", "/services"),
    ("projects.html", "/projects"),
    ("technologies.html", "/technologies"),
    ("about.html", "/about"),
    ("blog.html", "/blog"),
    ("contact.html", "/contact"),
    ("privacy.html", "/privacy"),
    ("credits.html", "/credits"),
]
AUTHORS = {
    "PiVisen AI Team": {
        "type": "Organization",
        "image": "/assets/images/logo-mark.webp",
        "bio": "PiVisen AI is a technology start-up from Bahawalpur, Pakistan. We build AI products and software for businesses, including computer vision, edge AI and cloud AI systems.",
        "link": "/about",
        "link_text": "Meet the team",
    },
    "Huzaifa Asad": {
        "type": "Person",
        "image": "/assets/images/team-huzaifa-asad-small.webp",
        "bio": "Founder & CEO of PiVisen AI. AI and ML engineer who leads product architecture and machine learning work.",
        "link": "https://www.linkedin.com/in/huzaifaasad10/",
        "link_text": "Huzaifa on LinkedIn",
    },
    "M Tauqeer Zafar": {
        "type": "Person",
        "image": "/assets/images/team-tauqeer-zafar-small.webp",
        "bio": "Co-Founder & CTO of PiVisen AI. Python and full-stack engineer who leads cloud and backend systems.",
        "link": "https://www.linkedin.com/in/tauqeerzafar10/",
        "link_text": "Tauqeer on LinkedIn",
    },
    "Manaheel Hashim": {
        "type": "Person",
        "image": "/assets/images/team-manaheel-hashim-small.webp",
        "bio": "Co-Founder & CRO of PiVisen AI. Works on AI research and development, from testing new models to building prototypes.",
        "link": "https://www.linkedin.com/in/manaheel-hashim-319425422/",
        "link_text": "Manaheel on LinkedIn",
    },
}
REQUIRED = ["title", "summary", "date", "author", "category", "readingTime", "cover", "coverAlt"]
ICON = '<svg class="icon" aria-hidden="true"><use href="/assets/images/icons.svg#{0}"></use></svg>'

errors = []


def esc(text):
    return html.escape(str(text), quote=True)


def read(path):
    return path.read_text(encoding="utf-8")


def write_if_changed(path, text):
    if path.suffix == ".html":
        text = apply_versions(text)
    if not path.exists() or read(path) != text:
        path.write_text(text, encoding="utf-8")
        print("  updated", path.relative_to(ROOT))


def replace_region(text, name, content, path):
    """Replace everything between <!-- @name --> and <!-- /@name -->."""
    pattern = re.compile(r"(<!-- @%s(?:[\s:][^>]*)?-->)(.*?)(<!-- /@%s -->)" % (re.escape(name), re.escape(name)), re.S)
    if not pattern.search(text):
        errors.append("%s: missing <!-- @%s --> markers" % (path.relative_to(ROOT), name))
        return text
    return pattern.sub(lambda m: m.group(1) + "\n" + content.rstrip() + "\n" + m.group(3), text, count=1)


def git_date(path):
    try:
        out = subprocess.run(["git", "log", "-1", "--format=%cs", "--", str(path)], cwd=ROOT,
                             capture_output=True, text=True, timeout=10).stdout.strip()
        return out or dt.date.today().isoformat()
    except Exception:
        return dt.date.today().isoformat()


def parse_date(value):
    d = dt.datetime.fromisoformat(value)
    if d.tzinfo is None:
        d = d.replace(tzinfo=dt.timezone(dt.timedelta(hours=5)))  # Pakistan time
    return d


def human_date(d):
    return "%d %s %d" % (d.day, d.strftime("%B"), d.year)


def slugify(text):
    text = re.sub(r"<[^>]+>", "", text).lower()
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return text or "section"


# --------------------------------------------------------------------------
# 0. Cache busting: add ?v=<content hash> to CSS, JS, the icon sprite and
#    the content images so browsers always load the new file after a change.
# --------------------------------------------------------------------------
VERSIONED = ["assets/css/style.css", "assets/js/main.js", "assets/js/roll.js", "assets/js/deck.js", "assets/js/flight.js", "assets/js/people.js", "assets/js/film.js", "assets/js/home.js", "assets/js/photo3d.js", "assets/images/icons.svg", "assets/images/pitch-video-poster.webp"]
VERSIONED_IMAGES = ["assets/images/blog/cover-*.webp", "assets/images/blog/photo-*.webp"]
SCENE = "assets/scene"
POST_DATA = re.compile(r'(<script type="application/json" id="post-data">.*?</script>)', re.S)


_scene = []


def scene_version():
    """One version for all 3D pictures: they belong together."""
    if not _scene:
        h = hashlib.sha1()
        for f in sorted((ROOT / SCENE).rglob("*")):
            if f.is_file():
                h.update(f.relative_to(ROOT).as_posix().encode() + hashlib.sha1(f.read_bytes()).digest())
        _scene.append(h.hexdigest()[:10])
    return _scene[0]


def asset_versions():
    files = [ROOT / rel for rel in VERSIONED]
    files += [f for pattern in VERSIONED_IMAGES for f in sorted(ROOT.glob(pattern))]
    out = {}
    for f in files:
        if f.exists():
            out["/" + f.relative_to(ROOT).as_posix()] = hashlib.sha1(f.read_bytes()).hexdigest()[:10]
    return out


def apply_versions(text):
    # The post-data block keeps plain paths: it is the source the posts are built from.
    parts = POST_DATA.split(text)
    versions = asset_versions()
    for i in range(0, len(parts), 2):
        for path, ver in versions.items():
            parts[i] = re.sub(re.escape(path) + r"(\?v=[0-9a-f]+)?", path + "?v=" + ver, parts[i])
        parts[i] = re.sub(r"(/assets/scene/[\w/-]+\.(?:webp|avif))(\?v=[0-9a-f]+)?", lambda m: m.group(1) + "?v=" + scene_version(), parts[i])
        parts[i] = re.sub(r'(<body[^>]* data-v=")[^"]*"', lambda m: m.group(1) + scene_version() + '"', parts[i])
    return "".join(parts)


# --------------------------------------------------------------------------
# 1. Shared header and footer
# --------------------------------------------------------------------------
def apply_partials(path, text):
    header = read(PARTIALS / "header.html")
    footer = read(PARTIALS / "footer.html")
    m = re.search(r'<body[^>]*data-page="([^"]*)"', text)
    page = m.group(1) if m else ""
    if page:
        header = header.replace('data-nav="%s"' % page, 'data-nav="%s" aria-current="page"' % page)
    text = replace_region(text, "header", header, path)
    text = replace_region(text, "footer", footer, path)
    return text


# --------------------------------------------------------------------------
# 2. Blog posts
# --------------------------------------------------------------------------
def load_post(path):
    text = read(path)
    m = re.search(r'<script type="application/json" id="post-data">(.*?)</script>', text, re.S)
    if not m:
        errors.append("%s: no POST DETAILS block found" % path.relative_to(ROOT))
        return None
    try:
        data = json.loads(m.group(1))
    except json.JSONDecodeError as e:
        errors.append("%s: the POST DETAILS block is not valid JSON (%s). Check commas and quotes." % (path.relative_to(ROOT), e))
        return None
    body_m = re.search(r"<!-- @body[^>]*-->(.*?)<!-- /@body -->", text, re.S)
    if not body_m:
        errors.append("%s: missing <!-- @body --> markers" % path.relative_to(ROOT))
        return None
    missing = [k for k in REQUIRED if not data.get(k)]
    if missing:
        errors.append("%s: missing fields %s" % (path.relative_to(ROOT), ", ".join(missing)))
        return None
    if data["category"] not in CATEGORIES:
        errors.append("%s: category must be one of %s" % (path.relative_to(ROOT), ", ".join(CATEGORIES)))
    slug = path.stem
    body = body_m.group(1).strip("\n")
    words = len(re.sub(r"<[^>]+>", " ", body).split())
    d = parse_date(data["date"])
    upd = parse_date(data.get("updated") or data["date"])
    return {
        "path": path, "slug": slug, "data": data, "body": body, "words": words,
        "date": d, "updated": upd, "url": "%s/blog/%s" % (SITE, slug), "draft": bool(data.get("draft")),
    }


def add_heading_ids(body):
    seen = set()
    toc = []

    def fix(m):
        attrs, inner = m.group(1), m.group(2)
        idm = re.search(r'id="([^"]+)"', attrs)
        hid = idm.group(1) if idm else slugify(inner)
        base, n = hid, 2
        while hid in seen:
            hid, n = "%s-%d" % (base, n), n + 1
        seen.add(hid)
        toc.append((hid, re.sub(r"<[^>]+>", "", inner).strip()))
        if idm:
            return m.group(0)
        return '<h2 id="%s"%s>%s</h2>' % (hid, attrs, inner)

    body = re.sub(r"<h2([^>]*)>(.*?)</h2>", fix, body, flags=re.S)
    return body, toc


def widths(cover):
    """The srcset of a cover: 640 and 1200 wide, and a large one for big or very sharp screens where it exists."""
    out = "{0} 640w, {1} 1200w".format(cover.replace(".webp", "-640.webp"), cover)
    large = cover.replace(".webp", "-2400.webp")
    f = ROOT / large.lstrip("/")
    if f.exists():
        head = f.read_bytes()[:30]
        wide = int.from_bytes(head[26:28], "little") & 0x3FFF if head[12:16] == b"VP8 " else 2400
        out += ", {0} {1}w".format(large, wide)
    return out


def post_card(p, heading="h3", lazy=True, featured=False):
    """One article card. On the blog page the featured article already has its own big card,
    so its small card starts hidden; main.js shows it when a visitor searches or filters."""
    d = p["data"]
    search = " ".join([d["title"], d["summary"], d["category"]]).lower()
    cover = d["cover"]
    small = cover.replace(".webp", "-640.webp")
    return """            <article class="post-card" data-post{feat} data-category-name="{cat}" data-search="{search}">
              <div class="post-cover"><img src="{small}" srcset="{set}" sizes="(min-width: 1000px) 400px, (min-width: 640px) 50vw, 100vw" width="640" height="360" alt="{alt}"{lazy} /></div>
              <div class="post-card-body">
                <span class="tag">{cat}</span>
                <{h}><a class="stretched" href="/blog/{slug}">{title}</a></{h}>
                <p>{summary}</p>
                <div class="post-meta"><span><time datetime="{iso}">{date}</time></span><span>{rt} min read</span></div>
              </div>
            </article>""".format(
        cat=esc(d["category"]), search=esc(search), small=small, set=widths(cover), alt=esc(d["coverAlt"]),
        feat=" data-featured-copy hidden" if featured else "", lazy=' loading="lazy"' if lazy else "", h=heading, slug=p["slug"], title=esc(d["title"]),
        summary=esc(d["summary"]), iso=p["date"].isoformat(), date=human_date(p["date"]), rt=d["readingTime"])


def share_image(cover):
    """The JPG copy of a cover, for link previews: LinkedIn does not say that it reads WebP."""
    jpg = cover.replace(".webp", ".jpg")
    if (ROOT / jpg.lstrip("/")).exists():
        return SITE + jpg
    print("  note: add %s so that the picture shows when the link is shared." % jpg.lstrip("/"))
    return SITE + cover


def org_ref():
    return {"@type": "Organization", "@id": SITE + "/#organization", "name": "PiVisen AI",
            "url": SITE + "/", "logo": {"@type": "ImageObject", "url": SITE + "/assets/images/logo.png", "width": 512, "height": 512}}


def render_post(p, posts):
    d = p["data"]
    layout = read(PARTIALS / "post.html")
    body, toc = add_heading_ids(p["body"])
    author = AUTHORS.get(d["author"], AUTHORS["PiVisen AI Team"])
    published = [q for q in posts if not q["draft"]]
    idx = next((i for i, q in enumerate(published) if q["slug"] == p["slug"]), None)

    # previous = older post, next = newer post (list is newest first)
    prev_next = []
    if idx is not None and idx + 1 < len(published):
        q = published[idx + 1]
        prev_next.append('                <a class="prev" href="/blog/%s"><span class="label">%s Previous article</span><span class="title">%s</span></a>'
                         % (q["slug"], ICON.format("arrow-left"), esc(q["data"]["title"])))
    else:
        prev_next.append("                <span></span>")
    if idx is not None and idx > 0:
        q = published[idx - 1]
        prev_next.append('                <a class="next" href="/blog/%s"><span class="label">Next article %s</span><span class="title">%s</span></a>'
                         % (q["slug"], ICON.format("arrow-right"), esc(q["data"]["title"])))

    others = [q for q in published if q["slug"] != p["slug"]]
    related = [q for q in others if q["data"]["category"] == d["category"]] + [q for q in others if q["data"]["category"] != d["category"]]
    related_html = "\n".join(post_card(q) for q in related[:3])

    cover_abs = SITE + d["cover"]
    author_ld = {"@type": author["type"], "name": d["author"]}
    if author["type"] == "Organization":
        author_ld = {"@type": "Organization", "@id": SITE + "/#organization", "name": "PiVisen AI", "url": SITE + "/"}
    else:
        author_ld["url"] = author["link"]
    jsonld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "BlogPosting",
                "@id": p["url"] + "#article",
                "headline": d["title"],
                "description": d["summary"],
                "image": {"@type": "ImageObject", "url": cover_abs, "width": 1200, "height": 675},
                "datePublished": p["date"].isoformat(),
                "dateModified": p["updated"].isoformat(),
                "author": author_ld,
                "publisher": org_ref(),
                "mainEntityOfPage": {"@type": "WebPage", "@id": p["url"]},
                "articleSection": d["category"],
                "wordCount": p["words"],
                "timeRequired": "PT%dM" % int(d["readingTime"]),
                "inLanguage": "en",
                "isPartOf": {"@type": "Blog", "@id": SITE + "/blog#blog"},
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
                    {"@type": "ListItem", "position": 2, "name": "Blog", "item": SITE + "/blog"},
                    {"@type": "ListItem", "position": 3, "name": d["title"], "item": p["url"]},
                ],
            },
        ],
    }
    seo_title = d.get("seoTitle") or d["title"]
    if len(seo_title) > 60:
        print("  note: %s title is %d characters; add a shorter \"seoTitle\" (max 60)." % (p["slug"], len(seo_title)))
    if len(d["summary"]) > 160:
        print("  note: %s summary is %d characters; Google shows about 160." % (p["slug"], len(d["summary"])))
    est = max(1, round(p["words"] / 200))
    if abs(est - int(d["readingTime"])) > 1:
        print("  note: %s has %d words; readingTime %s could be %d." % (p["slug"], p["words"], d["readingTime"], est))

    values = {
        "data_json": json.dumps(d, indent=2, ensure_ascii=False),
        "seo_title": esc(seo_title),
        "title": esc(d["title"]),
        "title_attr": esc(d["title"]),
        "summary": esc(d["summary"]),
        "summary_attr": esc(d["summary"]),
        "robots": "noindex, follow" if p["draft"] else "index, follow, max-image-preview:large",
        "url": p["url"],
        "url_enc": urllib.parse.quote(p["url"], safe=""),
        "wa_text": urllib.parse.quote("%s %s" % (d["title"], p["url"]), safe=""),
        "cover": d["cover"],
        "cover_small": d["cover"].replace(".webp", "-640.webp"),
        "share_abs": share_image(d["cover"]),
        "cover_alt_attr": esc(d["coverAlt"]),
        "date_iso": p["date"].isoformat(),
        "updated_iso": p["updated"].isoformat(),
        "date_human": human_date(p["date"]),
        "category": esc(d["category"]),
        "category_url": urllib.parse.quote(d["category"]),
        "reading_time": str(d["readingTime"]),
        "author": esc(d["author"]),
        "author_image": author["image"],
        "author_bio": esc(author["bio"]),
        "author_link": author["link"],
        "author_link_text": esc(author["link_text"]),
        "cta_title": esc(d.get("ctaTitle") or "Have a project in mind?"),
        "cta_text": esc(d.get("ctaText") or "Tell us what you want to build. We will reply by email with honest next steps."),
        "toc": "\n".join('                  <li><a href="#%s">%s</a></li>' % (hid, esc(t)) for hid, t in toc),
        "body": body,
        "prev_next": "\n".join(prev_next),
        "related": related_html,
        "jsonld": json.dumps(jsonld, indent=2, ensure_ascii=False),
    }
    out = layout
    for key, val in values.items():
        out = out.replace("{{%s}}" % key, val)
    leftover = re.findall(r"\{\{\w+\}\}", out)
    if leftover:
        errors.append("%s: unknown placeholders %s" % (p["path"].name, leftover))
    return apply_partials(p["path"], out)


# --------------------------------------------------------------------------
# 3. Blog index, home page, RSS feed and sitemap
# --------------------------------------------------------------------------
def build_blog_index(posts):
    path = ROOT / "blog.html"
    text = read(path)
    published = [p for p in posts if not p["draft"]]
    featured = next((p for p in published if p["data"].get("featured")), published[0] if published else None)
    if featured:
        d = featured["data"]
        feat = """          <article class="featured-post">
            <div class="post-cover"><img src="{cover}" srcset="{set}" sizes="(min-width: 900px) 710px, 100vw" width="1200" height="675" alt="{alt}" fetchpriority="high" /></div>
            <div class="post-card-body">
              <span class="tag">Featured · {cat}</span>
              <h2><a class="stretched" href="/blog/{slug}">{title}</a></h2>
              <p>{summary}</p>
              <div class="post-meta"><span><time datetime="{iso}">{date}</time></span><span>{rt} min read</span><span>By {author}</span></div>
            </div>
          </article>""".format(cover=d["cover"], set=widths(d["cover"]), alt=esc(d["coverAlt"]),
                               cat=esc(d["category"]), slug=featured["slug"], title=esc(d["title"]), summary=esc(d["summary"]),
                               iso=featured["date"].isoformat(), date=human_date(featured["date"]), rt=d["readingTime"], author=esc(d["author"]))
        text = replace_region(text, "featured", feat, path)
        text = replace_region(text, "featured-preload", '    <link rel="preload" as="image" href="{0}" imagesrcset="{1}" imagesizes="(min-width: 900px) 710px, 100vw" fetchpriority="high" />'.format(d["cover"], widths(d["cover"])), path)
    text = replace_region(text, "posts", "\n".join(post_card(p, featured=p is featured) for p in published), path)
    blog_ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Blog",
                "@id": SITE + "/blog#blog",
                "name": "PiVisen AI Blog",
                "description": "Plain-English articles on AI, computer vision, edge AI, security and software for businesses.",
                "url": SITE + "/blog",
                "inLanguage": "en",
                "publisher": org_ref(),
                "blogPost": [{"@type": "BlogPosting", "headline": p["data"]["title"], "url": p["url"],
                              "datePublished": p["date"].isoformat(), "image": SITE + p["data"]["cover"]} for p in published],
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
                    {"@type": "ListItem", "position": 2, "name": "Blog", "item": SITE + "/blog"},
                ],
            },
        ],
    }
    text = replace_region(text, "blog-jsonld", '    <script type="application/ld+json">\n%s\n    </script>' % json.dumps(blog_ld, indent=2, ensure_ascii=False), path)
    write_if_changed(path, apply_partials(path, text))


def build_home_latest(posts):
    path = ROOT / "index.html"
    text = read(path)
    latest = [p for p in posts if not p["draft"]][:3]
    text = replace_region(text, "latest-posts", "\n".join(post_card(p) for p in latest), path)
    write_if_changed(path, text)


def build_feed(posts):
    items = []
    for p in [q for q in posts if not q["draft"]][:20]:
        d = p["data"]
        items.append("""    <item>
      <title>{title}</title>
      <link>{url}</link>
      <guid isPermaLink="true">{url}</guid>
      <pubDate>{date}</pubDate>
      <category>{cat}</category>
      <dc:creator>{author}</dc:creator>
      <description>{summary}</description>
      <enclosure url="{img}" type="image/webp" length="{length}" />
    </item>""".format(title=esc(d["title"]), url=p["url"], date=p["date"].strftime("%a, %d %b %Y %H:%M:%S %z"),
                      cat=esc(d["category"]), author=esc(d["author"]), summary=esc(d["summary"]), img=SITE + d["cover"],
                      length=(ROOT / d["cover"].lstrip("/")).stat().st_size if (ROOT / d["cover"].lstrip("/")).exists() else 0))
    last = max([p["updated"] for p in posts if not p["draft"]], default=dt.datetime.now(dt.timezone.utc))
    feed = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>PiVisen AI Blog</title>
    <link>{site}/blog</link>
    <atom:link href="{site}/feed.xml" rel="self" type="application/rss+xml" />
    <description>Plain-English articles on AI, computer vision, edge AI, security and software for businesses.</description>
    <language>en</language>
    <lastBuildDate>{last}</lastBuildDate>
    <image>
      <url>{site}/assets/images/logo.png</url>
      <title>PiVisen AI Blog</title>
      <link>{site}/blog</link>
    </image>
{items}
  </channel>
</rss>
""".format(site=SITE, last=last.strftime("%a, %d %b %Y %H:%M:%S %z"), items="\n".join(items))
    write_if_changed(ROOT / "feed.xml", feed)


def build_sitemap(posts):
    urls = []
    for file, loc in PAGES:
        urls.append((SITE + loc, git_date(ROOT / file)))
    for p in posts:
        if not p["draft"]:
            urls.append((p["url"], p["updated"].date().isoformat()))
    body = "\n".join("  <url>\n    <loc>%s</loc>\n    <lastmod>%s</lastmod>\n  </url>" % (u, d) for u, d in urls)
    sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s\n</urlset>\n' % body
    write_if_changed(ROOT / "sitemap.xml", sitemap)


# --------------------------------------------------------------------------
# 4. Content Security Policy: the browser blocks inline code that vercel.json
#    does not allow, so catch it here before it reaches the live site.
# --------------------------------------------------------------------------
INLINE_SCRIPT = re.compile(r"<script(?![^>]*\bsrc=)([^>]*)>(.*?)</script>", re.S)


def check_csp():
    csp = ""
    for rule in json.loads(read(ROOT / "vercel.json")).get("headers", []):
        for header in rule["headers"]:
            if header["key"] == "Content-Security-Policy":
                csp = header["value"]
    for f in sorted(ROOT.glob("*.html")) + sorted(BLOG_DIR.glob("*.html")):
        rel = f.relative_to(ROOT)
        text = read(f)
        for attrs, code in INLINE_SCRIPT.findall(text):
            if "application/ld+json" in attrs or "application/json" in attrs:
                continue  # data blocks, never run
            digest = base64.b64encode(hashlib.sha256(code.encode("utf-8")).digest()).decode()
            if "'sha256-%s'" % digest not in csp:
                errors.append("%s: an inline <script> is not allowed by the Content-Security-Policy in vercel.json. "
                              "Move it into a .js file, or add 'sha256-%s' to script-src." % (rel, digest))
        if re.search(r'\sstyle="', text):
            errors.append('%s: inline style="..." attributes are blocked by the Content-Security-Policy. '
                          "Use a CSS class instead." % rel)


def main():
    print("PiVisen AI site helper")
    posts = [p for p in (load_post(f) for f in sorted(BLOG_DIR.glob("*.html"))) if p]
    posts.sort(key=lambda p: p["date"], reverse=True)

    for p in posts:
        write_if_changed(p["path"], render_post(p, posts))

    build_blog_index(posts)
    build_home_latest(posts)
    build_feed(posts)
    build_sitemap(posts)

    for f in sorted(ROOT.glob("*.html")):
        if f.name == "blog.html":
            continue
        text = read(f)
        if "<!-- @header" in text:
            text = apply_partials(f, text)
        write_if_changed(f, text)

    check_csp()

    if errors:
        print("\nPlease fix:")
        for e in errors:
            print("  -", e)
        sys.exit(1)
    print("Done. %d published post(s)." % len([p for p in posts if not p["draft"]]))


if __name__ == "__main__":
    main()
