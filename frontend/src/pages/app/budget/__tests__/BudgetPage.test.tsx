import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import BudgetPage from '../BudgetPage';
import type { BudgetResponse } from '../../../../types/wedding';

const mockBudget: BudgetResponse = {
  totalBudget: 10000,
  totalEstimated: 4000,
  totalActual: 1500,
  totalRemaining: 6000,
  categories: [
    {
      category: {
        id: 'cat1', tenantId: 't1', name: 'Catering', allocatedAmount: 5000,
        notes: '', createdAt: '', updatedAt: '',
      },
      items: [
        {
          item: {
            id: 'item1', tenantId: 't1', categoryId: 'cat1', name: 'Dinner Service',
            estimatedAmount: 4000, actualAmount: null, notes: '', createdAt: '', updatedAt: '',
          },
          quotes: [],
        },
      ],
      totalEstimated: 4000,
      totalActual: 0,
      remaining: 1000,
    },
  ],
};

const server = setupServer(
  http.get('/api/wedding/budget', () => HttpResponse.json(mockBudget)),
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <BudgetPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('BudgetPage', () => {
  it('renders page heading', () => {
    renderPage();
    expect(screen.getByText(/budget/i)).toBeInTheDocument();
  });

  it('displays category name', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('Catering')).toBeInTheDocument());
  });

  it('displays budget item', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('Dinner Service')).toBeInTheDocument());
  });

  it('shows total budget', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText(/10,000|10000/)).toBeInTheDocument());
  });
});
