package handlers

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"lastsaas/internal/db"
	"lastsaas/internal/email"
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

type GuestsHandler struct {
	db           *db.MongoDB
	emailService *email.ResendService
	syslog       *syslog.Logger
	signingKey   []byte
	frontendURL  string
}

func NewGuestsHandler(database *db.MongoDB, emailSvc *email.ResendService, sysLogger *syslog.Logger, signingKey string, frontendURL string) *GuestsHandler {
	return &GuestsHandler{
		db:           database,
		emailService: emailSvc,
		syslog:       sysLogger,
		signingKey:   []byte(signingKey),
		frontendURL:  frontendURL,
	}
}

// ── Group helpers ─────────────────────────────────────────────────────────────

func (h *GuestsHandler) generateRSVPToken(groupID, tenantID primitive.ObjectID) (raw string, hash string, expiresAt time.Time) {
	expiresAt = time.Now().Add(90 * 24 * time.Hour)
	payload := fmt.Sprintf("%s:%s:%d", groupID.Hex(), tenantID.Hex(), expiresAt.Unix())
	nonce := make([]byte, 16)
	rand.Read(nonce) //nolint:errcheck
	payloadWithNonce := payload + ":" + base64.URLEncoding.EncodeToString(nonce)

	mac := hmac.New(sha256.New, h.signingKey)
	mac.Write([]byte(payloadWithNonce))
	sig := base64.URLEncoding.EncodeToString(mac.Sum(nil))
	raw = base64.URLEncoding.EncodeToString([]byte(payloadWithNonce)) + "." + sig

	sum := sha256.Sum256([]byte(raw))
	hash = fmt.Sprintf("%x", sum)
	return
}

func (h *GuestsHandler) verifyRSVPToken(raw string) (groupID primitive.ObjectID, tenantID primitive.ObjectID, err error) {
	var payloadB64, sig string
	for i := len(raw) - 1; i >= 0; i-- {
		if raw[i] == '.' {
			payloadB64 = raw[:i]
			sig = raw[i+1:]
			break
		}
	}
	if payloadB64 == "" {
		return primitive.NilObjectID, primitive.NilObjectID, fmt.Errorf("malformed token")
	}
	payloadBytes, err := base64.URLEncoding.DecodeString(payloadB64)
	if err != nil {
		return primitive.NilObjectID, primitive.NilObjectID, fmt.Errorf("malformed token payload")
	}
	mac := hmac.New(sha256.New, h.signingKey)
	mac.Write(payloadBytes)
	expectedSig := base64.URLEncoding.EncodeToString(mac.Sum(nil))
	if !hmac.Equal([]byte(sig), []byte(expectedSig)) {
		return primitive.NilObjectID, primitive.NilObjectID, fmt.Errorf("invalid token signature")
	}
	payload := string(payloadBytes)
	parts := splitN(payload, ":", 4)
	if len(parts) < 3 {
		return primitive.NilObjectID, primitive.NilObjectID, fmt.Errorf("malformed token fields")
	}
	groupID, err = primitive.ObjectIDFromHex(parts[0])
	if err != nil {
		return primitive.NilObjectID, primitive.NilObjectID, fmt.Errorf("invalid group id in token")
	}
	tenantID, err = primitive.ObjectIDFromHex(parts[1])
	if err != nil {
		return primitive.NilObjectID, primitive.NilObjectID, fmt.Errorf("invalid tenant id in token")
	}
	var expiresUnix int64
	fmt.Sscanf(parts[2], "%d", &expiresUnix)
	if time.Unix(expiresUnix, 0).Before(time.Now()) {
		return primitive.NilObjectID, primitive.NilObjectID, fmt.Errorf("token expired")
	}
	return groupID, tenantID, nil
}

func splitN(s, sep string, n int) []string {
	var result []string
	for i := 0; i < n-1; i++ {
		idx := -1
		for j := 0; j < len(s); j++ {
			if s[j:j+len(sep)] == sep {
				idx = j
				break
			}
		}
		if idx < 0 {
			break
		}
		result = append(result, s[:idx])
		s = s[idx+len(sep):]
	}
	result = append(result, s)
	return result
}

// ── Group endpoints ───────────────────────────────────────────────────────────

// ListGroups GET /api/wedding/groups
func (h *GuestsHandler) ListGroups(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}

	cursor, err := h.db.GuestGroups().Find(ctx, bson.M{"tenantId": tenant.ID}, options.Find().SetSort(bson.D{{Key: "name", Value: 1}}))
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to list groups")
		return
	}
	defer cursor.Close(ctx)

	var groups []models.GuestGroup
	if err := cursor.All(ctx, &groups); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to decode groups")
		return
	}
	respondWithJSON(w, http.StatusOK, groups)
}

// CreateGroup POST /api/wedding/groups
func (h *GuestsHandler) CreateGroup(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}

	var req struct {
		Name         string `json:"name"`
		PrimaryEmail string `json:"primaryEmail"`
		Notes        string `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	now := time.Now()
	group := models.GuestGroup{
		ID:           primitive.NewObjectID(),
		TenantID:     tenant.ID,
		Name:         req.Name,
		PrimaryEmail: req.PrimaryEmail,
		Notes:        req.Notes,
		CreatedAt:    now,
		UpdatedAt:    now,
	}
	if err := validation.Validate(&group); err != nil {
		respondWithError(w, http.StatusBadRequest, err.Error())
		return
	}

	if _, err := h.db.GuestGroups().InsertOne(ctx, group); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to create group")
		return
	}
	respondWithJSON(w, http.StatusCreated, group)
}

// UpdateGroup PUT /api/wedding/groups/:id
func (h *GuestsHandler) UpdateGroup(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	groupID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid group ID")
		return
	}

	var req struct {
		Name         string `json:"name"`
		PrimaryEmail string `json:"primaryEmail"`
		Notes        string `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	if req.Name == "" {
		respondWithError(w, http.StatusBadRequest, "name is required")
		return
	}
	if !isValidEmail(req.PrimaryEmail) {
		respondWithError(w, http.StatusBadRequest, "primaryEmail must be a valid email")
		return
	}

	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	var updated models.GuestGroup
	err = h.db.GuestGroups().FindOneAndUpdate(
		ctx,
		bson.M{"_id": groupID, "tenantId": tenant.ID},
		bson.M{"$set": bson.M{
			"name":         req.Name,
			"primaryEmail": req.PrimaryEmail,
			"notes":        req.Notes,
			"updatedAt":    time.Now(),
		}},
		opts,
	).Decode(&updated)
	if err == mongo.ErrNoDocuments {
		respondWithError(w, http.StatusNotFound, "Group not found")
		return
	}
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to update group")
		return
	}
	respondWithJSON(w, http.StatusOK, updated)
}

// DeleteGroup DELETE /api/wedding/groups/:id — cascades to guests
func (h *GuestsHandler) DeleteGroup(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	groupID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid group ID")
		return
	}

	res, err := h.db.GuestGroups().DeleteOne(ctx, bson.M{"_id": groupID, "tenantId": tenant.ID})
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to delete group")
		return
	}
	if res.DeletedCount == 0 {
		respondWithError(w, http.StatusNotFound, "Group not found")
		return
	}
	// Cascade delete guests
	h.db.Guests().DeleteMany(ctx, bson.M{"groupId": groupID, "tenantId": tenant.ID}) //nolint:errcheck
	respondWithJSON(w, http.StatusOK, map[string]string{"message": "Group deleted"})
}

// ListGuestsInGroup GET /api/wedding/groups/:id/guests
func (h *GuestsHandler) ListGuestsInGroup(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	groupID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid group ID")
		return
	}

	cursor, err := h.db.Guests().Find(ctx, bson.M{"groupId": groupID, "tenantId": tenant.ID})
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to list guests")
		return
	}
	defer cursor.Close(ctx)

	var guests []models.Guest
	if err := cursor.All(ctx, &guests); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to decode guests")
		return
	}
	respondWithJSON(w, http.StatusOK, guests)
}

// AddGuestToGroup POST /api/wedding/groups/:id/guests
func (h *GuestsHandler) AddGuestToGroup(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	groupID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid group ID")
		return
	}

	// Verify group belongs to tenant
	var group models.GuestGroup
	if err := h.db.GuestGroups().FindOne(ctx, bson.M{"_id": groupID, "tenantId": tenant.ID}).Decode(&group); err == mongo.ErrNoDocuments {
		respondWithError(w, http.StatusNotFound, "Group not found")
		return
	} else if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to verify group")
		return
	}

	var req struct {
		FirstName string `json:"firstName"`
		LastName  string `json:"lastName"`
		Email     string `json:"email"`
		IsPrimary bool   `json:"isPrimary"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	now := time.Now()
	guest := models.Guest{
		ID:        primitive.NewObjectID(),
		TenantID:  tenant.ID,
		GroupID:   groupID,
		FirstName: req.FirstName,
		LastName:  req.LastName,
		Email:     req.Email,
		IsPrimary: req.IsPrimary,
		Attending: models.AttendingPending,
		CreatedAt: now,
		UpdatedAt: now,
	}
	if err := validation.Validate(&guest); err != nil {
		respondWithError(w, http.StatusBadRequest, err.Error())
		return
	}

	if _, err := h.db.Guests().InsertOne(ctx, guest); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to add guest")
		return
	}
	respondWithJSON(w, http.StatusCreated, guest)
}

// SendInvite POST /api/wedding/groups/:id/invite
func (h *GuestsHandler) SendInvite(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	groupID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid group ID")
		return
	}

	var group models.GuestGroup
	if err := h.db.GuestGroups().FindOne(ctx, bson.M{"_id": groupID, "tenantId": tenant.ID}).Decode(&group); err == mongo.ErrNoDocuments {
		respondWithError(w, http.StatusNotFound, "Group not found")
		return
	} else if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to fetch group")
		return
	}

	if h.emailService == nil {
		respondWithError(w, http.StatusServiceUnavailable, "Email service not configured")
		return
	}

	rawToken, tokenHash, expiresAt := h.generateRSVPToken(group.ID, tenant.ID)
	rsvpURL := h.frontendURL + "/wedding/rsvp?token=" + rawToken

	var weddingCfg models.WeddingConfig
	h.db.WeddingConfigs().FindOne(ctx, bson.M{"tenantId": tenant.ID}).Decode(&weddingCfg) //nolint:errcheck
	weddingTitle := weddingCfg.Title
	if weddingTitle == "" {
		weddingTitle = "our wedding"
	}
	weddingDate := ""
	if !weddingCfg.Date.IsZero() {
		weddingDate = weddingCfg.Date.Format("January 2, 2006")
	}

	if err := h.emailService.SendWeddingInviteEmail(group.PrimaryEmail, group.Name, weddingTitle, weddingDate, rsvpURL); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to send invitation email")
		return
	}

	now := time.Now()
	h.db.GuestGroups().UpdateOne(ctx, bson.M{"_id": groupID}, bson.M{
		"$set": bson.M{
			"rsvpTokenHash":  tokenHash,
			"tokenExpiresAt": expiresAt,
			"inviteSentAt":   now,
			"updatedAt":      now,
		},
	}) //nolint:errcheck

	h.syslog.Low(ctx, "Wedding invite sent to group "+groupID.Hex())
	respondWithJSON(w, http.StatusOK, map[string]string{"message": "Invitation sent"})
}

// ── Guest endpoints ───────────────────────────────────────────────────────────

// ListGuests GET /api/wedding/guests — supports ?group_id= filter
func (h *GuestsHandler) ListGuests(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}

	filter := bson.M{"tenantId": tenant.ID}
	if gid := r.URL.Query().Get("group_id"); gid != "" {
		if groupID, err := primitive.ObjectIDFromHex(gid); err == nil {
			filter["groupId"] = groupID
		}
	}

	cursor, err := h.db.Guests().Find(ctx, filter, options.Find().SetSort(bson.D{{Key: "lastName", Value: 1}, {Key: "firstName", Value: 1}}))
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to list guests")
		return
	}
	defer cursor.Close(ctx)

	var guests []models.Guest
	if err := cursor.All(ctx, &guests); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to decode guests")
		return
	}
	respondWithJSON(w, http.StatusOK, guests)
}

// UpdateGuest PUT /api/wedding/guests/:id
func (h *GuestsHandler) UpdateGuest(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	guestID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid guest ID")
		return
	}

	var req struct {
		FirstName           string `json:"firstName"`
		LastName            string `json:"lastName"`
		Email               string `json:"email"`
		IsPrimary           bool   `json:"isPrimary"`
		Attending           string `json:"attending"`
		MealPreference      string `json:"mealPreference"`
		DietaryRestrictions string `json:"dietaryRestrictions"`
		SongRequest         string `json:"songRequest"`
		NoteToCouple        string `json:"noteToCouple"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	if req.FirstName == "" {
		respondWithError(w, http.StatusBadRequest, "firstName is required")
		return
	}
	attending := models.AttendingStatus(req.Attending)
	if attending != models.AttendingYes && attending != models.AttendingNo && attending != models.AttendingPending {
		respondWithError(w, http.StatusBadRequest, "attending must be yes, no, or pending")
		return
	}

	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	var updated models.Guest
	err = h.db.Guests().FindOneAndUpdate(
		ctx,
		bson.M{"_id": guestID, "tenantId": tenant.ID},
		bson.M{"$set": bson.M{
			"firstName":           req.FirstName,
			"lastName":            req.LastName,
			"email":               req.Email,
			"isPrimary":           req.IsPrimary,
			"attending":           attending,
			"mealPreference":      req.MealPreference,
			"dietaryRestrictions": req.DietaryRestrictions,
			"songRequest":         req.SongRequest,
			"noteToCouple":        req.NoteToCouple,
			"updatedAt":           time.Now(),
		}},
		opts,
	).Decode(&updated)
	if err == mongo.ErrNoDocuments {
		respondWithError(w, http.StatusNotFound, "Guest not found")
		return
	}
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to update guest")
		return
	}
	respondWithJSON(w, http.StatusOK, updated)
}

// DeleteGuest DELETE /api/wedding/guests/:id
func (h *GuestsHandler) DeleteGuest(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	guestID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid guest ID")
		return
	}

	res, err := h.db.Guests().DeleteOne(ctx, bson.M{"_id": guestID, "tenantId": tenant.ID})
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to delete guest")
		return
	}
	if res.DeletedCount == 0 {
		respondWithError(w, http.StatusNotFound, "Guest not found")
		return
	}
	respondWithJSON(w, http.StatusOK, map[string]string{"message": "Guest deleted"})
}

// VerifyRSVPToken is exported for use by RSVPHandler.
func (h *GuestsHandler) VerifyRSVPToken(raw string) (groupID primitive.ObjectID, tenantID primitive.ObjectID, err error) {
	return h.verifyRSVPToken(raw)
}
