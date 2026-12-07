import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { fetchSketches } from '../api';
import SketchList from './SketchList';

vi.mock('../api', () => ({
  fetchSketches: vi.fn(),
  addSketch: vi.fn(),
  deleteSketch: vi.fn(),
  likeSketch: vi.fn(),
  unlikeSketch: vi.fn(),
  searchInspirationBooks: vi.fn(),
}));

vi.mock('../hooks/useDebounce', () => ({
  default: (value) => value,
}));

afterEach(cleanup);

describe('SketchList', () => {
  it('renders API data and requests the next server page', async () => {
    fetchSketches.mockImplementation(({ params }) => Promise.resolve({
      data: {
        items: [{
          id: params.page,
          title: `Server story ${params.page}`,
          content: 'This publication comes from the API.',
          author: 'API author',
          paperType: 'parchment',
          readingTime: 1,
          createdAt: '2026-12-01T10:00:00.000Z',
          userId: 7,
          user: { id: 7, name: 'API author' },
          likesCount: 0,
          likedByMe: false,
        }],
        pagination: { page: params.page, limit: 12, total: 13, totalPages: 2 },
      },
    }));

    render(
      <MemoryRouter>
        <SketchList user={null} />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Server story 1' })).toBeTruthy();
    expect(fetchSketches).toHaveBeenCalledWith(expect.objectContaining({
      params: { page: 1, limit: 12, sort: 'newest' },
    }));

    fireEvent.click(screen.getByRole('button', { name: 'Вперёд' }));
    expect(await screen.findByRole('heading', { name: 'Server story 2' })).toBeTruthy();
    await waitFor(() => {
      expect(fetchSketches).toHaveBeenCalledWith(expect.objectContaining({
        params: { page: 2, limit: 12, sort: 'newest' },
      }));
    });
  });

  it('shows an error when the API request fails', async () => {
    fetchSketches.mockRejectedValue(new Error('offline'));
    render(
      <MemoryRouter>
        <SketchList user={null} />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Сервер недоступен или произошла ошибка.')).toBeTruthy();
  });
});
