import { PAGE_SIZE } from './config.js';
import { el } from './helpers.js';
import { state, pageCount, urlFor } from './state.js';

const rangeInfo = document.querySelector('#range-info');
export const pagination = document.querySelector('#pagination');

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

export function renderPagination() {
    pagination.replaceChildren();
    const pages = pageCount();
    if (pages <= 1) return;
    pagination.append(pageLink('‹', state.page - 1, 'Poprzednia strona'));
    pageItems(state.page, pages).forEach((item) => {
        pagination.append(item === '…' ? el('li', '…', 'gap') : pageLink(String(item), item));
    });
    pagination.append(pageLink('›', state.page + 1, 'Następna strona'));
}

export function renderRangeInfo() {
    if (state.total === 0) {
        rangeInfo.textContent = '';
        return;
    }
    const from = (state.page - 1) * PAGE_SIZE + 1;
    const to = Math.min(state.page * PAGE_SIZE, state.total);
    rangeInfo.textContent = `Książki ${from}-${to} z ${state.total}`;
}
