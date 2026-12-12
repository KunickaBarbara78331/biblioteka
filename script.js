const SUPABASE_URL = 'https://voenyndftucojhgpxzpa.supabase.co';
const SUPABASE_KEY = 'sb_publishable__4IsVk_C8Dp5ETosHg1oFQ_hzIHn_dZ';
const PAGE_SIZE = 20;

const statusBox = document.querySelector('#status');
const booksSection = document.querySelector('#books-section');
const booksStatus = document.querySelector('#books-status');
const authorFilter = document.querySelector('#author-filter');
const titleSearch = document.querySelector('#title-search');
const rangeInfo = document.querySelector('#range-info');
const pagination = document.querySelector('#pagination');

const state = {
    authorId: '',
    search: '',
    page: 1,
    total: 0,
};

let booksController;

function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}

async function request(path, options = {}) {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
        signal: options.signal,
        headers: { apikey: SUPABASE_KEY, ...options.headers },
    });
    const allowed = options.allowStatus || [];
    if (!response.ok && !allowed.includes(response.status)) {
        throw new Error(`HTTP ${response.status}`);
    }
    return response;
}

async function api(path) {
    const response = await request(path);
    return response.json();
}

async function apiWithCount(path, signal) {
    const response = await request(path, {
        signal,
        headers: { Prefer: 'count=exact' },
        allowStatus: [416],
    });
    const range = response.headers.get('Content-Range');
    const total = Number(range.split('/')[1]);
    const rows = response.status === 416 ? [] : await response.json();
    return { rows, total };
}

function showErrors(form, errors) {
    form.querySelectorAll('[data-error-for]').forEach((box) => {
        const field = box.dataset.errorFor;
        const message = errors[field] || '';
        box.textContent = message;
        form.elements[field].setAttribute('aria-invalid', message ? 'true' : 'false');
    });
    const firstField = Object.keys(errors)[0];
    if (firstField) form.elements[firstField].focus();
}

function setFormMessage(form, text, isError) {
    const box = form.querySelector('.form-message');
    box.textContent = text;
    box.classList.toggle('error', Boolean(isError));
}

function validateAuthor(data) {
    const errors = {};
    if (data.name.length < 2) {
        errors.name = 'Podaj imię i nazwisko (co najmniej 2 znaki).';
    } else if (data.name.length > 100) {
        errors.name = 'Imię i nazwisko może mieć najwyżej 100 znaków.';
    }
    if (data.country.length > 60) {
        errors.country = 'Nazwa kraju może mieć najwyżej 60 znaków.';
    }

    return errors;
}

function validateBook(data) {
    const errors = {};
    if (data.title.length < 2) {
        errors.title = 'Podaj tytuł (co najmniej 2 znaki).';
    } else if (data.title.length > 200) {
        errors.title = 'Tytuł może mieć najwyżej 200 znaków.';
    }
    const currentYear = new Date().getFullYear();
    if (data.year === 0) {
        errors.year = 'Podaj rok wydania.';
    } else if (!Number.isInteger(data.year) || data.year < 1 || data.year > currentYear) {
        errors.year = `Rok wydania musi być liczbą całkowitą między 1 a ${currentYear}.`;
    }
    if (!data.author_id) {
        errors.author_id = 'Wybierz autora.';
    }

    return errors;
}

async function apiSend(path, method, body) {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
        method,
        headers: {
            apikey: SUPABASE_KEY,
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
        const details = await response.json().catch(() => ({}));
        const error = new Error(details.message || `HTTP ${response.status}`);
        error.status = response.status;
        error.code = details.code;
        throw error;
    }
    return response.status === 204 ? null : response.json();
}

function readStateFromUrl() {
    const params = new URLSearchParams(window.location.search);
    state.authorId = params.get('author') || '';
    state.search = params.get('q') || '';
    state.page = Math.max(1, parseInt(params.get('page'), 10) || 1);
}

function urlFor(page) {
    const params = new URLSearchParams();
    if (state.authorId) params.set('author', state.authorId);
    if (state.search) params.set('q', state.search);
    if (page > 1) params.set('page', page);
    const query = params.toString();
    return query ? `?${query}` : window.location.pathname;
}

function saveStateToUrl(mode) {
    const url = urlFor(state.page);
    if (mode === 'push') {
        history.pushState(null, '', url);
    } else {
        history.replaceState(null, '', url);
    }
}

function syncControls() {
    authorFilter.value = state.authorId;
    titleSearch.value = state.search;
}

function pageCount() {
    return Math.max(1, Math.ceil(state.total / PAGE_SIZE));
}

function pageItems(current, pages) {
    if (pages <= 7) {
        return Array.from({ length: pages }, (_, i) => i + 1);
    }
    let left = Math.max(2, current - 1);
    let right = Math.min(pages - 1, current + 1);
    if (current <= 4) {
        left = 2;
        right = 5;
    } else if (current >= pages - 3) {
        left = pages - 4;
        right = pages - 1;
    }
    const items = [1];
    if (left > 2) items.push('…');
    for (let i = left; i <= right; i++) items.push(i);
    if (right < pages - 1) items.push('…');
    items.push(pages);
    return items;
}

function pageLink(label, page, ariaLabel) {
    const li = el('li');
    const pages = pageCount();
    if (page < 1 || page > pages) {
        const span = el('span', label, 'disabled');
        span.setAttribute('aria-disabled', 'true');
        li.append(span);
        return li;
    }
    const a = el('a', label);
    a.href = urlFor(page);
    a.dataset.page = page;
    if (ariaLabel) a.setAttribute('aria-label', ariaLabel);
    if (page === state.page && !ariaLabel) a.setAttribute('aria-current', 'page');
    li.append(a);
    return li;
}

function renderPagination() {
    pagination.replaceChildren();
    const pages = pageCount();
    if (pages <= 1) return;
    pagination.append(pageLink('‹', state.page - 1, 'Poprzednia strona'));
    pageItems(state.page, pages).forEach((item) => {
        pagination.append(item === '…' ? el('li', '…', 'gap') : pageLink(String(item), item));
    });
    pagination.append(pageLink('›', state.page + 1, 'Następna strona'));
}

function renderRangeInfo() {
    if (state.total === 0) {
        rangeInfo.textContent = '';
        return;
    }
    const from = (state.page - 1) * PAGE_SIZE + 1;
    const to = Math.min(state.page * PAGE_SIZE, state.total);
    rangeInfo.textContent = `Książki ${from}-${to} z ${state.total}`;
}

function renderAuthors(authors) {
    const list = document.querySelector('#authors-list');
    list.replaceChildren();
    authors.forEach((author) => {
        const text = author.country ? `${author.name} (${author.country})` : author.name;
        const button = el('button', text, 'author-link');
        button.type = 'button';
        button.dataset.id = author.id;
        const li = el('li');
        li.append(button);
        list.append(li);
    });
}

function renderAuthorOptions(select, authors, placeholder) {
    const first = el('option', placeholder);
    first.value = '';
    select.replaceChildren(first);
    authors.forEach((author) => {
        const option = el('option', author.name);
        option.value = author.id;
        select.append(option);
    });
}

const detailsSection = document.querySelector('#author-details');

async function showAuthor(id) {
    try {
        const result = await api(`authors?id=eq.${id}&select=name,country,books(title,year)&books.order=year`);
        const author = result[0];
        document.querySelector('#author-name').textContent = author.name;
        document.querySelector('#author-country').textContent = author.country || '';
        const list = document.querySelector('#author-books');
        list.replaceChildren();
        author.books.forEach((book) => {
            list.append(el('li', `${book.title} (${book.year})`));
        });
        detailsSection.hidden = false;
    } catch (error) {
        console.error(error);
        alert('Nie udało się pobrać szczegółów autora.');
    }
}

function renderBooks(books) {
    const list = document.querySelector('#books-list');
    list.replaceChildren();
    books.forEach((book) => {
        const text = `${book.title} (${book.year}), ${book.authors.name}`;
        list.append(el('li', text));
    });
}

function buildBooksQuery() {
    const params = new URLSearchParams({
        select: '*,authors(name)',
        order: 'title,id',
        limit: PAGE_SIZE,
        offset: (state.page - 1) * PAGE_SIZE,
    });
    if (state.authorId) {
        params.set('author_id', `eq.${state.authorId}`);
    }
    if (state.search) {
        params.set('title', `ilike.*${state.search}*`);
    }
    return `books?${params}`;
}

async function loadBooks() {
    if (booksController) booksController.abort();
    booksController = new AbortController();
    booksStatus.hidden = false;
    booksStatus.classList.remove('error');
    booksStatus.textContent = 'Ładowanie książek…';
    booksSection.setAttribute('aria-busy', 'true');
    try {
        const { rows, total } = await apiWithCount(buildBooksQuery(), booksController.signal);
        state.total = total;
        if (state.page > pageCount()) {
            state.page = pageCount();
            saveStateToUrl('replace');
            return loadBooks();
        }
        renderBooks(rows);
        renderRangeInfo();
        renderPagination();
        if (total === 0) {
            booksStatus.textContent = 'Brak książek spełniających kryteria.';
        } else {
            booksStatus.hidden = true;
        }
    } catch (error) {
        if (error.name === 'AbortError') return;
        console.error(error);
        booksStatus.textContent = 'Nie udało się pobrać książek.';
        booksStatus.classList.add('error');
    } finally {
        booksSection.removeAttribute('aria-busy');
    }
}

async function loadAuthors() {
    try {
        const authors = await api('authors?select=*&order=name');
        renderAuthors(authors);
        renderAuthorOptions(authorFilter, authors, 'Wszyscy autorzy');
        renderAuthorOptions(document.querySelector('#book-author-input'), authors, 'Wybierz autora');
        authorFilter.value = state.authorId;
        statusBox.hidden = true;
    } catch (error) {
        console.error(error);
        statusBox.textContent = 'Nie udało się pobrać danych. Sprawdź połączenie i odśwież stronę.';
        statusBox.classList.add('error');
    }
}

authorFilter.addEventListener('change', () => {
    state.authorId = authorFilter.value;
    state.page = 1;
    saveStateToUrl('push');
    loadBooks();
});

let searchTimer;
titleSearch.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        state.search = titleSearch.value.trim();
        state.page = 1;
        saveStateToUrl('replace');
        loadBooks();
    }, 300);
});

pagination.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-page]');
    if (!link) return;
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    state.page = Number(link.dataset.page);
    saveStateToUrl('push');
    loadBooks();
    booksSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

window.addEventListener('popstate', () => {
    readStateFromUrl();
    syncControls();
    loadBooks();
});

document.querySelector('#authors-list').addEventListener('click', (event) => {
    const button = event.target.closest('.author-link');
    if (!button) return;
    showAuthor(button.dataset.id);
});

document.querySelector('#close-details').addEventListener('click', () => {
    detailsSection.hidden = true;
});

const authorForm = document.querySelector('#author-form');

authorForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(authorForm);
    const data = {
        name: formData.get('name').trim(),
        country: formData.get('country').trim(),
    };
    const errors = validateAuthor(data);
    showErrors(authorForm, errors);
    if (Object.keys(errors).length > 0) return;

    const button = authorForm.querySelector('button[type="submit"]');
    button.disabled = true;
    setFormMessage(authorForm, 'Zapisywanie…');
    try {
        const [created] = await apiSend('authors', 'POST', {
            name: data.name,
            country: data.country || null,
        });
        authorForm.reset();
        setFormMessage(authorForm, `Dodano autora: ${created.name}.`);
        await loadAuthors();
    } catch (error) {
        console.error(error);
        setFormMessage(authorForm, 'Nie udało się zapisać autora. Spróbuj ponownie.', true);
    } finally {
        button.disabled = false;
    }
});

const bookForm = document.querySelector('#book-form');
bookForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(bookForm);
    const data = {
        title: formData.get('title').trim(),
        year: Number(formData.get('year')),
        author_id: Number(formData.get('author_id')),
    };
    const errors = validateBook(data);
    showErrors(bookForm, errors);
    if (Object.keys(errors).length > 0) return;

    const button = bookForm.querySelector('button[type="submit"]');
    button.disabled = true;
    setFormMessage(bookForm, 'Zapisywanie…');
    try {
        const [created] = await apiSend('books', 'POST', {
            title: data.title,
            year: data.year,
            author_id: data.author_id,
        });
        bookForm.reset();
        setFormMessage(bookForm, `Dodano książkę: ${created.title}.`);
        await loadBooks();
    } catch (error) {
        console.error(error);
        setFormMessage(bookForm, 'Nie udało się zapisać książki. Spróbuj ponownie.', true);
    } finally {
        button.disabled = false;
    }
});

readStateFromUrl();
saveStateToUrl('replace');
syncControls();
Promise.all([loadAuthors(), loadBooks()]);
