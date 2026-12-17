(() => {
    const $ = s => document.querySelector(s);
    const history = [], log = $('#history'), status = $('#status'), prompt = $('#prompt');
    let controller;
    function clear() {
        controller?.abort();
        history.length = 0;
        log.replaceChildren();
        status.textContent = '';
    }
    const api = ChatAPI.connect($('#chat'), clear);
    $('#clear').onclick = clear;
    $('#stop').onclick = () => controller?.abort();
    window.addEventListener('pagehide', api.clear);
    for (const button of document.querySelectorAll('[data-text]')) {
        button.onclick = () => { prompt.value = button.dataset.text; prompt.focus(); };
    }
    $('#run').onclick = async () => {
        const config = api.read();
        if (!config) return;
        if (api.busy()) { status.textContent = '请等待测试结束'; return; }
        const content = prompt.value.trim();
        if (!content) { prompt.focus(); return; }
        const message = {role:'user', content};
        const controls = document.querySelectorAll('#chat :is(input,button,textarea):enabled');
        controls.forEach(el => el.disabled = true);
        $('#stop').disabled = false;
        controller = new AbortController();
        const {signal} = controller;
        status.textContent = '等待回复…';
        try {
            const reply = await ChatAPI.send(config, [...history, message], signal);
            signal.throwIfAborted();
            history.push(message, {role:'assistant', content:reply});
            const turn = document.createElement('pre');
            turn.textContent = `我：${content}\n\n${config.model}：${reply}`;
            log.append(turn);
            prompt.value = status.textContent = '';
        } catch (e) { status.textContent = signal.aborted ? '已停止' : e.message; }
        finally {
            controller = null;
            controls.forEach(el => el.disabled = false);
            $('#stop').disabled = true;
        }
    };

    const checks = new Map();
    function render(root, stations) {
        root.textContent = stations.length ? '' : '暂无明确收录';
        for (const station of stations) {
            const row = document.createElement('div');
            row.className = 'row platform';
            const check = checks.get(station.name);
            const label = {hit:'网页提及全名', miss:'可读页未找到全名', unreadable:'未取得可读正文'}[check?.status];
            row.textContent = `${station.name} · ${station.score.toFixed(2)} 分 · ${station.alive ? '活跃' : '非活跃'} · ${label || '无网页检查记录'}`;
            if (check?.status === 'hit') {
                const source = document.createElement('a');
                source.href = check.urls[0];
                source.target = '_blank';
                source.rel = 'noopener noreferrer';
                source.textContent = '查看网页来源 ↗';
                row.append(source);
            }
            if (station.alive && /^https:\/\//i.test(station.url)) {
                const link = document.createElement('a');
                link.href = station.url;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.textContent = '去核实并注册 ↗';
                row.append(link);
            }
            root.append(row);
        }
    }
    async function load(file) {
        const response = await fetch(`data/${file}.json`, {redirect:'error'});
        if (!response.ok) throw new Error();
        return response.json();
    }
    Promise.all([load('stations_info'), load('astra_checks').catch(() => null)]).then(([stations, report]) => {
        const fullName = /(?<![a-z0-9])gpt[\s._/·–—‑‐-]*6\s*[._–—-]\s*3[\s._/·–—‑‐-]*astra(?![a-z0-9])/i;
        const negative = /不支持|未支持|暂不|不提供|没有|暂无|下架|不可用|未上线|不包含|尚未|未收录|敬请期待|即将|\b(no|not|unsupported|unavailable|without|removed|coming soon|doesn.t|don.t)\b/i;
        const records = s => [s.description,s.models,s.display_tags,s.display_metrics].some(field => {
            const text = JSON.stringify(field ?? '').normalize('NFKC');
            const m = fullName.exec(text);
            return m && !negative.test(text.slice(Math.max(0,m.index-50),m.index+m[0].length+50));
        });
        for (const item of report?.results || []) {
            const s = stations.find(s => s.name === item.name);
            if (!s) continue;
            if (item.status === 'hit' && !item.urls[0]?.startsWith(`https://${new URL(s.url).hostname}/`)) continue;
            checks.set(item.name,item);
        }
        const count = status => [...checks.values()].filter(c => c.status === status).length;
        const sources = new Set([...checks.values()].filter(c => c.status === 'hit').map(c => c.urls[0]));
        $('#summary').textContent = report ? `${report.date} 检查 ${checks.size} 条活跃记录：网页提及全名 ${count('hit')} 条（${sources.size} 个不同网址），可读页未找到 ${count('miss')} 条，未取得可读正文 ${count('unreadable')} 条。` : '网页检查结果暂不可读。';
        stations.sort((a,b) => b.score - a.score);
        const hit = s => checks.get(s.name)?.status === 'hit';
        render($('#exact'), stations.filter(hit));
        render($('#records'), stations.filter(s => !hit(s) && records(s)));
        const candidates = stations.filter(s => s.alive && !hit(s) && !records(s) && (s.models?.includes('gpt') || s.name.includes('吨吨')));
        render($('#candidates'), candidates.filter((s,i) => i < 4 || s.name.includes('吨吨')));
    }).catch(() => { $('#summary').textContent = '平台资料暂时无法读取，请稍后刷新。'; });
})();
