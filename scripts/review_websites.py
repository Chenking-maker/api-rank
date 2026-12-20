#!/usr/bin/env python3
"""Persist consecutive, confirmed official-website failures for withdrawn stations."""

import json
import re
from datetime import datetime, timezone
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
TARGETS = {"key.x-dun.com": "x-盾中转站", "api.bikapi.net": "比克 API（BIKAPI）"}
STREAKS = ROOT / "data/website-failure-streaks.json"
DEAD = ROOT / "data/dead_sites.json"


def readable_html(response):
    if response.status_code != 200 or not re.search(r"^text/html\b", response.headers.get("content-type", ""), re.I):
        return False
    sample = bytearray()
    for chunk in response.iter_content(8192):
        sample.extend(chunk)
        if len(sample) >= 8192:
            break
    return bool(re.search(rb"<(?:html|head|body|title)\b", bytes(sample), re.I))


def run_round():
    records = json.loads(STREAKS.read_text(encoding="utf-8"))
    dead = json.loads(DEAD.read_text(encoding="utf-8"))
    changed = False
    today = datetime.now(timezone.utc).date().isoformat()
    for domain, name in TARGETS.items():
        state = records[domain]
        if state.get("archived") or state.get("last_round_date") == today:
            continue
        try:
            response = requests.get(
                f"https://{domain}/", timeout=(5, 8), allow_redirects=True,
                headers={"User-Agent": "API-Rank/1.0 (official website verification)", "Accept": "text/html", "Accept-Encoding": "identity"},
                stream=True,
            )
            try:
                restricted = response.status_code in (401, 403, 407, 408, 425, 429, 451) or response.status_code >= 500
                if restricted:
                    print(f"SKIP {domain}: restricted/ambiguous HTTP {response.status_code}")
                    continue
                if readable_html(response):
                    state["last_round_date"] = today
                    state["last_result"] = "readable-html"
                    state["failures"] = 0
                    state["archived"] = False
                    state["status"] = "watch"
                    dead[:] = [record for record in dead if record.get("domain") != domain]
                    state.pop("last_failure", None)
                    changed = True
                    print(f"RESET {domain}: readable HTML")
                    continue
                if response.status_code < 400:
                    print(f"SKIP {domain}: ambiguous HTTP {response.status_code}")
                    continue
                detail = f"HTTP {response.status_code}"
            finally:
                response.close()
        except requests.RequestException as error:
            print(f"SKIP {domain}: service/network error ({type(error).__name__})")
            continue

        state["failures"] = state.get("failures", 0) + 1
        state["status"] = "dead"
        state["last_round_date"] = today
        state["last_result"] = detail
        state["last_failure"] = {"date": today, "result": detail}
        changed = True
        print(f"FAIL {domain}: {state['failures']}/3 ({detail})")
        if state["failures"] >= 3:
            state["archived"] = True
            site = next((record for record in dead if record.get("domain") == domain), None)
            if site:
                site.update({"status": "dead", "official_failures": 3, "archived_at": today})
            else:
                dead.append({
                    "url": state["url"], "name": name, "domain": domain,
                    "status": "dead", "official_failures": 3, "archived_at": today,
                })
            state["status"] = "dead"
            print(f"ARCHIVED {domain}: three consecutive confirmed website failures")

    if changed:
        STREAKS.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        DEAD.write_text(json.dumps(dead, ensure_ascii=False, indent=4) + "\n", encoding="utf-8")


if __name__ == "__main__":
    run_round()
