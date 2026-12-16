import { PAGE_SIZE } from './config.js';
import { SHELVES } from './shelves.js';

export const state = {
    authorId: '',
    search: '',
    shelf: 'all',
    sort: 'title',
    page: 1,
    total: 0,
    view: 'catalog',
};

export const SORTS = {
    title: 'title,id',
    'title-desc': 'title.desc,id',
    'year-desc': 'year.desc.nullslast,title,id',
    year: 'year.asc.nullslast,title,id',
    added: 'id.desc',
};

export function readStateFromUrl() {
    const params = new URLSearchParams(window.location.search);
    state.authorId = params.get('author') || '';
    state.search = params.get('q') || '';
    const shelf = params.get('shelf');
    state.shelf = Object.hasOwn(SHELVES, shelf) ? shelf : 'all';
    const sort = params.get('sort');
    state.sort = Object.hasOwn(SORTS, sort) ? sort : 'title';
    state.page = Math.max(1, parseInt(params.get('page'), 10) || 1);
    state.view = params.get('view') === 'panel' ? 'panel' : 'catalog';
}

export function urlFor(page, view = state.view) {
    const params = new URLSearchParams();
    if (state.authorId) params.set('author', state.authorId);
    if (state.search) params.set('q', state.search);
    if (state.shelf !== 'all') params.set('shelf', state.shelf);
    if (state.sort !== 'title') params.set('sort', state.sort);
    if (page > 1) params.set('page', page);
    if (view === 'panel') params.set('view', 'panel');
    const query = params.toString();
    return query ? `?${query}` : window.location.pathname;
}

export function saveStateToUrl(mode) {
    const url = urlFor(state.page);
    if (mode === 'push') {
        history.pushState(null, '', url);
    } else {
        history.replaceState(null, '', url);
    }
}

export function pageCount() {
    return Math.max(1, Math.ceil(state.total / PAGE_SIZE));
}
