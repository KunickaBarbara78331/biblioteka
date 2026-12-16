import { state, saveStateToUrl, urlFor } from './state.js';
import { signedInEmail } from './auth.js';
import { loadHistory } from './history.js';

const panelLink = document.querySelector('#panel-link');
const panelTitle = document.querySelector('#panel-title');

export function showView() {
    const inPanel = state.view === 'panel';
    document.documentElement.dataset.view = state.view;
    panelLink.textContent = inPanel ? 'Katalog' : 'Panel';
    panelLink.href = urlFor(state.page, inPanel ? 'catalog' : 'panel');
    if (inPanel && signedInEmail()) {
        loadHistory();
    }
}

panelLink.addEventListener('click', (event) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    state.view = state.view === 'panel' ? 'catalog' : 'panel';
    saveStateToUrl('push');
    showView();
    if (state.view === 'panel') {
        window.scrollTo(0, 0);
        panelTitle.focus();
    }
});
