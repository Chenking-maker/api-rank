(() => {
    const section = document.getElementById('releases');
    const list = section.querySelector('#release-list');
    const toggle = section.querySelector('button');
    let latest = 0;
    function expand(open) {
        Array.from(list.children).forEach((row, index) => row.hidden = !open && index >= 3);
        toggle.setAttribute('aria-expanded', String(open));
        toggle.textContent = open ? '收起动态' : `查看全部 ${list.children.length} 条动态`;
    }
    toggle.onclick = () => expand(toggle.getAttribute('aria-expanded') !== 'true');
    function render(feed) {
        const timestamp = Date.parse(feed.updated_at);
        if (!(timestamp > latest) || !Array.isArray(feed.items)) return;
        const seen = new Set();
        const rows = document.createDocumentFragment();
        for (const item of feed.items.slice(0, 30)) {
            if (!item || !item.title || !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/tag\//.test(item.url) || seen.has(item.url)) continue;
            seen.add(item.url);
            const a = document.createElement('a');
            a.href = item.url;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            const meta = document.createElement('small');
            meta.textContent = `${new Date(item.date).toLocaleDateString('zh-CN', {timeZone:'Asia/Shanghai'})} · ${item.source}`;
            const title = document.createElement('strong');
            title.textContent = item.title + ' ↗';
            const summary = document.createElement('span');
            summary.textContent = item.summary;
            a.append(meta, title, summary);
            rows.append(a);
        }
        if (!seen.size) return;
        latest = timestamp;
        list.textContent = '';
        list.append(rows);
        toggle.hidden = seen.size <= 3;
        expand(toggle.getAttribute('aria-expanded') === 'true');
        section.querySelector('#release-date').textContent = '同步于 ' + new Date(timestamp).toLocaleDateString('zh-CN', {timeZone:'Asia/Shanghai'});
        section.hidden = false;
    }
    async function load(url) {
        try {
            const response = await fetch(url, {credentials:'omit', referrerPolicy:'no-referrer'});
            if (response.ok) render(await response.json());
        } catch { /* 远端不可用时保留随站发布的数据 */ }
    }
    load('data/news-feed.json');
    // 定时任务写入仓库后，静态托管服务可能尚未重新构建。
    if (location.protocol === 'https:') load('https://raw.githubusercontent.com/Chenking-maker/api-rank/master/data/news-feed.json');
})();
