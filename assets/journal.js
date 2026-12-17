const themeButton = document.querySelector('#theme');
function updateTheme() {
    themeButton.textContent = document.documentElement.dataset.theme === 'dark' ? '浅色' : '深色';
}
updateTheme();
themeButton.onclick = () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    updateTheme();
    localStorage.setItem('theme', theme);
};

const archive = document.querySelector('#archive');
if (archive) {
    const articles = [...archive.querySelectorAll('.item')];
    const search = archive.querySelector('input');
    const tag = archive.querySelector('select');
    const pages = archive.querySelector('.pages');
    const size = 9;
    const tags = [...new Set(articles.map(item => item.dataset.tag))];
    for (const name of tags) tag.add(new Option(name, name));
    function display(requested, mode) {
        const keywords = search.value.trim().toLowerCase().split(/\s+/);
        const results = articles.filter(item => (!tag.value || tag.value === item.dataset.tag) &&
            keywords.every(word => item.textContent.toLowerCase().includes(word)));
        const total = Math.ceil(results.length / size);
        const page = Math.max(1, Math.min(total, parseInt(requested, 10) || 1));
        const visible = new Set(results.slice((page - 1) * size, page * size));
        articles.forEach(item => item.hidden = !visible.has(item));
        archive.querySelector('.count').textContent = total ? `${results.length} 篇文章 · 第 ${page} / ${total} 页` : '没找到相关文章，试试其他关键词或重置筛选。';
        pages.textContent = '';
        for (let n = 1; n <= total && total > 1; n++) {
            const button = document.createElement('button');
            button.textContent = n;
            button.setAttribute('aria-label', `第 ${n} 页`);
            if (n === page) button.setAttribute('aria-current', 'page');
            button.onclick = () => {
                display(n, 'pushState');
                archive.focus({preventScroll:true});
                archive.scrollIntoView();
            };
            pages.append(button);
        }
        if (mode) {
            const url = new URL(location.href);
            for (const [key, value] of Object.entries({q:search.value.trim(),tag:tag.value,page:page > 1 ? page : ''})) {
                if (value) url.searchParams.set(key, value);
                else url.searchParams.delete(key);
            }
            history[mode](null, '', url);
        }
    }
    function restore() {
        const params = new URLSearchParams(location.search);
        search.value = params.get('q') || '';
        tag.value = tags.includes(params.get('tag')) ? params.get('tag') : '';
        display(params.get('page'));
    }
    search.oninput = () => display(1, 'replaceState');
    tag.onchange = () => display(1, 'pushState');
    archive.querySelector('#clear').onclick = () => {
        search.value = tag.value = '';
        display(1, 'pushState');
        search.focus();
    };
    window.addEventListener('popstate', restore);
    restore();
    archive.querySelector('.tools').hidden = false;
}
