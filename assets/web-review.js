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
                        if (status >= 300 || readable === true) return {status, readable:status < 300, source:'同源复检'};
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
        const [history, cache, evidence] = await Promise.all(['dead_sites','daily_check_cache','web-review'].map(async name => {
            const r = await fetch(`data/${name}.json`, {credentials:'omit',cache:'no-cache'});
            if (!r.ok) throw Error(name);
            return r.json();
        }));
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
        try {
            for (const s of JSON.parse(localStorage.getItem('recoveredSites') || '[]')) {
                excluded.add(domainOf(s?.domain || s?.url));
            }
        } catch {}
        // 仅快照中的固定主机可发起检查，保留原始链接供用户手动打开。
        const hosts = new Map(evidence.map(row => [row.host, row]));
        const sites = [];
        for (const [domain, record] of entries) {
            if (excluded.has(domain)) continue;
            const url = new URL(record.url || `https://${domain}/`);
            const host = url.hostname;
            if (url.protocol !== 'https:' || url.username || url.password || url.port) continue;
            const saved = hosts.get(host);
            if (saved) saved.readable = saved.status === 200 && html(saved.type) && saved.bytes > 0 && !!saved.title;
            const key = `webReview:${host}:${saved?.at}`;
            let last;
            try { last = JSON.parse(sessionStorage.getItem(key)); } catch {}
            sites.push({domain, host, name:record.name || domain, url:url.href, saved, key, last});
        }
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
        const allowed = sites.filter(s => s.saved);
        root.innerHTML = `<p>仅检查公开官网，不代表 API 可用。跨域、超时或访问限制均不能证明站点失效。</p>
            <div class="wr-tools"><strong id="deadCountBadge"></strong><span id="wrOk"></span>
                <button type="button" id="wrRun">${refresh}一键检查</button></div>
            <div class="wr-meta"><span role="status" id="wrStatus"></span><a href="data/web-review.json" target="_blank" rel="noopener noreferrer">复核证据 ↗</a></div>
            <progress id="wrProgress" aria-label="检查进度" hidden></progress>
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
        }
        function paint(s) {
            s.row.classList.toggle('wr-ok', !!confirmed(s));
            s.note.textContent = s.busy ? '检查中…' : s.last ? `${s.last.source || '本机'} · ${label(s.last)} · ${stamp(s.last.at)}` : '';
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
        button.onclick = () => running ? cancel() : run(allowed);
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
