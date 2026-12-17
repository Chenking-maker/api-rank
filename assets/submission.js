(() => {
    const byId = id => document.getElementById(id);
    const form = byId('application'), next = byId('next'), copy = byId('copy');
    const feedback = byId('feedback'), status = byId('status');
    const domains = new Set();
    let directory = '正在核对站点目录…';
    const normalize = host => host.toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
    async function loadDirectory(file) {
        const response = await fetch(`data/${file}.json`, {signal: AbortSignal.timeout?.(12000)});
        if (!response.ok) throw new Error(file);
        const sites = await response.json();
        if (!Array.isArray(sites) || !sites.length) throw new Error(file);
        for (const site of sites) {
            if (site.domain) domains.add(normalize(site.domain));
            try { domains.add(normalize(new URL(site.url).hostname)); } catch { /* 无有效官网 */ }
        }
    }
    Promise.all(['stations_info','pending_stations','stations_58'].map(loadDirectory))
        .then(() => { directory = ''; })
        .catch(() => { directory = '目录暂不可用，无法查重。请刷新重试。'; })
        .finally(render);

    function homepage(raw) {
        if (!/^(?:https?:\/\/)?[^\s\/:@?#%\\]+\/?$/iu.test(raw)) return null;
        try {
            const url = new URL(/^https?:/i.test(raw) ? raw : `https://${raw}`);
            url.hostname = url.hostname.replace(/\.$/, '');
            const domain = normalize(url.hostname);
            if (domain.length > 240 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(domain)) return null;
            if (/\.(local|localhost|internal|lan|home|invalid|onion)$/.test(domain)) return null;
            return {domain, url:url.origin};
        } catch { return null; }
    }
    function render() {
        const name = byId('station').value.trim(), description = byId('description').value.trim();
        const raw = byId('website').value.trim(), site = homepage(raw);
        const sensitive = /@|https?:|www\.|(?:sk|rk|pk)-[\w-]{5,}|gh[pousr]_|github_pat_|bearer\s|密码|密钥|邀请码|微信|手机号|(?:api[ _-]?key|token|secret|password|cookie)\s*[:=：]|\d{11}|[a-z\d_-]{28,}|[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/i;
        const unsafe = sensitive.test(`${name}\n${description}`.normalize('NFKC')) || sensitive.test(site?.domain || '');
        const domain = site?.domain;
        const filename = `submissions/${domain || '域名'}.json`;
        const value = JSON.stringify({name, url:site?.url || '', ...(description && {description})}, null, 2);
        byId('filename').textContent = unsafe ? '' : filename;
        byId('preview').textContent = unsafe ? '请先移除疑似敏感内容。' : value;
        byId('suggestion').textContent = `收录申请：${unsafe || !name ? '站名' : name}`;
        feedback.textContent = '';
        let error = '';
        if (unsafe) error = '请移除联系方式、链接或疑似密钥。';
        else if (raw && !site) error = '请只填公开官网域名，不含账号、路径、端口或参数。';
        else if (domains.has(domain)) error = '该域名已在站点目录或待审列表中，请勿重复申请。';
        else if (site && directory) error = directory;
        else if (site && !name) error = '请填写站点名称。';
        let href = '';
        if (!error && site) {
            href = `https://github.com/Chenking-maker/api-rank/new/master?filename=${filename}&value=${encodeURIComponent(value)}`;
            if (href.length > 1800) error = '编码后链接过长，请缩短名称或简介。';
        }
        status.textContent = error || (site ? '站点目录未重复，请同时核对已有 PR。' : '可直接输入域名，默认使用 HTTPS。');
        status.classList.toggle('error', !!error);
        copy.disabled = next.disabled = !!error || !href;
        return next.disabled ? null : {href, value};
    }
    form.oninput = render;
    form.onsubmit = event => {
        event.preventDefault();
        const draft = render();
        if (draft) window.open(draft.href, '_blank', 'noopener,noreferrer');
    };
    copy.onclick = async () => {
        const draft = render();
        if (!draft) return;
        try {
            await navigator.clipboard.writeText(draft.value);
            feedback.textContent = '已复制公开 JSON。';
        } catch { feedback.textContent = '请选中预览内容手动复制。'; }
    };
    render();
})();

(() => {
    const canvas = document.querySelector('#threads'), ctx = canvas.getContext('2d');
    const motion = document.querySelector('#motion'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let paused = reduced.matches, timer, t = 0, x = .68, y = .34, tx = x, ty = y;
    function draw() {
        const w = canvas.clientWidth, h = canvas.clientHeight, mobile = w < 780;
        const scale = Math.min(devicePixelRatio, 1.25, Math.sqrt(1450000/(w*h)));
        if (canvas.width !== Math.round(w*scale) || canvas.height !== Math.round(h*scale)) {
            canvas.width = Math.round(w*scale);
            canvas.height = Math.round(h*scale);
        }
        ctx.setTransform(scale,0,0,scale,0,0);
        ctx.clearRect(0,0,w,h);
        x += (tx-x)*.15;
        y += (ty-y)*.15;
        const ink = ctx.createLinearGradient(0,h,w,0);
        ink.addColorStop(0,'#168bff70');
        ink.addColorStop(.5,'#367bf614');
        ink.addColorStop(1,'#00aaff80');
        ctx.strokeStyle = ink;
        const count = mobile ? 24 : 48;
        for (let i=0; i<count; i++) {
            const f = i/count, wave = .18*Math.sin(t+f*4);
            ctx.beginPath();
            ctx.moveTo(-1,h*(.45+.46*f+wave));
            ctx.bezierCurveTo(w*(.28+.36*x),h*(1.1-f+wave),w*(.55+.3*x),h*(y-.6+f*.8),w+1,h*(.06+f*.47+wave));
            ctx.stroke();
        }
        if (!paused && !document.hidden) {
            t += mobile ? .035 : .022;
            timer = setTimeout(draw, mobile ? 80 : 50);
        }
    }
    function sync() {
        clearTimeout(timer);
        motion.textContent = paused ? '播放动效' : '暂停动效';
        if (!document.hidden) draw();
    }
    motion.onclick = () => { paused = !paused; sync(); };
    reduced.onchange = () => { paused = reduced.matches; sync(); };
    window.addEventListener('pointermove', e => {
        if (paused || document.hidden) return;
        tx = e.clientX/innerWidth;
        ty = e.clientY/innerHeight;
    }, {passive:true});
    document.addEventListener('visibilitychange', sync);
    new ResizeObserver(sync).observe(canvas);
})();
