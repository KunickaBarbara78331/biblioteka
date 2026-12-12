const SUPABASE_URL = 'https://voenyndftucojhgpxzpa.supabase.co';
const SUPABASE_KEY = 'sb_publishable__4IsVk_C8Dp5ETosHg1oFQ_hzIHn_dZ';

const statusBox = document.querySelector('#status');

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function api(path) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SUPABASE_KEY },
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

function renderAuthors(authors) {
  const list = document.querySelector('#authors-list');
  list.replaceChildren();
  authors.forEach((author) => {
    const text = author.country ? `${author.name} (${author.country})` : author.name;
    list.append(el('li', text));
  });
}

function renderBooks(books) {
  const list = document.querySelector('#books-list');
  list.replaceChildren();
  books.forEach((book) => {
    const text = `${book.title} (${book.year}), ${book.authors.name}`;
    list.append(el('li', text));
  });
}

async function loadData() {
  try {
    const [authors, books] = await Promise.all([
      api('authors?select=*&order=name'),
      api('books?select=*,authors(name)&order=title'),
    ]);
    renderAuthors(authors);
    renderBooks(books);
    statusBox.hidden = true;
  } catch (error) {
    console.error(error);
    statusBox.textContent = 'Nie udało się pobrać danych. Sprawdź połączenie i odśwież stronę.';
    statusBox.classList.add('error');
  }
}

loadData();
