import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import WebsiteConfigPage from '../WebsiteConfigPage';
import type { WeddingConfig } from '../../../../types/wedding';

const mockConfig: WeddingConfig = {
  id: 'cfg1', tenantId: 't1', title: 'Sarah & John', date: null,
  venueName: '', venueAddress: '', heroImageUrl: '', dressCode: '', customDomain: '',
  totalBudget: 0, rsvpLocked: false, theme: 'dark_elegant',
  sections: [
    { type: 'hero', enabled: true, content: {} },
    { type: 'story', enabled: false, content: {} },
    { type: 'rsvp', enabled: true, content: {} },
  ],
  rsvpFields: [
    { field: 'attending', enabled: true, required: true, label: 'Will you attend?', key: '' },
  ],
  createdAt: '', updatedAt: '',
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
        <WebsiteConfigPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('WebsiteConfigPage', () => {
  it('renders heading', () => {
    renderPage();
    expect(screen.getByText(/website/i)).toBeInTheDocument();
  });

  it('shows section types', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByText(/hero/i)).toBeInTheDocument();
      expect(screen.getByText(/story/i)).toBeInTheDocument();
    });
  });

  it('shows preview link', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText(/preview/i)).toBeInTheDocument());
  });
});
