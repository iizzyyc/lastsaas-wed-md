# Wedding Config Service Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the WeddingConfigHandler with GET and PUT endpoints, and register the `/api/wedding/config` routes in `main.go`.

**Architecture:** Single handler struct (`WeddingConfigHandler`) in `backend/internal/api/handlers/wedding_config.go`. GET is accessible to owner + planner (RoleAdmin+). PUT is owner-only (RoleOwner). Config is a singleton per tenant — GET upserts on first read if no config exists yet.

**Tech Stack:** Go 1.25, gorilla/mux, MongoDB driver, go-playground/validator

**Dependencies:** `2026-03-15-wedding-data-layer.md` must be complete first.

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Create | `backend/internal/api/handlers/wedding_config.go` | GET and PUT config endpoints |
| Modify | `backend/cmd/server/main.go` | Register handler + `/api/wedding/config` routes |

---

## Chunk 1: Handler

### Task 1: Write the WeddingConfigHandler

**Files:**
- Create: `backend/internal/api/handlers/wedding_config.go`

- [ ] **Step 1: Write the handler file**

```go
package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"time"

	"lastsaas/internal/db"
	"lastsaas/internal/middleware"
	"lastsaas/internal/models"
	"lastsaas/internal/syslog"
	"lastsaas/internal/validation"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

type WeddingConfigHandler struct {
	db     *db.MongoDB
	syslog *syslog.Logger
}

func NewWeddingConfigHandler(database *db.MongoDB, sysLogger *syslog.Logger) *WeddingConfigHandler {
	return &WeddingConfigHandler{db: database, syslog: sysLogger}
}

// GetConfig returns the wedding config for the current tenant.
// If none exists yet, it creates a default one and returns it.
func (h *WeddingConfigHandler) GetConfig(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}

	var cfg models.WeddingConfig
	err := h.db.WeddingConfigs().FindOne(ctx, bson.M{"tenantId": tenant.ID}).Decode(&cfg)
	if err == mongo.ErrNoDocuments {
		// Create default config
		now := time.Now()
		cfg = models.WeddingConfig{
			ID:         primitive.NewObjectID(),
			TenantID:   tenant.ID,
			Title:      tenant.Name,
			Theme:      models.ThemeDarkElegant,
			RSVPLocked: false,
			Sections: []models.SectionConfig{
				{Type: models.SectionHero, Enabled: true},
				{Type: models.SectionStory, Enabled: false},
				{Type: models.SectionGallery, Enabled: false},
				{Type: models.SectionParty, Enabled: false},
				{Type: models.SectionSchedule, Enabled: false},
				{Type: models.SectionRegistry, Enabled: false},
				{Type: models.SectionRSVP, Enabled: true},
			},
			RSVPFields: []models.RSVPFieldConfig{
				{Field: "attending", Enabled: true, Required: true, Label: "Will you attend?"},
				{Field: "meal", Enabled: false, Required: false, Label: "Meal preference"},
				{Field: "dietary", Enabled: false, Required: false, Label: "Dietary restrictions"},
				{Field: "plus_one", Enabled: false, Required: false, Label: "Bringing a plus one?"},
				{Field: "song_request", Enabled: false, Required: false, Label: "Song request"},
				{Field: "note_to_couple", Enabled: false, Required: false, Label: "Note to the couple"},
			},
			CreatedAt: now,
			UpdatedAt: now,
		}
		if _, err := h.db.WeddingConfigs().InsertOne(ctx, cfg); err != nil {
			respondWithError(w, http.StatusInternalServerError, "Failed to initialize wedding config")
			return
		}
	} else if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to fetch wedding config")
		return
	}

	respondWithJSON(w, http.StatusOK, cfg)
}

// UpdateConfig replaces the wedding config for the current tenant.
// Owner-only — enforced at the route level via RequireRole(RoleOwner).
func (h *WeddingConfigHandler) UpdateConfig(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}

	var req struct {
		Title        string                  `json:"title"`
		Date         *time.Time              `json:"date"`
		VenueName    string                  `json:"venueName"`
		VenueAddress string                  `json:"venueAddress"`
		HeroImageURL string                  `json:"heroImageUrl"`
		DressCode    string                  `json:"dressCode"`
		CustomDomain string                  `json:"customDomain"`
		TotalBudget  int64                   `json:"totalBudget"`
		Sections     []models.SectionConfig  `json:"sections"`
		RSVPFields   []models.RSVPFieldConfig `json:"rsvpFields"`
		RSVPLocked   bool                    `json:"rsvpLocked"`
		Theme        models.WeddingTheme     `json:"theme"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	if req.Title == "" {
		respondWithError(w, http.StatusBadRequest, "title is required")
		return
	}
	if req.TotalBudget < 0 {
		respondWithError(w, http.StatusBadRequest, "totalBudget must be >= 0")
		return
	}
	if req.Theme != "" {
		switch req.Theme {
		case models.ThemeDarkElegant, models.ThemeLightRomantic, models.ThemeMinimal:
		default:
			respondWithError(w, http.StatusBadRequest, "invalid theme")
			return
		}
	}

	now := time.Now()
	update := bson.M{
		"$set": bson.M{
			"title":        req.Title,
			"venueName":    req.VenueName,
			"venueAddress": req.VenueAddress,
			"heroImageUrl": req.HeroImageURL,
			"dressCode":    req.DressCode,
			"customDomain": req.CustomDomain,
			"totalBudget":  req.TotalBudget,
			"sections":     req.Sections,
			"rsvpFields":   req.RSVPFields,
			"rsvpLocked":   req.RSVPLocked,
			"theme":        req.Theme,
			"updatedAt":    now,
		},
		"$setOnInsert": bson.M{
			"tenantId":  tenant.ID,
			"createdAt": now,
		},
	}
	if req.Date != nil {
		update["$set"].(bson.M)["date"] = req.Date
	}

	opts := options.FindOneAndUpdate().
		SetUpsert(true).
		SetReturnDocument(options.After)

	var updated models.WeddingConfig
	err := h.db.WeddingConfigs().FindOneAndUpdate(
		ctx,
		bson.M{"tenantId": tenant.ID},
		update,
		opts,
	).Decode(&updated)
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to update wedding config")
		return
	}

	// Validate the saved document
	if err := validation.Validate(&updated); err != nil {
		respondWithError(w, http.StatusBadRequest, err.Error())
		return
	}

	h.syslog.Low(ctx, "Wedding config updated for tenant "+tenant.ID.Hex())
	respondWithJSON(w, http.StatusOK, updated)
}

// GetPublicConfig returns the public wedding config — sections + content only.
// No auth required. Used by the public wedding site frontend.
func (h *WeddingConfigHandler) GetPublicConfig(w http.ResponseWriter, r *http.Request) {
	// Look up tenant by slug from query param or use a fixed lookup
	// The frontend must pass ?tenant=<tenantId> or we use a fixed public tenant ID.
	// For v1, we use a single-tenant model: find the non-root tenant.
	ctx := r.Context()

	var cfg models.WeddingConfig
	// Find the first non-root tenant's wedding config
	// (single-tenant wedding deployment — one wedding per system)
	tenantColl := h.db.Tenants()
	var tenant struct {
		ID primitive.ObjectID `bson:"_id"`
	}
	if err := tenantColl.FindOne(ctx, bson.M{"isRoot": false}, options.FindOne().SetSort(bson.D{{Key: "createdAt", Value: 1}})).Decode(&tenant); err != nil {
		respondWithError(w, http.StatusNotFound, "Wedding not found")
		return
	}

	if err := h.db.WeddingConfigs().FindOne(ctx, bson.M{"tenantId": tenant.ID}).Decode(&cfg); err != nil {
		respondWithError(w, http.StatusNotFound, "Wedding config not found")
		return
	}

	// Return only public fields (title, date, venue, sections, theme)
	type publicConfig struct {
		Title        string                `json:"title"`
		Date         time.Time             `json:"date"`
		VenueName    string                `json:"venueName"`
		VenueAddress string                `json:"venueAddress"`
		HeroImageURL string                `json:"heroImageUrl"`
		DressCode    string                `json:"dressCode"`
		Theme        models.WeddingTheme   `json:"theme"`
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

// ensure context is used
var _ context.Context
```

- [ ] **Step 2: Build**

```bash
cd backend && go build ./internal/api/handlers/...
```
Expected: no output

- [ ] **Step 3: Commit**

```bash
git add backend/internal/api/handlers/wedding_config.go
git commit -m "feat(wedding): add WeddingConfigHandler with GET and PUT endpoints"
```

---

## Chunk 2: Route Registration

### Task 2: Register routes in main.go

**Files:**
- Modify: `backend/cmd/server/main.go`

- [ ] **Step 1: Instantiate the handler**

In `main.go`, after the existing handler instantiation block (near the `// Initialize handlers` comment), add:

```go
	weddingConfigHandler := handlers.NewWeddingConfigHandler(database, sysLogger)
```

- [ ] **Step 2: Register the public route**

After the guarded public branding routes block (near `api.HandleFunc("/branding"...)`), add:

```go
	// Public wedding site data (no auth)
	api.HandleFunc("/public/wedding", weddingConfigHandler.GetPublicConfig).Methods("GET")
```

- [ ] **Step 3: Register authenticated wedding routes**

After the billing routes block, add:

```go
	// Wedding config routes (require JWT + tenant)
	weddingAPI := guarded.PathPrefix("/wedding").Subrouter()
	weddingAPI.Use(authMiddleware.RequireAuth)
	weddingAPI.Use(tenantMiddleware.RequireTenant)
	weddingAPI.Use(middleware.RequireRole(models.RoleAdmin))

	// Config — GET: admin+, PUT: owner only
	weddingAPI.HandleFunc("/config", weddingConfigHandler.GetConfig).Methods("GET")

	weddingOwnerAPI := weddingAPI.PathPrefix("").Subrouter()
	weddingOwnerAPI.Use(middleware.RequireRole(models.RoleOwner))
	weddingOwnerAPI.HandleFunc("/config", weddingConfigHandler.UpdateConfig).Methods("PUT")
```

- [ ] **Step 4: Build**

```bash
cd backend && go build ./...
```
Expected: no output

- [ ] **Step 5: Commit**

```bash
git add backend/cmd/server/main.go
git commit -m "feat(wedding): register wedding config routes in main.go"
```

---

## Final Verification

- [ ] **Full build**

```bash
cd backend && go build ./...
```
Expected: no output

- [ ] **Frontend TypeScript check (no-op at this stage)**

```bash
cd frontend && npx tsc --noEmit
```
Expected: no errors related to this plan
