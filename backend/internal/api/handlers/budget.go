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

type BudgetHandler struct {
	db     *db.MongoDB
	syslog *syslog.Logger
}

func NewBudgetHandler(database *db.MongoDB, sysLogger *syslog.Logger) *BudgetHandler {
	return &BudgetHandler{db: database, syslog: sysLogger}
}

// GetBudget GET /api/wedding/budget
// Returns wedding-level totals and per-category breakdown with items + quotes.
func (h *BudgetHandler) GetBudget(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}

	var weddingCfg models.WeddingConfig
	_ = h.db.WeddingConfigs().FindOne(ctx, bson.M{"tenantId": tenant.ID}).Decode(&weddingCfg)

	catCursor, err := h.db.BudgetCategories().Find(ctx, bson.M{"tenantId": tenant.ID}, options.Find().SetSort(bson.D{{Key: "sortOrder", Value: 1}}))
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to fetch categories")
		return
	}
	defer catCursor.Close(ctx)
	var categories []models.BudgetCategory
	if err := catCursor.All(ctx, &categories); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to decode categories")
		return
	}

	itemCursor, err := h.db.BudgetItems().Find(ctx, bson.M{"tenantId": tenant.ID})
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to fetch items")
		return
	}
	defer itemCursor.Close(ctx)
	var allItems []models.BudgetItem
	if err := itemCursor.All(ctx, &allItems); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to decode items")
		return
	}

	quoteCursor, err := h.db.Quotes().Find(ctx, bson.M{"tenantId": tenant.ID})
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to fetch quotes")
		return
	}
	defer quoteCursor.Close(ctx)
	var allQuotes []models.Quote
	if err := quoteCursor.All(ctx, &allQuotes); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to decode quotes")
		return
	}

	quotesByItem := map[primitive.ObjectID][]models.Quote{}
	for _, q := range allQuotes {
		quotesByItem[q.BudgetItemID] = append(quotesByItem[q.BudgetItemID], q)
	}

	itemsByCategory := map[primitive.ObjectID][]models.BudgetItem{}
	for _, item := range allItems {
		itemsByCategory[item.CategoryID] = append(itemsByCategory[item.CategoryID], item)
	}

	type itemResponse struct {
		models.BudgetItem
		Quotes []models.Quote `json:"quotes"`
	}
	type categoryResponse struct {
		models.BudgetCategory
		Estimated int64          `json:"estimated"`
		Actual    int64          `json:"actual"`
		Remaining *int64         `json:"remaining"`
		Items     []itemResponse `json:"items"`
	}
	type budgetResponse struct {
		TotalBudget    int64              `json:"totalBudget"`
		TotalEstimated int64              `json:"totalEstimated"`
		TotalActual    int64              `json:"totalActual"`
		TotalRemaining *int64             `json:"totalRemaining"`
		Categories     []categoryResponse `json:"categories"`
	}

	var totalEstimated, totalActual int64
	var catResponses []categoryResponse

	for _, cat := range categories {
		items := itemsByCategory[cat.ID]
		var catEstimated, catActual int64
		var itemResponses []itemResponse
		for _, item := range items {
			catEstimated += item.EstimatedAmount
			catActual += item.ActualAmount
			itemResponses = append(itemResponses, itemResponse{
				BudgetItem: item,
				Quotes:     quotesByItem[item.ID],
			})
		}
		totalEstimated += catEstimated
		totalActual += catActual

		var remaining *int64
		if cat.AllocatedAmount > 0 {
			rem := cat.AllocatedAmount - catActual
			remaining = &rem
		}

		catResponses = append(catResponses, categoryResponse{
			BudgetCategory: cat,
			Estimated:      catEstimated,
			Actual:         catActual,
			Remaining:      remaining,
			Items:          itemResponses,
		})
	}

	var totalRemaining *int64
	if weddingCfg.TotalBudget > 0 {
		rem := weddingCfg.TotalBudget - totalActual
		totalRemaining = &rem
	}

	respondWithJSON(w, http.StatusOK, budgetResponse{
		TotalBudget:    weddingCfg.TotalBudget,
		TotalEstimated: totalEstimated,
		TotalActual:    totalActual,
		TotalRemaining: totalRemaining,
		Categories:     catResponses,
	})
}

// ListCategories GET /api/wedding/budget/categories
func (h *BudgetHandler) ListCategories(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	cursor, err := h.db.BudgetCategories().Find(ctx, bson.M{"tenantId": tenant.ID}, options.Find().SetSort(bson.D{{Key: "sortOrder", Value: 1}}))
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to list categories")
		return
	}
	defer cursor.Close(ctx)
	var cats []models.BudgetCategory
	cursor.All(ctx, &cats) //nolint:errcheck
	respondWithJSON(w, http.StatusOK, cats)
}

// CreateCategory POST /api/wedding/budget/categories
func (h *BudgetHandler) CreateCategory(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	var req struct {
		Name            string `json:"name"`
		AllocatedAmount int64  `json:"allocatedAmount"`
		SortOrder       int    `json:"sortOrder"`
		Notes           string `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	now := time.Now()
	cat := models.BudgetCategory{
		ID:              primitive.NewObjectID(),
		TenantID:        tenant.ID,
		Name:            req.Name,
		AllocatedAmount: req.AllocatedAmount,
		SortOrder:       req.SortOrder,
		Notes:           req.Notes,
		CreatedAt:       now,
		UpdatedAt:       now,
	}
	if err := validation.Validate(&cat); err != nil {
		respondWithError(w, http.StatusBadRequest, err.Error())
		return
	}
	if _, err := h.db.BudgetCategories().InsertOne(ctx, cat); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to create category")
		return
	}
	respondWithJSON(w, http.StatusCreated, cat)
}

// UpdateCategory PUT /api/wedding/budget/categories/:id
func (h *BudgetHandler) UpdateCategory(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	catID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid category ID")
		return
	}
	var req struct {
		Name            string `json:"name"`
		AllocatedAmount int64  `json:"allocatedAmount"`
		SortOrder       int    `json:"sortOrder"`
		Notes           string `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	if req.Name == "" {
		respondWithError(w, http.StatusBadRequest, "name is required")
		return
	}
	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	var updated models.BudgetCategory
	err = h.db.BudgetCategories().FindOneAndUpdate(
		ctx,
		bson.M{"_id": catID, "tenantId": tenant.ID},
		bson.M{"$set": bson.M{
			"name":            req.Name,
			"allocatedAmount": req.AllocatedAmount,
			"sortOrder":       req.SortOrder,
			"notes":           req.Notes,
			"updatedAt":       time.Now(),
		}},
		opts,
	).Decode(&updated)
	if err == mongo.ErrNoDocuments {
		respondWithError(w, http.StatusNotFound, "Category not found")
		return
	}
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to update category")
		return
	}
	respondWithJSON(w, http.StatusOK, updated)
}

// DeleteCategory DELETE /api/wedding/budget/categories/:id
// Rejects if items exist in this category.
func (h *BudgetHandler) DeleteCategory(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	catID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid category ID")
		return
	}
	count, _ := h.db.BudgetItems().CountDocuments(ctx, bson.M{"categoryId": catID, "tenantId": tenant.ID})
	if count > 0 {
		respondWithError(w, http.StatusConflict, "Cannot delete category with existing items")
		return
	}
	res, err := h.db.BudgetCategories().DeleteOne(ctx, bson.M{"_id": catID, "tenantId": tenant.ID})
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to delete category")
		return
	}
	if res.DeletedCount == 0 {
		respondWithError(w, http.StatusNotFound, "Category not found")
		return
	}
	respondWithJSON(w, http.StatusOK, map[string]string{"message": "Category deleted"})
}

// ListItems GET /api/wedding/budget/items — supports ?category_id=
func (h *BudgetHandler) ListItems(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	filter := bson.M{"tenantId": tenant.ID}
	if cid := r.URL.Query().Get("category_id"); cid != "" {
		if catID, err := primitive.ObjectIDFromHex(cid); err == nil {
			filter["categoryId"] = catID
		}
	}
	cursor, err := h.db.BudgetItems().Find(ctx, filter, options.Find().SetSort(bson.D{{Key: "name", Value: 1}}))
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to list items")
		return
	}
	defer cursor.Close(ctx)
	var items []models.BudgetItem
	cursor.All(ctx, &items) //nolint:errcheck
	respondWithJSON(w, http.StatusOK, items)
}

// CreateItem POST /api/wedding/budget/items
func (h *BudgetHandler) CreateItem(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	var req struct {
		CategoryID      string     `json:"categoryId"`
		Name            string     `json:"name"`
		EstimatedAmount int64      `json:"estimatedAmount"`
		ActualAmount    int64      `json:"actualAmount"`
		Paid            bool       `json:"paid"`
		DueDate         *time.Time `json:"dueDate"`
		Notes           string     `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	catID, err := primitive.ObjectIDFromHex(req.CategoryID)
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid categoryId")
		return
	}
	now := time.Now()
	item := models.BudgetItem{
		ID:              primitive.NewObjectID(),
		TenantID:        tenant.ID,
		CategoryID:      catID,
		Name:            req.Name,
		EstimatedAmount: req.EstimatedAmount,
		ActualAmount:    req.ActualAmount,
		Paid:            req.Paid,
		DueDate:         req.DueDate,
		Notes:           req.Notes,
		CreatedAt:       now,
		UpdatedAt:       now,
	}
	if err := validation.Validate(&item); err != nil {
		respondWithError(w, http.StatusBadRequest, err.Error())
		return
	}
	if _, err := h.db.BudgetItems().InsertOne(ctx, item); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to create item")
		return
	}
	respondWithJSON(w, http.StatusCreated, item)
}

// UpdateItem PUT /api/wedding/budget/items/:id
func (h *BudgetHandler) UpdateItem(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	itemID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid item ID")
		return
	}
	var req struct {
		Name            string     `json:"name"`
		EstimatedAmount int64      `json:"estimatedAmount"`
		ActualAmount    int64      `json:"actualAmount"`
		Paid            bool       `json:"paid"`
		DueDate         *time.Time `json:"dueDate"`
		Notes           string     `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	if req.Name == "" {
		respondWithError(w, http.StatusBadRequest, "name is required")
		return
	}
	setDoc := bson.M{
		"name":            req.Name,
		"estimatedAmount": req.EstimatedAmount,
		"actualAmount":    req.ActualAmount,
		"paid":            req.Paid,
		"notes":           req.Notes,
		"updatedAt":       time.Now(),
	}
	if req.DueDate != nil {
		setDoc["dueDate"] = req.DueDate
	}
	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	var updated models.BudgetItem
	err = h.db.BudgetItems().FindOneAndUpdate(
		ctx,
		bson.M{"_id": itemID, "tenantId": tenant.ID},
		bson.M{"$set": setDoc},
		opts,
	).Decode(&updated)
	if err == mongo.ErrNoDocuments {
		respondWithError(w, http.StatusNotFound, "Item not found")
		return
	}
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to update item")
		return
	}
	respondWithJSON(w, http.StatusOK, updated)
}

// DeleteItem DELETE /api/wedding/budget/items/:id — also deletes all quotes for the item
func (h *BudgetHandler) DeleteItem(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	itemID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid item ID")
		return
	}
	res, err := h.db.BudgetItems().DeleteOne(ctx, bson.M{"_id": itemID, "tenantId": tenant.ID})
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to delete item")
		return
	}
	if res.DeletedCount == 0 {
		respondWithError(w, http.StatusNotFound, "Item not found")
		return
	}
	h.db.Quotes().DeleteMany(ctx, bson.M{"budgetItemId": itemID, "tenantId": tenant.ID}) //nolint:errcheck
	respondWithJSON(w, http.StatusOK, map[string]string{"message": "Item deleted"})
}

// ListQuotes GET /api/wedding/budget/items/:id/quotes
func (h *BudgetHandler) ListQuotes(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	itemID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid item ID")
		return
	}
	cursor, err := h.db.Quotes().Find(ctx, bson.M{"budgetItemId": itemID, "tenantId": tenant.ID})
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to list quotes")
		return
	}
	defer cursor.Close(ctx)
	var quotes []models.Quote
	cursor.All(ctx, &quotes) //nolint:errcheck
	respondWithJSON(w, http.StatusOK, quotes)
}

// AddQuote POST /api/wedding/budget/items/:id/quotes
func (h *BudgetHandler) AddQuote(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	itemID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid item ID")
		return
	}
	var req struct {
		VendorID   string    `json:"vendorId"`
		Amount     int64     `json:"amount"`
		ReceivedAt time.Time `json:"receivedAt"`
		Notes      string    `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	now := time.Now()
	quote := models.Quote{
		ID:           primitive.NewObjectID(),
		TenantID:     tenant.ID,
		BudgetItemID: itemID,
		Amount:       req.Amount,
		ReceivedAt:   req.ReceivedAt,
		Notes:        req.Notes,
		CreatedAt:    now,
		UpdatedAt:    now,
	}
	if req.VendorID != "" {
		if vid, err := primitive.ObjectIDFromHex(req.VendorID); err == nil {
			quote.VendorID = &vid
		}
	}
	if quote.ReceivedAt.IsZero() {
		quote.ReceivedAt = now
	}
	if err := validation.Validate(&quote); err != nil {
		respondWithError(w, http.StatusBadRequest, err.Error())
		return
	}
	if _, err := h.db.Quotes().InsertOne(ctx, quote); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to add quote")
		return
	}
	respondWithJSON(w, http.StatusCreated, quote)
}

// UpdateQuote PUT /api/wedding/budget/quotes/:id
func (h *BudgetHandler) UpdateQuote(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	quoteID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid quote ID")
		return
	}
	var req struct {
		VendorID   string    `json:"vendorId"`
		Amount     int64     `json:"amount"`
		ReceivedAt time.Time `json:"receivedAt"`
		Notes      string    `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	setDoc := bson.M{
		"amount":    req.Amount,
		"notes":     req.Notes,
		"updatedAt": time.Now(),
	}
	if !req.ReceivedAt.IsZero() {
		setDoc["receivedAt"] = req.ReceivedAt
	}
	if req.VendorID != "" {
		if vid, err := primitive.ObjectIDFromHex(req.VendorID); err == nil {
			setDoc["vendorId"] = vid
		}
	}
	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	var updated models.Quote
	err = h.db.Quotes().FindOneAndUpdate(
		ctx,
		bson.M{"_id": quoteID, "tenantId": tenant.ID},
		bson.M{"$set": setDoc},
		opts,
	).Decode(&updated)
	if err == mongo.ErrNoDocuments {
		respondWithError(w, http.StatusNotFound, "Quote not found")
		return
	}
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to update quote")
		return
	}
	respondWithJSON(w, http.StatusOK, updated)
}

// DeleteQuote DELETE /api/wedding/budget/quotes/:id
// If the quote was selected, clears the item's estimatedAmount.
func (h *BudgetHandler) DeleteQuote(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	quoteID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid quote ID")
		return
	}

	var quote models.Quote
	if err := h.db.Quotes().FindOne(ctx, bson.M{"_id": quoteID, "tenantId": tenant.ID}).Decode(&quote); err == mongo.ErrNoDocuments {
		respondWithError(w, http.StatusNotFound, "Quote not found")
		return
	} else if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to fetch quote")
		return
	}

	if _, err := h.db.Quotes().DeleteOne(ctx, bson.M{"_id": quoteID}); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to delete quote")
		return
	}

	if quote.Selected {
		h.db.BudgetItems().UpdateOne(ctx, //nolint:errcheck
			bson.M{"_id": quote.BudgetItemID, "tenantId": tenant.ID},
			bson.M{"$set": bson.M{"estimatedAmount": int64(0), "updatedAt": time.Now()}},
		)
	}
	respondWithJSON(w, http.StatusOK, map[string]string{"message": "Quote deleted"})
}

// SelectQuote POST /api/wedding/budget/quotes/:id/select
// Atomically selects this quote, deselects all others for the same item,
// and updates the item's estimatedAmount.
func (h *BudgetHandler) SelectQuote(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	quoteID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid quote ID")
		return
	}

	var quote models.Quote
	if err := h.db.Quotes().FindOne(ctx, bson.M{"_id": quoteID, "tenantId": tenant.ID}).Decode(&quote); err == mongo.ErrNoDocuments {
		respondWithError(w, http.StatusNotFound, "Quote not found")
		return
	} else if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to fetch quote")
		return
	}

	now := time.Now()
	// Deselect all other quotes for this item
	h.db.Quotes().UpdateMany(ctx, //nolint:errcheck
		bson.M{"budgetItemId": quote.BudgetItemID, "tenantId": tenant.ID, "_id": bson.M{"$ne": quoteID}},
		bson.M{"$set": bson.M{"selected": false, "updatedAt": now}},
	)
	// Select this quote
	h.db.Quotes().UpdateOne(ctx, //nolint:errcheck
		bson.M{"_id": quoteID},
		bson.M{"$set": bson.M{"selected": true, "updatedAt": now}},
	)
	// Update item estimated amount
	h.db.BudgetItems().UpdateOne(ctx, //nolint:errcheck
		bson.M{"_id": quote.BudgetItemID, "tenantId": tenant.ID},
		bson.M{"$set": bson.M{"estimatedAmount": quote.Amount, "updatedAt": now}},
	)

	respondWithJSON(w, http.StatusOK, map[string]string{"message": "Quote selected"})
}
