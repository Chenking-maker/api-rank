(() => {
    const $ = selector => document.querySelector(selector);
    const members = $('#members'), task = $('#task'), progress = $('#progress');
    const add = $('#add'), run = $('#run'), stop = $('#stop');
    let controller;

    function endpoint(value) {
        if (!/^https:\/\/[^/]/i.test(value) || /[?#\\@\s]/.test(value)) return '';
        try {
            const url = new URL(value);
            if (url.username || url.password || /\/chat\/completions\/*$/i.test(url.pathname)) return '';
            return url.href.replace(/\/+$/, '') + '/chat/completions';
        } catch { return ''; }
    }

    function numberMembers() {
        [...members.children].forEach((card, i) => {
            card.querySelector('h2').textContent = `成员 ${i + 1}`;
            card.querySelector('.remove').disabled = members.childElementCount === 1;
        });
        progress.textContent = `${members.childElementCount} 位成员`;
    }

    function createMember() {
        const card = $('template').content.firstElementChild.cloneNode(true);
        const get = selector => card.querySelector(selector);
        const station = get('select'), base = get('[type=url]'), key = get('[type=password]');
        const confirm = get('[type=checkbox]');
        function resetAddress() {
            key.value = '';
            confirm.checked = false;
            const target = endpoint(base.value);
            confirm.disabled = !target || !station.value;
            get('small').textContent = target || '请填写 HTTPS Base URL，不含账号、查询参数、片段或 /chat/completions';
        }
        station.onchange = () => { base.value = ''; resetAddress(); };
        base.oninput = resetAddress;
        get('.remove').onclick = () => { key.value = ''; card.remove(); numberMembers(); };
        get('.copy').onclick = async () => {
            try {
                await navigator.clipboard.writeText(get('pre').textContent);
                get('.copy').textContent = '已复制';
            } catch { get('.copy').textContent = '请手动复制'; }
        };
        members.append(card);
        numberMembers();
    }

    function prepare(card) {
        const get = selector => card.querySelector(selector);
        const target = endpoint(get('[type=url]').value);
        const check = get('[type=checkbox]');
        if (!target || !check.checked || check.disabled || get('small').textContent !== target) return null;
        return { target, model: get('.model').value.trim(), role: get('.role').value.trim(),
            key: get('[type=password]').value.trim(), state: get('strong'), output: get('pre'), copy: get('.copy') };
    }

    run.onclick = async () => {
        for (const field of document.querySelectorAll('main [required]')) {
            field.setCustomValidity(field.value.trim() ? '' : '请填写此项');
            if (!field.reportValidity()) return;
        }
        const team = Array.from(members.children, prepare);
        if (team.includes(null)) {
            progress.textContent = '请核对每位成员的 HTTPS 地址';
            return;
        }
        controller = new AbortController();
        const { signal } = controller;
        const controls = document.querySelectorAll('main :is(input,textarea,select,.remove,#run,#add):enabled');
        controls.forEach(el => el.disabled = true);
        stop.disabled = false;
        for (const member of team) {
            member.state.textContent = '等待中';
            member.output.textContent = '';
            member.copy.hidden = true;
            member.copy.textContent = '复制结果';
        }
        const history = [{ role: 'user', content: task.value.trim() }];
        let current = 0;
        let error;
        try {
            for (const member of team) {
                signal.throwIfAborted();
                progress.textContent = `协作中 ${current + 1} / ${team.length}`;
                member.state.textContent = '执行中';
                error = '请求失败，请检查网络、跨域权限和地址（禁止重定向）';
                const response = await fetch(member.target, {
                    method: 'POST', signal, redirect: 'error', credentials: 'omit', cache: 'no-store',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${member.key}` },
                    body: JSON.stringify({ model: member.model, messages: [
                        { role: 'system', content: `你的分工：${member.role}。根据原始任务和前序成员产出完成分工。` }, ...history
                    ] })
                });
                if (!response.ok) { error = `请求失败：HTTP ${response.status}`; throw new Error(); }
                error = '未收到有效的文本回复，请检查模型与接口格式';
                const content = (await response.json())?.choices?.[0]?.message?.content;
                signal.throwIfAborted();
                if (typeof content !== 'string' || !content.trim()) throw new Error();
                const result = content.replaceAll(member.key, '[已隐藏]');
                member.output.textContent = result;
                member.state.textContent = '已完成';
                member.copy.hidden = false;
                history.push({ role: 'assistant', content: `成员 ${++current}（${member.role}）：\n${result}` });
            }
            progress.textContent = '协作完成';
        } catch {
            const member = team[current];
            member.state.textContent = signal.aborted ? '已停止' : '失败';
            if (!signal.aborted) member.output.textContent = error;
            for (const next of team.slice(current + 1)) next.state.textContent = '未执行';
            progress.textContent = `成员 ${current + 1} ${member.state.textContent}`;
        } finally {
            controls.forEach(el => el.disabled = false);
            stop.disabled = true;
            controller = null;
        }
    };
    stop.onclick = () => controller?.abort();
    window.addEventListener('pagehide', () => {
        controller?.abort();
        members.querySelectorAll('[type=password]').forEach(input => input.value = '');
    });
    fetch('data/stations_info.json', { redirect: 'error' }).then(response => {
        if (!response.ok) throw new Error();
        return response.json();
    }).then(stations => {
        const select = $('template').content.querySelector('select');
        for (const { name, domain } of stations) {
            if (name && domain) select.add(new Option(`${name} · ${domain}`, domain));
        }
        if (select.length < 2) throw new Error();
        add.onclick = createMember;
        createMember();
        createMember();
        add.disabled = run.disabled = false;
    }).catch(() => { progress.textContent = '站点加载失败，请刷新重试'; });
})();
