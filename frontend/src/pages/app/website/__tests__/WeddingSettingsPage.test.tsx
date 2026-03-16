import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import WeddingSettingsPage from '../WeddingSettingsPage';
import type { WeddingConfig } from '../../../../types/wedding';

const mockConfig: WeddingConfig = {
  id: 'cfg1', tenantId: 't1', title: 'Sarah & John', date: '2026-09-15T00:00:00Z',
  venueName: 'Grand Hall', venueAddress: '123 Main St', heroImageUrl: '', dressCode: 'Black Tie',
  customDomain: '', totalBudget: 5000000, rsvpLocked: false, theme: 'dark_elegant',
  sections: [], rsvpFields: [], createdAt: '', updatedAt: '',
};

const server = setupServer(
  http.get('/api/wedding/config', () => HttpResponse.json(mockConfig)),
  http.put('/api/wedding/config', () => HttpResponse.json(mockConfig)),
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <WeddingSettingsPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('WeddingSettingsPage', () => {
  it('renders heading', () => {
    renderPage();
    expect(screen.getByText(/settings/i)).toBeInTheDocument();
  });

  it('pre-fills title', async () => {
    renderPage();
    await waitFor(() => {
      const input = screen.getByDisplayValue('Sarah & John');
      expect(input).toBeInTheDocument();
    });
  });

  it('shows Save button', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByRole('button', { name: /save/i })).toBeInTheDocument());
  });
});
