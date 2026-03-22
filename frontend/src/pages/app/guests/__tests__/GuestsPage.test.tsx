import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import GuestsPage from '../GuestsPage';
import type { GuestGroup, Guest } from '../../../../types/wedding';

const mockGroups: GuestGroup[] = [
  {
    id: 'g1', tenantId: 't1', name: 'The Smiths', primaryEmail: 'smith@example.com',
    notes: '', createdAt: '', updatedAt: '',
  },
];

const mockGuests: Guest[] = [
  {
    id: 'gu1', tenantId: 't1', groupId: 'g1', firstName: 'John', lastName: 'Smith',
    email: '', isPrimary: true, isPlusOne: false, attending: 'pending',
    mealPreference: '', dietaryRestrictions: '', songRequest: '', noteToCouple: '',
    createdAt: '', updatedAt: '',
  },
];

const server = setupServer(
  http.get('/api/wedding/groups', () => HttpResponse.json(mockGroups)),
  http.get('/api/wedding/guests', () => HttpResponse.json(mockGuests)),
  http.post('/api/wedding/groups', () => HttpResponse.json({ ...mockGroups[0], id: 'g2', name: 'New Group' }, { status: 201 })),
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <GuestsPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('GuestsPage', () => {
  it('renders page heading', () => {
    renderPage();
    expect(screen.getByText(/guests/i)).toBeInTheDocument();
  });

  it('displays guest group', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('The Smiths')).toBeInTheDocument());
  });

  it('shows guest name', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText(/John Smith/i)).toBeInTheDocument());
  });

  it('shows Add Group button', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByRole('button', { name: /add group/i })).toBeInTheDocument());
  });
});
