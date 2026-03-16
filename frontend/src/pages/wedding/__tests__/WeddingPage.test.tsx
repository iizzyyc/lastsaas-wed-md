import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import WeddingPage from '../WeddingPage';
import type { PublicWeddingConfig } from '../../../types/wedding';
import * as weddingApi from '../../../api/wedding';

const mockConfig: PublicWeddingConfig = {
  title: 'Sarah & John', date: '2026-09-15T00:00:00Z',
  venueName: 'Grand Hall', venueAddress: '123 Main St',
  heroImageUrl: '', dressCode: 'Black Tie',
  theme: 'dark_elegant',
  sections: [
    { type: 'hero', enabled: true, content: { subtitle: 'Join us!' } },
    { type: 'story', enabled: false, content: { text: 'Hidden story' } },
    { type: 'rsvp', enabled: true, content: { ctaText: 'RSVP Now' } },
  ],
};

const server = setupServer(
  http.get('/api/public/wedding/:slug', () => HttpResponse.json(mockConfig)),
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <WeddingPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('WeddingPage', () => {
  beforeEach(() => {
    // Mock window.location.hostname to simulate subdomain routing
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-expect-error jsdom workaround
    delete window.location;
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-expect-error jsdom workaround
    window.location = { hostname: 'testcouple.wed-md.localtest.me' };

    // Mock publicWeddingApi.get directly since MSW/axios XHR
    // interaction in jsdom does not resolve reliably in tests
    vi.spyOn(weddingApi.publicWeddingApi, 'get').mockResolvedValue(mockConfig);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders wedding title', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('Sarah & John')).toBeInTheDocument());
  });

  it('renders venue name', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('Grand Hall')).toBeInTheDocument());
  });

  it('does not render disabled sections', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.queryByText('Hidden story')).not.toBeInTheDocument();
    });
  });

  it('renders RSVP button', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('RSVP Now')).toBeInTheDocument());
  });
});
