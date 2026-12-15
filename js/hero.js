import { el } from './helpers.js';
import { api, apiWithCount } from './api.js';
import { bookCover } from './covers.js';
import { selectAuthor } from './authors.js';

async function randomBooks(count) {
    const filter = 'cover_id=not.is.null';
    const { total } = await apiWithCount(`books?select=id&${filter}&limit=1`);
    const offsets = new Set();
    while (offsets.size < Math.min(count, total)) {
        offsets.add(Math.floor(Math.random() * total));
    }
    const results = await Promise.all([...offsets].map((offset) =>
        api(`books?select=id,title,year,cover_id,author_id,authors(name)&${filter}&order=id&limit=1&offset=${offset}`)));
    return results.map((rows) => rows[0]);
}

function showRandomBook(book) {
    const more = el('button', `Więcej: ${book.authors.name}`, 'link-button');
    more.type = 'button';
    more.addEventListener('click', () => selectAuthor(String(book.author_id)));
    const text = el('div');
    text.append(el('p', 'Może dziś', 'eyebrow'), el('h3', book.title), el('p', `${book.authors.name} · ${book.year}`, 'muted'), more);
    const box = document.querySelector('#random-result');
    box.replaceChildren(bookCover(book), text);
    box.hidden = false;
}

export async function loadHero() {
    try {
        const [fanBooks, oldest] = await Promise.all([
            randomBooks(5),
            api('books?select=year&year=not.is.null&order=year.asc&limit=1'),
        ]);
        document.querySelector('#hero-fan').replaceChildren(...fanBooks.map(bookCover));
        document.querySelector('#stat-oldest').textContent = oldest[0]?.year ?? '-';
    } catch (error) {
        console.error(error);
    }
}

document.querySelector('#random-book').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
        const [book] = await randomBooks(1);
        if (book) showRandomBook(book);
    } catch (error) {
        console.error(error);
        alert('Nie udało się wylosować książki.');
    } finally {
        button.disabled = false;
    }
});
