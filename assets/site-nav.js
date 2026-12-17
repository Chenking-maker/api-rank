(() => {
    const root = new URL('../', document.currentScript.src);
    const groups = [
        ['榜单', [['排行榜', 'index.html#ranking'], ['全部站点', 'all-stations.html'], ['失效站点', 'dead-sites.html']]],
        ['选站', [['快速选站', 'index.html#finderModal'], ['选站指南', 'index.html#guide']]],
        ['AI工具', [['实用工具', 'tools.html'], ['反推提示词', 'img-prompt.html'], ['绘图与视频', 'creative-tools.html'], ['第三方服务', 'tools.html#services']]],
        ['新闻与指南', [['新闻与指南', 'news.html'], ['文章列表', 'news.html#archive']]],
        ['更多', [['关于本站', 'about.html'], ['GitHub 仓库', 'https://github.com/Chenking-maker/api-rank']]]
    ];
    function mount() {
        if (document.querySelector('.site-nav')) return;
        const host = document.querySelector('body > nav.navbar, body > .mast, [data-site-nav]') || document.createElement('nav');
        const theme = host.querySelector('#theme, #themeToggle');
        const finder = host.querySelector('a[onclick*="inder"]');
        const path = location.pathname.slice(root.pathname.length).replace(/\.html$/, '') || 'index';
        const bar = document.createElement('div');
        bar.className = 'sn-row';
        bar.innerHTML = `<a class="sn-brand" href="index.html"><b>A</b>API<span>排行榜</span></a>
            <button type="button" class="sn-menu" aria-expanded="false" aria-controls="sn-groups">菜单</button>
            <div id="sn-groups"></div><button type="button" class="sn-theme" aria-label="切换明暗主题"></button>`;
        bar.querySelector('a').href = new URL('index.html', root);
        const list = bar.querySelector('#sn-groups');
        const menu = bar.querySelector('.sn-menu');
        const toggle = bar.querySelector('.sn-theme');
        const html = document.documentElement;
        try { if (localStorage.getItem('theme') === 'dark') html.dataset.theme = 'dark'; } catch {}
        toggle.onclick = () => {
            if (theme) return theme.click();
            html.dataset.theme = html.dataset.theme === 'dark' ? 'light' : 'dark';
            try { localStorage.setItem('theme', html.dataset.theme); } catch {}
        };
        function close() {
            menu.setAttribute('aria-expanded', 'false');
            list.querySelectorAll('details[open]').forEach(item => item.open = false);
        }
        menu.onclick = () => {
            if (menu.getAttribute('aria-expanded') === 'true') close();
            else menu.setAttribute('aria-expanded', 'true');
        };
        for (const [label, links] of groups) {
            const group = document.createElement('details');
            group.innerHTML = `<summary>${label}</summary><div></div>`;
            group.ontoggle = () => {
                if (group.open) for (const other of list.children) if (other !== group) other.open = false;
            };
            for (const [text, href] of links) {
                const link = document.createElement('a');
                link.textContent = text;
                link.href = new URL(href, root);
                if (href.startsWith('https:')) {
                    link.target = '_blank';
                    link.rel = 'noopener noreferrer';
                }
                if (href === path + '.html' || (path === 'index' && href === 'index.html#ranking')) link.setAttribute('aria-current', 'page');
                if (path.startsWith('news/') && href === 'news.html' || path.startsWith('stations/') && href === 'all-stations.html') link.setAttribute('aria-current', 'location');
                link.onclick = event => {
                    close();
                    if (href.endsWith('#finderModal') && finder && !event.ctrlKey && !event.metaKey) {
                        event.preventDefault();
                        finder.click();
                    }
                };
                group.lastChild.append(link);
            }
            list.append(group);
        }
        // Preserve the original controls and bindings for page scripts and notice positioning.
        const fallback = document.createElement('div');
        fallback.hidden = true;
        fallback.append(...host.childNodes);
        host.append(fallback, bar);
        host.classList.add('site-nav');
        host.setAttribute('aria-label', '站点导航');
        if (!host.isConnected) {
            const notice = document.getElementById('siteNoticeBanner');
            if (notice) notice.after(host);
            else document.body.prepend(host);
        }
        document.addEventListener('click', event => { if (!host.contains(event.target)) close(); });
        document.addEventListener('focusin', event => { if (!host.contains(event.target)) close(); });
        host.addEventListener('keydown', event => {
            if (event.key !== 'Escape') return;
            const open = list.querySelector('details[open]');
            if (open) {
                open.open = false;
                open.firstChild.focus();
            } else { close(); menu.focus(); }
        });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
})();
