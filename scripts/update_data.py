"""Build release snapshots from public CMS data and official RSS feeds."""
import argparse
import csv
from datetime import date, datetime, timezone
from decimal import Decimal
from email.utils import parsedate_to_datetime
from html import unescape
import json
from pathlib import Path
import re
import shutil
import tempfile
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "docs" / "data"
CMS = "https://data.medicaid.gov/data.json"
FDA = "https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/medwatch/rss.xml"
FTC = "https://consumer.ftc.gov/blog/gd-rss.xml"
FDA_RECALLS = "https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/recalls/rss.xml"
FDA_PRESS = "https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/press-releases/rss.xml"
FTC_PROTECTION = "https://www.ftc.gov/feeds/press-release-consumer-protection.xml"
TODAY = datetime.now(timezone.utc).date()

def fetch(url):
    return urlopen(Request(url, headers={"User-Agent": "BillClarityKit/1.0 (+https://github.com/ImanCognitiveArch/BillShield)"}), timeout=90)

def previous(filename):
    path = DATA / filename
    return json.loads(path.read_text()) if path.exists() else None

def publish(filename, document):
    target = DATA / filename
    payload = json.dumps(document, indent=2, ensure_ascii=False) + "\n"
    if target.exists() and target.read_text() == payload:
        print(f"{filename}: unchanged")
        return
    temporary = target.with_suffix(".tmp")
    temporary.write_text(payload)
    temporary.replace(target)
    print(f"{filename}: updated")

def cms_csv():
    with fetch(CMS) as stream:
        catalog = json.load(stream)["dataset"]
    reports = [item for item in catalog if re.fullmatch(r"NADAC \(National Average Drug Acquisition Cost\) \d{4}", item["title"])]
    report = max(reports, key=lambda item: item["title"][-4:])
    urls = [item["downloadURL"] for item in report["distribution"] if item.get("format","").lower() == "csv"]
    url = urls[0]
    if urlsplit(url).hostname != "download.medicaid.gov" or not url.startswith("https://"):
        raise ValueError("CMS catalog returned an unexpected CSV host")
    return url

def us_date(value):
    return datetime.strptime(value, "%m/%d/%Y").date()

def drug_catalog():
    entries = {}
    for line in (ROOT / "scripts" / "nadac-catalog.txt").read_text().splitlines():
        if not line or line.startswith("#"):
            continue
        generic, brands, pattern, strengths, unit = line.split("|")
        for strength in strengths.split(","):
            description = pattern.format(strength)
            display = strength + (" mcg per actuation" if unit == "GM" else " mcg" if " MCG " in pattern else " mg")
            entries[description] = (generic, brands.split(";"), display, unit)
    return entries

def nadac(path):
    catalog = drug_catalog()
    groups = {}
    latest = date.min
    for row in csv.DictReader(path):
        if row["Classification for Rate Setting"] != "G" or row["NDC Description"] not in catalog:
            continue
        snapshot = us_date(row["As of Date"])
        effective = us_date(row["Effective Date"])
        if snapshot > TODAY or effective > snapshot:
            continue
        latest = max(latest, snapshot)
        if snapshot < latest:
            continue
        generic, aliases, strength, unit = catalog[row["NDC Description"]]
        if row["Pricing Unit"] != unit:
            continue
        amount = Decimal(row["NADAC Per Unit"])
        if not amount.is_finite() or amount <= 0:
            continue
        key = (snapshot, row["NDC Description"])
        groups.setdefault(key, {})[row["NDC"]] = (amount, effective, generic, aliases, strength, unit)
    result = []
    for (snapshot, description), candidates in sorted(groups.items()):
        if snapshot != latest:
            continue
        by_rate = {}
        for ndc, (amount, effective, generic, aliases, strength, unit) in candidates.items():
            by_rate.setdefault(amount, []).append((ndc,effective))
        for amount, matches in sorted(by_rate.items()):
            effective = max(value for _, value in matches)
            result.append({"generic":generic, "brand":aliases[0], "aliases":aliases, "strength":strength,
                "unit":unit, "description":description, "nadac_per_unit":float(amount),
                "nadac_date":effective.isoformat(), "source":"CMS NADAC",
                "ndcs":sorted(ndc for ndc,_ in matches) if len(by_rate)>1 else []})
    if len(result) < 30 or len({row["generic"] for row in result}) < 30 or not any(row["generic"] == "Atorvastatin" for row in result):
        raise ValueError("Insufficient verified catalog coverage")
    return {"updated":latest.isoformat(), "source":"CMS NADAC",
        "source_url":"https://www.medicaid.gov/medicaid/prescription-drugs/pharmacy-pricing", "drugs":result}

def rss(stream, url, source):
    root = ET.fromstring(stream.read(2_000_001))
    records = {}
    for item in root.findall("./channel/item"):
        link = urljoin(url, (item.findtext("link") or "").strip())
        parsed = urlsplit(link)
        if parsed.scheme not in {"http","https"} or parsed.hostname not in {"www.fda.gov","www.ftc.gov","consumer.ftc.gov"}:
            continue
        link = parsed._replace(scheme="https").geturl()
        title = " ".join((item.findtext("title") or "").split())
        raw_date = item.findtext("pubDate")
        if not title or not raw_date:
            continue
        try:
            published = parsedate_to_datetime(raw_date).date()
        except ValueError:
            # FTC currently emits a date and local clock string instead of RFC 822.
            published = datetime.strptime(raw_date.split("|",1)[0].strip(),
                "%B %d, %Y").date()
        if published > TODAY:
            continue
        description = re.sub(r"<[^>]*>", " ", unescape(item.findtext("description") or ""))
        records[link] = {"title":title, "link":link, "date":published.isoformat(),
            "description":" ".join(description.split())[:450], "source":source}
    if not records:
        raise ValueError(f"{source}: no valid feed items")
    return list(records.values())

def read_feed(candidates, supplied):
    if supplied:
        url, source = candidates[0]
        with supplied.open("rb") as stream:
            return rss(stream,url,source)
    errors = []
    for url, source in candidates:
        try:
            with fetch(url) as stream:
                items = rss(stream,url,source)
            print(f"{source}: loaded {len(items)} items from {url}")
            return items
        except (OSError, ValueError, TypeError, ET.ParseError) as error:
            errors.append(f"{url}: {error}")
            print(f"::warning::Feed endpoint failed: {errors[-1]}")
    raise ValueError("; ".join(errors))

def update(args):
    DATA.mkdir(parents=True, exist_ok=True)
    if args.target in {"all","nadac"}:
        try:
            if args.nadac_csv:
                with args.nadac_csv.open(encoding="utf-8-sig", newline="") as csvfile:
                    document = nadac(csvfile)
            else:
                with tempfile.TemporaryDirectory() as folder:
                    path = Path(folder) / "nadac.csv"
                    with fetch(cms_csv()) as stream, path.open("wb") as out:
                        shutil.copyfileobj(stream, out)
                    with path.open(encoding="utf-8-sig", newline="") as csvfile:
                        document = nadac(csvfile)
            old = previous("nadac.json")
            if old and document["updated"] < old["updated"]:
                raise ValueError("CMS snapshot predates the last published file")
            publish("nadac.json",document)
        except (OSError, ValueError, KeyError, StopIteration, ArithmeticError) as error:
            if not previous("nadac.json"):
                raise
            print(f"::warning::NADAC refresh failed; keeping last good file: {error}")
    if args.target in {"all","alerts"}:
        try:
            entries = read_feed([(FDA,"FDA MedWatch"),(FDA_RECALLS,"FDA Recalls"),(FDA_PRESS,"FDA Press Releases")],args.fda_xml)
            entries += read_feed([(FTC,"FTC Consumer Alerts"),(FTC_PROTECTION,"FTC Consumer Protection")],args.ftc_xml)
            newest = sorted(entries,key=lambda entry:(entry["date"],entry["link"]),reverse=True)
            items = list({item["link"]:item for item in reversed(newest)}.values())
            items = sorted(items,key=lambda entry:(entry["date"],entry["link"]),reverse=True)[:10]
            publish("alerts.json",{"updated":newest[0]["date"],"items":items})
        except (OSError, ValueError, KeyError, TypeError, ET.ParseError) as error:
            if not previous("alerts.json"):
                raise
            print(f"::warning::RSS refresh failed; keeping last good file: {error}")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target",choices=["nadac","alerts","all"])
    parser.add_argument("--nadac-csv",type=Path)
    parser.add_argument("--fda-xml",type=Path)
    parser.add_argument("--ftc-xml",type=Path)
    update(parser.parse_args())
