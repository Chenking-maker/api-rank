const stationFilters = (() => {
    const rules = {
        claude: /claude|sonnet|haiku|opus|anthropic/i,
        gpt: /gpt|codex|\bo[134]\b/i,
        gemini: /gemini|双子座|nano[ -]?banana/i,
        domestic: /domestic|国产模型|国产大模型|国模|deepseek|深度求索|qwen|千问|智谱|glm|kimi|\bkemi\b|moonshot|月之暗面|豆包|doubao|混元|hunyuan|文心|ernie|讯飞|xunfei|百川|baichuan|minimax|阶跃|stepfun|yi-\d|零一万物|mimo|seedream/i,
        cheap: /\bcheap\b|低价|最低价格|低成本|价格低|特价|低至\s*0\.\d+\s*[x倍]|\d(?:\.\d+)?\s*折(?!扣)/i,
        enterprise: /enterprise|企业级|企业服务|企业用户|企业客户|企业专|企业稳定|私有化部署|\bsla\b/i,
        image: /\bimage\b|drawing|绘图|绘画|生图|图像生成|图片生成|生成图片|生成图像|文生图|图生图|midjourney|\bmj\b|dall[ -]?e|stable[ -]?diffusion|sdxl|\bflux\b|nano[ -]?banana|seedream|即梦/i
    };
    const stations = new Map();
    let cache = new WeakMap();
    function host(url) {
        try { return new URL(url).hostname.replace(/^www\./, ''); }
        catch { return ''; }
    }
    function load(rows) {
        stations.clear();
        for (const row of rows) {
            const key = host(row.url);
            if (!key) continue;
            if (!stations.has(key)) stations.set(key, []);
            stations.get(key).push(row);
        }
        cache = new WeakMap();
    }
    function index(card) {
        const key = host(card.querySelector('.btn-primary')?.href);
        const rows = stations.get(key) || [];
        const tags = new Set((card.dataset.tags || '').toLowerCase().split(/[,\s]+/).filter(Boolean));
        const evidence = [card.querySelector('.rank-desc')?.textContent, card.querySelector('.rank-tags')?.textContent,
            ...rows.flatMap(site => [site.description, site.display_tags, site.display_metrics?.map(metric => metric.value),
                site.models, site.features]), ...tags].join(' ').toLowerCase();
        if (rows.some(site => ['low', 'cheap', 'free'].includes(site.price))) tags.add('cheap');
        for (const [tag, pattern] of Object.entries(rules)) {
            if (pattern.test(evidence)) tags.add(tag);
        }
        card.dataset.tags = [...tags].join(',');
        const text = [key, ...rows.map(site => site.name), card.querySelector('.rank-name')?.textContent, evidence, ...tags].join(' ').toLowerCase();
        const item = { tags, text };
        cache.set(card, item);
        return item;
    }
    function matches(card, category, query) {
        const { tags, text } = cache.get(card) || index(card);
        return (category === 'all' || tags.has(category)) && text.includes(query);
    }
    return { load, matches };
})();
