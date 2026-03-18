# Wedding Guest Service Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement GuestHandler covering all GuestGroup and Guest CRUD endpoints, invite sending (email), and route registration.

**Architecture:** `GuestsHandler` in `backend/internal/api/handlers/guests.go`. Groups are the unit of invitation — each gets a magic link. Guest operations are nested under their group. Delete group cascades to guests. Invite send adds a `SendWeddingInviteEmail` method to the email service.

**Tech Stack:** Go 1.25, gorilla/mux, MongoDB driver, Resend email service

**Dependencies:** `2026-03-15-wedding-data-layer.md` must be complete. `2026-03-15-wedding-config-service.md` must be complete for the `/api/wedding` subrouter to exist in `main.go`.

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Create | `backend/internal/api/handlers/guests.go` | All group + guest endpoints |
| Modify | `backend/internal/email/resend.go` | Add SendWeddingInviteEmail |
| Modify | `backend/cmd/server/main.go` | Register guest routes on existing weddingAPI subrouter |

---

## Chunk 1: Email — Invite Method

### Task 1: Add SendWeddingInviteEmail to the email service

**Files:**
- Modify: `backend/internal/email/resend.go`

- [ ] **Step 1: Append the method to resend.go**

```go
// SendWeddingInviteEmail sends an RSVP invitation to a guest group's primary email.
func (s *ResendService) SendWeddingInviteEmail(to, groupName, weddingTitle, weddingDate, rsvpURL string) error {
	subject := "You're invited! RSVP for " + weddingTitle
	html := `<!DOCTYPE html>
<html>
<body style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px;">
  <h1 style="color:#333;">You're Invited!</h1>
  <p>Dear ` + groupName + `,</p>
  <p>You are cordially invited to celebrate <strong>` + weddingTitle + `</strong>` +
		func() string {
			if weddingDate != "" {
				return " on <strong>" + weddingDate + "</strong>"
			}
			return ""
		}() + `.</p>
  <p>Please RSVP using the link below:</p>
  <p><a href="` + rsvpURL + `" style="background:#4f46e5;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;display:inline-block;">RSVP Now</a></p>
  <p style="color:#666;font-size:12px;">If the button doesn't work, copy this link: ` + rsvpURL + `</p>
</body>
</html>`
	return s.SendEmail(to, subject, html)
}
```

- [ ] **Step 2: Build**

```bash
cd backend && go build ./internal/email/...
```
Expected: no output

- [ ] **Step 3: Commit**

```bash
git add backend/internal/email/resend.go
git commit -m "feat(wedding): add SendWeddingInviteEmail to email service"
```

---

## Chunk 2: Guests Handler

### Task 2: Write GuestsHandler

**Files:**
- Create: `backend/internal/api/handlers/guests.go`

- [ ] **Step 1: Write the handler file**

```go
package handlers

import (
	"context"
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
	// Build payload: groupId:tenantId:expiresAt_unix
	payload := fmt.Sprintf("%s:%s:%d", groupID.Hex(), tenantID.Hex(), expiresAt.Unix())
	// Random nonce to prevent token reuse across sends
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
	// Decode: base64url(payload).base64url(sig)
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
	// Verify HMAC
	mac := hmac.New(sha256.New, h.signingKey)
	mac.Write(payloadBytes)
	expectedSig := base64.URLEncoding.EncodeToString(mac.Sum(nil))
	if !hmac.Equal([]byte(sig), []byte(expectedSig)) {
		return primitive.NilObjectID, primitive.NilObjectID, fmt.Errorf("invalid token signature")
	}
	// Parse payload: groupId:tenantId:expires:nonce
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
		Name         string  `json:"name"`
		PrimaryEmail string  `json:"primaryEmail"`
		Notes        string  `json:"notes"`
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

	// Generate a fresh RSVP token
	rawToken, tokenHash, expiresAt := h.generateRSVPToken(group.ID, tenant.ID)

	// Build RSVP URL
	rsvpURL := h.frontendURL + "/wedding/rsvp?token=" + rawToken

	// Fetch wedding config for title + date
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

	// Store token hash + expiry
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

// GetRSVPTokenHash returns the token hash for a raw token string.
// Used by the RSVP handler to look up a group.
func (h *GuestsHandler) GetRSVPTokenHash(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return fmt.Sprintf("%x", sum)
}

// VerifyRSVPToken is exported for use by RSVPHandler.
func (h *GuestsHandler) VerifyRSVPToken(raw string) (groupID primitive.ObjectID, tenantID primitive.ObjectID, err error) {
	return h.verifyRSVPToken(raw)
}

// suppress unused import warning
var _ context.Context
```

- [ ] **Step 2: Build**

```bash
cd backend && go build ./internal/api/handlers/...
```
Expected: no output

- [ ] **Step 3: Commit**

```bash
git add backend/internal/api/handlers/guests.go
git commit -m "feat(wedding): add GuestsHandler with group + guest CRUD and invite sending"
```

---

## Chunk 3: Route Registration

### Task 3: Register guest routes in main.go

**Files:**
- Modify: `backend/cmd/server/main.go`

- [ ] **Step 1: Instantiate GuestsHandler**

After the `weddingConfigHandler` instantiation line, add:

```go
	guestsHandler := handlers.NewGuestsHandler(database, emailService, sysLogger, cfg.JWT.AccessSecret, cfg.Frontend.URL)
```

- [ ] **Step 2: Register guest routes on the existing `weddingAPI` subrouter**

In the section where `weddingAPI` routes are registered (after the config routes), add:

```go
	// Guest group routes (admin+)
	weddingAPI.HandleFunc("/groups", guestsHandler.ListGroups).Methods("GET")
	weddingAPI.HandleFunc("/groups", guestsHandler.CreateGroup).Methods("POST")
	weddingAPI.HandleFunc("/groups/{id}", guestsHandler.UpdateGroup).Methods("PUT")
	weddingAPI.HandleFunc("/groups/{id}", guestsHandler.DeleteGroup).Methods("DELETE")
	weddingAPI.HandleFunc("/groups/{id}/guests", guestsHandler.ListGuestsInGroup).Methods("GET")
	weddingAPI.HandleFunc("/groups/{id}/guests", guestsHandler.AddGuestToGroup).Methods("POST")
	weddingAPI.HandleFunc("/groups/{id}/invite", guestsHandler.SendInvite).Methods("POST")

	// Guest routes (admin+)
	weddingAPI.HandleFunc("/guests", guestsHandler.ListGuests).Methods("GET")
	weddingAPI.HandleFunc("/guests/{id}", guestsHandler.UpdateGuest).Methods("PUT")
	weddingAPI.HandleFunc("/guests/{id}", guestsHandler.DeleteGuest).Methods("DELETE")
```

- [ ] **Step 3: Build**

```bash
cd backend && go build ./...
```
Expected: no output

- [ ] **Step 4: Commit**

```bash
git add backend/cmd/server/main.go
git commit -m "feat(wedding): register guest routes in main.go"
```

---

## Final Verification

- [ ] **Full build**

```bash
cd backend && go build ./...
```
Expected: no output
