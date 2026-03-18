# Wedding Subdomain Routing Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each wedding tenant gets their own subdomain (`slug.wed-md.com`) for the public site, with local dev working via `slug.wed-md.localtest.me:4280`.

**Architecture:** Add a `slug` field to `WeddingConfig` (unique, URL-safe). The public API route becomes `GET /api/public/wedding/:slug`. The frontend `WeddingPage` extracts the slug from `window.location.hostname` (the part before `.wed-md.`) and uses it to fetch the correct config. Vite is configured to accept connections on any hostname so subdomains work locally.

**Tech Stack:** Go (gorilla/mux), MongoDB (sparse unique index), React/TypeScript, Vite

---

## File Structure

| Action | Path | Change |
|--------|------|--------|
| Modify | `backend/internal/models/wedding.go` | Add `Slug` field to `WeddingConfig` |
| Create | `backend/internal/models/validators.go` | `ValidSlug` helper function |
| Modify | `backend/internal/validation/validate.go` | Register `slug` custom validator tag |
| Modify | `backend/internal/db/schema.go` | Add `slug` to `weddingConfigsSchema()` |
| Modify | `backend/internal/db/mongodb.go` | Add sparse unique index on `slug` |
| Modify | `backend/internal/api/handlers/wedding_config.go` | Accept `slug` in `UpdateConfig`; replace `GetPublicConfig` with `GetPublicConfigBySlug` |
| Modify | `backend/cmd/server/main.go` | Replace old public route with `GET /api/public/wedding/{slug}` |
| Modify | `backend/internal/validation/validate_test.go` | Add wedding config slug validation tests |
| Modify | `frontend/src/types/wedding.ts` | Add `slug: string` to `WeddingConfig` |
| Modify | `frontend/src/api/wedding.ts` | Update `publicWeddingApi.get(slug)` to accept slug param |
| Modify | `frontend/src/pages/wedding/__tests__/WeddingPage.test.tsx` | Update MSW handler path + mock hostname |
| Modify | `frontend/src/pages/wedding/WeddingPage.tsx` | Extract slug from hostname, pass to API |
| Modify | `frontend/src/pages/app/website/WeddingSettingsPage.tsx` | Add slug field + URL display |
| Modify | `frontend/vite.config.ts` | Add `server.host: '0.0.0.0'` |

---

## Chunk 1: Backend — Model, Schema, Index, Validation

### Task 1: Add slug field, validator, schema, and index

**Files:**
- Modify: `backend/internal/models/wedding.go`
- Create: `backend/internal/models/validators.go`
- Modify: `backend/internal/validation/validate.go`
- Modify: `backend/internal/db/schema.go`
- Modify: `backend/internal/db/mongodb.go`
- Modify: `backend/internal/validation/validate_test.go`

**Context:**
- `WeddingConfig` struct is in `backend/internal/models/wedding.go` around line 89. The `CustomDomain` field is around line 98. Add `Slug` after it.
- Custom validators in `backend/internal/validation/validate.go` are registered with bare `v.RegisterValidation(...)` (no `_ =` discard) — follow this exact style.
- `validate.go` imports `lastsaas/internal/models` already (check — if not, add it).
- MongoDB JSON schema for `wedding_configs` is in `backend/internal/db/schema.go` in `weddingConfigsSchema()` around line 640.
- Index block for `wedding_configs` in `backend/internal/db/mongodb.go` around line 306.
- `validate_test.go` already has a `TestValidate_ValidWeddingConfig` function — name new tests differently.

**Slug rules:**
- Lowercase letters `a-z`, digits `0-9`, hyphens `-`
- Must start and end with a letter or digit (not a hyphen)
- Max 50 characters
- Optional — if empty, the public site is not accessible by subdomain

- [ ] **Step 1: Write failing validation tests**

Add to `backend/internal/validation/validate_test.go` (these names don't conflict with existing tests):

```go
func validWeddingSlugConfig() models.WeddingConfig {
	return models.WeddingConfig{
		TenantID:  primitive.NewObjectID(),
		Title:     "Z & S",
		Slug:      "z-and-s",
		Theme:     models.ThemeDarkElegant,
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
}

func TestValidate_WeddingConfig_ValidSlug(t *testing.T) {
	cfg := validWeddingSlugConfig()
	if err := Validate(&cfg); err != nil {
		t.Errorf("expected valid wedding config to pass: %v", err)
	}
}

func TestValidate_WeddingConfig_SlugInvalidChars(t *testing.T) {
	cfg := validWeddingSlugConfig()
	cfg.Slug = "My Wedding!"
	err := Validate(&cfg)
	if err == nil {
		t.Fatal("expected validation error for invalid slug chars")
	}
}

func TestValidate_WeddingConfig_SlugTooLong(t *testing.T) {
	cfg := validWeddingSlugConfig()
	cfg.Slug = strings.Repeat("a", 51)
	err := Validate(&cfg)
	if err == nil {
		t.Fatal("expected validation error for slug too long")
	}
}

func TestValidate_WeddingConfig_EmptySlugAllowed(t *testing.T) {
	cfg := validWeddingSlugConfig()
	cfg.Slug = ""
	if err := Validate(&cfg); err != nil {
		t.Errorf("expected empty slug to be allowed (optional): %v", err)
	}
}
```

- [ ] **Step 2: Run — expect FAIL**

```bash
cd backend && go test ./internal/validation/... -run TestValidate_WeddingConfig -v 2>&1
```

Expected: FAIL (Slug field doesn't exist yet on the model)

- [ ] **Step 3: Create `backend/internal/models/validators.go`**

```go
package models

import "regexp"

var slugRe = regexp.MustCompile(`^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$`)

// ValidSlug returns true if s is a valid URL slug: lowercase letters, digits,
// hyphens; must start and end with a letter or digit.
func ValidSlug(s string) bool {
	return slugRe.MatchString(s)
}
```

- [ ] **Step 4: Add Slug field to WeddingConfig**

In `backend/internal/models/wedding.go`, add `Slug` after `CustomDomain` (around line 98):

```go
Slug         string             `json:"slug" bson:"slug,omitempty" validate:"omitempty,max=50,slug"`
```

The `omitempty` means the `slug` validator is only called for non-empty values — so no empty-string guard is needed in the validator body.

- [ ] **Step 5: Register `slug` validator in `backend/internal/validation/validate.go`**

Find where other validators are registered (e.g., `valid_vendor_status`). Add immediately after, following the same bare style (no `_ =`):

```go
v.RegisterValidation("slug", func(fl validator.FieldLevel) bool {
    return models.ValidSlug(fl.Field().String())
})
```

Ensure `lastsaas/internal/models` is imported in `validate.go`. Check the existing imports — if it's already there, no change needed.

- [ ] **Step 6: Add `slug` to MongoDB JSON schema**

In `backend/internal/db/schema.go`, inside `weddingConfigsSchema()`, add to the `properties` map:

```go
"slug": bson.M{
    "bsonType":  "string",
    "maxLength": 50,
},
```

- [ ] **Step 7: Add sparse unique index**

In `backend/internal/db/mongodb.go`, in the `wedding_configs` index block (around line 307), add a second index entry:

```go
{Keys: bson.D{{Key: "slug", Value: 1}}, Options: options.Index().SetUnique(true).SetSparse(true)},
```

So the full block becomes:
```go
{
    "wedding_configs",
    []mongo.IndexModel{
        {Keys: bson.D{{Key: "tenantId", Value: 1}}, Options: options.Index().SetUnique(true)},
        {Keys: bson.D{{Key: "slug", Value: 1}}, Options: options.Index().SetUnique(true).SetSparse(true)},
    },
},
```

- [ ] **Step 8: Run tests — expect PASS**

```bash
cd backend && go test ./internal/validation/... -run TestValidate_WeddingConfig -v 2>&1
```

Expected: all 4 TestValidate_WeddingConfig_* tests PASS

- [ ] **Step 9: Full build check**

```bash
cd backend && go build ./... 2>&1
```

Expected: no output

- [ ] **Step 10: Commit**

```bash
git add backend/internal/models/wedding.go backend/internal/models/validators.go \
    backend/internal/validation/validate.go \
    backend/internal/db/schema.go backend/internal/db/mongodb.go \
    backend/internal/validation/validate_test.go
git commit -m "feat(wedding/slug): add slug field to WeddingConfig with validator, schema, and unique index"
```

---

## Chunk 2: Backend — Handler + Route

### Task 2: Add slug to UpdateConfig, add GetPublicConfigBySlug, update route

**Files:**
- Modify: `backend/internal/api/handlers/wedding_config.go`
- Modify: `backend/cmd/server/main.go`

**Context:**
- `UpdateConfig` is in `wedding_config.go` around line 82. The request struct is around line 92. The `$set` map is around line 131. The handler already calls `validation.Validate(&updated)` after the upsert (around line 171) — this will catch slug format errors via the model tag, so no additional inline `models.ValidSlug` call is needed.
- `GetPublicConfig` is around line 182 — **delete this entire method**.
- Route in `main.go` around line 425: `api.HandleFunc("/public/wedding", weddingConfigHandler.GetPublicConfig).Methods("GET")` — **replace this line**.
- gorilla/mux is already imported in the handlers package — `mux.Vars(r)` works.
- The `options` package is already imported in `wedding_config.go`.

- [ ] **Step 1: Add slug to UpdateConfig**

In `wedding_config.go`, add `Slug` to the request struct (around line 92):

```go
Slug         string                  `json:"slug"`
```

**Do not** add slug directly to `$set`. The sparse unique index skips absent/null fields but **not empty strings** — so storing `slug: ""` would cause a duplicate key error on the second tenant who saves with no slug.

Instead, after building the `update` map, conditionally set or unset:

```go
if req.Slug != "" {
    update["$set"].(bson.M)["slug"] = req.Slug
} else {
    update["$unset"] = bson.M{"slug": ""}
}
```

`$unset` removes the field entirely so the sparse index ignores the document. No other changes needed — `validation.Validate(&updated)` already validates the slug tag.

- [ ] **Step 2: Delete `GetPublicConfig`, add `GetPublicConfigBySlug`**

**Delete** the entire existing `GetPublicConfig` method (around line 180–220).

**Add** in its place:

```go
// GetPublicConfigBySlug returns the public wedding config for the given slug.
// No auth required. Used by the public wedding site frontend.
// Slug is extracted from the URL path: GET /api/public/wedding/{slug}
func (h *WeddingConfigHandler) GetPublicConfigBySlug(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	slug := mux.Vars(r)["slug"]
	if slug == "" {
		respondWithError(w, http.StatusBadRequest, "slug is required")
		return
	}

	var cfg models.WeddingConfig
	if err := h.db.WeddingConfigs().FindOne(ctx, bson.M{"slug": slug}).Decode(&cfg); err != nil {
		respondWithError(w, http.StatusNotFound, "Wedding not found")
		return
	}

	type publicConfig struct {
		Title        string                 `json:"title"`
		Date         time.Time              `json:"date"`
		VenueName    string                 `json:"venueName"`
		VenueAddress string                 `json:"venueAddress"`
		HeroImageURL string                 `json:"heroImageUrl"`
		DressCode    string                 `json:"dressCode"`
		Theme        models.WeddingTheme    `json:"theme"`
		Sections     []models.SectionConfig `json:"sections"`
	}
	respondWithJSON(w, http.StatusOK, publicConfig{
		Title:        cfg.Title,
		Date:         cfg.Date,
		VenueName:    cfg.VenueName,
		VenueAddress: cfg.VenueAddress,
		HeroImageURL: cfg.HeroImageURL,
		DressCode:    cfg.DressCode,
		Theme:        cfg.Theme,
		Sections:     cfg.Sections,
	})
}
```

Add the gorilla/mux import to `wedding_config.go` if not already present:
```go
"github.com/gorilla/mux"
```

- [ ] **Step 3: Update route in main.go**

Find and **replace** this line (around line 425):
```go
api.HandleFunc("/public/wedding", weddingConfigHandler.GetPublicConfig).Methods("GET")
```

With:
```go
api.HandleFunc("/public/wedding/{slug}", weddingConfigHandler.GetPublicConfigBySlug).Methods("GET")
```

- [ ] **Step 4: Build check**

```bash
cd backend && go build ./... 2>&1
```

Expected: no output (if `GetPublicConfig` is still referenced somewhere, it will error — fix by ensuring all references are removed)

- [ ] **Step 5: Manual smoke test**

Seed a slug on the existing config (first time only):

```bash
mongosh lastsaas-wed --eval "db.wedding_configs.updateOne({}, {\$set: {slug: 'zach-and-sarah'}})"
```

Restart the backend (kill the running process and re-run), then:

```bash
curl -s http://localhost:4290/api/public/wedding/zach-and-sarah
```

Expected: JSON with title, date, sections, etc.

```bash
curl -s http://localhost:4290/api/public/wedding/does-not-exist
```

Expected: `{"error":"Wedding not found"}`

- [ ] **Step 6: Commit**

```bash
git add backend/internal/api/handlers/wedding_config.go backend/cmd/server/main.go
git commit -m "feat(wedding/slug): route public wedding API by slug"
```

---

## Chunk 3: Frontend — Types, API, Tests, WeddingPage, Settings, Vite

### Task 3: Wire slug through frontend

**Files:**
- Modify: `frontend/src/types/wedding.ts`
- Modify: `frontend/src/api/wedding.ts`
- Modify: `frontend/src/pages/wedding/__tests__/WeddingPage.test.tsx` ← update tests FIRST
- Modify: `frontend/src/pages/wedding/WeddingPage.tsx`
- Modify: `frontend/src/pages/app/website/WeddingSettingsPage.tsx`
- Modify: `frontend/vite.config.ts`

**Context:**
- `WeddingConfig` interface is in `types/wedding.ts` around line 17 — `customDomain` is around line 28.
- `publicWeddingApi` is in `api/wedding.ts` around line 100. The `publicAxios` instance (plain axios, no auth) is right above it.
- Test file is at `frontend/src/pages/wedding/__tests__/WeddingPage.test.tsx` — MSW handler on line 23 currently matches `/api/public/wedding`. **Update tests before changing the component.**
- `WeddingPage.tsx` currently calls `publicWeddingApi.get` with no args and has `queryKey: ['publicWedding']`.
- `WeddingSettingsPage.tsx` has state fields and a form.

**Slug extraction logic:**

```typescript
function extractWeddingSlug(): string {
  // "zach.wed-md.localtest.me" → "zach"
  // "zach.wed-md.com" → "zach"
  // "localhost" → ""
  const match = window.location.hostname.match(/^([a-z0-9-]+)\.wed-md\./);
  return match ? match[1] : '';
}
```

- [ ] **Step 1: Update types**

In `frontend/src/types/wedding.ts`, add `slug: string` to the `WeddingConfig` interface, after `customDomain`:

```typescript
slug: string;
```

Do **not** add it to `PublicWeddingConfig` — the slug is not needed in the public response.

- [ ] **Step 2: Update publicWeddingApi to accept slug**

In `frontend/src/api/wedding.ts`, update `publicWeddingApi`:

```typescript
export const publicWeddingApi = {
  get: (slug: string): Promise<PublicWeddingConfig> =>
    publicAxios.get<PublicWeddingConfig>(`/api/public/wedding/${slug}`).then(r => r.data),
};
```

- [ ] **Step 3: Update WeddingPage tests BEFORE changing the component**

In `frontend/src/pages/wedding/__tests__/WeddingPage.test.tsx`:

1. Update the MSW handler from `/api/public/wedding` to `/api/public/wedding/:slug`:

```typescript
http.get('/api/public/wedding/:slug', () => HttpResponse.json(mockConfig)),
```

2. Add a `beforeEach` inside `describe('WeddingPage', ...)` to mock `window.location.hostname` so `extractWeddingSlug()` returns `'testcouple'`:

```typescript
beforeEach(() => {
  Object.defineProperty(window, 'location', {
    value: { hostname: 'testcouple.wed-md.localtest.me' },
    writable: true,
    configurable: true,
  });
});
```

3. Run tests — they should still fail (component hasn't changed yet, but MSW handler now matches the right path):

```bash
cd frontend && npx vitest run src/pages/wedding/__tests__/WeddingPage.test.tsx 2>&1 | tail -10
```

Expected: FAIL (because `publicWeddingApi.get` still takes no args — type error or wrong call)

- [ ] **Step 4: Update WeddingPage.tsx**

Replace the entire `WeddingPage.tsx` content with the updated version. Key changes: add `extractWeddingSlug`, pass slug to query, include slug in `queryKey`, handle empty slug:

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

function extractWeddingSlug(): string {
  const match = window.location.hostname.match(/^([a-z0-9-]+)\.wed-md\./);
  return match ? match[1] : '';
}

const THEME_CLASS: Record<string, string> = {
  dark_elegant: 'bg-gray-950 text-white',
  light_romantic: 'bg-rose-50 text-gray-900',
  minimal: 'bg-white text-gray-900',
};

export default function WeddingPage() {
  const slug = extractWeddingSlug();

  const { data: config, isLoading, isError } = useQuery({
    queryKey: ['publicWedding', slug],
    queryFn: () => publicWeddingApi.get(slug),
    enabled: !!slug,
  });

  if (!slug) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950 text-white">
      <div className="text-center opacity-50">
        <p>No wedding found at this address.</p>
        <p className="text-sm mt-2">Access your wedding at <code>your-slug.wed-md.com/wedding</code></p>
      </div>
    </div>
  );

  if (isLoading) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950 text-white">
      <div className="text-center opacity-50">Loading…</div>
    </div>
  );

  if (isError || !config) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950 text-white">
      <div className="text-center opacity-50">Wedding site not available.</div>
    </div>
  );

  const themeClass = THEME_CLASS[config.theme] || 'bg-gray-950 text-white';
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

- [ ] **Step 5: Run WeddingPage tests — expect PASS**

```bash
cd frontend && npx vitest run src/pages/wedding/__tests__/WeddingPage.test.tsx 2>&1 | tail -10
```

Expected: all 4 WeddingPage tests PASS

- [ ] **Step 6: Add slug field to WeddingSettingsPage**

In `frontend/src/pages/app/website/WeddingSettingsPage.tsx`:

Add state after `rsvpLocked`:
```typescript
const [slug, setSlug] = useState('');
```

Add to `useEffect` (after `setRsvpLocked`):
```typescript
setSlug(config.slug || '');
```

Add to `save.mutate({...config, ...})` payload:
```typescript
slug,
```

Add helper function before the component (or inside, before return):
```typescript
function titleToSlug(t: string): string {
  return t
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 50);
}
```

Add the slug UI section inside the Details card, after the dress code field (before the closing `</div>` of that section):

```tsx
<div>
  <label className="block text-sm text-dark-300 mb-1">Public URL slug</label>
  <div className="flex gap-2">
    <input
      value={slug}
      onChange={e => setSlug(
        e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').substring(0, 50)
      )}
      placeholder="zach-and-sarah"
      className="flex-1 bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500 font-mono text-sm"
    />
    <button
      type="button"
      onClick={() => setSlug(titleToSlug(title))}
      className="px-3 py-2 bg-dark-700 hover:bg-dark-600 text-dark-300 rounded-lg text-sm transition-colors"
    >
      Auto
    </button>
  </div>
  <p className="text-xs text-dark-500 mt-1">Lowercase letters, digits, and hyphens only.</p>
  {slug && (
    <div className="mt-2 p-3 bg-dark-800/50 rounded-lg text-xs text-dark-400 space-y-1">
      <p className="font-medium text-dark-300">Your public wedding URLs:</p>
      <p>Local dev: <code className="text-primary-400">{slug}.wed-md.localtest.me:4280/wedding</code></p>
      <p>Production: <code className="text-primary-400">{slug}.wed-md.com/wedding</code></p>
    </div>
  )}
</div>
```

- [ ] **Step 7: Update Vite config**

In `frontend/vite.config.ts`, add `host: '0.0.0.0'`:

```typescript
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: parseInt(process.env.VITE_PORT || '4280'),
    proxy: {
      '/api': {
        target: process.env.VITE_API_URL || 'http://localhost:4290',
        changeOrigin: true,
      },
    },
  },
})
```

- [ ] **Step 8: TypeScript check**

```bash
cd frontend && npx tsc --noEmit 2>&1 | head -20
```

Expected: no errors

- [ ] **Step 9: Run all frontend tests**

```bash
cd frontend && npx vitest run 2>&1 | tail -10
```

Expected: 32 tests pass (same as before; 2 pre-existing failures in `errors.test.ts` are unrelated)

- [ ] **Step 10: Commit**

```bash
git add frontend/src/types/wedding.ts frontend/src/api/wedding.ts \
    frontend/src/pages/wedding/WeddingPage.tsx \
    frontend/src/pages/wedding/__tests__/WeddingPage.test.tsx \
    frontend/src/pages/app/website/WeddingSettingsPage.tsx \
    frontend/vite.config.ts
git commit -m "feat(wedding/slug): frontend subdomain routing - extract slug from hostname, show URLs in settings"
```

---

## Final Verification

- [ ] **Backend**

```bash
cd backend && go build ./... && go test ./internal/validation/... -v 2>&1 | tail -15
```

Expected: clean build, all validation tests pass

- [ ] **Frontend**

```bash
cd frontend && npx tsc --noEmit && npx vitest run 2>&1 | tail -5
```

Expected: 0 TS errors, 32 tests pass

- [ ] **End-to-end smoke test (local)**

1. Restart the Vite dev server (to pick up `host: '0.0.0.0'`).
2. In the dashboard at `/wedding/settings`, set slug to `zach-and-sarah` and click Save.
3. Visit `http://zach-and-sarah.wed-md.localtest.me:4280/wedding` in browser.
4. Expected: public wedding site renders with correct title/theme.
5. Visit `http://doesnotexist.wed-md.localtest.me:4280/wedding`.
6. Expected: "Wedding site not available."
7. Visit `http://localhost:4280/wedding`.
8. Expected: "No wedding found at this address."
