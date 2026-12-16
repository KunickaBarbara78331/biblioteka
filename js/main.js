import { readStateFromUrl, saveStateToUrl } from './state.js';
import { syncControls } from './filters.js';
import { loadAuthors, showSelectedAuthor } from './authors.js';
import { loadBooks, showBooksView } from './books.js';
import { loadHero } from './hero.js';
import { showView } from './panel.js';
import './author-editor.js';
import './book-editor.js';
import './login.js';
import './theme.js';

window.addEventListener('popstate', () => {
    readStateFromUrl();
    syncControls();
    showSelectedAuthor();
    loadBooks();
    showView();
});

readStateFromUrl();
saveStateToUrl('replace');
syncControls();
showSelectedAuthor();
showBooksView();
showView();
Promise.all([loadAuthors(), loadBooks(), loadHero()]);
