(() => {
    const $ = s => document.querySelector(s);
    const members = $('#members'), progress = $('#progress'), run = $('#run'), stop = $('#stop');
    const files = $('#files'), attachments = [];
    let controller;

    function snapshot(source, w, h) {
        if (!w || !h || w * h > 32000000) throw new Error();
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 1024 / Math.max(w,h));
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = 'white';
        ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(source,0,0,canvas.width,canvas.height);
        return canvas.toDataURL('image/jpeg', .82);
    }

    function waitFor(video, event) {
        return new Promise((resolve, reject) => {
            function finish(callback) {
                clearTimeout(timer);
                video['on' + event] = video.onerror = null;
                callback();
            }
            const timer = setTimeout(() => finish(reject), 12000);
            video.onerror = () => finish(reject);
            video['on' + event] = () => finish(resolve);
        });
    }

    async function decode(file, video) {
        const url = URL.createObjectURL(file);
        try {
            if (!video) {
                const image = new Image();
                image.src = url;
                await image.decode();
                return [snapshot(image, image.naturalWidth, image.naturalHeight)];
            }
            const clip = document.createElement('video');
            clip.muted = clip.playsInline = true;
            clip.preload = 'auto';
            clip.src = url;
            await waitFor(clip, 'loadedmetadata');
            // MediaRecorder WebM may omit duration until the first seek to the end.
            if (clip.duration === Infinity) {
                clip.currentTime = Number.MAX_SAFE_INTEGER;
                await waitFor(clip, 'seeked');
            }
            if (!Number.isFinite(clip.duration) || clip.duration <= 0) throw new Error();
            const frames = [];
            for (const point of [.1,.5,.9]) {
                clip.currentTime = clip.duration * point;
                await waitFor(clip, 'seeked');
                frames.push(snapshot(clip, clip.videoWidth, clip.videoHeight));
            }
            return frames;
        } finally { URL.revokeObjectURL(url); }
    }

    files.onchange = async () => {
        const selected = [...files.files];
        files.value = '';
        const status = $('#mediaStatus');
        if (selected.length + attachments.length > 4) {
            status.textContent = '最多 4 个文件';
            return;
        }
        run.disabled = files.disabled = true;
        status.textContent = '正在本地处理…';
        const errors = [];
        try {
            for (const file of selected) {
                const video = file.type.startsWith('video/');
                if ((!video && !/^image\/(png|jpeg|webp)$/.test(file.type)) || file.size > (video ? 40 : 8) * 1048576) {
                    errors.push(`${file.name}：类型或大小超限`);
                    continue;
                }
                try {
                    const frames = await decode(file, video);
                    const remove = document.createElement('button');
                    frames.forEach(src => {
                        const img = new Image();
                        img.src = src;
                        img.alt = video ? '视频抽帧' : '图片预览';
                        remove.append(img);
                    });
                    remove.append(` 移除 ${file.name}`);
                    attachments.push(frames);
                    remove.onclick = () => { attachments.splice(attachments.indexOf(frames), 1); remove.remove(); };
                    $('#preview').append(remove);
                } catch { errors.push(`${file.name}：无法解码或分辨率过高`); }
            }
        } finally {
            status.textContent = errors.join('；');
            run.disabled = files.disabled = false;
        }
    };

    function numberMembers() {
        [...members.children].forEach((card, i) => {
            card.querySelector('h2').textContent = `成员 ${i + 1}`;
            card.querySelector('.remove').disabled = members.childElementCount === 1;
        });
        progress.textContent = `${members.childElementCount} 位成员`;
    }

    function createMember() {
        const card = $('template').content.firstElementChild.cloneNode(true);
        const get = s => card.querySelector(s);
        card.api = ChatAPI.connect(card);
        get('.remove').onclick = () => { card.api.clear(); card.remove(); numberMembers(); };
        get('.copy').onclick = async () => {
            try {
                await navigator.clipboard.writeText(get('pre').textContent);
                get('.copy').textContent = '已复制';
            } catch { get('.copy').textContent = '请手动复制'; }
        };
        members.append(card);
        numberMembers();
    }

    run.onclick = async () => {
        for (const field of document.querySelectorAll('main [required]')) {
            field.setCustomValidity(field.value.trim() ? '' : '请填写此项');
            if (!field.reportValidity()) return;
        }
        const team = [];
        for (const card of members.children) {
            const config = card.api.read();
            if (!config || card.api.busy()) {
                progress.textContent = '请核对参数并等待测试结束';
                return;
            }
            team.push({ ...config, role:card.querySelector('.role').value.trim(), state:card.querySelector('strong'),
                output:card.querySelector('pre'), copy:card.querySelector('.copy') });
        }
        controller = new AbortController();
        const { signal } = controller;
        const controls = document.querySelectorAll('main :is(input,textarea,button:not(.copy)):enabled');
        controls.forEach(el => el.disabled = true);
        stop.disabled = false;
        for (const member of team) {
            member.state.textContent = '等待中';
            member.output.textContent = '';
            member.copy.hidden = true;
            member.copy.textContent = '复制结果';
        }
        const text = $('#task').value.trim();
        const content = attachments.length ? [{type:'text', text}, ...attachments.flat().map(url => ({type:'image_url', image_url:{url}}))] : text;
        const history = [{ role:'user', content }];
        let current = 0;
        try {
            for (const member of team) {
                signal.throwIfAborted();
                progress.textContent = `协作中 ${current + 1} / ${team.length}`;
                member.state.textContent = '执行中';
                const result = await ChatAPI.send(member, [
                    { role:'system', content:`你的分工：${member.role}。根据原始任务和前序成员产出完成分工。` }, ...history
                ], signal);
                signal.throwIfAborted();
                member.output.textContent = result;
                member.state.textContent = '已完成';
                member.copy.hidden = false;
                history.push({role:'assistant', content:`成员 ${++current}（${member.role}）：\n${result}`});
            }
            progress.textContent = '协作完成';
        } catch (e) {
            const member = team[current];
            member.state.textContent = signal.aborted ? '已停止' : '失败';
            if (!signal.aborted) member.output.textContent = e.message;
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
        for (const card of members.children) card.api.clear();
    });
    $('#add').onclick = createMember;
    createMember();
    createMember();
})();
