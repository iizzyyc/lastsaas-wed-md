# Wedding Vendors Page Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Vendors page — vendor list with status badges, create/edit vendor modal, inline status update, delete.

**Architecture:** `VendorsPage.tsx` with vendor cards in a table-like layout. Status shown as a colored badge with a dropdown to change it inline. TanStack Query for state.

**Tech Stack:** React 18, TypeScript, TanStack Query, Tailwind CSS, Vitest + Testing Library + MSW

**Dependencies:** `2026-03-15-wedding-frontend-foundation.md` must be complete.

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Create | `frontend/src/pages/app/vendors/VendorsPage.tsx` | Vendor list with CRUD and status management |
| Create | `frontend/src/pages/app/vendors/__tests__/VendorsPage.test.tsx` | Page tests |

---

## Chunk 1: Tests First

### Task 1: Write failing tests

**Files:**
- Create: `frontend/src/pages/app/vendors/__tests__/VendorsPage.test.tsx`

- [ ] **Step 1: Write the test file**

```typescript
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
```

- [ ] **Step 2: Run — expect FAIL**

```bash
cd frontend && npx vitest run src/pages/app/vendors/__tests__/VendorsPage.test.tsx
```
Expected: FAIL

- [ ] **Step 3: Commit failing tests**

```bash
git add frontend/src/pages/app/vendors/__tests__/VendorsPage.test.tsx
git commit -m "test(wedding/vendors): add failing tests for VendorsPage"
```

---

## Chunk 2: Implementation

### Task 2: Write VendorsPage

**Files:**
- Create: `frontend/src/pages/app/vendors/VendorsPage.tsx`

- [ ] **Step 1: Write the component**

```typescript
import { useState } from 'react';
import { Briefcase, Plus, Trash2, ExternalLink } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { vendorsApi } from '../../../api/wedding';
import type { Vendor, VendorStatus } from '../../../types/wedding';

const VENDOR_STATUSES: VendorStatus[] = [
  'Researching', 'Contacted', 'Quoted', 'Booked',
  'Deposit Paid', 'Contract Signed', 'Final Payment Due', 'Paid in Full',
];

function statusColor(status: VendorStatus): string {
  switch (status) {
    case 'Researching': return 'bg-dark-700 text-dark-300';
    case 'Contacted': return 'bg-blue-500/20 text-blue-400';
    case 'Quoted': return 'bg-yellow-500/20 text-yellow-400';
    case 'Booked': return 'bg-purple-500/20 text-purple-400';
    case 'Deposit Paid': return 'bg-indigo-500/20 text-indigo-400';
    case 'Contract Signed': return 'bg-cyan-500/20 text-cyan-400';
    case 'Final Payment Due': return 'bg-orange-500/20 text-orange-400';
    case 'Paid in Full': return 'bg-green-500/20 text-green-400';
    default: return 'bg-dark-700 text-dark-300';
  }
}

const emptyForm = {
  name: '', category: '', contactName: '', contactEmail: '',
  contactPhone: '', websiteUrl: '', notes: '', status: 'Researching' as VendorStatus,
};

export default function VendorsPage() {
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [form, setForm] = useState(emptyForm);

  const { data: vendors = [], isLoading } = useQuery({
    queryKey: ['vendors'],
    queryFn: vendorsApi.list,
  });

  const createVendor = useMutation({
    mutationFn: () => vendorsApi.create(form),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['vendors'] }); toast.success('Vendor added'); closeModal(); },
    onError: () => toast.error('Failed to add vendor'),
  });

  const updateVendor = useMutation({
    mutationFn: () => vendorsApi.update(editingVendor!.id, form),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['vendors'] }); toast.success('Vendor updated'); closeModal(); },
    onError: () => toast.error('Failed to update vendor'),
  });

  const deleteVendor = useMutation({
    mutationFn: (id: string) => vendorsApi.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['vendors'] }); toast.success('Vendor deleted'); },
    onError: () => toast.error('Failed to delete vendor'),
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => vendorsApi.updateStatus(id, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['vendors'] }),
    onError: () => toast.error('Failed to update status'),
  });

  function openCreate() { setForm(emptyForm); setEditingVendor(null); setShowModal(true); }
  function openEdit(v: Vendor) {
    setForm({ name: v.name, category: v.category, contactName: v.contactName, contactEmail: v.contactEmail, contactPhone: v.contactPhone, websiteUrl: v.websiteUrl, notes: v.notes, status: v.status });
    setEditingVendor(v);
    setShowModal(true);
  }
  function closeModal() { setShowModal(false); setEditingVendor(null); }

  function setField(field: keyof typeof emptyForm, value: string) {
    setForm(f => ({ ...f, [field]: value }));
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Briefcase className="w-6 h-6" /> Vendors
          </h1>
          <p className="text-dark-400 mt-1">{vendors.length} vendor{vendors.length !== 1 ? 's' : ''}</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg transition-colors">
          <Plus className="w-4 h-4" /> Add Vendor
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-16 bg-dark-900/50 rounded-xl animate-pulse" />)}</div>
      ) : vendors.length === 0 ? (
        <div className="text-center py-16 text-dark-400">
          <Briefcase className="w-12 h-12 mx-auto mb-4 opacity-30" />
          <p>No vendors yet. Add your first vendor to start tracking.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {vendors.map((vendor: Vendor) => (
            <div key={vendor.id} className="bg-dark-900/50 border border-dark-800 rounded-xl p-4 flex items-center gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-white">{vendor.name}</span>
                  {vendor.category && <span className="text-xs text-dark-400">{vendor.category}</span>}
                </div>
                {vendor.contactName && <p className="text-sm text-dark-400 mt-0.5">{vendor.contactName} {vendor.contactEmail && `· ${vendor.contactEmail}`}</p>}
              </div>
              <div className="flex items-center gap-3 flex-shrink-0">
                <select
                  value={vendor.status}
                  onChange={e => updateStatus.mutate({ id: vendor.id, status: e.target.value })}
                  className={`text-xs px-2 py-1 rounded-full border-0 ${statusColor(vendor.status)} bg-transparent focus:outline-none cursor-pointer`}
                >
                  {VENDOR_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                {vendor.websiteUrl && (
                  <a href={vendor.websiteUrl} target="_blank" rel="noopener noreferrer" className="p-1.5 text-dark-400 hover:text-primary-400 transition-colors">
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
                <button onClick={() => openEdit(vendor)} className="p-1.5 text-dark-400 hover:text-white transition-colors text-sm">Edit</button>
                <button onClick={() => { if (confirm(`Delete "${vendor.name}"?`)) deleteVendor.mutate(vendor.id); }} className="p-1.5 text-dark-400 hover:text-red-400 transition-colors">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-dark-900 border border-dark-800 rounded-2xl p-6 w-full max-w-lg my-auto">
            <h2 className="text-lg font-semibold text-white mb-4">{editingVendor ? 'Edit Vendor' : 'New Vendor'}</h2>
            <form onSubmit={e => { e.preventDefault(); editingVendor ? updateVendor.mutate() : createVendor.mutate(); }} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-sm text-dark-300 mb-1">Name *</label>
                  <input value={form.name} onChange={e => setField('name', e.target.value)} required className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
                </div>
                <div>
                  <label className="block text-sm text-dark-300 mb-1">Category</label>
                  <input value={form.category} onChange={e => setField('category', e.target.value)} placeholder="Photography" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
                </div>
                <div>
                  <label className="block text-sm text-dark-300 mb-1">Status</label>
                  <select value={form.status} onChange={e => setField('status', e.target.value)} className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500">
                    {VENDOR_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm text-dark-300 mb-1">Contact name</label>
                  <input value={form.contactName} onChange={e => setField('contactName', e.target.value)} className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
                </div>
                <div>
                  <label className="block text-sm text-dark-300 mb-1">Contact email</label>
                  <input type="email" value={form.contactEmail} onChange={e => setField('contactEmail', e.target.value)} className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
                </div>
                <div>
                  <label className="block text-sm text-dark-300 mb-1">Phone</label>
                  <input value={form.contactPhone} onChange={e => setField('contactPhone', e.target.value)} className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
                </div>
                <div>
                  <label className="block text-sm text-dark-300 mb-1">Website</label>
                  <input type="url" value={form.websiteUrl} onChange={e => setField('websiteUrl', e.target.value)} className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
                </div>
                <div className="col-span-2">
                  <label className="block text-sm text-dark-300 mb-1">Notes</label>
                  <textarea value={form.notes} onChange={e => setField('notes', e.target.value)} rows={2} className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={closeModal} className="flex-1 py-2 border border-dark-700 text-dark-300 rounded-lg">Cancel</button>
                <button type="submit" disabled={createVendor.isPending || updateVendor.isPending} className="flex-1 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg disabled:opacity-50">
                  {editingVendor ? 'Save' : 'Add Vendor'}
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
cd frontend && npx vitest run src/pages/app/vendors/__tests__/VendorsPage.test.tsx
```
Expected: all PASS

- [ ] **Step 4: TypeScript check**

```bash
cd frontend && npx tsc --noEmit
```
Expected: no errors for vendor files

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/app/vendors/
git commit -m "feat(wedding/vendors): implement VendorsPage with lifecycle tracking"
```
