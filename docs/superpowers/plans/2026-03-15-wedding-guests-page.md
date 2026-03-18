# Wedding Guests Page Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Guests page — group list with expand-to-see-guests, create/edit/delete groups, add/delete guests per group, and send invite per group.

**Architecture:** Single page component `GuestsPage.tsx` with a sub-component `GuestGroupRow.tsx` for each group card. State managed with TanStack Query. Forms use inline state (no form library needed for simple fields). RSVP status badge computed from group `rsvpSubmittedAt`.

**Tech Stack:** React 18, TypeScript, TanStack Query, Tailwind CSS, Vitest + Testing Library + MSW

**Dependencies:** `2026-03-15-wedding-frontend-foundation.md` must be complete.

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Create | `frontend/src/pages/app/guests/GuestsPage.tsx` | Main page: group list + CRUD modals |
| Create | `frontend/src/pages/app/guests/GuestGroupRow.tsx` | Expandable group card with guest list |
| Create | `frontend/src/pages/app/guests/__tests__/GuestsPage.test.tsx` | Page-level tests |

---

## Chunk 1: Tests First

### Task 1: Write failing tests

**Files:**
- Create: `frontend/src/pages/app/guests/__tests__/GuestsPage.test.tsx`

- [ ] **Step 1: Write the test file**

```typescript
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import GuestsPage from '../GuestsPage';
import type { GuestGroup, Guest } from '../../../../types/wedding';

const mockGroups: GuestGroup[] = [
  {
    id: 'group1',
    tenantId: 'tenant1',
    name: 'The Smith Family',
    primaryEmail: 'smith@example.com',
    notes: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const mockGuests: Guest[] = [
  {
    id: 'guest1',
    tenantId: 'tenant1',
    groupId: 'group1',
    firstName: 'Jane',
    lastName: 'Smith',
    email: '',
    isPrimary: true,
    isPlusOne: false,
    attending: 'pending',
    mealPreference: '',
    dietaryRestrictions: '',
    songRequest: '',
    noteToCouple: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const server = setupServer(
  http.get('/api/wedding/groups', () => HttpResponse.json(mockGroups)),
  http.get('/api/wedding/groups/:id/guests', () => HttpResponse.json(mockGuests)),
  http.post('/api/wedding/groups', () => HttpResponse.json({ ...mockGroups[0], id: 'group2', name: 'New Group' }, { status: 201 })),
  http.delete('/api/wedding/groups/:id', () => HttpResponse.json({ message: 'Group deleted' })),
  http.post('/api/wedding/groups/:id/invite', () => HttpResponse.json({ message: 'Invitation sent' })),
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderGuestsPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <GuestsPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('GuestsPage', () => {
  it('renders page heading', async () => {
    renderGuestsPage();
    expect(screen.getByText(/guests/i)).toBeInTheDocument();
  });

  it('displays guest groups after loading', async () => {
    renderGuestsPage();
    await waitFor(() => {
      expect(screen.getByText('The Smith Family')).toBeInTheDocument();
    });
  });

  it('shows Add Group button', async () => {
    renderGuestsPage();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /add group/i })).toBeInTheDocument();
    });
  });

  it('shows group email', async () => {
    renderGuestsPage();
    await waitFor(() => {
      expect(screen.getByText('smith@example.com')).toBeInTheDocument();
    });
  });
});
```

- [ ] **Step 2: Run tests — expect FAIL (component doesn't exist)**

```bash
cd frontend && npx vitest run src/pages/app/guests/__tests__/GuestsPage.test.tsx
```
Expected: FAIL — `Cannot find module '../GuestsPage'`

- [ ] **Step 3: Commit failing tests**

```bash
git add frontend/src/pages/app/guests/__tests__/GuestsPage.test.tsx
git commit -m "test(wedding/guests): add failing tests for GuestsPage"
```

---

## Chunk 2: Implementation

### Task 2: Write GuestGroupRow component

**Files:**
- Create: `frontend/src/pages/app/guests/GuestGroupRow.tsx`

- [ ] **Step 1: Write the component**

```typescript
import { useState } from 'react';
import { ChevronDown, ChevronRight, Mail, Trash2, UserPlus } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { guestsApi, guestGroupsApi } from '../../../api/wedding';
import type { GuestGroup, Guest } from '../../../types/wedding';

interface Props {
  group: GuestGroup;
  onEdit: (group: GuestGroup) => void;
  onDelete: (group: GuestGroup) => void;
}

export default function GuestGroupRow({ group, onEdit, onDelete }: Props) {
  const [expanded, setExpanded] = useState(false);
  const queryClient = useQueryClient();

  const { data: guests = [], isLoading: loadingGuests } = useQuery({
    queryKey: ['guests', group.id],
    queryFn: () => guestsApi.listInGroup(group.id),
    enabled: expanded,
  });

  const sendInvite = useMutation({
    mutationFn: () => guestGroupsApi.sendInvite(group.id),
    onSuccess: () => {
      toast.success('Invitation sent');
      queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
    onError: () => toast.error('Failed to send invitation'),
  });

  const deleteGuest = useMutation({
    mutationFn: (guestId: string) => guestsApi.delete(guestId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['guests', group.id] }),
    onError: () => toast.error('Failed to delete guest'),
  });

  const rsvpStatus = group.rsvpSubmittedAt ? 'Submitted' : group.inviteSentAt ? 'Invited' : 'Not invited';
  const rsvpBadgeColor =
    group.rsvpSubmittedAt ? 'bg-green-500/20 text-green-400' :
    group.inviteSentAt ? 'bg-yellow-500/20 text-yellow-400' :
    'bg-dark-700 text-dark-400';

  const attending = guests.filter((g: Guest) => g.attending === 'yes').length;
  const total = guests.length;

  return (
    <div className="bg-dark-900/50 border border-dark-800 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between p-4">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <button onClick={() => setExpanded(!expanded)} className="text-dark-400 hover:text-white transition-colors flex-shrink-0">
            {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-medium text-white truncate">{group.name}</p>
              <span className={`text-xs px-2 py-0.5 rounded-full ${rsvpBadgeColor}`}>{rsvpStatus}</span>
            </div>
            <p className="text-sm text-dark-400">{group.primaryEmail}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0 ml-4">
          {expanded && total > 0 && (
            <span className="text-xs text-dark-400">{attending}/{total} attending</span>
          )}
          <button
            onClick={() => sendInvite.mutate()}
            disabled={sendInvite.isPending}
            className="p-2 text-dark-400 hover:text-primary-400 transition-colors"
            title="Send invitation"
          >
            <Mail className="w-4 h-4" />
          </button>
          <button onClick={() => onEdit(group)} className="p-2 text-dark-400 hover:text-white transition-colors text-sm">
            Edit
          </button>
          <button onClick={() => onDelete(group)} className="p-2 text-dark-400 hover:text-red-400 transition-colors">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-dark-800 px-4 pb-4 pt-3">
          {loadingGuests ? (
            <p className="text-dark-400 text-sm">Loading guests...</p>
          ) : guests.length === 0 ? (
            <p className="text-dark-400 text-sm">No guests added to this group yet.</p>
          ) : (
            <div className="space-y-2">
              {guests.map((guest: Guest) => (
                <div key={guest.id} className="flex items-center justify-between py-1">
                  <div>
                    <span className="text-white text-sm">{guest.firstName} {guest.lastName}</span>
                    {guest.isPrimary && <span className="ml-2 text-xs text-primary-400">Primary</span>}
                    {guest.isPlusOne && <span className="ml-2 text-xs text-dark-400">+1</span>}
                    <span className={`ml-2 text-xs capitalize ${
                      guest.attending === 'yes' ? 'text-green-400' :
                      guest.attending === 'no' ? 'text-red-400' : 'text-dark-400'
                    }`}>{guest.attending}</span>
                  </div>
                  <button onClick={() => deleteGuest.mutate(guest.id)} className="p-1 text-dark-500 hover:text-red-400 transition-colors">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <button
            onClick={() => {
              const firstName = prompt('Guest first name:');
              if (!firstName) return;
              const lastName = prompt('Guest last name (optional):') || '';
              guestsApi.add(group.id, { firstName, lastName }).then(() => {
                queryClient.invalidateQueries({ queryKey: ['guests', group.id] });
                toast.success('Guest added');
              }).catch(() => toast.error('Failed to add guest'));
            }}
            className="mt-3 flex items-center gap-1 text-xs text-primary-400 hover:text-primary-300 transition-colors"
          >
            <UserPlus className="w-3 h-3" /> Add guest
          </button>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Write GuestsPage component**

```typescript
// frontend/src/pages/app/guests/GuestsPage.tsx
import { useState } from 'react';
import { Users, Plus } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { guestGroupsApi } from '../../../api/wedding';
import GuestGroupRow from './GuestGroupRow';
import type { GuestGroup } from '../../../types/wedding';

export default function GuestsPage() {
  const queryClient = useQueryClient();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingGroup, setEditingGroup] = useState<GuestGroup | null>(null);
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formNotes, setFormNotes] = useState('');

  const { data: groups = [], isLoading } = useQuery({
    queryKey: ['groups'],
    queryFn: guestGroupsApi.list,
  });

  const createGroup = useMutation({
    mutationFn: () => guestGroupsApi.create({ name: formName, primaryEmail: formEmail, notes: formNotes }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success('Group created');
      closeModal();
    },
    onError: () => toast.error('Failed to create group'),
  });

  const updateGroup = useMutation({
    mutationFn: () => guestGroupsApi.update(editingGroup!.id, { name: formName, primaryEmail: formEmail, notes: formNotes }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success('Group updated');
      closeModal();
    },
    onError: () => toast.error('Failed to update group'),
  });

  const deleteGroup = useMutation({
    mutationFn: (id: string) => guestGroupsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success('Group deleted');
    },
    onError: () => toast.error('Failed to delete group'),
  });

  function openCreate() {
    setFormName(''); setFormEmail(''); setFormNotes('');
    setEditingGroup(null);
    setShowCreateModal(true);
  }

  function openEdit(group: GuestGroup) {
    setFormName(group.name); setFormEmail(group.primaryEmail); setFormNotes(group.notes || '');
    setEditingGroup(group);
    setShowCreateModal(true);
  }

  function closeModal() {
    setShowCreateModal(false);
    setEditingGroup(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (editingGroup) {
      updateGroup.mutate();
    } else {
      createGroup.mutate();
    }
  }

  const totalGuests = groups.length; // headcount requires guest fetch — show group count
  const rsvpSubmitted = groups.filter((g: GuestGroup) => g.rsvpSubmittedAt).length;

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Users className="w-6 h-6" /> Guests
          </h1>
          <p className="text-dark-400 mt-1">{groups.length} group{groups.length !== 1 ? 's' : ''} · {rsvpSubmitted} RSVP'd</p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg transition-colors"
        >
          <Plus className="w-4 h-4" /> Add Group
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map(i => <div key={i} className="h-16 bg-dark-900/50 rounded-xl animate-pulse" />)}
        </div>
      ) : groups.length === 0 ? (
        <div className="text-center py-16 text-dark-400">
          <Users className="w-12 h-12 mx-auto mb-4 opacity-30" />
          <p>No guest groups yet. Add your first group to get started.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((group: GuestGroup) => (
            <GuestGroupRow
              key={group.id}
              group={group}
              onEdit={openEdit}
              onDelete={(g) => {
                if (confirm(`Delete group "${g.name}" and all its guests?`)) {
                  deleteGroup.mutate(g.id);
                }
              }}
            />
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-900 border border-dark-800 rounded-2xl p-6 w-full max-w-md">
            <h2 className="text-lg font-semibold text-white mb-4">
              {editingGroup ? 'Edit Group' : 'New Guest Group'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm text-dark-300 mb-1">Group name *</label>
                <input
                  value={formName}
                  onChange={e => setFormName(e.target.value)}
                  placeholder="e.g. The Smith Family"
                  required
                  className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500"
                />
              </div>
              <div>
                <label className="block text-sm text-dark-300 mb-1">Primary email *</label>
                <input
                  type="email"
                  value={formEmail}
                  onChange={e => setFormEmail(e.target.value)}
                  placeholder="contact@example.com"
                  required
                  className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500"
                />
              </div>
              <div>
                <label className="block text-sm text-dark-300 mb-1">Notes</label>
                <textarea
                  value={formNotes}
                  onChange={e => setFormNotes(e.target.value)}
                  rows={2}
                  className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={closeModal} className="flex-1 py-2 border border-dark-700 text-dark-300 rounded-lg hover:border-dark-600 transition-colors">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createGroup.isPending || updateGroup.isPending}
                  className="flex-1 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors disabled:opacity-50"
                >
                  {editingGroup ? 'Save' : 'Create'}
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
cd frontend && npx vitest run src/pages/app/guests/__tests__/GuestsPage.test.tsx
```
Expected: all PASS

- [ ] **Step 4: TypeScript check**

```bash
cd frontend && npx tsc --noEmit
```
Expected: no errors for guest page files

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/app/guests/
git commit -m "feat(wedding/guests): implement GuestsPage with group management and invite sending"
```

---

## Final Verification

- [ ] **All tests**

```bash
cd frontend && npx vitest run
```
Expected: all PASS
