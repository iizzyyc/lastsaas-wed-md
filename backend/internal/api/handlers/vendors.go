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
	h.syslog.Low(ctx, "vendor created tenant_id="+tenant.ID.Hex()+" vendor_id="+vendor.ID.Hex())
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
	// Empty status means "keep existing" — use the dedicated UpdateVendorStatus endpoint for status changes.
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
	h.syslog.Low(ctx, "vendor deleted tenant_id="+tenant.ID.Hex()+" vendor_id="+vendorID.Hex())
	// Clear vendorId on linked quotes (quotes are preserved)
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
