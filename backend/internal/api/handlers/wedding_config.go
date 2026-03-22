package handlers

import (
	"encoding/json"
	"net/http"
	"time"

	"lastsaas/internal/db"
	"lastsaas/internal/middleware"
	"lastsaas/internal/models"
	"lastsaas/internal/syslog"
	"lastsaas/internal/validation"

	"github.com/gorilla/mux"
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
		Slug         string                  `json:"slug"`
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
	if req.Slug != "" && !models.ValidSlug(req.Slug) {
		respondWithError(w, http.StatusBadRequest, "invalid slug: use lowercase letters, digits, and hyphens only")
		return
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

	if req.Slug != "" {
		update["$set"].(bson.M)["slug"] = req.Slug
	} else {
		update["$unset"] = bson.M{"slug": ""}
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

// GetPublicConfigBySlug returns the public wedding config for the given slug.
// No auth required. Used by the public wedding site frontend.
// Slug is extracted from the URL path: GET /api/public/wedding/{slug}
func (h *WeddingConfigHandler) GetPublicConfigBySlug(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	slug := mux.Vars(r)["slug"]
	if slug == "" || len(slug) > 50 || !models.ValidSlug(slug) {
		respondWithError(w, http.StatusNotFound, "Wedding not found")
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
