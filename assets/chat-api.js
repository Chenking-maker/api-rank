const ChatAPI = (() => {
    function endpoint(value) {
        if (!/^https:\/\/[^/]/i.test(value) || /[?#\\@\s]/.test(value)) return '';
        try {
            const url = new URL(value);
            if (url.username || url.password || /\/chat\/completions\/*$/i.test(url.pathname)) return '';
            return url.href.replace(/\/+$/, '') + '/chat/completions';
        } catch { return ''; }
    }

    async function send({ target, model, key }, messages, signal, probe = false) {
        let reason = '网络或跨域错误，请检查地址与 CORS。已禁止重定向。';
        try {
            const response = await fetch(target, {
                method: 'POST', signal, redirect: 'error', credentials: 'omit', cache: 'no-store',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
                body: JSON.stringify({ model, messages, ...(probe ? { max_tokens: 8 } : {}) })
            });
            if (!response.ok) {
                const hints = {400:'检查参数与模型格式',401:'检查 Key',403:'检查权限',404:'检查路径或模型 ID',429:'检查额度或限流'};
                reason = `HTTP ${response.status} · ${hints[response.status] || '接口请求失败'}`;
                throw new Error();
            }
            reason = '接口未返回有效 JSON';
            const data = await response.json();
            signal.throwIfAborted();
            reason = '未收到非空文本，请检查模型、输出限制与接口格式';
            const text = data?.choices?.[0]?.message?.content;
            if (data?.error || typeof text !== 'string' || !text.trim()) throw new Error();
            const answer = text.replaceAll(key, '[已隐藏]');
            return arguments[4] ? {answer, tokens:data.usage?.total_tokens} : answer;
        } catch { throw new Error(reason); }
    }

    function connect(root, onChange = () => {}) {
        const get = s => root.querySelector(s);
        const base = get('[type=url]'), key = get('[type=password]'), model = get('.model');
        const button = get('.test'), state = get('.connection'), address = get('.address');
        let pending, lastBase = base.value;
        function invalidate() {
            pending?.abort();
            pending = null;
            if (base.value !== lastBase) key.value = '';
            lastBase = base.value;
            address.textContent = endpoint(base.value) || '请填写 HTTPS Base URL，不含账号、查询、片段或 /chat/completions';
            state.textContent = '未测试';
            onChange();
        }
        for (const field of [base, key, model]) field.addEventListener('input', invalidate);
        function read() {
            if (base.value !== lastBase) invalidate();
            const target = endpoint(base.value);
            if (!target || !key.value.trim() || !model.value.trim()) {
                state.textContent = '请填写正确的 HTTPS 地址、Key 和模型 ID';
                return null;
            }
            return { target, key: key.value.trim(), model: model.value.trim() };
        }
        button.onclick = async () => {
            const config = read();
            if (!config || pending) return;
            const request = pending = new AbortController();
            const timer = setTimeout(() => request.abort(), 20000);
            state.textContent = '正在测试…';
            try {
                await send(config, [{role:'user', content:'Reply OK'}], request.signal, true);
                if (pending !== request || !root.isConnected || request.signal.aborted) return;
                state.textContent = '文本连接可用';
                alert('文本连接可用，未验证视觉能力或模型身份。');
            } catch (e) {
                if (pending === request) state.textContent = request.signal.aborted ? '测试超时' : e.message;
            } finally {
                clearTimeout(timer);
                if (pending === request) pending = null;
            }
        };
        invalidate();
        return { read, busy: () => !!pending, clear() { key.value = ''; invalidate(); } };
    }
    return { send, connect, endpoint };
})();
