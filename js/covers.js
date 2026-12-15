import { el } from './helpers.js';

export function coverUrl(id, size = 'M') {
    return `https://covers.openlibrary.org/b/id/${id}-${size}.jpg`;
}

export function bookCover(book) {
    const cover = el('div', undefined, 'cover');
    const fallback = el('span', book.title, 'cover-fallback');
    if (!book.cover_id) {
        cover.append(fallback);
        return cover;
    }
    const img = el('img');
    img.src = coverUrl(book.cover_id);
    img.alt = '';
    img.loading = 'lazy';
    img.width = 180;
    img.height = 270;
    img.addEventListener('error', () => img.replaceWith(fallback));
    cover.append(img);
    return cover;
}

export function validCover(id) {
    return Number.isInteger(id) && id > 0;
}
