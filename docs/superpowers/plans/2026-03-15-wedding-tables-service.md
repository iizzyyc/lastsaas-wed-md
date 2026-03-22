# Wedding Tables Service Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement TablesHandler covering table CRUD and group-to-table assignment with advisory capacity warnings.

**Architecture:** `TablesHandler` in `backend/internal/api/handlers/tables.go`. Group assignment checks current headcount against table capacity and includes an advisory `warning` field in the response when exceeded (non-fatal). Table delete does not cascade — the `tableId` reference on groups is cleared instead.

**Tech Stack:** Go 1.25, gorilla/mux, MongoDB driver

**Dependencies:** `2026-03-15-wedding-data-layer.md` and `2026-03-15-wedding-config-service.md` must be complete.

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Create | `backend/internal/api/handlers/tables.go` | Table CRUD + group assignment |
| Modify | `backend/cmd/server/main.go` | Register table routes on existing weddingAPI subrouter |

---

## Chunk 1: Tables Handler

### Task 1: Write TablesHandler

**Files:**
- Create: `backend/internal/api/handlers/tables.go`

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

type TablesHandler struct {
	db     *db.MongoDB
	syslog *syslog.Logger
}

func NewTablesHandler(database *db.MongoDB, sysLogger *syslog.Logger) *TablesHandler {
	return &TablesHandler{db: database, syslog: sysLogger}
}

// ListTables GET /api/wedding/tables
func (h *TablesHandler) ListTables(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}

	cursor, err := h.db.WeddingTables().Find(ctx, bson.M{"tenantId": tenant.ID}, options.Find().SetSort(bson.D{{Key: "name", Value: 1}}))
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to list tables")
		return
	}
	defer cursor.Close(ctx)

	var tables []models.Table
	if err := cursor.All(ctx, &tables); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to decode tables")
		return
	}
	respondWithJSON(w, http.StatusOK, tables)
}

// CreateTable POST /api/wedding/tables
func (h *TablesHandler) CreateTable(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}

	var req struct {
		Name     string `json:"name"`
		Capacity int    `json:"capacity"`
		Notes    string `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	now := time.Now()
	table := models.Table{
		ID:        primitive.NewObjectID(),
		TenantID:  tenant.ID,
		Name:      req.Name,
		Capacity:  req.Capacity,
		Notes:     req.Notes,
		CreatedAt: now,
		UpdatedAt: now,
	}
	if err := validation.Validate(&table); err != nil {
		respondWithError(w, http.StatusBadRequest, err.Error())
		return
	}

	if _, err := h.db.WeddingTables().InsertOne(ctx, table); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to create table")
		return
	}
	respondWithJSON(w, http.StatusCreated, table)
}

// UpdateTable PUT /api/wedding/tables/:id
func (h *TablesHandler) UpdateTable(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	tableID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid table ID")
		return
	}

	var req struct {
		Name     string `json:"name"`
		Capacity int    `json:"capacity"`
		Notes    string `json:"notes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	if req.Name == "" {
		respondWithError(w, http.StatusBadRequest, "name is required")
		return
	}
	if req.Capacity < 1 {
		respondWithError(w, http.StatusBadRequest, "capacity must be at least 1")
		return
	}

	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	var updated models.Table
	err = h.db.WeddingTables().FindOneAndUpdate(
		ctx,
		bson.M{"_id": tableID, "tenantId": tenant.ID},
		bson.M{"$set": bson.M{
			"name":      req.Name,
			"capacity":  req.Capacity,
			"notes":     req.Notes,
			"updatedAt": time.Now(),
		}},
		opts,
	).Decode(&updated)
	if err == mongo.ErrNoDocuments {
		respondWithError(w, http.StatusNotFound, "Table not found")
		return
	}
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to update table")
		return
	}
	respondWithJSON(w, http.StatusOK, updated)
}

// DeleteTable DELETE /api/wedding/tables/:id
// Clears tableId on any guest groups assigned to this table.
func (h *TablesHandler) DeleteTable(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	tenant, ok := middleware.GetTenantFromContext(ctx)
	if !ok {
		respondWithError(w, http.StatusUnauthorized, "No tenant context")
		return
	}
	tableID, err := primitive.ObjectIDFromHex(mux.Vars(r)["id"])
	if err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid table ID")
		return
	}

	res, err := h.db.WeddingTables().DeleteOne(ctx, bson.M{"_id": tableID, "tenantId": tenant.ID})
	if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to delete table")
		return
	}
	if res.DeletedCount == 0 {
		respondWithError(w, http.StatusNotFound, "Table not found")
		return
	}

	// Clear tableId reference on groups that were assigned to this table
	h.db.GuestGroups().UpdateMany(ctx, //nolint:errcheck
		bson.M{"tableId": tableID, "tenantId": tenant.ID},
		bson.M{"$unset": bson.M{"tableId": ""}, "$set": bson.M{"updatedAt": time.Now()}},
	)

	respondWithJSON(w, http.StatusOK, map[string]string{"message": "Table deleted"})
}

// AssignGroupToTable PUT /api/wedding/groups/:id/table
// Body: { "tableId": "<id>" } to assign, { "tableId": null } to unassign.
// Returns advisory warning if capacity is exceeded.
func (h *TablesHandler) AssignGroupToTable(w http.ResponseWriter, r *http.Request) {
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
		TableID *string `json:"tableId"` // null = unassign
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondWithError(w, http.StatusBadRequest, "Invalid request body")
		return
	}

	// Verify group exists
	var group models.GuestGroup
	if err := h.db.GuestGroups().FindOne(ctx, bson.M{"_id": groupID, "tenantId": tenant.ID}).Decode(&group); err == mongo.ErrNoDocuments {
		respondWithError(w, http.StatusNotFound, "Group not found")
		return
	} else if err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to fetch group")
		return
	}

	var warning string
	var setDoc bson.M

	if req.TableID == nil || *req.TableID == "" {
		// Unassign
		setDoc = bson.M{"$unset": bson.M{"tableId": ""}, "$set": bson.M{"updatedAt": time.Now()}}
	} else {
		tableID, err := primitive.ObjectIDFromHex(*req.TableID)
		if err != nil {
			respondWithError(w, http.StatusBadRequest, "Invalid tableId")
			return
		}
		// Verify table exists
		var table models.Table
		if err := h.db.WeddingTables().FindOne(ctx, bson.M{"_id": tableID, "tenantId": tenant.ID}).Decode(&table); err == mongo.ErrNoDocuments {
			respondWithError(w, http.StatusNotFound, "Table not found")
			return
		} else if err != nil {
			respondWithError(w, http.StatusInternalServerError, "Failed to fetch table")
			return
		}

		// Count guests in all groups currently assigned to this table
		cursor, _ := h.db.GuestGroups().Find(ctx, bson.M{"tableId": tableID, "tenantId": tenant.ID, "_id": bson.M{"$ne": groupID}})
		var assignedGroups []models.GuestGroup
		cursor.All(ctx, &assignedGroups) //nolint:errcheck
		cursor.Close(ctx)

		assignedGroupIDs := make([]primitive.ObjectID, len(assignedGroups))
		for i, ag := range assignedGroups {
			assignedGroupIDs[i] = ag.ID
		}

		existingCount, _ := h.db.Guests().CountDocuments(ctx, bson.M{"groupId": bson.M{"$in": assignedGroupIDs}, "tenantId": tenant.ID})
		newGroupCount, _ := h.db.Guests().CountDocuments(ctx, bson.M{"groupId": groupID, "tenantId": tenant.ID})
		total := existingCount + newGroupCount
		if total > int64(table.Capacity) {
			warning = "Assigning this group exceeds the table capacity"
		}

		setDoc = bson.M{"$set": bson.M{"tableId": tableID, "updatedAt": time.Now()}}
	}

	var updated models.GuestGroup
	opts := options.FindOneAndUpdate().SetReturnDocument(options.After)
	if err := h.db.GuestGroups().FindOneAndUpdate(ctx, bson.M{"_id": groupID, "tenantId": tenant.ID}, setDoc, opts).Decode(&updated); err != nil {
		respondWithError(w, http.StatusInternalServerError, "Failed to assign table")
		return
	}

	type assignResponse struct {
		Group   models.GuestGroup `json:"group"`
		Warning string            `json:"warning,omitempty"`
	}
	respondWithJSON(w, http.StatusOK, assignResponse{Group: updated, Warning: warning})
}
```

- [ ] **Step 2: Build**

```bash
cd backend && go build ./internal/api/handlers/...
```
Expected: no output

- [ ] **Step 3: Commit**

```bash
git add backend/internal/api/handlers/tables.go
git commit -m "feat(wedding): add TablesHandler with table CRUD and group-to-table assignment"
```

---

## Chunk 2: Route Registration

### Task 2: Register table routes in main.go

**Files:**
- Modify: `backend/cmd/server/main.go`

- [ ] **Step 1: Instantiate TablesHandler**

```go
	tablesHandler := handlers.NewTablesHandler(database, sysLogger)
```

- [ ] **Step 2: Register routes on the existing `weddingAPI` subrouter**

```go
	// Table routes (admin+)
	weddingAPI.HandleFunc("/tables", tablesHandler.ListTables).Methods("GET")
	weddingAPI.HandleFunc("/tables", tablesHandler.CreateTable).Methods("POST")
	weddingAPI.HandleFunc("/tables/{id}", tablesHandler.UpdateTable).Methods("PUT")
	weddingAPI.HandleFunc("/tables/{id}", tablesHandler.DeleteTable).Methods("DELETE")

	// Group-table assignment (admin+) — PUT /api/wedding/groups/:id/table
	weddingAPI.HandleFunc("/groups/{id}/table", tablesHandler.AssignGroupToTable).Methods("PUT")
```

- [ ] **Step 3: Build**

```bash
cd backend && go build ./...
```
Expected: no output

- [ ] **Step 4: Commit**

```bash
git add backend/cmd/server/main.go
git commit -m "feat(wedding): register table routes in main.go"
```

---

## Final Verification

- [ ] **Full build**

```bash
cd backend && go build ./...
```
Expected: no output
