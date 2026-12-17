(() => {
    const root = new URL('../', document.currentScript.src);
    const groups = [
        ['榜单', [['排行榜', 'index.html#ranking'], ['全部站点', 'all-stations.html'], ['失效站点', 'dead-sites.html']]],
        ['选站', [['快速选站', 'index.html#finderModal'], ['选站指南', 'index.html#guide'], ['提交收录', 'index.html#submitModal']]],
        ['AI工具', [['实用工具', 'tools.html'], ['模型竞技场', 'arena.html'], ['测速状态地图', 'status.html'], ['AI 团队', 'ai-team.html'], ['GPT-6.3 Astra', 'astra.html'], ['反推提示词', 'img-prompt.html'], ['绘图与视频', 'creative-tools.html'], ['第三方服务', 'tools.html#services']]],
        ['新闻与指南', [['新闻与指南', 'news.html'], ['文章列表', 'news.html#archive']]]
    ];
    const icons = [
        'M4 20v-8h5v8M9 20V4h6v16m0-12h5v12M2 20h20',
        'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM16 8l-2.5 5.5L8 16l2.5-5.5Z',
        'M3 3h7v7H3zM3 14h7v7H3zM14 14h7v7h-7zM17.5 3v7M14 6.5h7',
        'M3 20V4h15v14a2 2 0 0 0 4 0V8M3 20h17M7 9h7M7 13h4',
        'M5 12h.5m6.25 0h.5m6.25 0h.5'
    ];
    const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
    function mount() {
        if (document.querySelector('.article-wrap')) {
            const style = document.createElement('link');
            style.rel = 'stylesheet';
            style.href = new URL('assets/articles.css', root);
            document.head.append(style);
        }
        if (document.querySelector('.site-nav')) return;
        const host = document.querySelector('body > nav.navbar, body > .mast, [data-site-nav]') || document.createElement('nav');
        const theme = host.querySelector('#theme, #themeToggle');
        const path = location.pathname.slice(root.pathname.length).replace(/\.html$/, '') || 'index';
        const bar = document.createElement('div');
        bar.className = 'sn-row';
        const mark = new URL('assets/rank-mark.svg', root);
        const favicon = document.querySelector('link[rel="icon"]') || document.createElement('link');
        favicon.rel = 'icon';
        favicon.type = 'image/svg+xml';
        favicon.href = mark;
        if (!favicon.isConnected) document.head.append(favicon);
        bar.innerHTML = `<a class="sn-brand" href="index.html"><img src="${mark}" width="36" height="36" alt=""><span>API</span>排行榜</a>
            <button type="button" class="sn-menu" aria-label="菜单" aria-expanded="false" aria-controls="sn-groups">${icon('M4 6h16M4 12h16M4 18h16')}</button>
            <div id="sn-groups"></div><button type="button" class="sn-theme" aria-label="切换明暗主题">${icon('M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z')}${icon('M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5')}</button>`;
        bar.querySelector('a').href = new URL('index.html', root);
        const list = bar.querySelector('#sn-groups');
        const menu = bar.querySelector('.sn-menu');
        const heading = document.querySelector('.section-title:has(#sectionCount)');
        if (heading && !heading.querySelector('.quick-tools')) {
            const quick = document.createElement('details');
            quick.className = 'quick-tools';
            quick.innerHTML = `<summary>实用工具 ▾</summary><div>${groups[2][1].map(([name, href]) => `<a href="${href}">${name}</a>`).join('')}</div>`;
            const link = heading.querySelector('.creative-tools-btn');
            if (link) link.replaceWith(quick);
            else heading.append(quick);
            document.addEventListener('click', e => { if (!quick.contains(e.target)) quick.open = false; });
            quick.onkeydown = e => { if (e.key === 'Escape') quick.open = false; };
        }
        const toggle = bar.querySelector('.sn-theme');
        toggle.insertAdjacentHTML('beforebegin', `
            <a class="sn-direct" href="${new URL('about.html', root)}" aria-label="关于本站" title="关于本站" ${path === 'about' ? 'aria-current="page"' : ''}>${icon('M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v6M12 7v.3')}<span>关于本站</span></a>
            <a class="sn-direct" href="https://github.com/Chenking-maker/api-rank" target="_blank" rel="noopener noreferrer" aria-label="GitHub 仓库" title="GitHub 仓库"><svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" stroke="none" d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.38v-1.49c-2.23.48-2.7-.95-2.7-.95-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.81.06 1.23.83 1.23.83.71 1.23 1.87.87 2.33.67.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.22 2.2.82a7.7 7.7 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.74.54 1.5v2.17c0 .21.15.46.55.38A8 8 0 0 0 8 0Z"/></svg></a>`);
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
            group.innerHTML = `<summary>${icon(icons[list.childElementCount])}${label}</summary><div></div>`;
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
                    const id = link.hash.slice(1);
                    if (['finderModal', 'submitModal'].includes(id) && document.getElementById(id) && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
                        event.preventDefault();
                        (menu.offsetWidth ? menu : group.firstElementChild).focus();
                        window.openSectionModal(id);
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
        if (path === 'tools') {
            const services = document.querySelector('#services');
            const local = document.querySelector('.tools-group:not(#services)');
            if (services && local) {
                services.before(local);
                services.querySelector('.tools-grid').append(...local.querySelectorAll('a.tool-card[href^="https:"]'));
                if (location.hash === '#services') requestAnimationFrame(() => services.scrollIntoView());
            }
        }
        const body = document.body;
        if (body.classList.contains('desk')) {
            const main = body.querySelector('main');
            const page = body.dataset.page;
            const tabs = document.createElement('div');
            tabs.className = 'desk-tabs';
            const names = {arena:['对话','连接配置'],status:['API 测速','站点地图'],team:['任务','成员与结果']};
            const select = index => {
                body.classList.toggle('inspect', index === 1);
                Array.from(tabs.children).forEach((btn,i)=>btn.setAttribute('aria-pressed', String(index === i)));
            };
            names[page].forEach((label,i)=>{
                const button = document.createElement('button');
                button.textContent = label;
                button.onclick = () => select(i);
                tabs.append(button);
            });
            select(0);
            main.prepend(tabs);
            if (page === 'team') {
                const panel = document.createElement('section');
                panel.className = 'team-panel';
                const members = main.querySelector('#members');
                members.before(panel);
                panel.append(panel.previousElementSibling.previousElementSibling, panel.previousElementSibling, members);
                main.querySelector('#run').addEventListener('click',()=>{
                    if (main.querySelector('#task').value.trim()) select(1);
                });
            }
            const measure = () => main.style.setProperty('--chrome', Math.max(0,host.getBoundingClientRect().bottom)+'px');
            const observer = new ResizeObserver(measure);
            observer.observe(host);
            const notice = document.querySelector('#siteNoticeBanner');
            if (notice) observer.observe(notice);
            measure();
        }
        if (!document.querySelector('canvas,.orbit') && !body.classList.contains('lab') && path !== 'astra') {
            const glow = document.createElement('div');
            glow.className = 'sn-glow';
            glow.setAttribute('aria-hidden','true');
            body.append(glow);
            const motion = matchMedia('(pointer:fine) and (prefers-reduced-motion:no-preference)');
            const follow = e => glow.style.transform = `translate3d(${e.clientX}px,${e.clientY}px,0)`;
            const sync = () => window[motion.matches?'addEventListener':'removeEventListener']('pointermove',follow);
            motion.addEventListener('change',sync);
            sync();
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
