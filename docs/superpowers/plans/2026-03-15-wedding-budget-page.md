# Wedding Budget Page Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Budget page — top-level totals banner, category accordion (with items + quotes), create/edit/delete categories, items, and quotes, plus quote selection.

**Architecture:** `BudgetPage.tsx` as top-level page with `BudgetCategorySection.tsx` for each category accordion. Currency formatting helper converts cents to display string. State managed with TanStack Query.

**Tech Stack:** React 18, TypeScript, TanStack Query, Tailwind CSS, Vitest + Testing Library + MSW

**Dependencies:** `2026-03-15-wedding-frontend-foundation.md` must be complete.

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Create | `frontend/src/pages/app/budget/BudgetPage.tsx` | Top-level overview + category list |
| Create | `frontend/src/pages/app/budget/BudgetCategorySection.tsx` | Category accordion with items + quotes |
| Create | `frontend/src/pages/app/budget/__tests__/BudgetPage.test.tsx` | Page tests |

---

## Chunk 1: Tests First

### Task 1: Write failing tests

**Files:**
- Create: `frontend/src/pages/app/budget/__tests__/BudgetPage.test.tsx`

- [ ] **Step 1: Write the test file**

```typescript
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import BudgetPage from '../BudgetPage';
import type { BudgetOverview } from '../../../../types/wedding';

const mockBudget: BudgetOverview = {
  totalBudget: 5000000,
  totalEstimated: 4200000,
  totalActual: 1800000,
  totalRemaining: 3200000,
  categories: [
    {
      id: 'cat1', tenantId: 't1', name: 'Catering', allocatedAmount: 1500000, sortOrder: 0, notes: '',
      createdAt: '', updatedAt: '', estimated: 1400000, actual: 600000, remaining: 900000,
      items: [
        {
          id: 'item1', tenantId: 't1', categoryId: 'cat1', name: 'Main catering',
          estimatedAmount: 1400000, actualAmount: 600000, paid: false, notes: '',
          createdAt: '', updatedAt: '',
          quotes: [],
        },
      ],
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

  it('displays total budget', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText(/\$50,000/)).toBeInTheDocument());
  });

  it('shows category', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('Catering')).toBeInTheDocument());
  });

  it('shows item name', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('Main catering')).toBeInTheDocument());
  });
});
```

- [ ] **Step 2: Run — expect FAIL**

```bash
cd frontend && npx vitest run src/pages/app/budget/__tests__/BudgetPage.test.tsx
```
Expected: FAIL

- [ ] **Step 3: Commit failing tests**

```bash
git add frontend/src/pages/app/budget/__tests__/BudgetPage.test.tsx
git commit -m "test(wedding/budget): add failing tests for BudgetPage"
```

---

## Chunk 2: Implementation

### Task 2: Write BudgetCategorySection component

**Files:**
- Create: `frontend/src/pages/app/budget/BudgetCategorySection.tsx`

- [ ] **Step 1: Write the component**

```typescript
import { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Trash2, Check } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { budgetApi } from '../../../api/wedding';
import type { BudgetCategoryWithItems, BudgetItemWithQuotes } from '../../../types/wedding';

function cents(amount: number): string {
  return `$${(amount / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

interface Props {
  category: BudgetCategoryWithItems;
  onDeleteCategory: (id: string) => void;
}

export default function BudgetCategorySection({ category, onDeleteCategory }: Props) {
  const [expanded, setExpanded] = useState(true);
  const queryClient = useQueryClient();

  const deleteItem = useMutation({
    mutationFn: (id: string) => budgetApi.deleteItem(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['budget'] }); toast.success('Item deleted'); },
    onError: () => toast.error('Failed to delete item'),
  });

  const selectQuote = useMutation({
    mutationFn: (id: string) => budgetApi.selectQuote(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['budget'] }); toast.success('Quote selected'); },
    onError: () => toast.error('Failed to select quote'),
  });

  const markPaid = useMutation({
    mutationFn: ({ id, paid, actualAmount }: { id: string; paid: boolean; actualAmount: number }) =>
      budgetApi.updateItem(id, { paid, actualAmount } as any),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['budget'] }),
    onError: () => toast.error('Failed to update item'),
  });

  const addItem = () => {
    const name = prompt('Item name:');
    if (!name) return;
    budgetApi.createItem({ categoryId: category.id, name }).then(() => {
      queryClient.invalidateQueries({ queryKey: ['budget'] });
      toast.success('Item added');
    }).catch(() => toast.error('Failed to add item'));
  };

  const addQuote = (itemId: string) => {
    const amountStr = prompt('Quote amount (in dollars):');
    if (!amountStr) return;
    const amount = Math.round(parseFloat(amountStr) * 100);
    if (isNaN(amount) || amount < 0) { toast.error('Invalid amount'); return; }
    budgetApi.addQuote(itemId, { amount }).then(() => {
      queryClient.invalidateQueries({ queryKey: ['budget'] });
      toast.success('Quote added');
    }).catch(() => toast.error('Failed to add quote'));
  };

  return (
    <div className="bg-dark-900/50 border border-dark-800 rounded-xl overflow-hidden">
      {/* Category header */}
      <div className="flex items-center justify-between px-4 py-3 cursor-pointer" onClick={() => setExpanded(!expanded)}>
        <div className="flex items-center gap-3">
          {expanded ? <ChevronDown className="w-4 h-4 text-dark-400" /> : <ChevronRight className="w-4 h-4 text-dark-400" />}
          <span className="font-medium text-white">{category.name}</span>
          <span className="text-xs text-dark-400">{category.items.length} item{category.items.length !== 1 ? 's' : ''}</span>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-dark-400">Est: <span className="text-white">{cents(category.estimated)}</span></span>
          <span className="text-dark-400">Actual: <span className="text-white">{cents(category.actual)}</span></span>
          {category.remaining !== null && (
            <span className="text-dark-400">Left: <span className={category.remaining < 0 ? 'text-red-400' : 'text-green-400'}>{cents(category.remaining)}</span></span>
          )}
          <button onClick={e => { e.stopPropagation(); if (confirm(`Delete category "${category.name}"?`)) onDeleteCategory(category.id); }} className="p-1 text-dark-500 hover:text-red-400 transition-colors">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-dark-800 divide-y divide-dark-800/50">
          {category.items.map((item: BudgetItemWithQuotes) => (
            <div key={item.id} className="px-4 py-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={item.paid}
                    onChange={e => {
                      const actualStr = !item.paid ? prompt('Actual amount paid (in dollars):', String(item.actualAmount / 100)) : null;
                      const actual = actualStr ? Math.round(parseFloat(actualStr) * 100) : item.actualAmount;
                      markPaid.mutate({ id: item.id, paid: e.target.checked, actualAmount: actual });
                    }}
                    className="accent-primary-500"
                  />
                  <span className={`text-sm ${item.paid ? 'line-through text-dark-400' : 'text-white'}`}>{item.name}</span>
                  {item.paid && <span className="text-xs text-green-400">Paid</span>}
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-dark-400">Est: {cents(item.estimatedAmount)}</span>
                  <span className="text-dark-400">Actual: {cents(item.actualAmount)}</span>
                  <button onClick={() => addQuote(item.id)} className="text-primary-400 hover:text-primary-300 flex items-center gap-1">
                    <Plus className="w-3 h-3" /> Quote
                  </button>
                  <button onClick={() => { if (confirm(`Delete "${item.name}"?`)) deleteItem.mutate(item.id); }} className="text-dark-500 hover:text-red-400">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
              {item.quotes.length > 0 && (
                <div className="ml-6 space-y-1">
                  {item.quotes.map(q => (
                    <div key={q.id} className="flex items-center justify-between text-xs text-dark-400 py-0.5">
                      <span>{cents(q.amount)}{q.notes ? ` — ${q.notes}` : ''}</span>
                      <button
                        onClick={() => selectQuote.mutate(q.id)}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded ${q.selected ? 'text-green-400 bg-green-500/10' : 'hover:text-primary-400'}`}
                      >
                        <Check className="w-3 h-3" /> {q.selected ? 'Selected' : 'Select'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          <div className="px-4 py-2">
            <button onClick={addItem} className="flex items-center gap-1 text-xs text-primary-400 hover:text-primary-300 transition-colors">
              <Plus className="w-3 h-3" /> Add item
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Write BudgetPage**

```typescript
// frontend/src/pages/app/budget/BudgetPage.tsx
import { useState } from 'react';
import { DollarSign, Plus } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { budgetApi } from '../../../api/wedding';
import BudgetCategorySection from './BudgetCategorySection';

function cents(amount: number): string {
  return `$${(amount / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

export default function BudgetPage() {
  const queryClient = useQueryClient();
  const [showCatModal, setShowCatModal] = useState(false);
  const [catName, setCatName] = useState('');
  const [catAllocation, setCatAllocation] = useState('');

  const { data: budget, isLoading } = useQuery({
    queryKey: ['budget'],
    queryFn: budgetApi.getOverview,
  });

  const createCategory = useMutation({
    mutationFn: () => budgetApi.createCategory({
      name: catName,
      allocatedAmount: catAllocation ? Math.round(parseFloat(catAllocation) * 100) : 0,
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['budget'] }); toast.success('Category created'); setShowCatModal(false); setCatName(''); setCatAllocation(''); },
    onError: () => toast.error('Failed to create category'),
  });

  const deleteCategory = useMutation({
    mutationFn: (id: string) => budgetApi.deleteCategory(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['budget'] }); toast.success('Category deleted'); },
    onError: (err: any) => toast.error(err?.response?.data?.error || 'Failed to delete category'),
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <DollarSign className="w-6 h-6" /> Budget
          </h1>
        </div>
        <button onClick={() => setShowCatModal(true)} className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg transition-colors">
          <Plus className="w-4 h-4" /> Add Category
        </button>
      </div>

      {/* Totals banner */}
      {budget && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <div className="bg-dark-900/50 border border-dark-800 rounded-xl p-4">
            <p className="text-xs text-dark-400 mb-1">Total Budget</p>
            <p className="text-xl font-bold text-white">{budget.totalBudget > 0 ? cents(budget.totalBudget) : '—'}</p>
          </div>
          <div className="bg-dark-900/50 border border-dark-800 rounded-xl p-4">
            <p className="text-xs text-dark-400 mb-1">Estimated</p>
            <p className="text-xl font-bold text-white">{cents(budget.totalEstimated)}</p>
          </div>
          <div className="bg-dark-900/50 border border-dark-800 rounded-xl p-4">
            <p className="text-xs text-dark-400 mb-1">Actual Spent</p>
            <p className="text-xl font-bold text-white">{cents(budget.totalActual)}</p>
          </div>
          <div className="bg-dark-900/50 border border-dark-800 rounded-xl p-4">
            <p className="text-xs text-dark-400 mb-1">Remaining</p>
            <p className={`text-xl font-bold ${budget.totalRemaining !== null && budget.totalRemaining < 0 ? 'text-red-400' : 'text-green-400'}`}>
              {budget.totalRemaining !== null ? cents(budget.totalRemaining) : '—'}
            </p>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-16 bg-dark-900/50 rounded-xl animate-pulse" />)}</div>
      ) : !budget || budget.categories.length === 0 ? (
        <div className="text-center py-16 text-dark-400">
          <DollarSign className="w-12 h-12 mx-auto mb-4 opacity-30" />
          <p>No budget categories yet. Add one to start tracking.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {budget.categories.map(cat => (
            <BudgetCategorySection key={cat.id} category={cat} onDeleteCategory={id => deleteCategory.mutate(id)} />
          ))}
        </div>
      )}

      {/* Category Modal */}
      {showCatModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-900 border border-dark-800 rounded-2xl p-6 w-full max-w-sm">
            <h2 className="text-lg font-semibold text-white mb-4">New Budget Category</h2>
            <form onSubmit={e => { e.preventDefault(); createCategory.mutate(); }} className="space-y-4">
              <div>
                <label className="block text-sm text-dark-300 mb-1">Category name *</label>
                <input value={catName} onChange={e => setCatName(e.target.value)} required placeholder="e.g. Catering" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
              </div>
              <div>
                <label className="block text-sm text-dark-300 mb-1">Budget allocation (optional, in dollars)</label>
                <input type="number" value={catAllocation} onChange={e => setCatAllocation(e.target.value)} min={0} step={0.01} placeholder="0.00" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowCatModal(false)} className="flex-1 py-2 border border-dark-700 text-dark-300 rounded-lg">Cancel</button>
                <button type="submit" disabled={createCategory.isPending} className="flex-1 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg disabled:opacity-50">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Run tests — expect PASS**

```bash
cd frontend && npx vitest run src/pages/app/budget/__tests__/BudgetPage.test.tsx
```
Expected: all PASS

- [ ] **Step 4: TypeScript check**

```bash
cd frontend && npx tsc --noEmit
```
Expected: no errors for budget files

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/app/budget/
git commit -m "feat(wedding/budget): implement BudgetPage with categories, items, quotes, and rollup"
```
