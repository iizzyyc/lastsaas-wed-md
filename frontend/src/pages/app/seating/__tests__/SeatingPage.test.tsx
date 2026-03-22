import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import SeatingPage from '../SeatingPage';
import type { WeddingTable, GuestGroup } from '../../../../types/wedding';

const mockTables: WeddingTable[] = [
  { id: 'table1', tenantId: 't1', name: 'Table 1', capacity: 8, notes: '', createdAt: '', updatedAt: '' },
];

const mockGroups: GuestGroup[] = [
  { id: 'group1', tenantId: 't1', name: 'The Smiths', primaryEmail: 'smith@example.com', notes: '', tableId: 'table1', createdAt: '', updatedAt: '' },
  { id: 'group2', tenantId: 't1', name: 'The Joneses', primaryEmail: 'jones@example.com', notes: '', createdAt: '', updatedAt: '' },
];

const server = setupServer(
  http.get('/api/wedding/tables', () => HttpResponse.json(mockTables)),
  http.get('/api/wedding/groups', () => HttpResponse.json(mockGroups)),
  http.post('/api/wedding/tables', () => HttpResponse.json({ ...mockTables[0], id: 'table2', name: 'Table 2' }, { status: 201 })),
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <SeatingPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('SeatingPage', () => {
  it('renders page heading', () => {
    renderPage();
    expect(screen.getByText(/seating/i)).toBeInTheDocument();
  });

  it('displays tables', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('Table 1')).toBeInTheDocument());
  });

  it('shows capacity', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText(/8/)).toBeInTheDocument());
  });

  it('shows Add Table button', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByRole('button', { name: /add table/i })).toBeInTheDocument());
  });
});
