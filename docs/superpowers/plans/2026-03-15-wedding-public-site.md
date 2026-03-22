# Wedding Public Site Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the public-facing wedding site (`/wedding`) and the RSVP form (`/wedding/rsvp`). No auth required. The site renders enabled sections from `GET /api/public/wedding`. The RSVP form reads the token from the query string, fetches group + guests, and submits responses.

**Architecture:** `WeddingPage.tsx` fetches public config and renders only enabled sections in order. Each section type is an independent component. `RSVPPage.tsx` reads `?token=` from the URL, calls `GET /api/public/rsvp/:token`, renders a form per guest, and submits. Both pages are styled as standalone pages (no app Layout).

**Tech Stack:** React 18, TypeScript, TanStack Query, Tailwind CSS, React Router v6, Vitest + Testing Library + MSW

**Dependencies:** `2026-03-15-wedding-frontend-foundation.md` must be complete.

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Create | `frontend/src/pages/wedding/WeddingPage.tsx` | Public wedding site with section rendering |
| Create | `frontend/src/pages/wedding/sections/HeroSection.tsx` | Hero banner section |
| Create | `frontend/src/pages/wedding/sections/StorySection.tsx` | Our Story section |
| Create | `frontend/src/pages/wedding/sections/GallerySection.tsx` | Photo gallery section |
| Create | `frontend/src/pages/wedding/sections/PartySection.tsx` | Wedding party section |
| Create | `frontend/src/pages/wedding/sections/ScheduleSection.tsx` | Schedule/itinerary section |
| Create | `frontend/src/pages/wedding/sections/RegistrySection.tsx` | Registry links section |
| Create | `frontend/src/pages/wedding/sections/RSVPCTASection.tsx` | RSVP call-to-action section |
| Create | `frontend/src/pages/wedding/RSVPPage.tsx` | Public RSVP form |
| Create | `frontend/src/pages/wedding/__tests__/WeddingPage.test.tsx` | Public site tests |
| Create | `frontend/src/pages/wedding/__tests__/RSVPPage.test.tsx` | RSVP form tests |

---

## Chunk 1: Tests First

### Task 1: Write failing tests

**Files:**
- Create: `frontend/src/pages/wedding/__tests__/WeddingPage.test.tsx`
- Create: `frontend/src/pages/wedding/__tests__/RSVPPage.test.tsx`

- [ ] **Step 1: Write WeddingPage test**

```typescript
// frontend/src/pages/wedding/__tests__/WeddingPage.test.tsx
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import WeddingPage from '../WeddingPage';
import type { PublicWeddingConfig } from '../../../types/wedding';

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
  http.get('/api/public/wedding', () => HttpResponse.json(mockConfig)),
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
```

- [ ] **Step 2: Write RSVPPage test**

```typescript
// frontend/src/pages/wedding/__tests__/RSVPPage.test.tsx
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import RSVPPage from '../RSVPPage';
import type { RSVPGetResponse } from '../../../types/wedding';

const mockRSVP: RSVPGetResponse = {
  group: { id: 'g1', tenantId: 't1', name: 'The Smiths', primaryEmail: 'smith@example.com', notes: '', createdAt: '', updatedAt: '' },
  guests: [
    { id: 'guest1', tenantId: 't1', groupId: 'g1', firstName: 'Jane', lastName: 'Smith', email: '', isPrimary: true, isPlusOne: false, attending: 'pending', mealPreference: '', dietaryRestrictions: '', songRequest: '', noteToCouple: '', createdAt: '', updatedAt: '' },
  ],
  rsvpFields: [
    { field: 'attending', enabled: true, required: true, label: 'Will you attend?', key: '' },
  ],
};

const server = setupServer(
  http.get('/api/public/rsvp/:token', () => HttpResponse.json(mockRSVP)),
  http.post('/api/public/rsvp/:token', () => HttpResponse.json({ message: 'RSVP submitted successfully' })),
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderRSVPPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/wedding/rsvp?token=test-token-123']}>
        <Routes>
          <Route path="/wedding/rsvp" element={<RSVPPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('RSVPPage', () => {
  it('shows group name', async () => {
    renderRSVPPage();
    await waitFor(() => expect(screen.getByText('The Smiths')).toBeInTheDocument());
  });

  it('shows guest name', async () => {
    renderRSVPPage();
    await waitFor(() => expect(screen.getByText(/Jane/)).toBeInTheDocument());
  });

  it('shows attending field', async () => {
    renderRSVPPage();
    await waitFor(() => expect(screen.getByText('Will you attend?')).toBeInTheDocument());
  });
});
```

- [ ] **Step 3: Run — expect FAIL**

```bash
cd frontend && npx vitest run src/pages/wedding/__tests__/
```
Expected: FAIL

- [ ] **Step 4: Commit failing tests**

```bash
git add frontend/src/pages/wedding/__tests__/
git commit -m "test(wedding/public): add failing tests for WeddingPage and RSVPPage"
```

---

## Chunk 2: Section Components

### Task 2: Write section components

**Files:**
- Create: `frontend/src/pages/wedding/sections/HeroSection.tsx`
- Create: `frontend/src/pages/wedding/sections/StorySection.tsx`
- Create: `frontend/src/pages/wedding/sections/GallerySection.tsx`
- Create: `frontend/src/pages/wedding/sections/PartySection.tsx`
- Create: `frontend/src/pages/wedding/sections/ScheduleSection.tsx`
- Create: `frontend/src/pages/wedding/sections/RegistrySection.tsx`
- Create: `frontend/src/pages/wedding/sections/RSVPCTASection.tsx`

- [ ] **Step 1: Write HeroSection.tsx**

```typescript
// frontend/src/pages/wedding/sections/HeroSection.tsx
import type { PublicWeddingConfig } from '../../../types/wedding';

interface Props { config: PublicWeddingConfig; }

export default function HeroSection({ config }: Props) {
  const dateStr = config.date ? new Date(config.date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '';
  return (
    <section className="min-h-screen flex flex-col items-center justify-center text-center px-6 py-20 relative">
      {config.heroImageUrl && (
        <div className="absolute inset-0 bg-cover bg-center opacity-20" style={{ backgroundImage: `url(${config.heroImageUrl})` }} />
      )}
      <div className="relative z-10">
        <h1 className="text-5xl md:text-7xl font-serif font-bold mb-4">{config.title}</h1>
        {config.sections.find(s => s.type === 'hero')?.content.subtitle ? (
          <p className="text-xl md:text-2xl mb-6 opacity-80">{config.sections.find(s => s.type === 'hero')?.content.subtitle}</p>
        ) : (
          <>
            {dateStr && <p className="text-xl md:text-2xl mb-2 opacity-80">{dateStr}</p>}
            {config.venueName && <p className="text-lg opacity-60">{config.venueName}</p>}
            {config.venueAddress && <p className="text-base opacity-50">{config.venueAddress}</p>}
          </>
        )}
        {config.dressCode && <p className="mt-4 text-sm opacity-50 uppercase tracking-widest">Dress code: {config.dressCode}</p>}
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Write StorySection.tsx**

```typescript
// frontend/src/pages/wedding/sections/StorySection.tsx
import type { SectionConfig } from '../../../types/wedding';
interface Props { section: SectionConfig; }
export default function StorySection({ section }: Props) {
  return (
    <section className="py-20 px-6 max-w-3xl mx-auto text-center">
      <h2 className="text-3xl font-serif font-bold mb-8">Our Story</h2>
      <div className="flex flex-col md:flex-row items-center gap-8">
        {section.content.photoUrl && <img src={section.content.photoUrl} alt="Our story" className="w-64 h-64 object-cover rounded-full flex-shrink-0" />}
        {section.content.text && <p className="text-lg opacity-80 leading-relaxed text-left">{section.content.text}</p>}
      </div>
    </section>
  );
}
```

- [ ] **Step 3: Write GallerySection.tsx**

```typescript
// frontend/src/pages/wedding/sections/GallerySection.tsx
import type { SectionConfig } from '../../../types/wedding';
interface Props { section: SectionConfig; }
export default function GallerySection({ section }: Props) {
  const photos = section.content.photos || [];
  return (
    <section className="py-20 px-6">
      <h2 className="text-3xl font-serif font-bold text-center mb-10">Gallery</h2>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 max-w-5xl mx-auto">
        {photos.map((photo, i) => (
          <div key={i} className="aspect-square overflow-hidden rounded-lg">
            <img src={photo.url} alt={photo.caption} className="w-full h-full object-cover hover:scale-105 transition-transform" />
          </div>
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 4: Write PartySection.tsx**

```typescript
// frontend/src/pages/wedding/sections/PartySection.tsx
import type { SectionConfig } from '../../../types/wedding';
interface Props { section: SectionConfig; }
export default function PartySection({ section }: Props) {
  const members = section.content.members || [];
  return (
    <section className="py-20 px-6">
      <h2 className="text-3xl font-serif font-bold text-center mb-10">Wedding Party</h2>
      <div className="flex flex-wrap justify-center gap-8 max-w-4xl mx-auto">
        {members.map((m, i) => (
          <div key={i} className="text-center w-32">
            {m.photoUrl ? <img src={m.photoUrl} alt={m.name} className="w-24 h-24 rounded-full object-cover mx-auto mb-3" /> : <div className="w-24 h-24 rounded-full bg-dark-700 mx-auto mb-3 flex items-center justify-center text-2xl">{m.name[0]}</div>}
            <p className="font-semibold text-sm">{m.name}</p>
            <p className="text-xs opacity-60">{m.title}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 5: Write ScheduleSection.tsx**

```typescript
// frontend/src/pages/wedding/sections/ScheduleSection.tsx
import type { SectionConfig } from '../../../types/wedding';
interface Props { section: SectionConfig; }
export default function ScheduleSection({ section }: Props) {
  const events = section.content.events || [];
  return (
    <section className="py-20 px-6 max-w-2xl mx-auto">
      <h2 className="text-3xl font-serif font-bold text-center mb-10">Schedule</h2>
      <div className="space-y-6">
        {events.map((ev, i) => (
          <div key={i} className="flex gap-4">
            <div className="text-right w-20 flex-shrink-0 opacity-60 text-sm pt-0.5">{ev.time}</div>
            <div className="flex-1 border-l-2 border-current opacity-20 pl-4">
              <div className="opacity-100">
                <p className="font-semibold">{ev.title}</p>
                {ev.description && <p className="text-sm opacity-70 mt-1">{ev.description}</p>}
                {ev.location && <p className="text-xs opacity-50 mt-0.5">{ev.location}</p>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 6: Write RegistrySection.tsx**

```typescript
// frontend/src/pages/wedding/sections/RegistrySection.tsx
import type { SectionConfig } from '../../../types/wedding';
interface Props { section: SectionConfig; }
export default function RegistrySection({ section }: Props) {
  const links = section.content.links || [];
  return (
    <section className="py-20 px-6 text-center">
      <h2 className="text-3xl font-serif font-bold mb-8">Registry</h2>
      <div className="flex flex-wrap justify-center gap-4">
        {links.map((link, i) => (
          <a key={i} href={link.url} target="_blank" rel="noopener noreferrer" className="px-6 py-3 border border-current rounded-lg hover:bg-white/10 transition-colors">
            {link.label}
          </a>
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 7: Write RSVPCTASection.tsx**

```typescript
// frontend/src/pages/wedding/sections/RSVPCTASection.tsx
import { Link } from 'react-router-dom';
import type { SectionConfig } from '../../../types/wedding';
interface Props { section: SectionConfig; }
export default function RSVPCTASection({ section }: Props) {
  const ctaText = section.content.ctaText || 'RSVP';
  return (
    <section className="py-20 px-6 text-center">
      <h2 className="text-3xl font-serif font-bold mb-6">You're Invited</h2>
      <p className="opacity-70 mb-8">Please let us know if you can join us.</p>
      <Link to="/wedding/rsvp" className="inline-block px-8 py-4 bg-current text-white rounded-lg text-lg font-semibold hover:opacity-90 transition-opacity">
        {ctaText}
      </Link>
    </section>
  );
}
```

- [ ] **Step 8: Commit section components**

```bash
git add frontend/src/pages/wedding/sections/
git commit -m "feat(wedding/public): add all section components for public wedding site"
```

---

## Chunk 3: Main Public Pages

### Task 3: Write WeddingPage

**Files:**
- Create: `frontend/src/pages/wedding/WeddingPage.tsx`

- [ ] **Step 1: Write WeddingPage**

```typescript
import { useQuery } from '@tanstack/react-query';
import { publicWeddingApi } from '../../api/wedding';
import HeroSection from './sections/HeroSection';
import StorySection from './sections/StorySection';
import GallerySection from './sections/GallerySection';
import PartySection from './sections/PartySection';
import ScheduleSection from './sections/ScheduleSection';
import RegistrySection from './sections/RegistrySection';
import RSVPCTASection from './sections/RSVPCTASection';
import type { SectionConfig } from '../../types/wedding';

export default function WeddingPage() {
  const { data: config, isLoading, isError } = useQuery({
    queryKey: ['publicWedding'],
    queryFn: publicWeddingApi.get,
  });

  if (isLoading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center opacity-50">Loading…</div>
    </div>
  );

  if (isError || !config) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center opacity-50">Wedding site not available.</div>
    </div>
  );

  const themeClass = {
    dark_elegant: 'bg-gray-950 text-white',
    light_romantic: 'bg-rose-50 text-gray-900',
    minimal: 'bg-white text-gray-900',
  }[config.theme] || 'bg-gray-950 text-white';

  const enabledSections = config.sections.filter((s: SectionConfig) => s.enabled);

  return (
    <div className={`min-h-screen font-serif ${themeClass}`}>
      {enabledSections.map((section: SectionConfig) => {
        switch (section.type) {
          case 'hero': return <HeroSection key="hero" config={config} />;
          case 'story': return <StorySection key="story" section={section} />;
          case 'gallery': return <GallerySection key="gallery" section={section} />;
          case 'party': return <PartySection key="party" section={section} />;
          case 'schedule': return <ScheduleSection key="schedule" section={section} />;
          case 'registry': return <RegistrySection key="registry" section={section} />;
          case 'rsvp': return <RSVPCTASection key="rsvp" section={section} />;
          default: return null;
        }
      })}
    </div>
  );
}
```

- [ ] **Step 2: Write RSVPPage**

```typescript
// frontend/src/pages/wedding/RSVPPage.tsx
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { rsvpApi } from '../../api/wedding';
import type { Guest, AttendingStatus, GuestSubmission } from '../../types/wedding';

export default function RSVPPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [submitted, setSubmitted] = useState(false);
  const [responses, setResponses] = useState<Record<string, Partial<GuestSubmission>>>({});

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['rsvp', token],
    queryFn: () => rsvpApi.get(token),
    enabled: !!token,
    retry: false,
  });

  const submit = useMutation({
    mutationFn: () => {
      const guests: GuestSubmission[] = (data?.guests || []).map((g: Guest) => ({
        guestId: g.id,
        attending: (responses[g.id]?.attending as AttendingStatus) || 'pending',
        mealPreference: responses[g.id]?.mealPreference || '',
        dietaryRestrictions: responses[g.id]?.dietaryRestrictions || '',
        songRequest: responses[g.id]?.songRequest || '',
        noteToCouple: responses[g.id]?.noteToCouple || '',
        plusOneName: responses[g.id]?.plusOneName || '',
      }));
      return rsvpApi.submit(token, guests);
    },
    onSuccess: () => setSubmitted(true),
  });

  function setGuestField(guestId: string, field: keyof GuestSubmission, value: string) {
    setResponses(prev => ({ ...prev, [guestId]: { ...(prev[guestId] || {}), [field]: value } }));
  }

  if (!token) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950 text-white">
      <p className="opacity-50">No RSVP token found. Please use the link from your invitation.</p>
    </div>
  );

  if (isLoading) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950 text-white">
      <p className="opacity-50">Loading your invitation…</p>
    </div>
  );

  if (isError) {
    const status = (error as any)?.response?.status;
    const msg = status === 403 ? 'RSVPs are currently closed.' : 'This invitation link is invalid or has expired.';
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-950 text-white">
        <p className="opacity-50">{msg}</p>
      </div>
    );
  }

  if (submitted) return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gray-950 text-white text-center px-6">
      <h1 className="text-3xl font-serif font-bold mb-4">Thank you!</h1>
      <p className="opacity-70">Your RSVP has been received. We can't wait to celebrate with you!</p>
    </div>
  );

  const attendingField = data!.rsvpFields.find(f => f.field === 'attending' && f.enabled);
  const mealField = data!.rsvpFields.find(f => f.field === 'meal' && f.enabled);
  const dietaryField = data!.rsvpFields.find(f => f.field === 'dietary' && f.enabled);
  const songField = data!.rsvpFields.find(f => f.field === 'song_request' && f.enabled);
  const noteField = data!.rsvpFields.find(f => f.field === 'note_to_couple' && f.enabled);
  const plusOneField = data!.rsvpFields.find(f => f.field === 'plus_one' && f.enabled);

  return (
    <div className="min-h-screen bg-gray-950 text-white py-16 px-6">
      <div className="max-w-lg mx-auto">
        <h1 className="text-3xl font-serif font-bold text-center mb-2">RSVP</h1>
        <p className="text-center opacity-60 mb-10">{data!.group.name}</p>

        <form onSubmit={e => { e.preventDefault(); submit.mutate(); }} className="space-y-8">
          {data!.guests.map((guest: Guest) => (
            <div key={guest.id} className="bg-white/5 border border-white/10 rounded-2xl p-6">
              <h2 className="font-semibold text-lg mb-4">
                {guest.firstName} {guest.lastName}
                {guest.isPrimary && <span className="ml-2 text-xs opacity-50">(Primary)</span>}
              </h2>

              {attendingField && (
                <div className="mb-4">
                  <label className="block text-sm opacity-70 mb-2">{attendingField.label}</label>
                  <div className="flex gap-3">
                    {(['yes', 'no', 'pending'] as AttendingStatus[]).map(val => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setGuestField(guest.id, 'attending', val)}
                        className={`flex-1 py-2 rounded-lg border capitalize text-sm transition-colors ${
                          (responses[guest.id]?.attending || guest.attending) === val
                            ? 'border-white bg-white/10'
                            : 'border-white/20 hover:border-white/40'
                        }`}
                      >
                        {val === 'yes' ? 'Attending' : val === 'no' ? 'Not Attending' : 'Undecided'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {mealField && (
                <div className="mb-4">
                  <label className="block text-sm opacity-70 mb-1">{mealField.label}</label>
                  <input value={responses[guest.id]?.mealPreference || ''} onChange={e => setGuestField(guest.id, 'mealPreference', e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none" />
                </div>
              )}

              {dietaryField && (
                <div className="mb-4">
                  <label className="block text-sm opacity-70 mb-1">{dietaryField.label}</label>
                  <input value={responses[guest.id]?.dietaryRestrictions || ''} onChange={e => setGuestField(guest.id, 'dietaryRestrictions', e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none" />
                </div>
              )}

              {songField && (
                <div className="mb-4">
                  <label className="block text-sm opacity-70 mb-1">{songField.label}</label>
                  <input value={responses[guest.id]?.songRequest || ''} onChange={e => setGuestField(guest.id, 'songRequest', e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none" />
                </div>
              )}

              {noteField && (
                <div className="mb-4">
                  <label className="block text-sm opacity-70 mb-1">{noteField.label}</label>
                  <textarea value={responses[guest.id]?.noteToCouple || ''} onChange={e => setGuestField(guest.id, 'noteToCouple', e.target.value)} rows={2} className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none" />
                </div>
              )}

              {plusOneField && (responses[guest.id]?.attending || guest.attending) === 'yes' && (
                <div>
                  <label className="block text-sm opacity-70 mb-1">{plusOneField.label} — Guest name</label>
                  <input value={responses[guest.id]?.plusOneName || ''} onChange={e => setGuestField(guest.id, 'plusOneName', e.target.value)} placeholder="Plus one's name" className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none" />
                </div>
              )}
            </div>
          ))}

          <button
            type="submit"
            disabled={submit.isPending}
            className="w-full py-4 bg-white text-gray-900 font-semibold rounded-xl hover:bg-gray-100 transition-colors disabled:opacity-50"
          >
            {submit.isPending ? 'Submitting…' : 'Submit RSVP'}
          </button>
        </form>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Run all public site tests — expect PASS**

```bash
cd frontend && npx vitest run src/pages/wedding/__tests__/
```
Expected: all PASS

- [ ] **Step 4: TypeScript check**

```bash
cd frontend && npx tsc --noEmit
```
Expected: no errors for wedding public page files

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/wedding/
git commit -m "feat(wedding/public): implement public wedding site and RSVP form"
```

---

## Final Verification

- [ ] **All frontend tests**

```bash
cd frontend && npx vitest run
```
Expected: all PASS

- [ ] **TypeScript check**

```bash
cd frontend && npx tsc --noEmit
```
Expected: no errors

- [ ] **Backend build**

```bash
cd backend && go build ./...
```
Expected: no output
