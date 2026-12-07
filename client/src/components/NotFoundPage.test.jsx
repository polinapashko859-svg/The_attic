import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import NotFoundPage from './NotFoundPage';

afterEach(cleanup);

describe('NotFoundPage', () => {
  it('explains the missing page and links back to the feed', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /этой страницы нет на чердаке/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Открыть ленту' }).getAttribute('href')).toBe('/');
  });
});
