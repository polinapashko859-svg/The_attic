import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { likeSketch, unlikeSketch } from '../api';
import LikeButton from './LikeButton';

vi.mock('../api', () => ({
  likeSketch: vi.fn(),
  unlikeSketch: vi.fn(),
}));

afterEach(cleanup);

describe('LikeButton', () => {
  it('shows the server count and lets an authenticated user like a publication', async () => {
    likeSketch.mockResolvedValue({ data: { likedByMe: true, likesCount: 1 } });
    render(<LikeButton sketchId={42} likesCount={0} likedByMe={false} user={{ id: 7 }} />);

    const button = screen.getByRole('button', { name: 'Поставить отметку «Нравится»' });
    fireEvent.click(button);

    expect(likeSketch).toHaveBeenCalledWith(42);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Убрать отметку «Нравится»' }).getAttribute('aria-pressed')).toBe('true');
      expect(screen.getByText('1')).toBeTruthy();
    });
  });

  it('does not send a request for guests and rolls back a failed like', async () => {
    likeSketch.mockRejectedValue(new Error('offline'));
    const { rerender } = render(<LikeButton sketchId={42} likesCount={2} likedByMe={false} user={null} />);
    expect(screen.getByRole('button', { name: 'Поставить отметку «Нравится»' }).disabled).toBe(true);

    rerender(<LikeButton sketchId={42} likesCount={2} likedByMe={false} user={{ id: 7 }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Поставить отметку «Нравится»' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Не удалось сохранить реакцию');
      expect(screen.getByRole('button', { name: 'Поставить отметку «Нравится»' }).getAttribute('aria-pressed')).toBe('false');
      expect(screen.getByText('2')).toBeTruthy();
    });
  });

  it('removes a like through the API', async () => {
    unlikeSketch.mockResolvedValue({ data: { likedByMe: false, likesCount: 0 } });
    render(<LikeButton sketchId={42} likesCount={1} likedByMe user={{ id: 7 }} />);

    fireEvent.click(screen.getByRole('button', { name: 'Убрать отметку «Нравится»' }));

    expect(unlikeSketch).toHaveBeenCalledWith(42);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Поставить отметку «Нравится»' })).toBeTruthy();
      expect(screen.getByText('0')).toBeTruthy();
    });
  });
});
