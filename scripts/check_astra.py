"""Check public HTML only. Run with Python 3 and requests."""
import json
import re
import time
import unicodedata
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser

import requests

DATA = Path(__file__).resolve().parents[1] / 'data'
BOT = 'ApiRankCatalog'
MODEL = re.compile(r'(?<![a-z0-9])gpt[\s._/·–—‑‐-]*6\s*[._–—-]\s*3[\s._/·–—‑‐-]*astra(?![a-z0-9])', re.I)
NEG = re.compile(r'不支持|未支持|暂不|不提供|没有|暂无|下架|不可用|未上线|不包含|尚未|未收录|敬请期待|即将|\b(?:no|not|unsupported|unavailable|without|removed|coming soon|doesn.t|don.t)\b', re.I)
CATALOG = re.compile(r'/(?:[a-z]{2}(?:-[a-z]{2})?/)?(?:models?|pricing|prices?|model-list|model-pricing|model-square|model-market|marketplace|模型|定价)/?', re.I)


def match(text):
    text = unicodedata.normalize('NFKC', text)
    return any(not NEG.search(text[max(0, m.start()-50):m.end()+50]) for m in MODEL.finditer(text))


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.skip = None
        self.links = []
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if self.skip:
            return
        if tag in ('script', 'style', 'head', 'noscript', 'template', 'svg'):
            self.skip = tag
        elif tag == 'a' and dict(attrs).get('href'):
            self.links.append(dict(attrs)['href'])

    def handle_endtag(self, tag):
        if tag == self.skip:
            self.skip = None

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def get(session, url, deadline):
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise TimeoutError
    session.cookies.clear()
    with session.get(url, timeout=min(6, remaining), allow_redirects=False, stream=True) as r:
        if r.status_code != 200:
            return r.status_code, ''
        body = bytearray()
        for chunk in r.iter_content(16384):
            body.extend(chunk)
            if time.monotonic() > deadline or len(body) > 2500000:
                raise TimeoutError
        return 200, body.decode('utf-8', 'replace')


def check(station):
    host = urlsplit(station['url']).hostname
    home = f'https://{host}/'
    result = dict(name=station['name'], status='unreadable', urls=[])
    deadline = time.monotonic() + 20
    with requests.Session() as session:
        session.trust_env = False
        session.headers['User-Agent'] = BOT + '/1.0'
        try:
            code, rules = get(session, home+'robots.txt', deadline)
            if code not in (200, 404, 410):
                return result
            robot = RobotFileParser()
            robot.parse(rules.splitlines())
            delay = max(1, robot.crawl_delay(BOT) or 0)
            rate = robot.request_rate(BOT)
            if rate:
                delay = max(delay, rate.seconds / rate.requests) if rate.requests else 21
            queue = [home]
            for url in queue:
                if not robot.can_fetch(BOT, url) or time.monotonic()+delay >= deadline:
                    continue
                time.sleep(delay)
                code, html = get(session, url, deadline)
                if code in (401, 403, 429):
                    break
                if code != 200:
                    continue
                page = Page()
                page.feed(html)
                text = ' '.join(' '.join(page.parts).split())
                if re.search(r'captcha|just a moment|verify you are human|access denied|安全验证|人机验证|请开启JavaScript', text, re.I):
                    break
                if match(text):
                    result.update(status='hit', urls=[url])
                    break
                if len(text) >= 50 and '<' in html and '\ufffd' not in text:
                    result['status'] = 'miss'
                    result['urls'].append(url)
                if url == home:
                    for href in page.links:
                        link = urlsplit(urljoin(home, href))
                        if link.scheme == 'https' and link.netloc == host and CATALOG.fullmatch(link.path):
                            target = home.rstrip('/') + link.path
                            if target not in queue and len(queue) < 4:
                                queue.append(target)
        except (requests.RequestException, TimeoutError, ValueError):
            pass
    return result


if __name__ == '__main__':
    stations = json.loads((DATA/'stations_info.json').read_text(encoding='utf-8-sig'))
    active = sorted((s for s in stations if s['alive']), key=lambda s: -s['score'])
    with ThreadPoolExecutor(max_workers=8) as pool:
        rows = list(pool.map(check, active))
    print(Counter(r['status'] for r in rows))
    for row in rows:
        if row['status'] == 'hit' or '吨吨' in row['name'] or row in rows[:6]:
            print(row)
    (DATA/'astra_checks.json').write_text(json.dumps({'date': date.today().isoformat(), 'results': rows}, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
