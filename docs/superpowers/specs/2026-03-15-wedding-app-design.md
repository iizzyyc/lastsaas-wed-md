# Wedding App Design

**Date:** 2026-03-15
**Status:** Approved

---

## Overview

A wedding management application built as a flat integration on top of the LastSaaS boilerplate (Go backend, React/TypeScript frontend, MongoDB). One wedding per tenant. The app serves three personas: Bride/Groom (owner role), Wedding Planner (admin role), and Wedding Guests (no account — magic link only).

---

## Architecture

### Approach
Flat integration into the existing LastSaaS codebase. New models, handlers, and frontend pages are added alongside the boilerplate's existing auth/billing/admin infrastructure. This is intentional — the project is a fork, not a shared library, so clean module separation is achieved through file/directory organization rather than package boundaries.

### Backend Modularity
Each domain gets its own handler file and service layer:
- `internal/api/guests.go` — guest group and guest management
- `internal/api/budget.go` — categories, items, quotes
- `internal/api/vendors.go` — vendor CRUD and status transitions
- `internal/api/wedding_config.go` — wedding settings and public site config
- `internal/api/rsvp.go` — public RSVP endpoints (no auth, token-based)
- `internal/api/tables.go` — table management and seating assignments

Handlers deal only with HTTP request/response. Business logic (token generation, budget rollup, status transition validation) lives in service functions, making individual flows replaceable without touching unrelated code.

### Frontend Modularity
Feature directories under `src/pages/app/`:
- `guests/` — guest list, group management, invite sending, RSVP status
- `seating/` — tables, group assignments, capacity tracking
- `budget/` — overview, categories, line items, quotes
- `vendors/` — vendor list, lifecycle tracking
- `website/` — website config editor, section toggles, preview

The public wedding site and RSVP form live under a completely separate route tree (`/wedding/*`) with no auth required. Public site sections are independent components that can be toggled, reordered, or replaced individually.

---

## Data Models

All collections are tenant-scoped (`tenant_id` on every document). All documents include standard `created_at` and `updated_at` timestamps.

### WeddingConfig
Singleton per tenant. Stores wedding details, public site configuration, and RSVP form configuration.

| Field | Type | Notes |
|-------|------|-------|
| tenant_id | ObjectID | |
| title | string | e.g. "Sarah & John" |
| date | time.Time | Wedding date |
| venue_name | string | |
| venue_address | string | |
| hero_image_url | string | |
| dress_code | string | |
| custom_domain | string | Optional; custom domain routing is out of scope for v1 — field is stored but not acted upon |
| total_budget | int64 | Couple's overall spending envelope (cents); 0 = not set |
| sections | []SectionConfig | Ordered list of public site sections with content |
| rsvp_fields | []RSVPFieldConfig | Configurable RSVP form fields |
| rsvp_locked | bool | Default false; when true, the public RSVP token endpoint rejects new submissions |
| theme | enum | Visual theme for the public site: dark_elegant (default), light_romantic, minimal |
| created_at | time.Time | |
| updated_at | time.Time | |

**SectionConfig** (one entry per section type, ordered):
```
{
  type:    enum(hero, story, gallery, party, schedule, registry, rsvp)
  enabled: bool
  content: SectionContent  // typed per section — see Section Content Schemas below
}
```

**RSVPFieldConfig:**
```
{
  field:    enum(attending, meal, dietary, plus_one, song_request, note_to_couple, custom)
  enabled:  bool
  required: bool
  label:    string  // display label override
  key:      string  // required only when field = "custom"; key used in Guest.rsvp_responses
                    // ignored (and may be empty) for all standard field types
}
```

#### Section Content Schemas

Each section type has a defined content shape. Stored as a typed struct in Go; serialized to BSON/JSON.

| Section | Content fields |
|---------|---------------|
| `hero` | `subtitle: string` (overrides default date/venue display) |
| `story` | `text: string`, `photo_url: string` |
| `gallery` | `photos: []{ url: string, caption: string }` |
| `party` | `members: []{ name: string, title: string, photo_url: string, role: enum(bride_side, groom_side, both) }` |
| `schedule` | `events: []{ time: string, title: string, description: string, location: string }` |
| `registry` | `links: []{ label: string, url: string }` |
| `rsvp` | `cta_text: string` (button label, default "RSVP") |

### BudgetCategory
Optional budget allocations per category. Categories can exist without an allocation cap.

| Field | Type | Notes |
|-------|------|-------|
| tenant_id | ObjectID | |
| name | string | e.g. "Catering", "Flowers" |
| allocated_amount | int64 | Optional cap (cents); 0 = no cap set |
| sort_order | int | Display ordering |
| notes | string | |
| created_at | time.Time | |
| updated_at | time.Time | |

Computed at query time:
- `estimated` — sum of all BudgetItems' `estimated_amount` in this category
- `actual` — sum of all BudgetItems' `actual_amount` in this category
- `remaining` — `allocated_amount − actual` when `allocated_amount > 0`; `null` when uncapped (displayed as "—" in UI)

**`GET /api/wedding/budget` response shape:**
```json
{
  "total_budget": 50000000,
  "total_estimated": 42000000,
  "total_actual": 18000000,
  "total_remaining": 32000000,
  "categories": [
    {
      "id": "...",
      "name": "Catering",
      "allocated_amount": 15000000,
      "estimated": 14000000,
      "actual": 6000000,
      "remaining": 9000000,
      "items": [
        {
          "id": "...",
          "name": "Main reception catering",
          "estimated_amount": 14000000,
          "actual_amount": 6000000,
          "paid": false,
          "due_date": "2026-06-01T00:00:00Z",
          "quotes": [
            { "id": "...", "vendor_id": "...", "amount": 14000000, "selected": true }
          ]
        }
      ]
    }
  ]
}
```
`total_remaining` is `null` when `total_budget = 0`. Category `remaining` is `null` when `allocated_amount = 0`.

### BudgetItem
A single line item within a category.

| Field | Type | Notes |
|-------|------|-------|
| tenant_id | ObjectID | |
| category_id | ObjectID | → BudgetCategory |
| name | string | e.g. "Catering — main reception" |
| estimated_amount | int64 | Set by service when a Quote is selected; editable directly if no quotes exist |
| actual_amount | int64 | Set when payment is made |
| paid | bool | |
| due_date | time.Time | Optional |
| notes | string | |
| created_at | time.Time | |
| updated_at | time.Time | |

### Quote
Multiple competing quotes per budget item. Selecting one drives the item's estimated amount.

| Field | Type | Notes |
|-------|------|-------|
| tenant_id | ObjectID | |
| budget_item_id | ObjectID | → BudgetItem |
| vendor_id | ObjectID | → Vendor (optional) |
| amount | int64 | Quoted price (cents) |
| selected | bool | At most one quote per BudgetItem may have `selected: true` |
| received_at | time.Time | |
| notes | string | |
| created_at | time.Time | |
| updated_at | time.Time | |

**Quote selection behavior:** `POST /api/wedding/budget/quotes/:id/select` atomically sets the target quote's `selected = true`, clears `selected` on all other quotes for the same `budget_item_id`, and updates `BudgetItem.estimated_amount` to the selected quote's `amount`. There is no separate deselect endpoint — selecting a new quote implicitly deselects the prior one.

### Vendor
Tracks vendor relationships independently from budget. The status lifecycle is enforced in the service layer; steps are skippable.

| Field | Type | Notes |
|-------|------|-------|
| tenant_id | ObjectID | |
| name | string | |
| category | string | e.g. "Photography", "Catering" |
| contact_name | string | |
| contact_email | string | |
| contact_phone | string | |
| website_url | string | |
| status | enum | See lifecycle below |
| deposit_paid_at | time.Time | Optional |
| contract_signed_at | time.Time | Optional |
| final_payment_due | time.Time | Optional |
| final_paid_at | time.Time | Optional |
| notes | string | |
| created_at | time.Time | |
| updated_at | time.Time | |

**Vendor status lifecycle** (all intermediate steps skippable):
`Researching → Contacted → Quoted → Booked → Deposit Paid → Contract Signed → Final Payment Due → Paid in Full`

Status transitions are validated in the service layer but any status can be set directly — the lifecycle is informational, not a strict state machine.

### Table
Seating tables. Groups (not individual guests) are assigned to tables.

| Field | Type | Notes |
|-------|------|-------|
| tenant_id | ObjectID | |
| name | string | e.g. "Table 1" or "Sweetheart Table" |
| capacity | int | |
| notes | string | |
| created_at | time.Time | |
| updated_at | time.Time | |

**Capacity enforcement:** The service layer warns (returns a non-fatal advisory in the API response) when assigning a group would exceed `capacity`, but does not hard-reject the assignment. This allows intentional overrides.

### GuestGroup
The unit of invitation. One email, one magic link token, covers all guests in the group (family, couple, etc.).

| Field | Type | Notes |
|-------|------|-------|
| tenant_id | ObjectID | |
| name | string | e.g. "The Smith Family" |
| primary_email | string | Who receives the invitation email |
| rsvp_token_hash | string | SHA-256 hash of the raw RSVP token; indexed for equality lookup |
| token_expires_at | time.Time | |
| invite_sent_at | time.Time | |
| table_id | ObjectID | → Table (optional) |
| rsvp_submitted_at | time.Time | Null = not yet submitted; set on first submit, updated on re-submit |
| notes | string | |
| created_at | time.Time | |
| updated_at | time.Time | |

**Token generation:** RSVP tokens are HMAC-SHA256 signed using the same signing key infrastructure as the boilerplate magic link system. Token payload: `{ group_id, tenant_id, expires_at }`. The raw token is sent only in the invitation email URL and never stored. The SHA-256 hash of the raw token is stored in `rsvp_token_hash` and indexed for equality lookup on incoming requests. Token expiry defaults to 90 days after send; a new token is generated and stored on each invite send.

### Guest
Individual guests within a group. Each has their own RSVP response.

| Field | Type | Notes |
|-------|------|-------|
| tenant_id | ObjectID | |
| group_id | ObjectID | → GuestGroup |
| first_name | string | |
| last_name | string | |
| email | string | Optional |
| is_primary | bool | Designates the group contact |
| is_plus_one | bool | True for auto-created plus-one guests; default false |
| attending | enum | yes / no / pending (default: pending) |
| meal_preference | string | |
| dietary_restrictions | string | |
| song_request | string | |
| note_to_couple | string | |
| rsvp_responses | map[string]any | Custom field responses keyed by RSVPFieldConfig.key |
| created_at | time.Time | |
| updated_at | time.Time | |

**Plus-one handling:** When the `plus_one` RSVP field is enabled, a guest confirming a plus-one creates a new `Guest` record in the same group (`first_name: "Plus One"`, `is_primary: false`, `is_plus_one: true`) during RSVP submission. On re-submission, the handler checks for an existing `Guest` record in the group with `is_plus_one: true` linked to the same parent guest and updates it rather than creating a duplicate. At most one plus-one record is created per guest. Plus-one guests count toward headcount and seating totals.

**Partial submissions:** `rsvp_submitted_at` is set when the group submits the form, regardless of whether all guests have a non-pending `attending` value. Partial responses are valid — the planner can see which guests in a group are still pending and follow up manually.

---

## Budget Rollup

```
WeddingConfig.total_budget              ← overall envelope (0 = not set)
  └── BudgetCategory.allocated_amount  ← optional per-category cap (0 = uncapped, remaining = null)
        └── BudgetItem.estimated_amount ← set when a Quote is selected; or entered directly
              └── Quote.amount          ← from Vendor (optional link)
        └── BudgetItem.actual_amount    ← set when paid
```

Dashboard shows at both wedding level and per category:
- **Budget** (`total_budget` / `allocated_amount`) vs **Estimated** (sum of items' estimated) vs **Actual** (sum of items' actual)
- **Remaining** = budget − actual; displayed as "—" when no budget/allocation is set

---

## Page Structure & Access Control

### Authenticated App (`/app/*`)

| Page | Owner | Planner | Description |
|------|-------|---------|-------------|
| Dashboard | ✓ | ✓ | Countdown, RSVP summary, budget snapshot, vendor alerts |
| Guests | ✓ | ✓ | Manage groups and guests, send invites, RSVP status per group |
| Seating | ✓ | ✓ | Tables list, assign groups, capacity tracking |
| Budget | ✓ | ✓ | Categories, line items, quotes, mark paid |
| Vendors | ✓ | ✓ | Lifecycle tracking, contact info, status transitions |
| Website Config | ✓ | ✗ | Toggle/edit sections, configure RSVP fields, preview |
| Settings | ✓ | ✗ | Wedding details, total budget, team members, lock RSVPs |

### Public Wedding Site (`/wedding/*`, no auth)

Configurable sections — each is an independent component toggled via WeddingConfig:

1. **Hero** — names, date, venue
2. **Our Story** — freeform text and optional photo
3. **Photo Gallery** — image grid
4. **Wedding Party** — members with photos and titles
5. **Schedule / Itinerary** — timeline of events
6. **Registry Links** — external links (Zola, Amazon, etc.)
7. **RSVP CTA** — button linking to the RSVP form

Sections are ordered and can be individually enabled/disabled. Each section's content is editable via the Website Config page in the authenticated app.

**Style templates:** The public site ships with a small set of selectable visual themes (e.g. dark/elegant, light/romantic, minimal). The selected theme is stored as `theme: enum` on `WeddingConfig`. All themes render the same section components — only typography, color palette, and spacing change. Custom per-element styling is out of scope for v1.

---

## Guest RSVP Flow

1. **Planner sends invite** — triggers email via the boilerplate's existing email service (`internal/email`) to `GuestGroup.primary_email`, containing a magic link: `/wedding/rsvp?token=<raw_token>`
2. **Guest clicks link** — raw token is HMAC-verified; `token_expires_at` checked; `WeddingConfig.rsvp_locked` checked (returns 403 if locked); group members loaded
3. **RSVP form** — shows only the fields enabled in `WeddingConfig.rsvp_fields`; primary guest fills out responses for each member in the group; plus-one field (if enabled) allows adding a new guest inline
4. **Submit** — all guest records updated atomically; new plus-one Guest records created if applicable; `rsvp_submitted_at` set on the group; partial responses are accepted
5. **Confirmation** — shown inline; link remains valid for re-editing until `WeddingConfig.rsvp_locked = true`

The landing page (`/wedding`), token validation, and RSVP form are three independent handlers/components — each can be replaced without affecting the others.

---

## API Routes

All authenticated routes require a valid session. Routes marked **owner only** reject admin (planner) role with 403. Budget and vendor write routes are accessible to both owner and planner unless noted.

### Wedding Config
- `GET /api/wedding/config` — owner + planner
- `PUT /api/wedding/config` — owner only; accepts the full config including the `sections` array in desired display order; section reordering is done by submitting the array in the new order (no separate sort endpoint)

**Public site data:** The frontend public site (`/wedding/*`) reads exclusively from `GET /api/public/wedding` and `GET /api/public/rsvp/:token`. No other API endpoints are called from unauthenticated routes.

### Guests
- `GET /api/wedding/guests` — list all guests (supports `?group_id=` filter); owner + planner
- `GET /api/wedding/groups` — list guest groups; owner + planner
- `POST /api/wedding/groups` — create group; owner + planner
- `PUT /api/wedding/groups/:id` — update group; owner + planner
- `DELETE /api/wedding/groups/:id` — delete group and all its guests; Table documents are unaffected (the group→table reference is on the group, not the table); owner + planner
- `GET /api/wedding/groups/:id/guests` — list guests in a specific group; owner + planner
- `POST /api/wedding/groups/:id/guests` — add guest to group (`group_id` from path); owner + planner
- `POST /api/wedding/groups/:id/invite` — send invitation email; owner + planner
- `PUT /api/wedding/guests/:id` — update guest; owner + planner
- `DELETE /api/wedding/guests/:id` — delete guest; owner + planner

### Seating
- `GET /api/wedding/tables` — list tables; owner + planner
- `POST /api/wedding/tables` — create table; owner + planner
- `PUT /api/wedding/tables/:id` — update table; owner + planner
- `DELETE /api/wedding/tables/:id` — delete table; owner + planner
- `PUT /api/wedding/groups/:id/table` — assign or unassign group from table (body: `{ table_id: "<id>" }` to assign, `{ table_id: null }` to unassign); returns advisory warning if capacity exceeded; owner + planner

### Budget
- `GET /api/wedding/budget` — overview with rollup totals; owner + planner
- `GET /api/wedding/budget/categories` — list categories; owner + planner
- `POST /api/wedding/budget/categories` — create category; owner + planner
- `PUT /api/wedding/budget/categories/:id` — update category; owner + planner
- `DELETE /api/wedding/budget/categories/:id` — delete category (rejects if items exist); owner + planner
- `GET /api/wedding/budget/items` — list items (supports `?category_id=` filter); owner + planner
- `POST /api/wedding/budget/items` — create item; owner + planner
- `PUT /api/wedding/budget/items/:id` — update item; owner + planner
- `DELETE /api/wedding/budget/items/:id` — delete item and its quotes; owner + planner
- `GET /api/wedding/budget/items/:id/quotes` — list quotes for item; owner + planner
- `POST /api/wedding/budget/items/:id/quotes` — add quote; owner + planner
- `PUT /api/wedding/budget/quotes/:id` — update quote; owner + planner
- `DELETE /api/wedding/budget/quotes/:id` — delete quote (if selected, clears item's estimated_amount); owner + planner
- `POST /api/wedding/budget/quotes/:id/select` — select quote; atomically deselects prior selection, updates item estimated_amount; owner + planner

### Vendors
- `GET /api/wedding/vendors` — list vendors; owner + planner
- `POST /api/wedding/vendors` — create vendor; owner + planner
- `PUT /api/wedding/vendors/:id` — update vendor; owner + planner
- `DELETE /api/wedding/vendors/:id` — delete vendor; `vendor_id` on any linked Quote records is set to null (quotes are preserved, vendor reference cleared); owner + planner
- `PUT /api/wedding/vendors/:id/status` — set vendor status (any valid enum value, no ordering enforced); owner + planner

### Public (no auth)
- `GET /api/public/wedding` — get public wedding config (sections + content) for rendering the site
- `GET /api/public/rsvp/:token` — validate token; return group + guests (with current RSVP responses pre-populated for re-edit) + enabled RSVP fields; 403 if locked or expired
- `POST /api/public/rsvp/:token` — submit RSVP for all guests in group; creates plus-one Guest records if applicable; 403 if locked or expired

---

## Validation

Follows the project's hybrid validation pattern:
- Go `validate` struct tags on all new models
- MongoDB JSON Schema entries in `internal/db/schema.go` for all new collections
- Tests in `internal/validation/validate_test.go`

---

## Email

Invitation emails are sent via the boilerplate's existing email service (`internal/email`). The invite handler calls the email service with a template that includes the guest's name, wedding title/date, and the magic link URL. Email template customization is out of scope for v1.

---

## Build Verification

After implementation, verify:
```bash
cd backend && go build ./...
cd frontend && npx tsc --noEmit
cd backend && go test ./internal/validation/...
```

---

## Out of Scope (v1)

- Multi-tenant wedding planner view (one planner managing multiple weddings)
- Visual drag-and-drop seating chart (list-based now; schema supports extension)
- Custom domain routing (field stored, not acted upon)
- Vendor portal / guest accounts
- Payment processing for vendors (tracking only)
- Email template customization
