"""Refresh the static feed from official GitHub Releases (Python 3.11+)."""
import argparse
import json
import re
from datetime import UTC, datetime, timedelta
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.request import Request, urlopen

FEED = Path(__file__).resolve().parents[1] / 'data/news-feed.json'
SOURCES = {
    'openai/openai-python': 'OpenAI',
    'anthropics/anthropic-sdk-python': 'Anthropic',
    'googleapis/python-genai': 'Google Gen AI',
}
# Only translate exact release-note text. Preserve unfamiliar changes as quotes.
TRANSLATIONS = {
    'expose agent session outcome status': '可读取智能体会话的结果状态。',
    'manage organization webhook endpoints': '支持管理组织的 Webhook 端点。',
    'add agent session budget warning event': '新增智能体会话预算预警事件。',
    'add IAM user and root user caller types for Amazon Bedrock': 'Amazon Bedrock 新增 IAM 用户和根用户两种调用者类型。',
    'add skill_id, message_batch_id and similar fields to delete responses and deprecate their id': '删除操作的响应新增 skill_id、message_batch_id 等字段，原 id 字段标记为弃用。',
    'add claude.ai Project filtering and grouping to the usage and cost reports': '用量和费用报告支持按 claude.ai 项目筛选和分组。',
    'Remove unused Live Interactions fields from generated GenAI SDKs': '从生成的 GenAI SDK 中移除了未使用的 Live Interactions 字段。',
    'Expose "auto" video processing mode in Interactions API SDKs': 'Interactions API 的 SDK 支持选择自动视频处理模式（auto）。',
    'Add MediaProcessing.AUTO enum value for video processing': '视频处理新增 MediaProcessing.AUTO 枚举值。',
}
SECTIONS = {'features': '新增功能', 'bug fixes': '问题修复', 'breaking changes': '不兼容变更',
            'performance improvements': '性能改进', 'documentation': '文档更新'}


def describe(body):
    section = None
    for line in body.splitlines():
        if line.startswith('#'):
            section = SECTIONS.get(line.strip('# ').lower())
        elif section and line.startswith(('* ', '- ')):
            text = re.sub(r'^\*\*[^*]+:\*\*\s*', '', line[2:]).replace('`', '')
            text = text.split(' ([', 1)[0].strip()
            if not text or re.search(r'[<>]|https?://', text):
                continue
            quote = text if len(text) <= 110 else text[:110] + '…'
            return section, TRANSLATIONS.get(text, f'官方发布说明摘录：“{quote}”')
    return None


def fetch(repo):
    url = f'https://api.github.com/repos/{repo}/releases?per_page=20'
    request = Request(url, headers={'Accept': 'application/vnd.github+json', 'User-Agent': 'sdk-news-sync'})
    with urlopen(request, timeout=20) as response:
        if response.geturl() != url:
            raise ValueError(f'Unexpected redirect for {repo}')
        return json.load(response)


def timestamp(value):
    parsed = datetime.fromisoformat(value)
    if parsed.tzinfo is None:
        raise ValueError('Missing time zone')
    return parsed.astimezone(UTC)


def releases(repo, source):
    items = {}
    for release in fetch(repo):
        tag = release['tag_name']
        if release['draft'] is not False or release['prerelease'] is not False:
            continue
        if not re.fullmatch(r'v?[0-9]+\.[0-9]+\.[0-9]+', tag):
            continue
        url = f'https://github.com/{repo}/releases/tag/{tag}'
        if release['html_url'] != url:
            raise ValueError(f'Unexpected release URL for {repo}')
        date = release['published_at']
        if not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ', date) or timestamp(date) > datetime.now(UTC):
            raise ValueError(f'Invalid publication date for {url}')
        detail = describe(release['body'] or '')
        if detail:
            section, summary = detail
            items[url] = {'title': f'{source} Python SDK {tag} 发布：{section}',
                          'summary': summary, 'url': url, 'date': date, 'source': source}
    return sorted(items.values(), key=lambda item: item['date'], reverse=True)[:3]


def sync(force=False):
    previous = []
    if FEED.exists():
        old = json.loads(FEED.read_text(encoding='utf-8'))
        elapsed = datetime.now(UTC) - timestamp(old['updated_at'])
        if elapsed < timedelta(0):
            raise ValueError('Feed timestamp is in the future')
        if not force and elapsed < timedelta(days=3):
            print('Last successful sync was less than 72 hours ago.')
            return
        previous = old['items']

    items = []
    for repo, source in SOURCES.items():
        fresh = releases(repo, source)
        dates = sorted((timestamp(i['date']) for i in previous if i['source'] == source), reverse=True)
        # Require every source to maintain coverage, even if another source advanced.
        if not fresh or len(fresh) < len(dates) or any(timestamp(i['date']) < d for i, d in zip(fresh, dates)):
            raise ValueError(f'Empty, incomplete or stale results for {repo}')
        items.extend(fresh)

    items.sort(key=lambda item: item['date'], reverse=True)
    updated = datetime.now(UTC).isoformat(timespec='seconds').replace('+00:00', 'Z')
    FEED.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile('w', encoding='utf-8', newline='\n', dir=FEED.parent, delete=False) as temp:
        path = Path(temp.name)
    try:
        path.write_text(json.dumps({'updated_at': updated, 'items': items}, ensure_ascii=False, indent=2) + '\n',
                        encoding='utf-8', newline='\n')
        path.replace(FEED)
    finally:
        path.unlink(missing_ok=True)
    print(f'Synced {len(items)} releases at {updated}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--force', action='store_true', help='Skip the 72-hour check')
    sync(parser.parse_args().force)
