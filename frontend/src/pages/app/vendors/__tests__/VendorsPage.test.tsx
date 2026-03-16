import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import VendorsPage from '../VendorsPage';
import type { Vendor } from '../../../../types/wedding';

const mockVendors: Vendor[] = [
  {
    id: 'v1', tenantId: 't1', name: 'Fancy Flowers', category: 'Florals',
    contactName: 'Alice', contactEmail: 'alice@flowers.com', contactPhone: '',
    websiteUrl: '', status: 'Booked', notes: '', createdAt: '', updatedAt: '',
  },
];

const server = setupServer(
  http.get('/api/wedding/vendors', () => HttpResponse.json(mockVendors)),
  http.post('/api/wedding/vendors', () => HttpResponse.json({ ...mockVendors[0], id: 'v2', name: 'New Vendor' }, { status: 201 })),
  http.delete('/api/wedding/vendors/:id', () => HttpResponse.json({ message: 'Vendor deleted' })),
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <VendorsPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('VendorsPage', () => {
  it('renders page heading', () => {
    renderPage();
    expect(screen.getByText(/vendors/i)).toBeInTheDocument();
  });

  it('displays vendor', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('Fancy Flowers')).toBeInTheDocument());
  });

  it('shows status badge', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('Booked')).toBeInTheDocument());
  });

  it('shows category', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('Florals')).toBeInTheDocument());
  });
});
