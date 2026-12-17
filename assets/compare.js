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
            star.lastChild.textContent = saved ? '已收藏' : '收藏';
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

    const paths = {
        bookmark: 'M6 3h12a1 1 0 0 1 1 1v17l-7-5-7 5V4a1 1 0 0 1 1-1Z',
        compare: 'M4 5h10l-3-3m3 3-3 3M20 19H10l3 3m-3-3 3-3M4 10v9h2m14-5V5h-2',
        detail: 'M5 3h10l4 4v14H5ZM14 3v5h5M9 12h6m-6 4h4',
        arrow: 'M6 18 18 6M7 6h11v11',
        down: 'm6 9 6 6 6-6',
        guide: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14M6 9l2 .3M6 13l2 .3M16 9.3l2-.3M16 13.3l2-.3'
    };
    function icon(id) {
        return `<svg class="rank-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[id]}"/></svg>`;
    }

    function layoutCard(card, site, link) {
        const top = card.querySelector('.rank-info-top');
        top.prepend(card.querySelector('.rank-number'));
        top.append(card.querySelector('.rank-score'));
        const tags = top.querySelector('.rank-tags');
        top.after(tags);
        tags.querySelectorAll('.tag').forEach(tag => {
            tag.textContent = tag.textContent.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, '');
        });
        const desc = card.querySelector('.rank-desc');
        const summary = desc.textContent.trim().replace(/(?:…|\.{3})+$/, '');
        if (site.description?.startsWith(summary)) desc.textContent = site.description;
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'rank-more';
        more.setAttribute('aria-expanded', 'false');
        more.innerHTML = `展开${icon('down')}`;
        more.onclick = () => {
            const expanded = card.classList.toggle('show-description');
            more.setAttribute('aria-expanded', expanded);
            more.firstChild.data = expanded ? '收起' : '展开';
        };
        tags.append(more);
        link.innerHTML = `立即访问${icon('arrow')}`;
        link.rel = 'noopener noreferrer sponsored';
        card.classList.add('rank-ready');
    }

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
        layoutCard(card, site, link);
        actions.innerHTML = `<button type="button">${icon('bookmark')}<span>收藏</span></button>
            <label><input type="checkbox">${icon('compare')}对比</label>`;
        if (site.domain) {
            const detail = document.createElement('a');
            const slug = site.domain.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
            detail.href = `stations/${slug}.html`;
            detail.innerHTML = `${icon('detail')}详情`;
            actions.append(detail);
        }
        link.before(actions);
        const star = actions.querySelector('button');
        const box = actions.querySelector('input');
        const record = { key, name, site, star, box, get url() { return link.getAttribute('href'); }, tags: card.dataset.tags,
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

    function setupGuide() {
        const trigger = document.createElement('button');
        trigger.className = 'rank-guide-toggle';
        trigger.innerHTML = `${icon('guide')}注册指南`;
        trigger.setAttribute('aria-haspopup', 'dialog');
        const guide = document.createElement('dialog');
        guide.className = 'rank-dialog rank-guide';
        guide.setAttribute('aria-labelledby', 'guide-title');
        guide.innerHTML = `<header><h2 id="guide-title">${icon('guide')} 注册指南</h2><button>收起</button></header>
            <label for="guide-site">01　选择站点</label>
            <select id="guide-site"></select>
            <h3>02　在站点完成注册</h3>
            <p>核对域名，打开新标签页后选择注册，按提示验证邮箱或手机号。部分入口为推广链接，本站可能获得奖励。</p>
            <a target="_blank" rel="noopener noreferrer sponsored">前往访问 <span></span>${icon('arrow')}</a>
            <h3>03　配置并测试</h3>
            <p>登录后查看额度与计费规则，在控制台创建 API 密钥。按站点文档把接口地址、密钥和模型名填入客户端，先发一条短消息测试。请勿分享密钥。</p>`;
        document.body.append(trigger, guide);
        const select = guide.querySelector('select');
        const go = guide.querySelector('a');
        guide.querySelector('button').onclick = () => guide.close();
        trigger.onclick = () => {
            const choices = [...list.querySelectorAll('.rank-ready:not(.dead):not([hidden])')].map(card => records.get(card));
            select.length = 0;
            select.add(new Option(choices.length ? '请选择当前榜单中的站点' : '暂无站点，请先调整筛选', ''));
            choices.forEach((r, i) => select.add(new Option(r.name, i)));
            select.onchange = () => {
                const record = choices[select.value];
                go.hidden = !record;
                if (!record) return go.removeAttribute('href');
                go.setAttribute('href', record.url);
                go.querySelector('span').textContent = go.hostname;
                go.onclick = () => visit(record.key);
            };
            select.onchange();
            guide.showModal();
        };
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
        setupGuide();
        new MutationObserver(sync).observe(list, { childList: true });
    }
    init();
})();
