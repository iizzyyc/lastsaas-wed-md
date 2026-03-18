# Wedding Vendors Service Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement VendorsHandler covering vendor CRUD and status updates. Vendor delete nullifies `vendorId` on linked quotes rather than deleting them.

**Architecture:** `VendorsHandler` in `backend/internal/api/handlers/vendors.go`. Status is any valid `VendorStatus` enum value — no ordering enforced. Delete clears `vendorId` on linked quotes in the same write session.

**Tech Stack:** Go 1.25, gorilla/mux, MongoDB driver

**Dependencies:** `2026-03-15-wedding-data-layer.md` and `2026-03-15-wedding-config-service.md` must be complete.

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Create | `backend/internal/api/handlers/vendors.go` | Vendor CRUD + status update |
| Modify | `backend/cmd/server/main.go` | Register vendor routes on existing weddingAPI subrouter |

---

## Chunk 1: Vendors Handler

### Task 1: Write VendorsHandler

**Files:**
- Create: `backend/internal/api/handlers/vendors.go`

- [ ] **Step 1: Write the handler file**

```go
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

type VendorsHandler struct {
	db     *db.MongoDB
	syslog *syslog.Logger
}

func NewVendorsHandler(database *db.MongoDB, sysLogger *syslog.Logger) *VendorsHandler {
	return &VendorsHandler{db: database, syslog: sysLogger}
}

// ListVendors GET /api/wedding/vendors
func (h *VendorsHandler) ListVendors(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	cursor, err := h.db.Vendors().Find(ctx, bson.M{"tenantId": tenant.ID}, options.Find().SetSort(bson.D{{Key: "name", Value: 1}}))
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to list vendors")
		return
	}
	defer cursor.Close(ctx)
	var vendors []models.Vendor
	cursor.All(ctx, &vendors) //nolint:errcheck
	respondWithJSON(w, http.StatusOK, vendors)
}

// CreateVendor POST /api/wedding/vendors
func (h *VendorsHandler) CreateVendor(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	var req struct {
		Name         string `json:"name"`
		Category     string `json:"category"`
		ContactName  string `json:"contactName"`
		ContactEmail string `json:"contactEmail"`
		ContactPhone string `json:"contactPhone"`
		WebsiteURL   string `json:"websiteUrl"`
		Status       string `json:"status"`
		Notes        string `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	status := models.VendorStatus(req.Status)
	if status == "" {
		status = models.VendorResearching
	}
	if !models.ValidVendorStatus(status) {
		respondWithError(w, http.StatusBadRequest, "Invalid vendor status")
		return
	}
	now := time.Now()
	vendor := models.Vendor{
		ID:           primitive.NewObjectID(),
		TenantID:     tenant.ID,
		Name:         req.Name,
		Category:     req.Category,
		ContactName:  req.ContactName,
		ContactEmail: req.ContactEmail,
		ContactPhone: req.ContactPhone,
		WebsiteURL:   req.WebsiteURL,
		Status:       status,
		Notes:        req.Notes,
		CreatedAt:    now,
		UpdatedAt:    now,
	}
	if err := validation.Validate(&vendor); err != nil {
		respondWithError(w, http.StatusBadRequest, err.Error())
		return
	}
	if _, err := h.db.Vendors().InsertOne(ctx, vendor); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to create vendor")
		return
	}
	respondWithJSON(w, http.StatusCreated, vendor)
}

// UpdateVendor PUT /api/wedding/vendors/:id
func (h *VendorsHandler) UpdateVendor(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	vendorID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid vendor ID")
		return
	}
	var req struct {
		Name             string     `json:"name"`
		Category         string     `json:"category"`
		ContactName      string     `json:"contactName"`
		ContactEmail     string     `json:"contactEmail"`
		ContactPhone     string     `json:"contactPhone"`
		WebsiteURL       string     `json:"websiteUrl"`
		Status           string     `json:"status"`
		DepositPaidAt    *time.Time `json:"depositPaidAt"`
		ContractSignedAt *time.Time `json:"contractSignedAt"`
		FinalPaymentDue  *time.Time `json:"finalPaymentDue"`
		FinalPaidAt      *time.Time `json:"finalPaidAt"`
		Notes            string     `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	if req.Name == "" {
		respondWithError(w, http.StatusBadRequest, "name is required")
		return
	}
	if req.Status != "" && !models.ValidVendorStatus(models.VendorStatus(req.Status)) {
		respondWithError(w, http.StatusBadRequest, "Invalid vendor status")
		return
	}
	setDoc := bson.M{
		"name":         req.Name,
		"category":     req.Category,
		"contactName":  req.ContactName,
		"contactEmail": req.ContactEmail,
		"contactPhone": req.ContactPhone,
		"websiteUrl":   req.WebsiteURL,
		"notes":        req.Notes,
		"updatedAt":    time.Now(),
	}
	if req.Status != "" {
		setDoc["status"] = models.VendorStatus(req.Status)
	}
	if req.DepositPaidAt != nil {
		setDoc["depositPaidAt"] = req.DepositPaidAt
	}
	if req.ContractSignedAt != nil {
		setDoc["contractSignedAt"] = req.ContractSignedAt
	}
	if req.FinalPaymentDue != nil {
		setDoc["finalPaymentDue"] = req.FinalPaymentDue
	}
	if req.FinalPaidAt != nil {
		setDoc["finalPaidAt"] = req.FinalPaidAt
	}
	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	var updated models.Vendor
	err = h.db.Vendors().FindOneAndUpdate(
		ctx,
		bson.M{"_id": vendorID, "tenantId": tenant.ID},
		bson.M{"$set": setDoc},
		opts,
	).Decode(&updated)
	if err == mongo.ErrNoDocuments {
		respondWithError(w, http.StatusNotFound, "Vendor not found")
		return
	}
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to update vendor")
		return
	}
	respondWithJSON(w, http.StatusOK, updated)
}

// DeleteVendor DELETE /api/wedding/vendors/:id
// Nullifies vendorId on any quotes linked to this vendor (quotes are preserved).
func (h *VendorsHandler) DeleteVendor(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	vendorID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid vendor ID")
		return
	}
	res, err := h.db.Vendors().DeleteOne(ctx, bson.M{"_id": vendorID, "tenantId": tenant.ID})
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to delete vendor")
		return
	}
	if res.DeletedCount == 0 {
		respondWithError(w, http.StatusNotFound, "Vendor not found")
		return
	}
	// Clear vendorId on linked quotes
	h.db.Quotes().UpdateMany(ctx, //nolint:errcheck
		bson.M{"vendorId": vendorID, "tenantId": tenant.ID},
		bson.M{"$unset": bson.M{"vendorId": ""}, "$set": bson.M{"updatedAt": time.Now()}},
	)
	respondWithJSON(w, http.StatusOK, map[string]string{"message": "Vendor deleted"})
}

// UpdateVendorStatus PUT /api/wedding/vendors/:id/status
func (h *VendorsHandler) UpdateVendorStatus(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	vendorID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid vendor ID")
		return
	}
	var req struct {
		Status string `json:"status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	status := models.VendorStatus(req.Status)
	if !models.ValidVendorStatus(status) {
		respondWithError(w, http.StatusBadRequest, "Invalid vendor status")
		return
	}
	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	var updated models.Vendor
	err = h.db.Vendors().FindOneAndUpdate(
		ctx,
		bson.M{"_id": vendorID, "tenantId": tenant.ID},
		bson.M{"$set": bson.M{"status": status, "updatedAt": time.Now()}},
		opts,
	).Decode(&updated)
	if err == mongo.ErrNoDocuments {
		respondWithError(w, http.StatusNotFound, "Vendor not found")
		return
	}
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to update status")
		return
	}
	respondWithJSON(w, http.StatusOK, updated)
}
```

- [ ] **Step 2: Build**

```bash
cd backend && go build ./internal/api/handlers/...
```
Expected: no output

- [ ] **Step 3: Commit**

```bash
git add backend/internal/api/handlers/vendors.go
git commit -m "feat(wedding): add VendorsHandler with CRUD and status update"
```

---

## Chunk 2: Route Registration

### Task 2: Register vendor routes in main.go

**Files:**
- Modify: `backend/cmd/server/main.go`

- [ ] **Step 1: Instantiate VendorsHandler**

```go
	vendorsHandler := handlers.NewVendorsHandler(database, sysLogger)
```

- [ ] **Step 2: Register routes on the existing `weddingAPI` subrouter**

```go
	// Vendor routes (admin+)
	weddingAPI.HandleFunc("/vendors", vendorsHandler.ListVendors).Methods("GET")
	weddingAPI.HandleFunc("/vendors", vendorsHandler.CreateVendor).Methods("POST")
	weddingAPI.HandleFunc("/vendors/{id}", vendorsHandler.UpdateVendor).Methods("PUT")
	weddingAPI.HandleFunc("/vendors/{id}", vendorsHandler.DeleteVendor).Methods("DELETE")
	weddingAPI.HandleFunc("/vendors/{id}/status", vendorsHandler.UpdateVendorStatus).Methods("PUT")
```

- [ ] **Step 3: Build**

```bash
cd backend && go build ./...
```
Expected: no output

- [ ] **Step 4: Commit**

```bash
git add backend/cmd/server/main.go
git commit -m "feat(wedding): register vendor routes in main.go"
```

---

## Final Verification

- [ ] **Full build**

```bash
cd backend && go build ./...
```
Expected: no output
