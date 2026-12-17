(() => {
    const $ = s => document.querySelector(s);
    const history = [], log = $('#history'), status = $('#status'), prompt = $('#prompt');
    const scenes = [
        ['01　序列', '用 Python 给整数列表去重，保留首次出现的顺序。用 [3, 1, 3, 2] 验证。', 'def unique(items):\n    return list(dict.fromkeys(items))\n\nassert unique([3, 1, 3, 2]) == [3, 1, 2]'],
        ['02　回声', '失联十年的探测器发回一张家门口的照片。以第一人称写一个故事开头，用声音制造悬念。', '照片传完时，耳机里响了三下敲门声。\n我认得门上那块歪斜的铜牌，也认得父亲敲门的节奏。十年前，我把他的骨灰装进探测器，亲手封死了舱门。\n第四声，是从走廊里传来的。'],
        ['03　潮汐', '上周 800 人访问、40 人注册，本周 1200 人访问、48 人注册。注册表现变好了吗？给出下一步建议。', '注册人数增长 20%，但转化率从 40/800 = 5% 降至 48/1200 = 4%，下降 1 个百分点。\n按上周转化率，本周应有 60 人注册，比实际多 12 人。先按渠道拆分流量和转化率，再判断是流量结构变化还是注册流程出了问题。']
    ];
    const modes = [...document.querySelectorAll('[data-scene]')];
    const selected = new URLSearchParams(location.search).get('scene');
    function selectScene(index) {
        const [title, question, answer] = scenes[index];
        $('#figure').textContent = title;
        $('#question').textContent = question;
        $('#answer').textContent = answer;
        $('#sky').dataset.index = index;
        modes.forEach((button,i) => button.setAttribute('aria-pressed', i === index));
    }
    modes.forEach((button,i) => button.onclick = () => selectScene(i));
    selectScene(Math.max(0, modes.findIndex(b => b.dataset.scene === selected)));
    $('#use').onclick = () => {
        if (prompt.disabled) return;
        if (prompt.value.trim() && !confirm('替换当前未发送的草稿？')) return;
        prompt.value = $('#question').textContent;
        $('#chat').scrollIntoView();
        prompt.focus({preventScroll:true});
    };
    $('#share').onclick = async () => {
        const url = new URL(location.pathname, location.origin);
        url.searchParams.set('scene', modes[$('#sky').dataset.index].dataset.scene);
        try {
            await navigator.clipboard.writeText(url.href);
            $('#share').textContent = '链接已复制';
            setTimeout(() => $('#share').textContent = '分享场景 ↗', 1800);
        } catch { window.prompt('复制场景链接', url.href); }
    };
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
