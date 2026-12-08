# Checks the built site (the _site folder) against the website rules.
# Run after `jekyll build`:  python tests/check_site.py
import json, pathlib, re, sys
from html.parser import HTMLParser

sys.stdout.reconfigure(encoding="utf-8", errors="replace")       # so the Windows console can print ↓, é and other characters
SITE = pathlib.Path(__file__).resolve().parent.parent / "_site"   # where Jekyll puts the built site
PAGES = {"/": "index.html", "/projects/": "projects/index.html", "/projects/dct/": "projects/dct/index.html",
         "/projects/schelling/": "projects/schelling/index.html", "/projects/thinky/": "projects/thinky/index.html",
         "/cv/": "cv/index.html", "/contact/": "contact/index.html",
         "/resonances/": "resonances/index.html"}
problems = []                                                     # every failed check goes here


class Collect(HTMLParser):
    """Collects the visible text, every local file the page points to, and the <meta> tags."""
    def __init__(self):
        super().__init__()
        self.text, self.links, self.meta, self.skip = [], [], {}, 0
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("script", "style"):
            self.skip += 1                                        # code isn't visible text
        if tag == "meta" and (a.get("property") or a.get("name")):
            self.meta[a.get("property") or a.get("name")] = a.get("content", "")
        for k, v in attrs:
            if k in ("src", "href") and v and v.startswith("/"):
                self.links.append(v)                              # a file or page on this site
            if k == "srcset" and v:
                self.links += [p.split()[0] for p in v.split(",") if p.strip().startswith("/")]
    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.skip -= 1
    def handle_data(self, data):
        if not self.skip:
            self.text.append(data)


html, parsed = {}, {}
for url, f in PAGES.items():
    if not (SITE / f).exists():
        problems.append(f"missing page: {url}"); continue
    html[url] = (SITE / f).read_text(encoding="utf-8")
    parsed[url] = p = Collect(); p.feed(html[url])
everything = "\n".join(html.values())
text = " ".join(t for p in parsed.values() for t in p.text)

# Rule: no phone number (7+ digits in a row, allowing spaces, dots or dashes between them)
for m in re.finditer(r"\+?\d[\d ().-]{7,}\d", text):
    groups = re.findall(r"\d+", m.group(0))                       # the runs of digits in the match
    if all(re.fullmatch(r"(19|20)\d\d", g) for g in groups):
        continue                                                  # only years, like "2006 2008 2023"
    if text[max(0, m.start() - 6):m.start()].endswith("grant "):
        continue                                                  # a grant number, like "grant 101186558"
    if len("".join(groups)) >= 9:
        problems.append(f"looks like a phone number: {m.group(0)!r}")
if re.search(r"tel:", everything):
    problems.append("a tel: link")

# Rule: no manuscripts and no downloadable CV
if re.search(r'href="[^"]+\.pdf"', everything, re.I):
    problems.append("a link to a PDF")
if re.search(r"manuscript|preprint|under review", text, re.I):
    problems.append("mentions a manuscript or preprint")

# Only three projects: every link to a page of this site goes to one of the pages above
for url, p in parsed.items():
    for link in p.links:
        if not link.startswith("/assets/") and link not in ("/favicon.ico",) and link.split("#")[0] not in PAGES:
            problems.append(f"{url} links to another page: {link}")
projects = html.get("/projects/", "")
for word in (r"\bCANA\b", "Capgras", "[Mm]oratori", "Monopoly", "Epilepsy"):   # \b: CANA, not Canalization
    if re.search(word, projects):
        problems.append(f"{word} is on the Projects page")
cv = html.get("/cv/", "")
cv_projects = cv[cv.find('id="cv-projects"'):cv.find('id="cv-teaching"')]
if cv_projects.count('class="entry"') != 1 or "thinky" not in cv_projects:
    problems.append("the CV's project list should hold only thinky")

# Nothing left over from the preview
for leftover in ('class="looks"', "preview", "data:image", "photo-switch", "data-go"):
    if leftover.lower() in everything.lower():
        problems.append(f"preview leftover: {leftover}")

# thinky is for everyone, and its text doesn't name a release that goes stale
for phrase in ("ADHD", "0.6.7"):
    if phrase in everything:
        problems.append(f"thinky text still says {phrase}")

# The model is always the Sakoda-Schelling model, never Schelling's alone
for m in re.finditer(r"(?<!Sakoda-)Schelling (model|segregation)", text):
    problems.append(f"say Sakoda-Schelling: …{text[max(0, m.start() - 30):m.end()]}")

# The About text stays exactly as handed over
for line in ("I'm a Ph.D. student in Systems Science at Binghamton University and a Research Fellow",
             "Across more than 10 trillion GPU simulations, I find that evolution relies on logical redundancy",
             "Before research, I spent fifteen years writing and producing for film, television and advertising.",
             "Based in the United States."):
    if line not in html.get("/", ""):
        problems.append(f"About text changed: {line[:40]}…")

# Rule 3: Google ProfilePage structured data on the home page, with a Person and the recommended fields
ld = re.search(r'<script type="application/ld\+json">(.*?)</script>', html.get("/", ""), re.S)
try:
    data = json.loads(ld.group(1)) if ld else {}
except ValueError:
    data = {}
person = data.get("mainEntity", {})
if data.get("@type") != "ProfilePage" or person.get("@type") != "Person" or not person.get("name"):
    problems.append("missing or broken ProfilePage structured data")
for key in ("image", "description", "sameAs"):
    if not person.get(key):
        problems.append(f"structured data has no {key}")
for key in ("dateCreated", "dateModified"):
    if not data.get(key):
        problems.append(f"structured data has no {key}")

# The footer quotes are exactly my shortlist of nine (from _data/quotes.yml on claude/site-plain-v1)
js = (SITE / "assets/js/site.js").read_text(encoding="utf-8")
quotes_block = re.search(r"const QUOTES = \[(.*?)\n\];", js, re.S)
by = re.findall(r'^\s*\[".*", "(.*)"\],$', quotes_block.group(1), re.M) if quotes_block else []
SHORTLIST = ["Leonard Cohen, “Anthem”, The Future (1992)", "Merlin Sheldrake, Entangled Life (2020)",
             "Ursula K. Le Guin, The Left Hand of Darkness (1969), ch. 15",
             "Ursula K. Le Guin, “From Elfland to Poughkeepsie” (1973)",
             "Terry Pratchett, The Wee Free Men (2003)", "Terry Pratchett, Hogfather (1996)",
             "Terry Pratchett, Monstrous Regiment (2003)", "Terry Pratchett, A Hat Full of Sky (2004), ch. 2",
             "Terry Pratchett, A Hat Full of Sky (2004), ch. 15"]
if by != SHORTLIST:
    problems.append(f"footer quotes are not the shortlist of nine: {by}")

# Every page: its own title, and the Open Graph tags a shared link needs (https://ogp.me/)
titles = {}
for url, page in html.items():
    m = re.search(r"<title>(.*?)</title>", page, re.S)
    titles.setdefault(m.group(1).strip() if m else "", []).append(url)
    meta = parsed[url].meta
    for key in ("og:title", "og:type", "og:image", "og:url", "og:description", "description", "twitter:card"):
        if not meta.get(key):
            problems.append(f"{url} has no {key}")
    if meta.get("og:url") != "https://srikanthiyer.com" + url:
        problems.append(f"{url} has og:url {meta.get('og:url')}")
    img = meta.get("og:image", "")
    if not img.startswith("https://srikanthiyer.com/") or not (SITE / img.removeprefix("https://srikanthiyer.com/")).exists():
        problems.append(f"{url} og:image is not a file on this site: {img}")
    if '<section class="view on"' not in page:
        problems.append(f"{url} needs JavaScript to show its content")
for title, urls in titles.items():
    if not title or len(urls) > 1:
        problems.append(f"pages without their own title: {urls}")

# Every local file and page the site uses exists, and the custom domain is kept
for link in {l for p in parsed.values() for l in p.links}:
    path = link.lstrip("/").split("#")[0].split("?")[0]
    if not (SITE / (path + "index.html" if path.endswith("/") or not path else path)).exists():
        problems.append(f"missing file: {link}")
for f in ("CNAME", "favicon.ico", "assets/css/site.css", "assets/js/site.js"):
    if not (SITE / f).exists():
        problems.append(f"missing file: /{f}")

# Only the site itself is published: nothing else from the repo or this computer ends up in _site
PUBLIC = set(PAGES.values()) | {"404.html", "CNAME", "favicon.ico", "WEBSITE-RULES.md"}   # allowed files outside assets/
for f in SITE.rglob("*"):
    if f.is_file():
        rel = f.relative_to(SITE).as_posix()                       # e.g. "assets/css/site.css"
        if rel not in PUBLIC and not rel.startswith("assets/"):
            problems.append(f"a file that shouldn't be published: /{rel}")

links = {l for p in parsed.values() for l in p.links}
print("\n".join(problems) if problems else f"all checks passed ({len(html)} pages, {len(links)} local links found)")
sys.exit(1 if problems else 0)
