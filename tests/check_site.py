# Checks the built site (the _site folder) against the website rules.
# Run after `jekyll build`:  python tests/check_site.py
import pathlib, re, sys
from html.parser import HTMLParser

sys.stdout.reconfigure(encoding="utf-8", errors="replace")       # so the Windows console can print ↓, é and other characters
SITE = pathlib.Path(__file__).resolve().parent.parent / "_site"   # where Jekyll puts the built site
html = (SITE / "index.html").read_text(encoding="utf-8")
problems = []                                                     # every failed check goes here


class Collect(HTMLParser):
    """Collects the visible text and every local file the page points to."""
    def __init__(self):
        super().__init__()
        self.text, self.links, self.skip = [], [], 0
    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.skip += 1                                        # code isn't visible text
        for k, v in attrs:
            if k in ("src", "href") and v and v.startswith("/"):
                self.links.append(v)                              # a file on this site
            if k == "srcset" and v:
                self.links += [p.split()[0] for p in v.split(",") if p.strip().startswith("/")]
    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.skip -= 1
    def handle_data(self, data):
        if not self.skip:
            self.text.append(data)


p = Collect()
p.feed(html)
text = " ".join(p.text)

# Rule: no phone number (7+ digits in a row, allowing spaces, dots or dashes between them)
for m in re.finditer(r"\+?\d[\d ().-]{7,}\d", text):
    groups = re.findall(r"\d+", m.group(0))                       # the runs of digits in the match
    if all(re.fullmatch(r"(19|20)\d\d", g) for g in groups):
        continue                                                  # only years, like "2006 2008 2023"
    if text[max(0, m.start() - 6):m.start()].endswith("grant "):
        continue                                                  # a grant number, like "grant 101186558"
    if len("".join(groups)) >= 9:
        problems.append(f"looks like a phone number: {m.group(0)!r}")
if re.search(r"tel:", html):
    problems.append("a tel: link")

# Rule: no manuscripts and no downloadable CV
if re.search(r'href="[^"]+\.pdf"', html, re.I):
    problems.append("a link to a PDF")
if re.search(r"manuscript|preprint|under review", text, re.I):
    problems.append("mentions a manuscript or preprint")

# Only three projects: every project link goes to DCT, Schelling or thinky
views = set(re.findall(r'data-go="([^"]+)"', html))
extra = views - {"home", "projects", "dct", "schelling", "thinky", "cv", "contact"}
if extra:
    problems.append(f"links to other pages: {sorted(extra)}")
projects = html[html.find('data-view="projects"'):html.find('data-view="dct"')]
for word in (r"\bCANA\b", "Capgras", "[Mm]oratori", "Monopoly", "Epilepsy"):   # \b: CANA, not Canalization
    if re.search(word, projects):
        problems.append(f"{word} is on the Projects page")
cv_projects = html[html.find('id="cv-projects"'):html.find('id="cv-teaching"')]
if cv_projects.count('class="entry"') != 1 or "thinky" not in cv_projects:
    problems.append("the CV's project list should hold only thinky")

# Rule: no location. No city names, though institution names that contain one are fine.
# The research subject "New York towns" isn't a city, so it isn't on this list.
INSTITUTIONS = ("Binghamton University", "Binghamton Center of Complex Systems",
                "University of Mumbai", "University of Rochester", "State University of New York")
CITIES = r"\b(Lisbon|Lisboa|Oeiras|Binghamton|Mumbai|Bombay|Boston|Rochester|Qu[eé]bec|Pune|Delhi|Bangalore|Bengaluru)\b"
PLACE_TAILS = r", (NY|MA)\b|\bUSA\b|, (India|Portugal|Canada)\b"   # the ", NY, USA" part after a city
without_institutions = html
for name in INSTITUTIONS:
    without_institutions = without_institutions.replace(name, "")   # hide the allowed names first
for m in re.finditer(CITIES + "|" + PLACE_TAILS, without_institutions):  # case matters: the binghamton.edu links don't match
    where = without_institutions[max(0, m.start() - 40):m.end() + 10].replace("\n", " ")
    problems.append(f"a city or place name: {m.group(0)!r} in …{where}…")

# Nothing left over from the preview
for leftover in ('class="looks"', "preview", "data:image", "photo-switch"):
    if leftover.lower() in html.lower():
        problems.append(f"preview leftover: {leftover}")

# The About text stays exactly as handed over
for line in ("I'm a Ph.D. student in Systems Science at Binghamton University and a Research Fellow",
             "Across more than 10 trillion GPU simulations, I find that evolution relies on logical redundancy",
             "Before research, I spent fifteen years writing and producing for film, television and advertising."):
    if line not in html:
        problems.append(f"About text changed: {line[:40]}…")

# Every local file the page uses exists, and the custom domain is kept
for link in set(p.links):
    if not (SITE / link.lstrip("/").split("#")[0]).exists():
        problems.append(f"missing file: {link}")
for f in ("CNAME", "favicon.ico", "assets/css/site.css", "assets/js/site.js"):
    if not (SITE / f).exists():
        problems.append(f"missing file: /{f}")

print("\n".join(problems) if problems else f"all checks passed ({len(set(p.links))} local files found)")
sys.exit(1 if problems else 0)
