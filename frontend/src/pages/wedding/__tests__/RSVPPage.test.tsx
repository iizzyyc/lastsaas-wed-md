import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import RSVPPage from '../RSVPPage';
import type { RSVPGetResponse } from '../../../types/wedding';

const mockRSVP: RSVPGetResponse = {
  group: { id: 'g1', tenantId: 't1', name: 'The Smiths', primaryEmail: 'smith@example.com', notes: '', createdAt: '', updatedAt: '' },
  guests: [
    { id: 'guest1', tenantId: 't1', groupId: 'g1', firstName: 'Jane', lastName: 'Smith', email: '', isPrimary: true, isPlusOne: false, attending: 'pending', mealPreference: '', dietaryRestrictions: '', songRequest: '', noteToCouple: '', createdAt: '', updatedAt: '' },
  ],
  rsvpFields: [
    { field: 'attending', enabled: true, required: true, label: 'Will you attend?', key: '' },
  ],
};

const server = setupServer(
  http.get('/api/public/rsvp/:token', () => HttpResponse.json(mockRSVP)),
  http.post('/api/public/rsvp/:token', () => HttpResponse.json({ message: 'RSVP submitted successfully' })),
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderRSVPPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/rsvp/test-token-123']}>
        <Routes>
          <Route path="/rsvp/:token" element={<RSVPPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('RSVPPage', () => {
  it('shows group name', async () => {
    renderRSVPPage();
    await waitFor(() => expect(screen.getByText('The Smiths')).toBeInTheDocument());
  });

  it('shows guest name', async () => {
    renderRSVPPage();
    await waitFor(() => expect(screen.getByText(/Jane/)).toBeInTheDocument());
  });

  it('shows attending field', async () => {
    renderRSVPPage();
    await waitFor(() => expect(screen.getByText('Will you attend?')).toBeInTheDocument());
  });
});
