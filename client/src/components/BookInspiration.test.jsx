import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchInspirationBooks } from '../api';
import BookInspiration from './BookInspiration';

vi.mock('../api', () => ({
  searchInspirationBooks: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('BookInspiration', () => {
  it('searches the API and returns the selected book to the publication form', async () => {
    const book = {
      key: '/works/OL123W',
      title: 'The Attic Book',
      authors: ['A. Author'],
      firstPublishYear: 1950,
      coverId: 789,
      url: 'https://openlibrary.org/works/OL123W',
      coverUrl: 'https://covers.openlibrary.org/b/id/789-M.jpg?default=false',
    };
    const onSelect = vi.fn();
    searchInspirationBooks.mockResolvedValue({ data: { books: [book] } });

    render(<BookInspiration selectedBook={null} onSelect={onSelect} />);

    fireEvent.change(screen.getByLabelText('Название книги или автор'), {
      target: { value: 'The Attic Book' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Найти книгу' }));

    const result = await screen.findByRole('button', { name: /The Attic Book/ });
    expect(searchInspirationBooks).toHaveBeenCalledWith(
      'The Attic Book',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    fireEvent.click(result);
    expect(onSelect).toHaveBeenCalledWith(book);
  });

  it('shows an explicit message when the search request fails', async () => {
    searchInspirationBooks.mockRejectedValue(new Error('offline'));
    render(<BookInspiration selectedBook={null} onSelect={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Название книги или автор'), {
      target: { value: 'A book' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Найти книгу' }));

    expect(await screen.findByText('Не удалось выполнить поиск книг.')).toBeTruthy();
  });
});
