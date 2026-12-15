import { state } from './state.js';
import { loadAuthors, showAuthor } from './authors.js';
import { loadBooks } from './books.js';

export async function refreshAll() {
    await Promise.all([loadAuthors(), loadBooks()]);
    if (state.authorId) await showAuthor(state.authorId);
}
