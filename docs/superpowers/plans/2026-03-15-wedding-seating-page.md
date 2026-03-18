# Wedding Seating Page Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Seating page — table list with capacity tracking, create/edit/delete tables, assign/unassign guest groups to tables, display advisory capacity warnings.

**Architecture:** `SeatingPage.tsx` with one `TableCard.tsx` sub-component per table. State managed with TanStack Query. Assignment is a dropdown/select on each group row.

**Tech Stack:** React 18, TypeScript, TanStack Query, Tailwind CSS, Vitest + Testing Library + MSW

**Dependencies:** `2026-03-15-wedding-frontend-foundation.md` must be complete.

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Create | `frontend/src/pages/app/seating/SeatingPage.tsx` | Tables list + assign groups UI |
| Create | `frontend/src/pages/app/seating/__tests__/SeatingPage.test.tsx` | Page tests |

---

## Chunk 1: Tests First

### Task 1: Write failing tests

**Files:**
- Create: `frontend/src/pages/app/seating/__tests__/SeatingPage.test.tsx`

- [ ] **Step 1: Write the test file**

```typescript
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
```

- [ ] **Step 2: Run tests — expect FAIL**

```bash
cd frontend && npx vitest run src/pages/app/seating/__tests__/SeatingPage.test.tsx
```
Expected: FAIL — `Cannot find module '../SeatingPage'`

- [ ] **Step 3: Commit failing tests**

```bash
git add frontend/src/pages/app/seating/__tests__/SeatingPage.test.tsx
git commit -m "test(wedding/seating): add failing tests for SeatingPage"
```

---

## Chunk 2: Implementation

### Task 2: Write SeatingPage

**Files:**
- Create: `frontend/src/pages/app/seating/SeatingPage.tsx`

- [ ] **Step 1: Write the component**

```typescript
import { useState } from 'react';
import { LayoutGrid, Plus, Trash2, AlertTriangle } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { tablesApi, guestGroupsApi } from '../../../api/wedding';
import type { WeddingTable, GuestGroup } from '../../../types/wedding';

export default function SeatingPage() {
  const queryClient = useQueryClient();
  const [showTableModal, setShowTableModal] = useState(false);
  const [editingTable, setEditingTable] = useState<WeddingTable | null>(null);
  const [tableName, setTableName] = useState('');
  const [tableCapacity, setTableCapacity] = useState(8);
  const [tableNotes, setTableNotes] = useState('');

  const { data: tables = [], isLoading: loadingTables } = useQuery({
    queryKey: ['tables'],
    queryFn: tablesApi.list,
  });

  const { data: groups = [] } = useQuery({
    queryKey: ['groups'],
    queryFn: guestGroupsApi.list,
  });

  const createTable = useMutation({
    mutationFn: () => tablesApi.create({ name: tableName, capacity: tableCapacity, notes: tableNotes }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['tables'] }); toast.success('Table created'); closeTableModal(); },
    onError: () => toast.error('Failed to create table'),
  });

  const updateTable = useMutation({
    mutationFn: () => tablesApi.update(editingTable!.id, { name: tableName, capacity: tableCapacity, notes: tableNotes }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['tables'] }); toast.success('Table updated'); closeTableModal(); },
    onError: () => toast.error('Failed to update table'),
  });

  const deleteTable = useMutation({
    mutationFn: (id: string) => tablesApi.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['tables'] }); queryClient.invalidateQueries({ queryKey: ['groups'] }); toast.success('Table deleted'); },
    onError: () => toast.error('Failed to delete table'),
  });

  const assignGroup = useMutation({
    mutationFn: ({ groupId, tableId }: { groupId: string; tableId: string | null }) =>
      guestGroupsApi.assignTable(groupId, tableId),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      if (data.warning) toast.warning(data.warning);
    },
    onError: () => toast.error('Failed to assign group'),
  });

  function openCreate() {
    setTableName(''); setTableCapacity(8); setTableNotes('');
    setEditingTable(null);
    setShowTableModal(true);
  }

  function openEdit(table: WeddingTable) {
    setTableName(table.name); setTableCapacity(table.capacity); setTableNotes(table.notes || '');
    setEditingTable(table);
    setShowTableModal(true);
  }

  function closeTableModal() { setShowTableModal(false); setEditingTable(null); }

  // Compute assigned groups per table
  const groupsByTable: Record<string, GuestGroup[]> = {};
  const unassignedGroups: GuestGroup[] = [];
  groups.forEach((g: GuestGroup) => {
    if (g.tableId) {
      groupsByTable[g.tableId] = [...(groupsByTable[g.tableId] || []), g];
    } else {
      unassignedGroups.push(g);
    }
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <LayoutGrid className="w-6 h-6" /> Seating
          </h1>
          <p className="text-dark-400 mt-1">{tables.length} table{tables.length !== 1 ? 's' : ''}</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg transition-colors">
          <Plus className="w-4 h-4" /> Add Table
        </button>
      </div>

      {loadingTables ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1,2,3].map(i => <div key={i} className="h-40 bg-dark-900/50 rounded-xl animate-pulse" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tables.map((table: WeddingTable) => {
            const assigned = groupsByTable[table.id] || [];
            const occupied = assigned.length; // proxy — exact guest count requires separate fetch
            const isFull = occupied >= table.capacity;
            return (
              <div key={table.id} className="bg-dark-900/50 border border-dark-800 rounded-xl p-4">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-white">{table.name}</h3>
                    <p className="text-sm text-dark-400">Capacity: {table.capacity}</p>
                    {isFull && (
                      <span className="flex items-center gap-1 text-xs text-yellow-400 mt-1">
                        <AlertTriangle className="w-3 h-3" /> At or over capacity
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(table)} className="p-1.5 text-dark-400 hover:text-white transition-colors text-xs">Edit</button>
                    <button onClick={() => { if (confirm(`Delete "${table.name}"?`)) deleteTable.mutate(table.id); }} className="p-1.5 text-dark-400 hover:text-red-400 transition-colors">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="space-y-1 min-h-8">
                  {assigned.map((g: GuestGroup) => (
                    <div key={g.id} className="flex items-center justify-between text-sm">
                      <span className="text-white">{g.name}</span>
                      <button
                        onClick={() => assignGroup.mutate({ groupId: g.id, tableId: null })}
                        className="text-dark-500 hover:text-red-400 transition-colors text-xs"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
                {/* Assign unassigned group to this table */}
                {unassignedGroups.length > 0 && (
                  <select
                    className="mt-3 w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-300 focus:outline-none"
                    defaultValue=""
                    onChange={e => {
                      if (e.target.value) {
                        assignGroup.mutate({ groupId: e.target.value, tableId: table.id });
                        e.target.value = '';
                      }
                    }}
                  >
                    <option value="" disabled>Assign a group…</option>
                    {unassignedGroups.map((g: GuestGroup) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </select>
                )}
              </div>
            );
          })}
        </div>
      )}

      {unassignedGroups.length > 0 && (
        <div className="mt-8">
          <h2 className="text-sm font-medium text-dark-400 uppercase tracking-wider mb-3">Unassigned Groups</h2>
          <div className="space-y-2">
            {unassignedGroups.map((g: GuestGroup) => (
              <div key={g.id} className="bg-dark-900/30 border border-dark-800 rounded-lg px-4 py-2 flex items-center justify-between text-sm">
                <span className="text-white">{g.name}</span>
                <span className="text-dark-500">No table assigned</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Table Modal */}
      {showTableModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-900 border border-dark-800 rounded-2xl p-6 w-full max-w-sm">
            <h2 className="text-lg font-semibold text-white mb-4">{editingTable ? 'Edit Table' : 'New Table'}</h2>
            <form onSubmit={e => { e.preventDefault(); editingTable ? updateTable.mutate() : createTable.mutate(); }} className="space-y-4">
              <div>
                <label className="block text-sm text-dark-300 mb-1">Table name *</label>
                <input value={tableName} onChange={e => setTableName(e.target.value)} required placeholder="e.g. Table 1" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
              </div>
              <div>
                <label className="block text-sm text-dark-300 mb-1">Capacity *</label>
                <input type="number" value={tableCapacity} onChange={e => setTableCapacity(Number(e.target.value))} min={1} required className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
              </div>
              <div>
                <label className="block text-sm text-dark-300 mb-1">Notes</label>
                <input value={tableNotes} onChange={e => setTableNotes(e.target.value)} className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={closeTableModal} className="flex-1 py-2 border border-dark-700 text-dark-300 rounded-lg">Cancel</button>
                <button type="submit" disabled={createTable.isPending || updateTable.isPending} className="flex-1 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg disabled:opacity-50">
                  {editingTable ? 'Save' : 'Create'}
                </button>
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
cd frontend && npx vitest run src/pages/app/seating/__tests__/SeatingPage.test.tsx
```
Expected: all PASS

- [ ] **Step 4: TypeScript check**

```bash
cd frontend && npx tsc --noEmit
```
Expected: no errors for seating files

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/app/seating/
git commit -m "feat(wedding/seating): implement SeatingPage with table management and group assignment"
```
