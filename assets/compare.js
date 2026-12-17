(() => {
    const list = document.getElementById('rankingList');
    if (!list) return;

    function read(key, fallback) {
        try { return JSON.parse(localStorage.getItem('ranking.' + key)) ?? fallback; }
        catch { return fallback; }
    }
    function save(key, value) {
        try { localStorage.setItem('ranking.' + key, JSON.stringify(value)); }
        catch { /* Storage may be disabled. Keep the current page usable. */ }
    }

    const favorites = new Set(read('favorites', []));
    let recent = read('recent', []);
    let compact = read('compact', false);
    let filter = '';
    const selected = new Map();
    const records = new WeakMap();
    const tools = document.createElement('div');
    tools.className = 'rank-tools';
    tools.innerHTML = `<div><button data-filter="">全部站点</button><button data-filter="favorites">我的收藏</button>
        <button data-filter="recent">最近访问</button><button class="clear-history">清空历史</button></div>
        <div><button data-mode="compact">精简</button><button data-mode="full">详细</button>
        <button class="clear-compare">取消选择</button><button class="compare-open" title="请选择 2–4 个站点"></button></div>`;
    list.before(tools);
    const open = tools.querySelector('.compare-open');
    const clear = tools.querySelector('.clear-history');
    const reset = tools.querySelector('.clear-compare');
    const dialog = document.createElement('dialog');
    dialog.className = 'rank-dialog';
    dialog.setAttribute('aria-labelledby', 'compare-title');
    dialog.innerHTML = `<header><h2 id="compare-title">站点对比</h2><button>关闭</button></header>
        <div class="table-scroll"><table></table></div>`;
    document.body.append(dialog);
    dialog.querySelector('button').onclick = () => dialog.close();

    function visit(key) {
        recent = [key, ...recent.filter(item => item !== key)].slice(0, 50);
        save('recent', recent);
        refresh();
    }

    function refresh() {
        list.classList.toggle('compact', compact);
        list.toggleAttribute('data-personal', !!filter);
        tools.querySelectorAll('[data-filter]').forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.filter === filter));
        tools.querySelectorAll('[data-mode]').forEach(btn => btn.setAttribute('aria-pressed', compact === (btn.dataset.mode === 'compact')));
        clear.hidden = filter !== 'recent' || !recent.length;
        reset.hidden = !selected.size;
        open.disabled = selected.size < 2;
        open.textContent = `对比 (${selected.size}/4)`;
        for (const card of list.querySelectorAll('.rank-card')) {
            const record = records.get(card);
            if (!record) continue;
            const { key, star, box } = record;
            const saved = favorites.has(key);
            star.setAttribute('aria-pressed', saved);
            star.textContent = saved ? '已收藏' : '收藏';
            box.checked = selected.has(key);
            box.disabled = !box.checked && selected.size >= 4;
            const position = recent.indexOf(key);
            card.style.order = filter === 'recent' ? String(position) : '';
            card.toggleAttribute('data-excluded', filter === 'favorites' && !saved || filter === 'recent' && position < 0);
        }
        window.applyRankingFilters();
    }

    tools.querySelectorAll('[data-filter]').forEach(btn => btn.onclick = () => {
        filter = btn.dataset.filter;
        refresh();
    });
    tools.querySelectorAll('[data-mode]').forEach(btn => btn.onclick = () => {
        compact = btn.dataset.mode === 'compact';
        save('compact', compact);
        refresh();
    });
    clear.onclick = () => { recent = []; save('recent', recent); refresh(); };
    reset.onclick = () => { selected.clear(); refresh(); };

    const prices = { low: '低价', cheap: '低价', medium: '中等', free: '免费', unknown: '未知' };
    open.onclick = () => {
        const table = dialog.querySelector('table');
        table.textContent = '';
        const rows = [
            ['站点', r => r.name], ['评分', r => r.site.score ?? r.score],
            ['模型', r => r.site.models], ['价格', r => prices[r.site.price] || r.site.price],
            ['额度', r => r.site.free_amount], ['标签', r => r.site.display_tags || r.site.features || r.tags],
            ['访问', r => {
                const link = document.createElement('a');
                link.href = r.url;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.textContent = '访问站点';
                link.onclick = () => visit(r.key);
                return link;
            }]
        ];
        rows.forEach(([label, get], index) => {
            const row = table.insertRow();
            const heading = document.createElement('th');
            heading.textContent = label;
            row.append(heading);
            for (const record of selected.values()) {
                const cell = document.createElement(index ? 'td' : 'th');
                const value = get(record);
                const content = Array.isArray(value) ? value.join('、') : value;
                cell.append(content == null || content === '' ? '暂无' : content);
                row.append(cell);
            }
        });
        dialog.showModal();
    };

    function enhance(card, sites) {
        if (records.has(card)) return;
        const link = card.querySelector('.rank-action a.btn-primary');
        if (!link || !/^https?:$/.test(link.protocol)) return;
        const name = card.querySelector('.rank-name')?.textContent.trim() || link.hostname;
        const exact = sites.filter(s => s.url === link.href || s.url === link.getAttribute('href'));
        const candidates = exact.length ? exact : sites.filter(s => link.hostname === s.domain || link.hostname.endsWith('.' + s.domain));
        const site = candidates.find(s => s.name === name) || candidates[0] || {};
        const key = site.domain || link.hostname;
        const actions = document.createElement('div');
        actions.className = 'rank-choices';
        actions.innerHTML = '<button type="button"></button><label><input type="checkbox">对比</label>';
        if (site.domain) {
            const detail = document.createElement('a');
            const slug = site.domain.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
            detail.href = `stations/${slug}.html`;
            detail.textContent = '详情';
            actions.prepend(detail);
        }
        link.before(actions);
        const star = actions.querySelector('button');
        const box = actions.querySelector('input');
        const record = { key, name, site, star, box, url: link.href, tags: card.dataset.tags,
            score: card.querySelector('.rank-score')?.textContent.trim() };
        records.set(card, record);
        star.onclick = () => {
            if (favorites.has(key)) favorites.delete(key);
            else favorites.add(key);
            save('favorites', [...favorites]);
            refresh();
        };
        box.onchange = () => {
            if (!box.checked) selected.delete(key);
            else if (selected.size < 4) selected.set(key, record);
            refresh();
        };
        link.addEventListener('click', () => visit(key));
        link.addEventListener('auxclick', event => { if (event.button === 1) visit(key); });
    }

    async function init() {
        let sites = [];
        try {
            const response = await fetch('data/stations_info.json');
            if (response.ok) sites = await response.json();
        } catch (error) { console.warn('站点数据加载失败', error); }
        function sync() {
            list.querySelectorAll('.rank-card').forEach(card => enhance(card, sites));
            refresh();
        }
        sync();
        new MutationObserver(sync).observe(list, { childList: true });
    }
    init();
})();
