(() => {
    const byId = id => document.getElementById(id);
    const options = { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', redirect: 'manual' };
    const icon = path => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
    const refresh = icon('M3 11a9 9 0 1 1 2 7M3 4v7h7');
    const domainOf = value => {
        if (!value) return '';
        try {
            return new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value).hostname.replace(/^www\./, '');
        } catch { return ''; }
    };
    const stamp = at => new Date(at).toLocaleString('zh-CN', {hour12:false});
    const html = type => /^text\/html\b/i.test(type);
    function label({status, error, readable}) {
        if (readable) return `网页可访问 · ${status}`;
        if (status === 429) return '请求限流 · 429';
        if ([401,403,451].includes(status)) return `访问受限 · ${status}`;
        if (status >= 400) return `HTTP 错误 · ${status}`;
        if (status >= 300) return `重定向 · ${status}`;
        if (status >= 200) return `未确认网页 · ${status}`;
        if (/Timeout/.test(error)) return '请求超时';
        return ({ConnectionError:'连接失败', opaque:'响应不可读', redirect:'重定向未验证', network:'跨域或网络限制'})[error] || '结果未知';
    }

    async function probe(site, signal) {
        if (location.hostname === 'api-rank-lake.vercel.app') {
            try {
                const response = await fetch('/api/recheck?domain=' + encodeURIComponent(site.domain), {...options, signal});
                if (response.ok) {
                    const {status, readable} = await response.json();
                    if (Number.isInteger(status) && status >= 200 && status < 600) {
                        if ((status >= 300 && status < 400) || readable === true) return {status, readable:status < 300, source:'同源复检'};
                        // 仅有 HTTP 状态码无法区分 HTML、空正文和 JSON。
                    }
                }
            } catch (e) { if (signal.aborted) throw e; }
        }
        const r = await fetch(`https://${site.host}/`, {...options, mode:'cors', signal});
        if (r.type === 'opaqueredirect') return {error:'redirect'};
        if (r.type === 'opaque' || !r.status) return {error:'opaque'};
        const result = {status:r.status};
        if (r.ok && html(r.headers.get('content-type')) && r.body) {
            const reader = r.body.getReader();
            try {
                const {value} = await reader.read();
                result.readable = !!value && /<[a-z!]/i.test(new TextDecoder().decode(value));
            } finally { reader.cancel().catch(() => {}); }
        } else r.body?.cancel().catch(() => {});
        return result;
    }

    async function load() {
        const [history, cache, evidence, streakResponse] = await Promise.all(['dead_sites','daily_check_cache','web-review','website-failure-streaks'].map(async name => {
            const r = await fetch(`data/${name}.json`, {credentials:'omit',cache:'no-cache'});
            if (!r.ok) {
                if (name === 'website-failure-streaks' && r.status === 404) return {};
                throw Error(name);
            }
            return r.json();
        }));
        const streaks = streakResponse;
        const entries = new Map(), excluded = new Set();
        for (const record of history) {
            const domain = domainOf(record.domain || record.url);
            if (domain && !entries.has(domain)) entries.set(domain, record);
        }
        for (const [key, info] of Object.entries(cache)) {
            const domain = domainOf(key);
            if (info?.alive === true) excluded.add(domain);
            if (info?.alive === false && !entries.has(domain)) entries.set(domain, {});
        }
        const permanent = new Set();
        for (const [domain, state] of Object.entries(streaks)) {
            if (state?.archived) {
                permanent.add(domain);
                entries.set(domain, {url:state.url, name:state.name});
            } else if (state?.status === 'dead' && !entries.has(domain)) entries.set(domain, {url:state.url, name:state.name});
        }
        try {
            for (const s of JSON.parse(localStorage.getItem('recoveredSites') || '[]')) {
                excluded.add(domainOf(s?.domain || s?.url));
            }
        } catch {}
        // 仅快照中的固定主机可发起检查，保留原始链接供用户手动打开。
        const hosts = new Map(evidence.map(row => [row.host, row]));
        const sites = [];
        for (const [domain, record] of entries) {
            if (excluded.has(domain) || streaks[domain]?.archived) continue;
            const url = new URL(record.url || `https://${domain}/`);
            const host = url.hostname;
            if (url.protocol !== 'https:' || url.username || url.password || url.port) continue;
            const saved = hosts.get(host);
            if (saved) saved.readable = saved.status === 200 && html(saved.type) && saved.bytes > 0 && !!saved.title;
            const key = `webReview:${host}:${saved?.at}`;
            let last;
            try { last = JSON.parse(sessionStorage.getItem(key)); } catch {}
            sites.push({domain, host, name:record.name || domain, url:url.href, saved, key, last, streak:streaks[domain] || null});
        }
        sites.permanent = [...permanent].map(domain => ({domain, record:entries.get(domain) || {}}));
        return sites;
    }

    window.mountWebReview = async function () {
        const root = byId('webReview');
        let sites;
        try { sites = await load(); } catch {
            root.innerHTML = '复核数据加载失败。 <button type="button">重新加载</button>';
            root.querySelector('button').onclick = window.mountWebReview;
            return;
        }
        const permanentSites = sites.permanent;
        const allowed = sites.filter(s => s.saved);
        const tracked = sites.filter(s => s.streak?.status === 'dead' && !s.streak.archived);
        root.innerHTML = `<p>仅检查公开官网，不代表 API 可用。跨域、超时、DNS/网络错误、访问受限（含 403/429）均不计失败。手动复检只作即时参考，不改变下方共享的连续失败次数；次数只由每日定时官网检测更新，读到 HTML 即清零。</p>
            <div class="wr-tools"><strong id="deadCountBadge"></strong><span id="wrOk"></span>
                <button type="button" id="wrRun">${refresh}一键检查</button></div>
            <div class="wr-meta"><span role="status" id="wrStatus"></span><a href="data/web-review.json" target="_blank" rel="noopener noreferrer">复核证据 ↗</a></div>
            <progress id="wrProgress" aria-label="手动检查进度" hidden></progress>
            <section class="wr-archive" aria-labelledby="wrArchiveHeading"><div class="wr-archive-head"><h2 id="wrArchiveHeading">官网永久失效站点 <span id="wrArchiveCount"></span></h2><span>连续 3 次定时官网复核确认失败</span></div><div id="wrArchiveContent"></div></section>
            <section class="wr-watch" aria-labelledby="wrWatchHeading"><h2 id="wrWatchHeading">定时复核中 <span id="wrWatchCount"></span></h2><p>显示 GitHub Actions 已写入共享的数据，仅定时检测计数，刷新页面即可更新。</p><div id="wrWatchContent"></div></section>
            <div id="deadListContent"></div>`;
        const button = byId('wrRun'), progress = byId('wrProgress'), status = byId('wrStatus');
        const list = byId('deadListContent');
        const confirmed = s => s.saved?.readable || s.last?.readable;
        sites.sort((a,b) => Number(!!confirmed(a)) - Number(!!confirmed(b)));
        function update() {
            const count = sites.filter(s => !confirmed(s)).length;
            byId('deadCountBadge').textContent = `${count} 待核实`;
            byId('wrOk').textContent = `${sites.length-count} 有可访问记录`;
            if (byId('deadBadge')) byId('deadBadge').textContent = `${count} 待核实`;
            if (byId('heroDeadCount')) byId('heroDeadCount').textContent = count;
            byId('wrArchiveCount').textContent = `· ${permanentSites.length}`;
            byId('wrWatchCount').textContent = `· ${tracked.length}`;
        }
        function paint(s) {
            s.row.classList.toggle('wr-ok', !!confirmed(s));
            const progressText = s.streak?.archived ? '已移入官网永久失效' : s.streak ? `共享连续失败 ${s.streak.failures || 0} / 3${s.streak.last_round_date ? ` · 最近定时检测 ${s.streak.last_round_date}` : ''}` : '';
            s.note.textContent = s.busy ? '手动检查中（不计入共享次数）…' : `${progressText}${progressText && s.last ? ' · ' : ''}${s.last ? `本机即时复核 · ${label(s.last)} · ${stamp(s.last.at)}` : ''}`;
        }
        for (const s of sites) {
            const row = s.row = document.createElement('article');
            row.innerHTML = `<div><a target="_blank" rel="noopener noreferrer"></a><small></small><div class="wr-record"></div><div class="wr-note"></div></div><button type="button">${refresh}重试</button>`;
            const link = row.querySelector('a');
            link.href = s.url;
            link.textContent = s.name + ' ↗';
            row.querySelector('small').textContent = s.host;
            row.querySelector('.wr-record').textContent = s.saved ? `${label(s.saved)} · ${stamp(s.saved.at)}` : '待人工复核';
            s.note = row.querySelector('.wr-note');
            s.retry = row.querySelector('button');
            s.retry.setAttribute('aria-label', `重试 ${s.name}`);
            s.retry.disabled = !s.saved;
            s.retry.onclick = () => run([s]);
            paint(s);
            list.append(row);
        }
        const watch = byId('wrWatchContent');
        if (tracked.length) {
            tracked.forEach(s => {
                const row = document.createElement('article');
                row.innerHTML = '<div><a target="_blank" rel="noopener noreferrer"></a><small></small><div class="wr-record"></div></div>';
                row.querySelector('a').href = s.url;
                row.querySelector('a').textContent = s.name + ' ↗';
                row.querySelector('small').textContent = s.host;
                row.querySelector('.wr-record').textContent = `共享连续失败 ${s.streak.failures || 0} / 3${s.streak.last_round_date ? ` · 最近定时检测 ${s.streak.last_round_date}` : ' · 等待首次定时检测'}`;
                watch.append(row);
            });
        } else watch.innerHTML = '<p>当前没有进行中的官网定时复核。</p>';
        const archive = byId('wrArchiveContent');
        if (permanentSites.length) {
            permanentSites.forEach(({domain, record}) => {
                const row = document.createElement('article');
                const name = record.name || domain;
                row.innerHTML = '<div><a target="_blank" rel="noopener noreferrer"></a><small></small><div class="wr-record">已由定时官网检测连续确认失败 3 次并永久归档；请勿充值。</div></div>';
                row.querySelector('a').href = `https://${domain}/`;
                row.querySelector('a').textContent = name + ' ↗';
                row.querySelector('small').textContent = domain;
                archive.append(row);
            });
        } else archive.innerHTML = '<p>尚无连续 3 次定时官网复核失败的记录。</p>';
        update();
        status.textContent = `共 ${sites.length} 站 · 按域名去重`;
        button.disabled = !allowed.length;
        let running = false, cancelled = false;
        const active = new Set();
        function cancel() {
            cancelled = true;
            active.forEach(c => c.abort());
        }
        byId('deadListModal')?.addEventListener('close', () => {
            cancel();
            byId('deadBadge')?.focus({preventScroll:true});
        });
        window.addEventListener('pagehide', cancel);
        button.disabled = !allowed.length && !tracked.length;
        if (button.disabled) button.title = '暂无可手动复核的站点';
        button.onclick = () => running ? cancel() : run([...allowed, ...tracked.filter(s => !allowed.includes(s))]);
        async function run(queue) {
            if (running) return;
            running = true;
            cancelled = false;
            let next = 0, done = 0;
            progress.hidden = false;
            progress.max = queue.length;
            progress.value = 0;
            status.textContent = `检查中 0 / ${queue.length}`;
            button.textContent = '取消检查';
            button.focus({preventScroll:true});
            allowed.forEach(s => s.retry.disabled = true);
            async function worker() {
                while (!cancelled && next < queue.length) {
                    const s = queue[next++];
                    s.busy = true;
                    paint(s);
                    const controller = new AbortController();
                    active.add(controller);
                    const timer = setTimeout(() => controller.abort(), 8000);
                    let result;
                    try { result = await probe(s, controller.signal); }
                    catch { result = {error:controller.signal.aborted ? 'Timeout' : 'network'}; }
                    clearTimeout(timer);
                    active.delete(controller);
                    s.busy = false;
                    if (!cancelled) {
                        s.last = {...result, at:new Date().toISOString()};
                        try { sessionStorage.setItem(s.key, JSON.stringify(s.last)); } catch {}
                        progress.value = ++done;
                        status.textContent = `检查中 ${done} / ${queue.length}`;
                        update();
                    }
                    paint(s);
                }
            }
            await Promise.all(Array.from({length:Math.min(3,queue.length)}, worker));
            status.textContent = `${cancelled ? '已取消' : '检查完成'} ${done} / ${queue.length}`;
            allowed.forEach(s => s.retry.disabled = false);
            button.innerHTML = refresh + '一键检查';
            running = false;
            if (queue.length === 1 && document.activeElement === button) queue[0].retry.focus({preventScroll:true});
        }
    };
})();
