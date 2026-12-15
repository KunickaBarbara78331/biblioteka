const themeToggle = document.querySelector('#theme-toggle');

function showTheme(theme) {
    const dark = theme === 'dark';
    themeToggle.textContent = dark ? '\u2600' : '\u263E';
    themeToggle.setAttribute('aria-label', dark ? 'Włącz tryb jasny' : 'Włącz tryb ciemny');
}

themeToggle.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('theme', next);
    showTheme(next);
});

showTheme(document.documentElement.dataset.theme);
