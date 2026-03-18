# Wedding Frontend Foundation Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create TypeScript types for all wedding models, an API client module for all wedding endpoints, and register all wedding routes in `App.tsx`.

**Architecture:** Types in `frontend/src/types/wedding.ts`. API client in `frontend/src/api/wedding.ts` using the existing `axios` instance from `client.ts`. Routes registered lazily in `App.tsx` under `/app/guests`, `/app/seating`, `/app/budget`, `/app/vendors`, `/app/website`, and public `/wedding/*`. Layout re-uses the existing `<Layout />` component.

**Tech Stack:** TypeScript, React Router v6, Axios, TanStack Query

**Dependencies:** All backend plans must be complete (API must exist).

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Create | `frontend/src/types/wedding.ts` | All wedding TypeScript interfaces |
| Create | `frontend/src/api/wedding.ts` | Typed API client functions for all endpoints |
| Modify | `frontend/src/App.tsx` | Add lazy routes for app pages + public wedding site |

---

## Chunk 1: Types

### Task 1: Create wedding TypeScript types

**Files:**
- Create: `frontend/src/types/wedding.ts`

- [ ] **Step 1: Write the types file**

```typescript
// Wedding TypeScript type definitions

export type WeddingTheme = 'dark_elegant' | 'light_romantic' | 'minimal';
export type SectionType = 'hero' | 'story' | 'gallery' | 'party' | 'schedule' | 'registry' | 'rsvp';
export type AttendingStatus = 'yes' | 'no' | 'pending';
export type VendorStatus =
  | 'Researching'
  | 'Contacted'
  | 'Quoted'
  | 'Booked'
  | 'Deposit Paid'
  | 'Contract Signed'
  | 'Final Payment Due'
  | 'Paid in Full';

export interface GalleryPhoto {
  url: string;
  caption: string;
}

export interface PartyMember {
  name: string;
  title: string;
  photoUrl: string;
  role: 'bride_side' | 'groom_side' | 'both';
}

export interface ScheduleEvent {
  time: string;
  title: string;
  description: string;
  location: string;
}

export interface RegistryLink {
  label: string;
  url: string;
}

export interface SectionContent {
  subtitle?: string;
  text?: string;
  photoUrl?: string;
  photos?: GalleryPhoto[];
  members?: PartyMember[];
  events?: ScheduleEvent[];
  links?: RegistryLink[];
  ctaText?: string;
}

export interface SectionConfig {
  type: SectionType;
  enabled: boolean;
  content: SectionContent;
}

export interface RSVPFieldConfig {
  field: 'attending' | 'meal' | 'dietary' | 'plus_one' | 'song_request' | 'note_to_couple' | 'custom';
  enabled: boolean;
  required: boolean;
  label: string;
  key: string;
}

export interface WeddingConfig {
  id: string;
  tenantId: string;
  title: string;
  date: string; // ISO string
  venueName: string;
  venueAddress: string;
  heroImageUrl: string;
  dressCode: string;
  customDomain: string;
  totalBudget: number; // cents
  sections: SectionConfig[];
  rsvpFields: RSVPFieldConfig[];
  rsvpLocked: boolean;
  theme: WeddingTheme;
  createdAt: string;
  updatedAt: string;
}

export interface PublicWeddingConfig {
  title: string;
  date: string;
  venueName: string;
  venueAddress: string;
  heroImageUrl: string;
  dressCode: string;
  theme: WeddingTheme;
  sections: SectionConfig[];
}

export interface GuestGroup {
  id: string;
  tenantId: string;
  name: string;
  primaryEmail: string;
  tokenExpiresAt?: string;
  inviteSentAt?: string;
  tableId?: string;
  rsvpSubmittedAt?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Guest {
  id: string;
  tenantId: string;
  groupId: string;
  firstName: string;
  lastName: string;
  email: string;
  isPrimary: boolean;
  isPlusOne: boolean;
  attending: AttendingStatus;
  mealPreference: string;
  dietaryRestrictions: string;
  songRequest: string;
  noteToCouple: string;
  rsvpResponses?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetCategory {
  id: string;
  tenantId: string;
  name: string;
  allocatedAmount: number; // cents
  sortOrder: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetItem {
  id: string;
  tenantId: string;
  categoryId: string;
  name: string;
  estimatedAmount: number; // cents
  actualAmount: number;    // cents
  paid: boolean;
  dueDate?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Quote {
  id: string;
  tenantId: string;
  budgetItemId: string;
  vendorId?: string;
  amount: number; // cents
  selected: boolean;
  receivedAt: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetItemWithQuotes extends BudgetItem {
  quotes: Quote[];
}

export interface BudgetCategoryWithItems extends BudgetCategory {
  estimated: number;
  actual: number;
  remaining: number | null;
  items: BudgetItemWithQuotes[];
}

export interface BudgetOverview {
  totalBudget: number;
  totalEstimated: number;
  totalActual: number;
  totalRemaining: number | null;
  categories: BudgetCategoryWithItems[];
}

export interface Vendor {
  id: string;
  tenantId: string;
  name: string;
  category: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  websiteUrl: string;
  status: VendorStatus;
  depositPaidAt?: string;
  contractSignedAt?: string;
  finalPaymentDue?: string;
  finalPaidAt?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface WeddingTable {
  id: string;
  tenantId: string;
  name: string;
  capacity: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface TableAssignResponse {
  group: GuestGroup;
  warning?: string;
}

export interface RSVPGetResponse {
  group: GuestGroup;
  guests: Guest[];
  rsvpFields: RSVPFieldConfig[];
}

export interface GuestSubmission {
  guestId: string;
  attending: AttendingStatus;
  mealPreference?: string;
  dietaryRestrictions?: string;
  songRequest?: string;
  noteToCouple?: string;
  plusOneName?: string;
  rsvpResponses?: Record<string, unknown>;
}
```

- [ ] **Step 2: TypeScript check**

```bash
cd frontend && npx tsc --noEmit
```
Expected: no errors

- [ ] **Step 3: Commit**

```bash
git add frontend/src/types/wedding.ts
git commit -m "feat(wedding): add TypeScript types for all wedding models"
```

---

## Chunk 2: API Client

### Task 2: Create wedding API client

**Files:**
- Create: `frontend/src/api/wedding.ts`

- [ ] **Step 1: Write the API client file**

```typescript
import axios from 'axios';
import type {
  WeddingConfig,
  PublicWeddingConfig,
  GuestGroup,
  Guest,
  BudgetOverview,
  BudgetCategory,
  BudgetItem,
  Quote,
  Vendor,
  WeddingTable,
  TableAssignResponse,
  RSVPGetResponse,
  GuestSubmission,
} from '../types/wedding';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

// Mirror auth header setup from client.ts
export function setWeddingAuthToken(token: string | null) {
  if (token) {
    api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common['Authorization'];
  }
}

export function setWeddingTenantHeader(tenantId: string | null) {
  if (tenantId) {
    api.defaults.headers.common['X-Tenant-ID'] = tenantId;
  } else {
    delete api.defaults.headers.common['X-Tenant-ID'];
  }
}

// ── Wedding Config ─────────────────────────────────────────────────────────────

export const weddingConfigApi = {
  get: async (): Promise<WeddingConfig> => {
    const { data } = await api.get('/wedding/config');
    return data;
  },
  update: async (config: Partial<WeddingConfig>): Promise<WeddingConfig> => {
    const { data } = await api.put('/wedding/config', config);
    return data;
  },
};

export const publicWeddingApi = {
  get: async (): Promise<PublicWeddingConfig> => {
    const { data } = await api.get('/public/wedding');
    return data;
  },
};

// ── Guest Groups ───────────────────────────────────────────────────────────────

export const guestGroupsApi = {
  list: async (): Promise<GuestGroup[]> => {
    const { data } = await api.get('/wedding/groups');
    return data;
  },
  create: async (payload: { name: string; primaryEmail: string; notes?: string }): Promise<GuestGroup> => {
    const { data } = await api.post('/wedding/groups', payload);
    return data;
  },
  update: async (id: string, payload: { name: string; primaryEmail: string; notes?: string }): Promise<GuestGroup> => {
    const { data } = await api.put(`/wedding/groups/${id}`, payload);
    return data;
  },
  delete: async (id: string): Promise<void> => {
    await api.delete(`/wedding/groups/${id}`);
  },
  sendInvite: async (id: string): Promise<{ message: string }> => {
    const { data } = await api.post(`/wedding/groups/${id}/invite`);
    return data;
  },
  assignTable: async (id: string, tableId: string | null): Promise<TableAssignResponse> => {
    const { data } = await api.put(`/wedding/groups/${id}/table`, { tableId });
    return data;
  },
};

// ── Guests ─────────────────────────────────────────────────────────────────────

export const guestsApi = {
  list: async (groupId?: string): Promise<Guest[]> => {
    const params = groupId ? { group_id: groupId } : {};
    const { data } = await api.get('/wedding/guests', { params });
    return data;
  },
  listInGroup: async (groupId: string): Promise<Guest[]> => {
    const { data } = await api.get(`/wedding/groups/${groupId}/guests`);
    return data;
  },
  add: async (groupId: string, payload: { firstName: string; lastName?: string; email?: string; isPrimary?: boolean }): Promise<Guest> => {
    const { data } = await api.post(`/wedding/groups/${groupId}/guests`, payload);
    return data;
  },
  update: async (id: string, payload: Partial<Guest>): Promise<Guest> => {
    const { data } = await api.put(`/wedding/guests/${id}`, payload);
    return data;
  },
  delete: async (id: string): Promise<void> => {
    await api.delete(`/wedding/guests/${id}`);
  },
};

// ── Tables ─────────────────────────────────────────────────────────────────────

export const tablesApi = {
  list: async (): Promise<WeddingTable[]> => {
    const { data } = await api.get('/wedding/tables');
    return data;
  },
  create: async (payload: { name: string; capacity: number; notes?: string }): Promise<WeddingTable> => {
    const { data } = await api.post('/wedding/tables', payload);
    return data;
  },
  update: async (id: string, payload: { name: string; capacity: number; notes?: string }): Promise<WeddingTable> => {
    const { data } = await api.put(`/wedding/tables/${id}`, payload);
    return data;
  },
  delete: async (id: string): Promise<void> => {
    await api.delete(`/wedding/tables/${id}`);
  },
};

// ── Budget ─────────────────────────────────────────────────────────────────────

export const budgetApi = {
  getOverview: async (): Promise<BudgetOverview> => {
    const { data } = await api.get('/wedding/budget');
    return data;
  },
  listCategories: async (): Promise<BudgetCategory[]> => {
    const { data } = await api.get('/wedding/budget/categories');
    return data;
  },
  createCategory: async (payload: { name: string; allocatedAmount?: number; sortOrder?: number; notes?: string }): Promise<BudgetCategory> => {
    const { data } = await api.post('/wedding/budget/categories', payload);
    return data;
  },
  updateCategory: async (id: string, payload: Partial<BudgetCategory>): Promise<BudgetCategory> => {
    const { data } = await api.put(`/wedding/budget/categories/${id}`, payload);
    return data;
  },
  deleteCategory: async (id: string): Promise<void> => {
    await api.delete(`/wedding/budget/categories/${id}`);
  },
  listItems: async (categoryId?: string): Promise<BudgetItem[]> => {
    const params = categoryId ? { category_id: categoryId } : {};
    const { data } = await api.get('/wedding/budget/items', { params });
    return data;
  },
  createItem: async (payload: { categoryId: string; name: string; estimatedAmount?: number; notes?: string }): Promise<BudgetItem> => {
    const { data } = await api.post('/wedding/budget/items', payload);
    return data;
  },
  updateItem: async (id: string, payload: Partial<BudgetItem>): Promise<BudgetItem> => {
    const { data } = await api.put(`/wedding/budget/items/${id}`, payload);
    return data;
  },
  deleteItem: async (id: string): Promise<void> => {
    await api.delete(`/wedding/budget/items/${id}`);
  },
  listQuotes: async (itemId: string): Promise<Quote[]> => {
    const { data } = await api.get(`/wedding/budget/items/${itemId}/quotes`);
    return data;
  },
  addQuote: async (itemId: string, payload: { amount: number; vendorId?: string; notes?: string }): Promise<Quote> => {
    const { data } = await api.post(`/wedding/budget/items/${itemId}/quotes`, payload);
    return data;
  },
  updateQuote: async (id: string, payload: Partial<Quote>): Promise<Quote> => {
    const { data } = await api.put(`/wedding/budget/quotes/${id}`, payload);
    return data;
  },
  deleteQuote: async (id: string): Promise<void> => {
    await api.delete(`/wedding/budget/quotes/${id}`);
  },
  selectQuote: async (id: string): Promise<{ message: string }> => {
    const { data } = await api.post(`/wedding/budget/quotes/${id}/select`);
    return data;
  },
};

// ── Vendors ────────────────────────────────────────────────────────────────────

export const vendorsApi = {
  list: async (): Promise<Vendor[]> => {
    const { data } = await api.get('/wedding/vendors');
    return data;
  },
  create: async (payload: Partial<Vendor>): Promise<Vendor> => {
    const { data } = await api.post('/wedding/vendors', payload);
    return data;
  },
  update: async (id: string, payload: Partial<Vendor>): Promise<Vendor> => {
    const { data } = await api.put(`/wedding/vendors/${id}`, payload);
    return data;
  },
  delete: async (id: string): Promise<void> => {
    await api.delete(`/wedding/vendors/${id}`);
  },
  updateStatus: async (id: string, status: string): Promise<Vendor> => {
    const { data } = await api.put(`/wedding/vendors/${id}/status`, { status });
    return data;
  },
};

// ── Public RSVP ────────────────────────────────────────────────────────────────

export const rsvpApi = {
  get: async (token: string): Promise<RSVPGetResponse> => {
    const { data } = await api.get(`/public/rsvp/${token}`);
    return data;
  },
  submit: async (token: string, guests: GuestSubmission[]): Promise<{ message: string }> => {
    const { data } = await api.post(`/public/rsvp/${token}`, { guests });
    return data;
  },
};
```

- [ ] **Step 2: TypeScript check**

```bash
cd frontend && npx tsc --noEmit
```
Expected: no errors

- [ ] **Step 3: Commit**

```bash
git add frontend/src/api/wedding.ts
git commit -m "feat(wedding): add typed API client for all wedding endpoints"
```

---

## Chunk 3: Router

### Task 3: Register wedding routes in App.tsx

**Files:**
- Modify: `frontend/src/App.tsx`

- [ ] **Step 1: Add lazy imports at the top of App.tsx, after existing lazy imports**

```typescript
// Wedding app pages (lazy — only loaded for authenticated wedding users)
const GuestsPage = lazy(() => import('./pages/app/guests/GuestsPage'));
const SeatingPage = lazy(() => import('./pages/app/seating/SeatingPage'));
const BudgetPage = lazy(() => import('./pages/app/budget/BudgetPage'));
const VendorsPage = lazy(() => import('./pages/app/vendors/VendorsPage'));
const WebsiteConfigPage = lazy(() => import('./pages/app/website/WebsiteConfigPage'));
const WeddingSettingsPage = lazy(() => import('./pages/app/website/WeddingSettingsPage'));

// Public wedding site (lazy — no auth, separate route tree)
const PublicWeddingPage = lazy(() => import('./pages/wedding/WeddingPage'));
const PublicRSVPPage = lazy(() => import('./pages/wedding/RSVPPage'));
```

- [ ] **Step 2: Add app routes inside the existing `<Route element={<Layout />}>` block**

After the existing `/activity` route:

```tsx
                        <Route path="/guests" element={<Suspense fallback={<LazyFallback />}><GuestsPage /></Suspense>} />
                        <Route path="/seating" element={<Suspense fallback={<LazyFallback />}><SeatingPage /></Suspense>} />
                        <Route path="/budget" element={<Suspense fallback={<LazyFallback />}><BudgetPage /></Suspense>} />
                        <Route path="/vendors" element={<Suspense fallback={<LazyFallback />}><VendorsPage /></Suspense>} />
                        <Route path="/website" element={<Suspense fallback={<LazyFallback />}><WebsiteConfigPage /></Suspense>} />
                        <Route path="/wedding-settings" element={<Suspense fallback={<LazyFallback />}><WeddingSettingsPage /></Suspense>} />
```

- [ ] **Step 3: Add public wedding routes outside the ProtectedRoute block**

After the public `<Route path="/p/:slug" ...>` route:

```tsx
                    {/* Public wedding site */}
                    <Route path="/wedding" element={<Suspense fallback={<LazyFallback />}><PublicWeddingPage /></Suspense>} />
                    <Route path="/wedding/rsvp" element={<Suspense fallback={<LazyFallback />}><PublicRSVPPage /></Suspense>} />
```

- [ ] **Step 4: TypeScript check**

```bash
cd frontend && npx tsc --noEmit
```
Expected: errors for missing page files (will be resolved in subsequent page plans) — confirm no type errors in the types/api files added in this plan

- [ ] **Step 5: Commit**

```bash
git add frontend/src/App.tsx
git commit -m "feat(wedding): register wedding app and public site routes in App.tsx"
```

---

## Final Verification

- [ ] **TypeScript check**

```bash
cd frontend && npx tsc --noEmit
```
Expected: only errors for missing page component files (imported but not yet created)
