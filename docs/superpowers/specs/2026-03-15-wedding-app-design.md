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

All collections are tenant-scoped (`tenant_id` on every document).

### WeddingConfig
Singleton per tenant. Stores both wedding details and configuration for the public site and RSVP form.

| Field | Type | Notes |
|-------|------|-------|
| tenant_id | ObjectID | |
| title | string | e.g. "Sarah & John" |
| date | time.Time | Wedding date |
| venue_name | string | |
| venue_address | string | |
| hero_image_url | string | |
| dress_code | string | |
| custom_domain | string | Optional custom domain for public site |
| total_budget | int64 | Couple's overall spending envelope (cents) |
| sections | []SectionConfig | Ordered list of enabled public site sections |
| rsvp_fields | []RSVPFieldConfig | Configurable RSVP form fields |

**SectionConfig:** `{ type: enum(hero, story, gallery, party, schedule, registry, rsvp), enabled: bool, content: map[string]any }`

**RSVPFieldConfig:** `{ field: enum(attending, meal, dietary, plus_one, song_request, note_to_couple, custom), enabled: bool, required: bool, label: string }`

### BudgetCategory
Optional budget allocations per category. Categories can exist without an allocation cap.

| Field | Type | Notes |
|-------|------|-------|
| tenant_id | ObjectID | |
| name | string | e.g. "Catering", "Flowers" |
| allocated_amount | int64 | Optional cap (cents); 0 = uncapped |
| sort_order | int | Display ordering |
| notes | string | |

Computed at query time: `estimated` (sum of items' estimated), `actual` (sum of items' actual), `remaining` (allocated − actual).

### BudgetItem
A single line item within a category.

| Field | Type | Notes |
|-------|------|-------|
| tenant_id | ObjectID | |
| category_id | ObjectID | → BudgetCategory |
| name | string | e.g. "Catering — main reception" |
| estimated_amount | int64 | Derived from selected Quote if one exists |
| actual_amount | int64 | Set when payment is made |
| paid | bool | |
| due_date | time.Time | Optional |
| notes | string | |

### Quote
Multiple competing quotes per budget item. Selecting one drives the item's estimated amount.

| Field | Type | Notes |
|-------|------|-------|
| tenant_id | ObjectID | |
| budget_item_id | ObjectID | → BudgetItem |
| vendor_id | ObjectID | → Vendor (optional) |
| amount | int64 | Quoted price (cents) |
| selected | bool | Only one quote per item can be selected |
| received_at | time.Time | |
| notes | string | |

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

**Vendor status lifecycle** (all intermediate steps skippable):
`Researching → Contacted → Quoted → Booked → Deposit Paid → Contract Signed → Final Payment Due → Paid in Full`

### Table
Seating tables. Guests are assigned at the GuestGroup level.

| Field | Type | Notes |
|-------|------|-------|
| tenant_id | ObjectID | |
| name | string | e.g. "Table 1" or "Sweetheart Table" |
| capacity | int | |
| notes | string | |

### GuestGroup
The unit of invitation. One email, one magic link token, covers all guests in the group (family, couple, etc.).

| Field | Type | Notes |
|-------|------|-------|
| tenant_id | ObjectID | |
| name | string | e.g. "The Smith Family" |
| primary_email | string | Who receives the invitation |
| rsvp_token | string | Signed token for magic link |
| token_expires_at | time.Time | |
| invite_sent_at | time.Time | |
| table_id | ObjectID | → Table (optional) |
| rsvp_submitted_at | time.Time | Null = not yet submitted |
| notes | string | |

### Guest
Individual guests within a group. Each has their own RSVP response.

| Field | Type | Notes |
|-------|------|-------|
| tenant_id | ObjectID | |
| group_id | ObjectID | → GuestGroup |
| first_name | string | |
| last_name | string | |
| email | string | Optional (primary contact is on the group) |
| is_primary | bool | Designates the group contact |
| attending | enum | yes / no / pending |
| meal_preference | string | |
| dietary_restrictions | string | |
| song_request | string | |
| note_to_couple | string | |
| rsvp_responses | map[string]any | Catch-all for custom RSVP fields |

---

## Budget Rollup

```
WeddingConfig.total_budget          ← overall envelope
  └── BudgetCategory.allocated_amount   ← optional per-category cap
        └── BudgetItem.estimated_amount ← from selected Quote
              └── Quote.amount          ← from Vendor (optional)
                    BudgetItem.actual_amount ← set when paid
```

Dashboard shows: Total Budget vs Total Estimated vs Total Actual Spent, both at the wedding level and per category.

---

## Page Structure & Access Control

### Authenticated App (`/app/*`)

| Page | Owner | Planner | Description |
|------|-------|---------|-------------|
| Dashboard | ✓ | ✓ | Countdown, RSVP summary, budget snapshot, vendor alerts |
| Guests | ✓ | ✓ | Manage groups, send invites, RSVP status per group |
| Seating | ✓ | ✓ | Tables list, assign groups, capacity tracking |
| Budget | ✓ | ✓ | Categories, line items, quotes, mark paid |
| Vendors | ✓ | ✓ | Lifecycle tracking, contact info, status transitions |
| Website Config | ✓ | ✗ | Toggle/edit sections, configure RSVP fields, preview |
| Settings | ✓ | ✗ | Wedding details, total budget, team members |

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

---

## Guest RSVP Flow

1. **Planner sends invite** — triggers email to `GuestGroup.primary_email` containing a magic link with the RSVP token
2. **Guest clicks link** — token validated against `GuestGroup.rsvp_token` and `token_expires_at`; group members loaded
3. **RSVP form** — shows only the fields enabled in `WeddingConfig.rsvp_fields`; primary guest fills out responses for each member in the group
4. **Submit** — all guest records updated; `rsvp_submitted_at` set on the group
5. **Confirmation** — shown inline; link remains valid so guest can return and edit until the planner locks RSVPs (a flag on WeddingConfig)

Token validation and RSVP form rendering are separate modules from the public landing page — the landing page, token validation, and form are three independent components/handlers that can be changed independently.

---

## API Routes

### Wedding Config
- `GET /api/wedding/config` — get wedding config (owner + planner)
- `PUT /api/wedding/config` — update wedding config (owner only)

### Guests
- `GET /api/wedding/guests` — list all guests with group info
- `GET /api/wedding/groups` — list guest groups
- `POST /api/wedding/groups` — create group
- `PUT /api/wedding/groups/:id` — update group
- `DELETE /api/wedding/groups/:id` — delete group
- `POST /api/wedding/groups/:id/invite` — send invitation email
- `POST /api/wedding/guests` — add guest to group
- `PUT /api/wedding/guests/:id` — update guest
- `DELETE /api/wedding/guests/:id` — delete guest

### Seating
- `GET /api/wedding/tables` — list tables
- `POST /api/wedding/tables` — create table
- `PUT /api/wedding/tables/:id` — update table
- `DELETE /api/wedding/tables/:id` — delete table
- `PUT /api/wedding/groups/:id/table` — assign group to table

### Budget
- `GET /api/wedding/budget` — overview with rollup totals
- `GET /api/wedding/budget/categories` — list categories
- `POST /api/wedding/budget/categories` — create category
- `PUT /api/wedding/budget/categories/:id` — update category
- `DELETE /api/wedding/budget/categories/:id` — delete category
- `GET /api/wedding/budget/items` — list items (filterable by category)
- `POST /api/wedding/budget/items` — create item
- `PUT /api/wedding/budget/items/:id` — update item
- `DELETE /api/wedding/budget/items/:id` — delete item
- `GET /api/wedding/budget/items/:id/quotes` — list quotes for item
- `POST /api/wedding/budget/items/:id/quotes` — add quote
- `PUT /api/wedding/budget/quotes/:id` — update quote
- `DELETE /api/wedding/budget/quotes/:id` — delete quote
- `POST /api/wedding/budget/quotes/:id/select` — select quote (sets estimated_amount on item)

### Vendors
- `GET /api/wedding/vendors` — list vendors
- `POST /api/wedding/vendors` — create vendor
- `PUT /api/wedding/vendors/:id` — update vendor
- `DELETE /api/wedding/vendors/:id` — delete vendor
- `PUT /api/wedding/vendors/:id/status` — advance/set vendor status

### Public (no auth)
- `GET /api/public/wedding` — get public wedding config for rendering the site
- `GET /api/public/rsvp/:token` — validate token, return group + guests + RSVP field config
- `POST /api/public/rsvp/:token` — submit RSVP for all guests in group

---

## Validation

Follows the project's hybrid validation pattern:
- Go `validate` struct tags on all new models
- MongoDB JSON Schema entries in `internal/db/schema.go` for all new collections
- Tests in `internal/validation/validate_test.go`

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
- Vendor portal / guest accounts
- Payment processing for vendors (tracking only)
- Email template customization
