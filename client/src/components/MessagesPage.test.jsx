import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { fetchContacts } from '../api';
import { io } from 'socket.io-client';
import MessagesPage from './MessagesPage';

vi.mock('../api', () => ({
  fetchContacts: vi.fn(),
  removeContact: vi.fn(),
  restoreContact: vi.fn(),
}));

vi.mock('socket.io-client', () => ({
  io: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('MessagesPage presence status', () => {
  it('shows the selected contact status instead of the current socket connection', async () => {
    const handlers = {};
    const socket = {
      on: vi.fn((event, handler) => {
        handlers[event] = handler;
      }),
      emit: vi.fn(),
      removeAllListeners: vi.fn(),
      disconnect: vi.fn(),
    };
    fetchContacts.mockResolvedValue({
      data: [{ id: 2, name: 'Chat partner', avatarUrl: null }],
    });
    io.mockReturnValue(socket);

    render(
      <MemoryRouter>
        <MessagesPage user={{ id: 1 }} />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Chat partner' })).toBeTruthy();
    await act(async () => handlers.connect());
    expect(screen.getByText('Проверяем статус...')).toBeTruthy();

    await act(async () => handlers['presence:snapshot']({ userIds: [] }));
    expect(screen.getByText('Не в сети')).toBeTruthy();

    await act(async () => handlers['presence:changed']({ userId: 2, online: true }));
    expect(screen.getByText('В сети')).toBeTruthy();
  });
});
