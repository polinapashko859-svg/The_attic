import { useEffect, useRef, useState } from 'react';
import { searchInspirationBooks } from '../api';

export default function BookInspiration({ selectedBook, onSelect }) {
  const [query, setQuery] = useState('');
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const controllerRef = useRef(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const handleSearch = async () => {
    const searchTerm = query.trim();
    if (searchTerm.length < 2 || searchTerm.length > 80) {
      setError('Введите от 2 до 80 символов для поиска.');
      setBooks([]);
      return;
    }

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    setError('');
    setBooks([]);

    try {
      const response = await searchInspirationBooks(searchTerm, { signal: controller.signal });
      setBooks(response.data.books);
      if (response.data.books.length === 0) setError('Книги по этому запросу не найдены.');
    } catch (requestError) {
      if (requestError.name !== 'CanceledError' && requestError.name !== 'AbortError') {
        setError(requestError.response?.data?.error || 'Не удалось выполнить поиск книг.');
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  return (
    <section className="book-inspiration" aria-labelledby="book-inspiration-title">
      <h4 id="book-inspiration-title">Полка вдохновения</h4>
      <p className="field-hint">Найдите книгу в Open Library и прикрепите её к публикации.</p>
      <label htmlFor="inspiration-book-search">Название книги или автор</label>
      <div className="book-search-controls">
        <input
          id="inspiration-book-search"
          className="form-control"
          value={query}
          maxLength={80}
          onChange={(event) => {
            setQuery(event.target.value);
            setError('');
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              handleSearch();
            }
          }}
          placeholder="Например, Мастер и Маргарита"
        />
        <button
          type="button"
          className="btn-cancel"
          onClick={handleSearch}
          disabled={loading}
        >
          {loading ? 'Ищем...' : 'Найти книгу'}
        </button>
      </div>

      {error && <p className="form-error" role="status">{error}</p>}

      {selectedBook && (
        <article className="selected-book">
          {selectedBook.coverUrl && (
            <img src={selectedBook.coverUrl} alt={`Обложка книги «${selectedBook.title}»`} loading="lazy" />
          )}
          <div>
            <a href={selectedBook.url} target="_blank" rel="noreferrer">
              {selectedBook.title}
            </a>
            <p>{selectedBook.authors.join(', ') || 'Автор не указан'}</p>
            {selectedBook.firstPublishYear && <span>{selectedBook.firstPublishYear}</span>}
          </div>
          <button type="button" className="btn-cancel" onClick={() => onSelect(null)}>
            Убрать
          </button>
        </article>
      )}

      {books.length > 0 && (
        <ul className="book-search-results" aria-label="Результаты поиска книг">
          {books.map((book) => (
            <li key={book.key}>
              <button type="button" onClick={() => onSelect(book)}>
                {book.coverUrl && <img src={book.coverUrl} alt="" loading="lazy" />}
                <span>
                  <strong>{book.title}</strong>
                  <span>{book.authors.join(', ') || 'Автор не указан'}</span>
                  {book.firstPublishYear && <span>{book.firstPublishYear}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <small className="book-attribution">
        Каталог и обложки предоставлены <a href="https://openlibrary.org/" target="_blank" rel="noreferrer">Open Library</a>.
      </small>
    </section>
  );
}
