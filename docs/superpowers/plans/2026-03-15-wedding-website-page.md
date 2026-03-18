# Wedding Website Config Page Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build two authenticated pages: `WebsiteConfigPage` (section toggles, RSVP field config, theme picker, preview link) and `WeddingSettingsPage` (title, date, venue, total budget, RSVP lock toggle). Both are owner-only per the spec.

**Architecture:** `WebsiteConfigPage.tsx` handles section ordering/enabling and RSVP field configuration. `WeddingSettingsPage.tsx` handles core wedding details and budget envelope. Both use TanStack Query with optimistic updates on PUT.

**Tech Stack:** React 18, TypeScript, TanStack Query, Tailwind CSS, Vitest + Testing Library + MSW

**Dependencies:** `2026-03-15-wedding-frontend-foundation.md` must be complete.

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Create | `frontend/src/pages/app/website/WebsiteConfigPage.tsx` | Section/RSVP field config + theme picker |
| Create | `frontend/src/pages/app/website/WeddingSettingsPage.tsx` | Core wedding details + budget envelope |
| Create | `frontend/src/pages/app/website/__tests__/WebsiteConfigPage.test.tsx` | Config page tests |
| Create | `frontend/src/pages/app/website/__tests__/WeddingSettingsPage.test.tsx` | Settings page tests |

---

## Chunk 1: Tests First

### Task 1: Write failing tests

**Files:**
- Create: `frontend/src/pages/app/website/__tests__/WebsiteConfigPage.test.tsx`
- Create: `frontend/src/pages/app/website/__tests__/WeddingSettingsPage.test.tsx`

- [ ] **Step 1: Write WebsiteConfigPage test**

```typescript
// frontend/src/pages/app/website/__tests__/WebsiteConfigPage.test.tsx
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import WebsiteConfigPage from '../WebsiteConfigPage';
import type { WeddingConfig } from '../../../../types/wedding';

const mockConfig: WeddingConfig = {
  id: 'cfg1', tenantId: 't1', title: 'Sarah & John', date: '', venueName: '', venueAddress: '',
  heroImageUrl: '', dressCode: '', customDomain: '', totalBudget: 0, rsvpLocked: false,
  theme: 'dark_elegant', createdAt: '', updatedAt: '',
  sections: [
    { type: 'hero', enabled: true, content: {} },
    { type: 'story', enabled: false, content: {} },
    { type: 'rsvp', enabled: true, content: {} },
  ],
  rsvpFields: [
    { field: 'attending', enabled: true, required: true, label: 'Will you attend?', key: '' },
  ],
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
```

- [ ] **Step 2: Write WeddingSettingsPage test**

```typescript
// frontend/src/pages/app/website/__tests__/WeddingSettingsPage.test.tsx
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import WeddingSettingsPage from '../WeddingSettingsPage';
import type { WeddingConfig } from '../../../../types/wedding';

const mockConfig: WeddingConfig = {
  id: 'cfg1', tenantId: 't1', title: 'Sarah & John', date: '2026-09-15T00:00:00Z',
  venueName: 'Grand Hall', venueAddress: '123 Main St', heroImageUrl: '', dressCode: 'Black Tie',
  customDomain: '', totalBudget: 5000000, rsvpLocked: false, theme: 'dark_elegant',
  sections: [], rsvpFields: [], createdAt: '', updatedAt: '',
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
        <WeddingSettingsPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('WeddingSettingsPage', () => {
  it('renders heading', () => {
    renderPage();
    expect(screen.getByText(/settings/i)).toBeInTheDocument();
  });

  it('pre-fills title', async () => {
    renderPage();
    await waitFor(() => {
      const input = screen.getByDisplayValue('Sarah & John');
      expect(input).toBeInTheDocument();
    });
  });

  it('shows Save button', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByRole('button', { name: /save/i })).toBeInTheDocument());
  });
});
```

- [ ] **Step 3: Run — expect FAIL**

```bash
cd frontend && npx vitest run src/pages/app/website/__tests__/
```
Expected: FAIL — components don't exist

- [ ] **Step 4: Commit failing tests**

```bash
git add frontend/src/pages/app/website/__tests__/
git commit -m "test(wedding/website): add failing tests for WebsiteConfigPage and WeddingSettingsPage"
```

---

## Chunk 2: Implementation

### Task 2: Write WeddingSettingsPage

**Files:**
- Create: `frontend/src/pages/app/website/WeddingSettingsPage.tsx`

- [ ] **Step 1: Write the component**

```typescript
import { useEffect, useState } from 'react';
import { Settings, Lock } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { weddingConfigApi } from '../../../api/wedding';

export default function WeddingSettingsPage() {
  const queryClient = useQueryClient();
  const { data: config, isLoading } = useQuery({ queryKey: ['weddingConfig'], queryFn: weddingConfigApi.get });

  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [venueName, setVenueName] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  const [dressCode, setDressCode] = useState('');
  const [totalBudget, setTotalBudget] = useState('');
  const [rsvpLocked, setRsvpLocked] = useState(false);

  useEffect(() => {
    if (!config) return;
    setTitle(config.title || '');
    setDate(config.date ? config.date.substring(0, 10) : '');
    setVenueName(config.venueName || '');
    setVenueAddress(config.venueAddress || '');
    setDressCode(config.dressCode || '');
    setTotalBudget(config.totalBudget ? String(config.totalBudget / 100) : '');
    setRsvpLocked(config.rsvpLocked || false);
  }, [config]);

  const save = useMutation({
    mutationFn: () => weddingConfigApi.update({
      ...config,
      title,
      date: date ? new Date(date).toISOString() : undefined,
      venueName,
      venueAddress,
      dressCode,
      totalBudget: totalBudget ? Math.round(parseFloat(totalBudget) * 100) : 0,
      rsvpLocked,
    } as any),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['weddingConfig'] }); toast.success('Settings saved'); },
    onError: () => toast.error('Failed to save settings'),
  });

  if (isLoading) return <div className="animate-pulse h-40 bg-dark-900/50 rounded-xl" />;

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Settings className="w-6 h-6" /> Wedding Settings
        </h1>
        <p className="text-dark-400 mt-1">Core wedding details and configuration.</p>
      </div>

      <form onSubmit={e => { e.preventDefault(); save.mutate(); }} className="space-y-6 max-w-2xl">
        <div className="bg-dark-900/50 border border-dark-800 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-medium text-dark-300 uppercase tracking-wider">Details</h2>

          <div>
            <label className="block text-sm text-dark-300 mb-1">Wedding title *</label>
            <input value={title} onChange={e => setTitle(e.target.value)} required placeholder="Sarah & John" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
          </div>

          <div>
            <label className="block text-sm text-dark-300 mb-1">Wedding date</label>
            <input type="date" value={date} onChange={e => setDate(e.target.value)} className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
          </div>

          <div>
            <label className="block text-sm text-dark-300 mb-1">Venue name</label>
            <input value={venueName} onChange={e => setVenueName(e.target.value)} placeholder="Grand Ballroom" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
          </div>

          <div>
            <label className="block text-sm text-dark-300 mb-1">Venue address</label>
            <input value={venueAddress} onChange={e => setVenueAddress(e.target.value)} placeholder="123 Main St, City, State" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
          </div>

          <div>
            <label className="block text-sm text-dark-300 mb-1">Dress code</label>
            <input value={dressCode} onChange={e => setDressCode(e.target.value)} placeholder="Black Tie" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
          </div>
        </div>

        <div className="bg-dark-900/50 border border-dark-800 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-medium text-dark-300 uppercase tracking-wider">Budget</h2>
          <div>
            <label className="block text-sm text-dark-300 mb-1">Total budget (dollars)</label>
            <input type="number" value={totalBudget} onChange={e => setTotalBudget(e.target.value)} min={0} step={0.01} placeholder="50000" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
            <p className="text-xs text-dark-500 mt-1">Leave blank or 0 to not set a budget envelope.</p>
          </div>
        </div>

        <div className="bg-dark-900/50 border border-dark-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 text-white font-medium">
                <Lock className="w-4 h-4" /> Lock RSVPs
              </div>
              <p className="text-sm text-dark-400 mt-0.5">When locked, guests cannot submit new RSVPs via magic links.</p>
            </div>
            <input type="checkbox" checked={rsvpLocked} onChange={e => setRsvpLocked(e.target.checked)} className="w-5 h-5 accent-primary-500 cursor-pointer" />
          </div>
        </div>

        <button type="submit" disabled={save.isPending} className="px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors disabled:opacity-50">
          {save.isPending ? 'Saving…' : 'Save Settings'}
        </button>
      </form>
    </div>
  );
}
```

- [ ] **Step 2: Build check**

```bash
cd frontend && npx tsc --noEmit
```
Expected: only errors for WebsiteConfigPage (not yet created)

- [ ] **Step 3: Commit**

```bash
git add frontend/src/pages/app/website/WeddingSettingsPage.tsx
git commit -m "feat(wedding/settings): implement WeddingSettingsPage"
```

---

### Task 3: Write WebsiteConfigPage

**Files:**
- Create: `frontend/src/pages/app/website/WebsiteConfigPage.tsx`

- [ ] **Step 1: Write the component**

```typescript
import { useEffect, useState } from 'react';
import { Globe, ExternalLink } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { weddingConfigApi } from '../../../api/wedding';
import type { SectionConfig, RSVPFieldConfig, WeddingTheme } from '../../../types/wedding';

const SECTION_LABELS: Record<string, string> = {
  hero: 'Hero Banner', story: 'Our Story', gallery: 'Photo Gallery',
  party: 'Wedding Party', schedule: 'Schedule', registry: 'Registry Links', rsvp: 'RSVP Call-to-Action',
};

const THEMES: { value: WeddingTheme; label: string }[] = [
  { value: 'dark_elegant', label: 'Dark Elegant' },
  { value: 'light_romantic', label: 'Light Romantic' },
  { value: 'minimal', label: 'Minimal' },
];

export default function WebsiteConfigPage() {
  const queryClient = useQueryClient();
  const { data: config, isLoading } = useQuery({ queryKey: ['weddingConfig'], queryFn: weddingConfigApi.get });

  const [sections, setSections] = useState<SectionConfig[]>([]);
  const [rsvpFields, setRsvpFields] = useState<RSVPFieldConfig[]>([]);
  const [theme, setTheme] = useState<WeddingTheme>('dark_elegant');

  useEffect(() => {
    if (!config) return;
    setSections(config.sections || []);
    setRsvpFields(config.rsvpFields || []);
    setTheme(config.theme || 'dark_elegant');
  }, [config]);

  const save = useMutation({
    mutationFn: () => weddingConfigApi.update({ ...config, sections, rsvpFields, theme } as any),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['weddingConfig'] }); toast.success('Website config saved'); },
    onError: () => toast.error('Failed to save config'),
  });

  function toggleSection(index: number) {
    setSections(prev => prev.map((s, i) => i === index ? { ...s, enabled: !s.enabled } : s));
  }

  function toggleRsvpField(index: number) {
    setRsvpFields(prev => prev.map((f, i) => i === index ? { ...f, enabled: !f.enabled } : f));
  }

  function toggleRsvpRequired(index: number) {
    setRsvpFields(prev => prev.map((f, i) => i === index ? { ...f, required: !f.required } : f));
  }

  if (isLoading) return <div className="animate-pulse h-40 bg-dark-900/50 rounded-xl" />;

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Globe className="w-6 h-6" /> Website Config
          </h1>
          <p className="text-dark-400 mt-1">Configure your public wedding site.</p>
        </div>
        <a href="/wedding" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-primary-400 hover:text-primary-300 transition-colors">
          Preview <ExternalLink className="w-4 h-4" />
        </a>
      </div>

      <form onSubmit={e => { e.preventDefault(); save.mutate(); }} className="space-y-6 max-w-2xl">

        {/* Theme */}
        <div className="bg-dark-900/50 border border-dark-800 rounded-xl p-6">
          <h2 className="text-sm font-medium text-dark-300 uppercase tracking-wider mb-4">Theme</h2>
          <div className="flex gap-3">
            {THEMES.map(t => (
              <button
                key={t.value}
                type="button"
                onClick={() => setTheme(t.value)}
                className={`px-4 py-2 rounded-lg border text-sm transition-colors ${theme === t.value ? 'border-primary-500 bg-primary-500/10 text-primary-300' : 'border-dark-700 text-dark-300 hover:border-dark-600'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Sections */}
        <div className="bg-dark-900/50 border border-dark-800 rounded-xl p-6">
          <h2 className="text-sm font-medium text-dark-300 uppercase tracking-wider mb-4">Sections</h2>
          <p className="text-xs text-dark-500 mb-4">Toggle sections to show/hide on your public site. Order is fixed.</p>
          <div className="space-y-3">
            {sections.map((section, i) => (
              <div key={section.type} className="flex items-center justify-between py-2 border-b border-dark-800 last:border-0">
                <span className="text-white text-sm">{SECTION_LABELS[section.type] || section.type}</span>
                <label className="flex items-center gap-2 cursor-pointer">
                  <span className="text-xs text-dark-400">{section.enabled ? 'Visible' : 'Hidden'}</span>
                  <div
                    onClick={() => toggleSection(i)}
                    className={`w-10 h-6 rounded-full transition-colors cursor-pointer ${section.enabled ? 'bg-primary-600' : 'bg-dark-700'}`}
                  >
                    <div className={`w-4 h-4 mt-1 rounded-full bg-white transition-transform ${section.enabled ? 'translate-x-5' : 'translate-x-1'}`} />
                  </div>
                </label>
              </div>
            ))}
          </div>
        </div>

        {/* RSVP Fields */}
        <div className="bg-dark-900/50 border border-dark-800 rounded-xl p-6">
          <h2 className="text-sm font-medium text-dark-300 uppercase tracking-wider mb-4">RSVP Form Fields</h2>
          <div className="space-y-3">
            {rsvpFields.map((field, i) => (
              <div key={field.field} className="flex items-center gap-4 py-2 border-b border-dark-800 last:border-0">
                <div className="flex-1">
                  <p className="text-white text-sm">{field.label || field.field}</p>
                </div>
                <label className="flex items-center gap-1 text-xs text-dark-400 cursor-pointer">
                  <input type="checkbox" checked={field.required} onChange={() => toggleRsvpRequired(i)} disabled={!field.enabled} className="accent-primary-500" />
                  Required
                </label>
                <div
                  onClick={() => toggleRsvpField(i)}
                  className={`w-10 h-6 rounded-full transition-colors cursor-pointer flex-shrink-0 ${field.enabled ? 'bg-primary-600' : 'bg-dark-700'}`}
                >
                  <div className={`w-4 h-4 mt-1 rounded-full bg-white transition-transform ${field.enabled ? 'translate-x-5' : 'translate-x-1'}`} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <button type="submit" disabled={save.isPending} className="px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors disabled:opacity-50">
          {save.isPending ? 'Saving…' : 'Save Config'}
        </button>
      </form>
    </div>
  );
}
```

- [ ] **Step 2: Run all website tests — expect PASS**

```bash
cd frontend && npx vitest run src/pages/app/website/__tests__/
```
Expected: all PASS

- [ ] **Step 3: TypeScript check**

```bash
cd frontend && npx tsc --noEmit
```
Expected: no errors for website page files

- [ ] **Step 4: Commit**

```bash
git add frontend/src/pages/app/website/
git commit -m "feat(wedding/website): implement WebsiteConfigPage and WeddingSettingsPage"
```
