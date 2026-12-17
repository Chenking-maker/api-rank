"""Run python scripts/build_station_pages.py [--check] from any directory."""
import argparse
import json
import re
import xml.etree.ElementTree as ET
from html import escape
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'stations'
MAP = ROOT / 'sitemap.xml'
BASE = 'https://api-rank-lake.vercel.app/stations/'
PRICES = {'low': '低价', 'cheap': '低价', 'medium': '中等价位', 'free': '免费', 'high': '高价'}
LABELS = dict(gpt='GPT', claude='Claude', gemini='Gemini', deepseek='DeepSeek',
              domestic='国产模型', image='图像', drawing='绘图', video='视频',
              grok='Grok', glm='GLM', kimi='Kimi', qwen='Qwen', minimax='MiniMax',
              codex='Codex', doubao='豆包', hunyuan='混元', midjourney='Midjourney')


def group_records(records):
    groups = {}
    for row in records:
        domain = row['domain'].lower()
        slug = re.sub('[^a-z0-9]+', '-', domain).strip('-')
        url = urlsplit(row['url'])
        if not slug or url.scheme not in ('http', 'https') or not url.hostname:
            raise ValueError(f'Invalid domain or link: {domain}')
        group = groups.setdefault(slug, [])
        if group:
            print(f'Duplicate slug: {slug}')
            if group[0]['domain'].lower() != domain or group[0]['alive'] != row['alive']:
                raise ValueError(f'Conflicting domains or statuses: {slug}')
        group.append(row)
    for group in groups.values():
        group.sort(key=lambda s: s['last_check'], reverse=True)
    return groups


def models(row):
    return [LABELS.get(m, m) for m in row['models'] if m not in {'cheap', 'free', 'multi', 'enterprise'}]


def guidance(row, support, amount):
    name = row['name']
    if not row['alive']:
        reason = row.get('dead_reason') or row.get('reason') or '未记录具体原因'
        return ('暂停充值与调用。如已接入，请在客户端停用该渠道，迁移前先用非敏感样例验证替代站点。',
                [(f'{name} 为什么标为失效？', f'{row["last_check"]} 的记录显示：{reason}。'),
                 ('历史价格和额度还有效吗？', '无法确认。下方相关站点可用于比对模型范围，原账户余额能否使用需向原服务方确认。')])
    tags = set(row['models'])
    if 'video' in tags:
        tip = '先生成一段短视频，记下时长、分辨率和实际扣费，再按成片长度估算预算。'
        qa = ('视频任务失败会扣费吗？', '资料不足以确认退款规则。批量提交前先核对失败、取消和超时任务的计费说明。')
    elif tags & {'drawing', 'image', 'ai-drawing', 'midjourney'}:
        tip = '固定提示词和出图数量，分别测试目标尺寸与低分辨率样图，对照账单计算单张成本。'
        qa = ('怎样比较不同尺寸的出图费用？', '先确认按张、像素还是用量计费，再用相同模型和画质比较两次扣费。')
    elif tags & {'codex', 'claude-code', 'gemini-cli', 'gpt-codex'}:
        tip = '用一份不含私密代码的小项目测试补全与文件修改，记录每次任务的调用次数和总费用。'
        qa = ('能直接接入编程客户端吗？', '先对照客户端要求确认接口协议、模型标识和工具调用支持，再测试一次完整的读写流程。')
    elif len(support) > 1:
        pair = ' 和 '.join(support[:2])
        tip = f'用同一条非敏感样例分别测试 {pair}，限制输出长度，再对照用量明细比较费用和回答质量。'
        qa = (f'{pair} 可以共用同一套配置吗？', '模型清单无法确认接口兼容性。分别核对请求路径、模型 ID 和鉴权方式，再尝试切换。')
    else:
        tip = '从控制台复制准确的模型 ID，发送一条短请求，检查返回内容和账户扣费后再提高调用量。'
        qa = (f'如何确认 {name} 的模型版本？', '查看当前账户可选的模型 ID 和版本说明，用计划使用的版本完成一次小额测试。')
    if amount:
        cost = (f'{name} 的额度有什么条件？', f'记录为「{amount}」。请核对领取条件、有效期和适用模型，充值或返利信息不能直接算作免费余额。')
    else:
        cost = (f'{name} 有免费试用吗？', '收录资料未单列额度。可在注册或充值前查看账户权益，确认是否需要先付费。')
    return tip, [qa, cost]


def record(row, level):
    name = escape(row['name'])
    alive = row['alive']
    support = models(row)
    amount = row.get('free_amount')
    tip, questions = guidance(row, support, amount)
    faq = ''.join(f'<details><summary>{escape(q)}</summary><p>{escape(a)}</p></details>' for q, a in questions)
    badges = ''.join(f'<span>{escape(m)}</span>' for m in support) or '未列明'
    price = PRICES.get(row['price'], '未列明')
    metrics = [str(m['value']) for m in row['display_metrics'] if m['label'] in ('价格', '定价', '资费', '计费')]
    if metrics:
        price = ' · '.join(([price] if price != '未列明' else []) + metrics)
    link = escape(row['url'])
    action = (f'<a class="visit" href="{link}" target="_blank" rel="nofollow sponsored noopener noreferrer">访问站点 ↗</a>'
              if alive else f'<p class="warning">已失效 · 以下为历史资料，请勿充值。<br>原入口：<code>{link}</code></p>')
    return f'''<article>
<div class="identity"><div><small>{escape(row['domain'])} · {row['last_check']} 检查</small>
<h{level}>{name}</h{level}></div>{action}</div>
<p>{escape(row['description'] or '暂无站点介绍。')}</p>
<dl><div><dt>支持范围</dt><dd class="models">{badges}</dd></div>
<div><dt>价格参考</dt><dd>{escape(price)}</dd></div>
<div><dt>额度与活动</dt><dd>{escape(amount or '未单列额度')}</dd></div></dl>
<h2>使用建议</h2><p>{escape(tip)}</p>
<h2>常见问题</h2>{faq}
</article>'''


def related(slug, groups, scopes):
    links = []
    for key, rows in groups.items():
        if key == slug or not rows[0]['alive']:
            continue
        shared = sorted(scopes[slug] & scopes[key])
        similarity = len(shared) / max(1, len(scopes[slug] | scopes[key]))
        note = '、'.join(shared[:3]) or rows[0]['domain']
        links.append((-similarity, key, f'<a href="{key}.html">{escape(rows[0]["name"])} ↗<small>{escape(note)}</small></a>'))
    return ''.join(link for _, _, link in sorted(links)[:3])


def page(slug, rows, links):
    first = rows[0]
    alive = first['alive']
    title = escape(first['name']) + (' · 支持模型、价格与额度' if alive else ' · 已失效（历史资料）')
    description = escape(first['description'] or first['domain']) if alive else title
    note = '<p>该域名有多条收录记录，入口及权益请分别核对。</p>' if len(rows) > 1 else ''
    content = '\n'.join(record(row, 1 if i == 0 else 2) for i, row in enumerate(rows))
    return f'''<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} | API排行榜</title>
<meta name="description" content="{description}">
<meta name="robots" content="{'index' if alive else 'noindex'},follow">
<link rel="canonical" href="{BASE}{slug}.html">
<link rel="icon" href="../favicon.jpg">
<link rel="stylesheet" href="../assets/site-nav.css">
<link rel="stylesheet" href="../assets/station.css">
<script src="../assets/site-nav.js" defer></script>
</head>
<body>
<main class="station">
<div class="trail"><a href="../index.html">首页</a> / <a href="../all-stations.html">全部站点</a> / 站点详情</div>
{note}{content}
<section><h2>相关站点</h2><div class="related">{links}</div></section>
<small>资料来自站点收录记录，价格、活动及可用性以服务方当前说明为准。</small>
</main>
</body>
</html>
'''


def sitemap(groups):
    source = MAP.read_text(encoding='utf-8')
    entries = ''.join(f'  <url><loc>{BASE}{key}.html</loc></url>\n' for key in sorted(groups) if groups[key][0]['alive'])
    source = re.sub(r'(?m)^ *<url><loc>' + re.escape(BASE) + r'[^<]+</loc>.*?</url>\n?', '', source)
    result = source.replace('</urlset>', entries + '</urlset>')
    locations = [loc.text for loc in ET.fromstring(result).iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
    expected = {BASE + key + '.html' for key, rows in groups.items() if rows[0]['alive']}
    if {u for u in locations if u.startswith(BASE)} != expected or len(locations) != len(set(locations)):
        raise ValueError('Unexpected or duplicate sitemap URLs')
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Verify output without writing')
    check = parser.parse_args().check
    records = json.loads((ROOT / 'data/stations_info.json').read_text(encoding='utf-8'))
    groups = group_records(records)
    scopes = {key: {m for row in rows for m in models(row)} for key, rows in groups.items()}
    outputs = {OUT / (key + '.html'): page(key, rows, related(key, groups, scopes)) for key, rows in groups.items()}
    outputs[MAP] = sitemap(groups)
    if not check:
        OUT.mkdir(exist_ok=True)
    for path, text in outputs.items():
        if path.exists() and path.read_text(encoding='utf-8') == text:
            continue
        if check:
            raise SystemExit(f'Out of date: {path.name}')
        path.write_bytes(text.encode('utf-8'))
    extra = set(OUT.glob('*.html')) - outputs.keys()
    if extra:
        raise SystemExit(f'Unmatched station pages: {extra}')
    print(f'{len(records)} records, {len(groups)} pages, {sum(g[0]["alive"] for g in groups.values())} indexed')


if __name__ == '__main__':
    main()
