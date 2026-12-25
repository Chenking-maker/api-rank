(() => {
    const $ = s => document.querySelector(s), root = $('#workspace'), page = document.body.dataset.page;
    const all = s => Array.from(document.querySelectorAll(s));
    const theme = $('#theme');
    if (theme) theme.onclick = () => {
        const data = document.documentElement.dataset;
        data.theme = data.theme === 'dark' ? 'light' : 'dark';
    };
    const load = async name => (await fetch(`data/${name}.json`, {cache:'no-store'})).json();
    async function stations() {
        return (await load('stations_info')).filter(s => s.alive !== false && /^https:\/\//i.test(s.url));
    }
    function speed() {
        const box = $('#controls');
        box.innerHTML = `<section><b>我的 API · 单次测速</b><p>仅测试你有权使用的 HTTPS 接口。点击后直发一次「Reply OK」，最多生成 8 token，按平台规则可能收费。含网络和生成时间，30 秒超时。密钥仅本页使用，禁止跳转。</p>
        <input type="url" autocomplete="off" placeholder="HTTPS Base URL，例如 https://example.com/v1">
        <div class="duo"><input type="password" autocomplete="off" placeholder="API Key"><input placeholder="模型 ID"></div>
        <p id="destination"></p><button class="primary" id="probe">开始测速</button><button id="cancel" hidden>取消</button><output></output></section>`;
        const [url,key,model] = all('#controls input'), out = box.querySelector('output');
        let address = '', request;
        function update() {
            if (address !== url.value) key.value = '';
            address = url.value;
            $('#destination').textContent = '请求目标：' + (ChatAPI.endpoint(address.trim()) || '请填写 HTTPS 基础地址，不含 /chat/completions');
            out.textContent = '';
        }
        box.oninput = update;
        update();
        $('#cancel').onclick = () => request.abort();
        $('#probe').onclick = async () => {
            if (address !== url.value) update();
            const config = {target:ChatAPI.endpoint(address.trim()),key:key.value.trim(),model:model.value.trim()};
            if (!config.target || !config.key || !config.model) { out.textContent = '请补全地址、密钥与模型'; return; }
            request = new AbortController();
            const timer = setTimeout(()=>request.abort('timeout'),30000);
            const busy = active => {
                all('#controls input,#probe').forEach(el=>el.disabled=active);
                $('#cancel').hidden = !active;
                document.body.classList.toggle('scanning',active);
            };
            busy(true);
            out.textContent = '等待完整响应…';
            const start = performance.now();
            try {
                await ChatAPI.send(config,[{role:'user',content:'Reply OK'}],request.signal,true);
                out.textContent = '成功';
            } catch (e) {
                out.textContent = request.signal.aborted ? (request.signal.reason==='timeout'?'超时':'已取消') : '失败 · '+e.message;
            } finally {
                out.textContent += ` · ${Math.round(performance.now()-start)} ms`;
                clearTimeout(timer);
                busy(false);
            }
        };
    }
    async function chat(page) {
        const arena = page === 'arena';
        const config = i => `<section class="config"><b>连接 ${i}</b><label><input type="url" placeholder="HTTPS Base URL，如 https://example.com/v1" autocomplete="off"></label><input type="password" autocomplete="off" placeholder="API Key"><input placeholder="模型 ID"></section>`;
        root.innerHTML = `<p>覆盖 GPT、Claude、Gemini、DeepSeek 等模型。仅限支持 CORS 的 OpenAI 兼容接口；密钥不保存，问题和密钥直接发送至所填地址，可能产生费用。只使用可信端点。</p>
            <div class="duo">${config(1)}${arena ? config(2) : '<section><b>场景示例</b><p id="sample"></p><button id="use">填入示例</button></section>'}</div>
            <section><textarea rows="4" placeholder="输入问题"></textarea><button class="primary" id="send">${arena?'开始盲评':'发送'}</button><button hidden id="stop">取消</button><button id="reset">清空</button> <span role="status"></span></section>
            <div id="result"></div><section id="vote" hidden>仅本轮本地投票，不上传。<button>A 更好</button><button>B 更好</button><button>平局</button></section>${arena?'':'<section id="matches">站库匹配 · 邀请链接（请自行确认型号与费用）<br></section>'}`;
        const question = $('textarea'), result = $('#result'), vote = $('#vote'), info = root.querySelector('[role=status]');
        let history = [], controller;
        function clear() {
            history = [];
            result.replaceChildren();
            vote.hidden = true;
            info.textContent = '';
        }
        for (const group of all('.config')) group.oninput = e => {
            if (e.target.type === 'url') group.querySelector('[type=password]').value = '';
            clear();
        };
        $('#reset').onclick = () => {
            clear();
            question.value = '';
            all('.config input').forEach(el => el.value = '');
        };
        $('#stop').onclick = () => controller.abort();
        $('#send').onclick = async () => {
            const configs = all('.config').map(group => {
                const [base,key,model] = Array.from(group.querySelectorAll('input'),el=>el.value.trim());
                return {target:ChatAPI.endpoint(base), key, model};
            });
            const prompt = question.value.trim();
            if (!prompt || configs.some(c=>!c.target || !c.key || !c.model)) {
                info.textContent = '请补全 HTTPS Base URL（不含 /chat/completions）、密钥、模型和问题';
                return;
            }
            if (arena) {
                clear();
                if (crypto.getRandomValues(new Uint8Array(1))[0] < 128) configs.reverse();
            }
            const messages = history.concat({role:'user',content:prompt});
            const busy = value => {
                $('#stop').hidden = !value;
                all('.config input,#reset,#send,#use,textarea').forEach(el=>el.disabled=value);
            };
            busy(true);
            info.textContent = '等待响应…';
            controller = new AbortController();
            const timer = setTimeout(()=>controller.abort('timeout'),120000);
            const answers = await Promise.all(configs.map(async c => {
                const start = performance.now();
                try {
                    const data = await ChatAPI.send(c,messages,controller.signal,false,true);
                    return {...data, model:c.model, host:new URL(c.target).host, ms:Math.round(performance.now()-start)};
                } catch (e) { return {error:e.message}; }
            }));
            clearTimeout(timer);
            if (!result.isConnected) return;
            busy(false);
            if (controller.signal.aborted) {
                info.textContent = controller.signal.reason === 'timeout' ? '请求超时' : '已取消';
                return;
            }
            const success = answers.every(a=>!a.error);
            info.textContent = success ? (arena?'请选择答案':'已回复') : '请求失败，请检查配置后重试';
            result.className = arena?'duo':'';
            const labels = answers.map((a,i)=> {
                const panel = document.createElement('section'), label = document.createElement('b'), text = document.createElement('pre');
                label.textContent = arena?'AB'[i]:'对话';
                text.textContent = (arena?'':prompt+'\n\n') + (a.answer || a.error);
                panel.append(label,text);
                result.append(panel);
                return label;
            });
            if (!success) return;
            function reveal() {
                answers.forEach((a,i)=> labels[i].textContent += ` · ${a.model} @ ${a.host} · ${a.ms} ms` + (Number.isFinite(a.tokens)?` · ${a.tokens} token`:''));
            }
            if (!arena) {
                history = messages.concat({role:'assistant',content:answers[0].answer});
                question.value = '';
                reveal();
            } else {
                vote.hidden = false;
                all('#vote button').forEach(button=>button.onclick = () => {
                    vote.hidden = true;
                    info.textContent = '本地选择：'+button.textContent;
                    reveal();
                });
            }
        };
        if (!arena) {
            $('#sample').textContent = {gpt:'请整理成任务表：周五前小林提交报价，小李负责审核，期限未定。',claude:'找出以下条款的歧义并改写：随时可退，付款七天后不接受退款。',gemini:'为杭州两日游设计步行和公交两套方案，每人预算 500 元。',deepseek:'用 Python 实现二分查找，解释空数组和重复值的处理。'}[page];
            $('#use').onclick = () => question.value = $('#sample').textContent;
            const matchedSites = (await stations()).filter(s=>s.models?.some(m=>m.toLowerCase().includes(page)))
                .sort((a,b)=>b.score-a.score);
            const spotlight = new Set(['huanvel.com','icodeeasy.ai','antirefusal.com','vola.buzz']);
            const matches = [...matchedSites.slice(0,8), ...matchedSites.slice(8).filter(site=>spotlight.has(site.domain))];
            if (!result.isConnected) return;
            for (const site of matches) {
                const a = document.createElement('a');
                a.href = site.url;
                a.rel = 'noreferrer sponsored';
                a.target = '_blank';
                a.textContent = site.name;
                $('#matches').append(a);
            }
            if (!matches.length) $('#matches').append('暂无匹配');
        }
    }
    async function statusMap() {
        root.innerHTML = `<section><input id="filter" placeholder="按名称或域名筛选"><button id="reload">刷新站库</button> 历史延迟：绿 ≤ 500 ms · 蓝 ≤ 1500 ms · 橙 > 1500 ms · 灰 未知<div id="heat"></div></section><section id="detail"></section>`;
        $('#reload').onclick = ()=>location.reload();
        const [sites,archive] = await Promise.all([stations(),load('portal-history')]);
        const detail = $('#detail');
        function show(site,latency) {
            const home = new URL(site.url), host = home.hostname, key = 'portal:'+host;
            const samples = Object.entries(archive[host] || {}).sort();
            let local = [];
            try { local = JSON.parse(localStorage.getItem(key)||'[]'); } catch {}
            detail.innerHTML = '<b></b><p></p><div class="series"></div><button class="primary">本机重测官网</button> 仅请求 HTTPS 首页。跨域不可读、超时或跳转均记未知。<div class="series"></div><pre></pre>';
            detail.querySelector('b').textContent = `${site.name} · ${host} · 站库 ${latency}（${site.last_check || '时间未知'}）`;
            detail.querySelector('p').textContent = samples.length ? `仓库检测可用率 ${(100*samples.reduce((n,[,v])=>n+v,0)/samples.length).toFixed(1)}% · ${samples.length} 次 · ${samples[0][0]} 至 ${samples.at(-1)[0]}（按原检测规则，非 SLA）` : '没有该域名的历史检测';
            const [past,now] = detail.querySelectorAll('.series');
            function bar(node,label,height,unknown) {
                const col = document.createElement('i');
                col.title = label;
                col.style.height = height+'%';
                if (unknown) col.style.background = '#97a5ba';
                node.append(col);
            }
            samples.forEach(([date,v])=>bar(past,date+(v?' 可用':' 异常'),v?95:12,!v));
            const log = detail.querySelector('pre');
            function trend() {
                now.replaceChildren();
                const peak = Math.max(1,...local.map(r=>r.ms||0));
                local.forEach(r=>bar(now,r.label,r.ms?Math.max(5,100*r.ms/peak):5,!r.ms));
                log.textContent = local.length ? local.map(r=>r.label).reverse().join('\n') : '暂无本机样本';
            }
            trend();
            const btn = detail.querySelector('button');
            btn.onclick = async () => {
                btn.disabled = true;
                const start = performance.now();
                let state = '未知', ms = null;
                try {
                    const res = await fetch(home.origin+'/',{method:'HEAD',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(8000)});
                    ms = Math.round(performance.now()-start);
                    state = `HTTP ${res.status} · ${ms} ms`;
                } catch {}
                local.push({ms,label:new Date().toLocaleString()+' · '+state});
                local = local.slice(-30);
                trend();
                try { localStorage.setItem(key,JSON.stringify(local)); } catch { log.append('（未保存）'); }
                btn.disabled = false;
            };
        }
        function render() {
            $('#heat').replaceChildren();
            detail.replaceChildren();
            const query = $('#filter').value.trim().toLowerCase();
            for (const site of sites) {
                if (!(site.name+' '+site.domain).toLowerCase().includes(query)) continue;
                const ms = Number(site.response_time)*1000;
                const latency = ms>0 ? Math.round(ms)+' ms' : '未知';
                const btn = document.createElement('button');
                btn.style.setProperty('--heat',!(ms>0)?'#98a5b8':ms<=500?'#18b893':ms<=1500?'#488aff':'#fb964d');
                btn.textContent = site.name+'\n'+latency;
                btn.onclick = () => { show(site,latency); detail.scrollIntoView({block:'nearest'}); };
                if (!$('#heat').childElementCount) show(site,latency);
                $('#heat').append(btn);
            }
            if (!$('#heat').childElementCount) detail.textContent = '没有匹配站点';
        }
        $('#filter').oninput = render;
        render();
    }
    const unavailable = () => root.append('站库暂时不可用，请刷新。');
    if (page === 'status') {
        speed();
        statusMap().catch(unavailable);
    } else {
        const modes = {arena:'双模型盲评',gpt:'GPT',claude:'Claude',gemini:'Gemini',deepseek:'DeepSeek'};
        function switchMode() {
            const hash = location.hash.slice(1);
            const mode = Object.hasOwn(modes,hash) ? hash : 'arena';
            if ($('#stop') && !$('#stop').hidden) { $('#stop').click(); }
            $('#controls').innerHTML = Object.entries(modes).map(([id,label])=>`<a href="#${id}" aria-current="${mode===id}">${label}</a>`).join('');
            chat(mode).catch(unavailable);
        }
        window.addEventListener('hashchange',switchMode);
        switchMode();
    }
})();
