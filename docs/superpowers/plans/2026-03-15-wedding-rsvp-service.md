# Wedding RSVP Service Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the public RSVP handler — token validation, group + guest data retrieval, and RSVP submission (including plus-one handling). These routes require no auth.

**Architecture:** `RSVPHandler` in `backend/internal/api/handlers/rsvp.go`. Token verification uses the same HMAC-SHA256 logic as the GuestsHandler (reuse `verifyRSVPToken` by making it a standalone package-level function, or by passing the signing key directly). Token hash lookup finds the GuestGroup. Submission is not atomic at the DB level but applies all updates in sequence; partial responses are valid.

**Tech Stack:** Go 1.25, gorilla/mux, MongoDB driver, crypto/hmac, crypto/sha256

**Dependencies:** All previous backend plans must be complete. The RSVPHandler uses token verification logic identical to GuestsHandler — they share the same signing key.

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Create | `backend/internal/api/handlers/rsvp.go` | Public token validation + RSVP submission |
| Modify | `backend/cmd/server/main.go` | Register public RSVP routes (no auth) |

---

## Chunk 1: RSVP Handler

### Task 1: Write RSVPHandler

**Files:**
- Create: `backend/internal/api/handlers/rsvp.go`

- [ ] **Step 1: Write the handler file**

```go
package handlers

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"lastsaas/internal/db"
	"lastsaas/internal/models"

	"github.com/gorilla/mux"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

// RSVPHandler handles public RSVP endpoints — no auth required.
type RSVPHandler struct {
	db         *db.MongoDB
	signingKey []byte
}

func NewRSVPHandler(database *db.MongoDB, signingKey string) *RSVPHandler {
	return &RSVPHandler{
		db:         database,
		signingKey: []byte(signingKey),
	}
}

// verifyAndLookupGroup validates the raw RSVP token and returns the GuestGroup.
// Returns 401 if invalid/expired, 403 if RSVP is locked.
func (h *RSVPHandler) verifyAndLookupGroup(r *http.Request, rawToken string) (*models.GuestGroup, *models.WeddingConfig, int, string) {
	ctx := r.Context()

	// Decode: base64url(payload).base64url(sig)
	var payloadB64, sig string
	for i := len(rawToken) - 1; i >= 0; i-- {
		if rawToken[i] == '.' {
			payloadB64 = rawToken[:i]
			sig = rawToken[i+1:]
			break
		}
	}
	if payloadB64 == "" {
		return nil, nil, http.StatusUnauthorized, "Invalid token format"
	}
	payloadBytes, err := base64.URLEncoding.DecodeString(payloadB64)
	if err != nil {
		return nil, nil, http.StatusUnauthorized, "Invalid token"
	}
	mac := hmac.New(sha256.New, h.signingKey)
	mac.Write(payloadBytes)
	expectedSig := base64.URLEncoding.EncodeToString(mac.Sum(nil))
	if !hmac.Equal([]byte(sig), []byte(expectedSig)) {
		return nil, nil, http.StatusUnauthorized, "Invalid token"
	}
	// Parse payload: groupId:tenantId:expires:nonce
	payload := string(payloadBytes)
	parts := rsvpSplitN(payload, ":", 4)
	if len(parts) < 3 {
		return nil, nil, http.StatusUnauthorized, "Malformed token"
	}
	var expiresUnix int64
	fmt.Sscanf(parts[2], "%d", &expiresUnix)
	if time.Unix(expiresUnix, 0).Before(time.Now()) {
		return nil, nil, http.StatusUnauthorized, "Token has expired"
	}

	// Hash the raw token to look up the group
	sum := sha256.Sum256([]byte(rawToken))
	tokenHash := fmt.Sprintf("%x", sum)

	var group models.GuestGroup
	if err := h.db.GuestGroups().FindOne(ctx, bson.M{"rsvpTokenHash": tokenHash}).Decode(&group); err == mongo.ErrNoDocuments {
		return nil, nil, http.StatusUnauthorized, "Invalid or expired token"
	} else if err != nil {
		return nil, nil, http.StatusInternalServerError, "Failed to verify token"
	}

	// Check expiry stored on group
	if group.TokenExpiresAt != nil && group.TokenExpiresAt.Before(time.Now()) {
		return nil, nil, http.StatusUnauthorized, "Token has expired"
	}

	// Fetch wedding config to check rsvp_locked
	var weddingCfg models.WeddingConfig
	_ = h.db.WeddingConfigs().FindOne(ctx, bson.M{"tenantId": group.TenantID}).Decode(&weddingCfg)
	if weddingCfg.RSVPLocked {
		return nil, nil, http.StatusForbidden, "RSVPs are currently closed"
	}

	return &group, &weddingCfg, 0, ""
}

func rsvpSplitN(s, sep string, n int) []string {
	var result []string
	for i := 0; i < n-1; i++ {
		idx := -1
		for j := 0; j <= len(s)-len(sep); j++ {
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

// GetRSVP GET /api/public/rsvp/:token
// Returns the group + guests with current RSVP responses and enabled RSVP fields.
func (h *RSVPHandler) GetRSVP(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	rawToken := mux.Vars(r)["token"]

	group, weddingCfg, statusCode, errMsg := h.verifyAndLookupGroup(r, rawToken)
	if statusCode != 0 {
		respondWithError(w, statusCode, errMsg)
		return
	}

	// Fetch guests in this group
	cursor, err := h.db.Guests().Find(ctx, bson.M{"groupId": group.ID, "tenantId": group.TenantID})
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to fetch guests")
		return
	}
	defer cursor.Close(ctx)
	var guests []models.Guest
	cursor.All(ctx, &guests) //nolint:errcheck

	type rsvpGetResponse struct {
		Group      models.GuestGroup       `json:"group"`
		Guests     []models.Guest          `json:"guests"`
		RSVPFields []models.RSVPFieldConfig `json:"rsvpFields"`
	}
	respondWithJSON(w, http.StatusOK, rsvpGetResponse{
		Group:      *group,
		Guests:     guests,
		RSVPFields: weddingCfg.RSVPFields,
	})
}

// SubmitRSVP POST /api/public/rsvp/:token
// Submits RSVP for all guests in the group.
// Creates plus-one Guest records if the plus_one field is submitted.
func (h *RSVPHandler) SubmitRSVP(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	rawToken := mux.Vars(r)["token"]

	group, weddingCfg, statusCode, errMsg := h.verifyAndLookupGroup(r, rawToken)
	if statusCode != 0 {
		respondWithError(w, statusCode, errMsg)
		return
	}

	type guestSubmission struct {
		GuestID             string         `json:"guestId"`
		Attending           string         `json:"attending"`
		MealPreference      string         `json:"mealPreference"`
		DietaryRestrictions string         `json:"dietaryRestrictions"`
		SongRequest         string         `json:"songRequest"`
		NoteToCouple        string         `json:"noteToCouple"`
		PlusOneName         string         `json:"plusOneName"` // non-empty if adding plus one
		RSVPResponses       map[string]any `json:"rsvpResponses"`
	}

	var req struct {
		Guests []guestSubmission `json:"guests"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	// Determine which RSVP fields are enabled
	plusOneEnabled := false
	for _, f := range weddingCfg.RSVPFields {
		if f.Field == "plus_one" && f.Enabled {
			plusOneEnabled = true
		}
	}

	now := time.Now()

	for _, gs := range req.Guests {
		guestID, err := primitive.ObjectIDFromHex(gs.GuestID)
		if err != nil {
			continue // skip invalid IDs
		}
		attending := models.AttendingStatus(gs.Attending)
		if attending != models.AttendingYes && attending != models.AttendingNo && attending != models.AttendingPending {
			attending = models.AttendingPending
		}

		setDoc := bson.M{
			"attending":           attending,
			"mealPreference":      gs.MealPreference,
			"dietaryRestrictions": gs.DietaryRestrictions,
			"songRequest":         gs.SongRequest,
			"noteToCouple":        gs.NoteToCouple,
			"updatedAt":           now,
		}
		if gs.RSVPResponses != nil {
			setDoc["rsvpResponses"] = gs.RSVPResponses
		}

		h.db.Guests().UpdateOne(ctx, //nolint:errcheck
			bson.M{"_id": guestID, "groupId": group.ID, "tenantId": group.TenantID},
			bson.M{"$set": setDoc},
		)

		// Handle plus-one creation
		if plusOneEnabled && attending == models.AttendingYes && gs.PlusOneName != "" {
			// Check if a plus-one already exists for this guest's group
			var existingPlusOne models.Guest
			err := h.db.Guests().FindOne(ctx, bson.M{
				"groupId":   group.ID,
				"tenantId":  group.TenantID,
				"isPlusOne": true,
			}, options.FindOne()).Decode(&existingPlusOne)

			if err == mongo.ErrNoDocuments {
				// Create new plus-one guest
				plusOne := models.Guest{
					ID:        primitive.NewObjectID(),
					TenantID:  group.TenantID,
					GroupID:   group.ID,
					FirstName: gs.PlusOneName,
					LastName:  "",
					IsPrimary: false,
					IsPlusOne: true,
					Attending: models.AttendingYes,
					CreatedAt: now,
					UpdatedAt: now,
				}
				h.db.Guests().InsertOne(ctx, plusOne) //nolint:errcheck
			} else if err == nil {
				// Update existing plus-one name
				h.db.Guests().UpdateOne(ctx, //nolint:errcheck
					bson.M{"_id": existingPlusOne.ID},
					bson.M{"$set": bson.M{"firstName": gs.PlusOneName, "attending": models.AttendingYes, "updatedAt": now}},
				)
			}
		}
	}

	// Mark group as submitted
	h.db.GuestGroups().UpdateOne(ctx, //nolint:errcheck
		bson.M{"_id": group.ID},
		bson.M{"$set": bson.M{"rsvpSubmittedAt": now, "updatedAt": now}},
	)

	respondWithJSON(w, http.StatusOK, map[string]string{"message": "RSVP submitted successfully"})
}
```

- [ ] **Step 2: Build**

```bash
cd backend && go build ./internal/api/handlers/...
```
Expected: no output

- [ ] **Step 3: Commit**

```bash
git add backend/internal/api/handlers/rsvp.go
git commit -m "feat(wedding): add RSVPHandler with public token validation and submission"
```

---

## Chunk 2: Route Registration

### Task 2: Register public RSVP routes in main.go

**Files:**
- Modify: `backend/cmd/server/main.go`

- [ ] **Step 1: Instantiate RSVPHandler**

```go
	rsvpHandler := handlers.NewRSVPHandler(database, cfg.JWT.AccessSecret)
```

- [ ] **Step 2: Register public RSVP routes (no auth guard)**

In the section with public (no auth) routes — near `api.HandleFunc("/public/wedding"...)` — add:

```go
	api.HandleFunc("/public/rsvp/{token}", rsvpHandler.GetRSVP).Methods("GET")
	api.HandleFunc("/public/rsvp/{token}", rsvpHandler.SubmitRSVP).Methods("POST")
```

- [ ] **Step 3: Build**

```bash
cd backend && go build ./...
```
Expected: no output

- [ ] **Step 4: Commit**

```bash
git add backend/cmd/server/main.go
git commit -m "feat(wedding): register public RSVP routes in main.go"
```

---

## Final Verification

- [ ] **Full build**

```bash
cd backend && go build ./...
```
Expected: no output

- [ ] **All validation tests**

```bash
cd backend && go test ./internal/validation/... -v
```
Expected: all PASS
