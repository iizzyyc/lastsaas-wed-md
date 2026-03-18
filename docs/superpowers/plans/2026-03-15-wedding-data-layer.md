# Wedding App — Data Layer Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create all wedding app data models, MongoDB collection helpers, index definitions, JSON schema validators, and custom validation registrations.

**Architecture:** All models live in a single `backend/internal/models/wedding.go` file. DB collection methods and indexes are added to `mongodb.go`. MongoDB JSON schema functions are added to `schema.go`. Two custom validators (`valid_vendor_status`, `valid_attending_status`) are registered in `validate.go`.

**Tech Stack:** Go 1.25, go-playground/validator v10, MongoDB driver v1, bson

**Dependencies:** None — this plan must be completed before any wedding service plans.

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Create | `backend/internal/models/wedding.go` | All 8 wedding model structs + enums |
| Modify | `backend/internal/db/mongodb.go` | 8 new collection helpers + 8 index blocks |
| Modify | `backend/internal/db/schema.go` | 8 new schema functions + AllSchemas entries |
| Modify | `backend/internal/validation/validate.go` | 2 new custom validators |
| Modify | `backend/internal/validation/validate_test.go` | Tests for new models |

---

## Chunk 1: Models + Custom Validators

### Task 1: Create wedding models file

**Files:**
- Create: `backend/internal/models/wedding.go`

- [ ] **Step 1: Write the file**

```go
package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

// ── Section types ─────────────────────────────────────────────────────────────

type SectionType string

const (
	SectionHero     SectionType = "hero"
	SectionStory    SectionType = "story"
	SectionGallery  SectionType = "gallery"
	SectionParty    SectionType = "party"
	SectionSchedule SectionType = "schedule"
	SectionRegistry SectionType = "registry"
	SectionRSVP     SectionType = "rsvp"
)

type GalleryPhoto struct {
	URL     string `json:"url" bson:"url"`
	Caption string `json:"caption" bson:"caption"`
}

type PartyMember struct {
	Name     string `json:"name" bson:"name"`
	Title    string `json:"title" bson:"title"`
	PhotoURL string `json:"photoUrl" bson:"photoUrl"`
	Role     string `json:"role" bson:"role"` // bride_side, groom_side, both
}

type ScheduleEvent struct {
	Time        string `json:"time" bson:"time"`
	Title       string `json:"title" bson:"title"`
	Description string `json:"description" bson:"description"`
	Location    string `json:"location" bson:"location"`
}

type RegistryLink struct {
	Label string `json:"label" bson:"label"`
	URL   string `json:"url" bson:"url"`
}

type SectionContent struct {
	// hero
	Subtitle string `json:"subtitle,omitempty" bson:"subtitle,omitempty"`
	// story
	Text     string `json:"text,omitempty" bson:"text,omitempty"`
	PhotoURL string `json:"photoUrl,omitempty" bson:"photoUrl,omitempty"`
	// gallery
	Photos []GalleryPhoto `json:"photos,omitempty" bson:"photos,omitempty"`
	// party
	Members []PartyMember `json:"members,omitempty" bson:"members,omitempty"`
	// schedule
	Events []ScheduleEvent `json:"events,omitempty" bson:"events,omitempty"`
	// registry
	Links []RegistryLink `json:"links,omitempty" bson:"links,omitempty"`
	// rsvp
	CTAText string `json:"ctaText,omitempty" bson:"ctaText,omitempty"`
}

type SectionConfig struct {
	Type    SectionType    `json:"type" bson:"type" validate:"required,oneof=hero story gallery party schedule registry rsvp"`
	Enabled bool           `json:"enabled" bson:"enabled"`
	Content SectionContent `json:"content" bson:"content"`
}

type RSVPFieldConfig struct {
	Field    string `json:"field" bson:"field" validate:"required,oneof=attending meal dietary plus_one song_request note_to_couple custom"`
	Enabled  bool   `json:"enabled" bson:"enabled"`
	Required bool   `json:"required" bson:"required"`
	Label    string `json:"label" bson:"label" validate:"max=100"`
	Key      string `json:"key" bson:"key" validate:"max=100"`
}

// ── WeddingConfig (singleton per tenant) ─────────────────────────────────────

type WeddingTheme string

const (
	ThemeDarkElegant    WeddingTheme = "dark_elegant"
	ThemeLightRomantic  WeddingTheme = "light_romantic"
	ThemeMinimal        WeddingTheme = "minimal"
)

type WeddingConfig struct {
	ID           primitive.ObjectID `json:"id" bson:"_id,omitempty"`
	TenantID     primitive.ObjectID `json:"tenantId" bson:"tenantId" validate:"required"`
	Title        string             `json:"title" bson:"title" validate:"required,min=1,max=200"`
	Date         time.Time          `json:"date" bson:"date"`
	VenueName    string             `json:"venueName" bson:"venueName" validate:"max=300"`
	VenueAddress string             `json:"venueAddress" bson:"venueAddress" validate:"max=500"`
	HeroImageURL string             `json:"heroImageUrl" bson:"heroImageUrl" validate:"max=2000"`
	DressCode    string             `json:"dressCode" bson:"dressCode" validate:"max=200"`
	CustomDomain string             `json:"customDomain" bson:"customDomain" validate:"max=253"`
	TotalBudget  int64              `json:"totalBudget" bson:"totalBudget" validate:"min=0"`
	Sections     []SectionConfig    `json:"sections" bson:"sections"`
	RSVPFields   []RSVPFieldConfig  `json:"rsvpFields" bson:"rsvpFields"`
	RSVPLocked   bool               `json:"rsvpLocked" bson:"rsvpLocked"`
	Theme        WeddingTheme       `json:"theme" bson:"theme" validate:"omitempty,oneof=dark_elegant light_romantic minimal"`
	CreatedAt    time.Time          `json:"createdAt" bson:"createdAt" validate:"required"`
	UpdatedAt    time.Time          `json:"updatedAt" bson:"updatedAt" validate:"required"`
}

// ── BudgetCategory ────────────────────────────────────────────────────────────

type BudgetCategory struct {
	ID              primitive.ObjectID `json:"id" bson:"_id,omitempty"`
	TenantID        primitive.ObjectID `json:"tenantId" bson:"tenantId" validate:"required"`
	Name            string             `json:"name" bson:"name" validate:"required,min=1,max=200"`
	AllocatedAmount int64              `json:"allocatedAmount" bson:"allocatedAmount" validate:"min=0"`
	SortOrder       int                `json:"sortOrder" bson:"sortOrder"`
	Notes           string             `json:"notes" bson:"notes" validate:"max=2000"`
	CreatedAt       time.Time          `json:"createdAt" bson:"createdAt" validate:"required"`
	UpdatedAt       time.Time          `json:"updatedAt" bson:"updatedAt" validate:"required"`
}

// ── BudgetItem ────────────────────────────────────────────────────────────────

type BudgetItem struct {
	ID              primitive.ObjectID `json:"id" bson:"_id,omitempty"`
	TenantID        primitive.ObjectID `json:"tenantId" bson:"tenantId" validate:"required"`
	CategoryID      primitive.ObjectID `json:"categoryId" bson:"categoryId" validate:"required"`
	Name            string             `json:"name" bson:"name" validate:"required,min=1,max=300"`
	EstimatedAmount int64              `json:"estimatedAmount" bson:"estimatedAmount" validate:"min=0"`
	ActualAmount    int64              `json:"actualAmount" bson:"actualAmount" validate:"min=0"`
	Paid            bool               `json:"paid" bson:"paid"`
	DueDate         *time.Time         `json:"dueDate,omitempty" bson:"dueDate,omitempty"`
	Notes           string             `json:"notes" bson:"notes" validate:"max=2000"`
	CreatedAt       time.Time          `json:"createdAt" bson:"createdAt" validate:"required"`
	UpdatedAt       time.Time          `json:"updatedAt" bson:"updatedAt" validate:"required"`
}

// ── Quote ─────────────────────────────────────────────────────────────────────

type Quote struct {
	ID           primitive.ObjectID  `json:"id" bson:"_id,omitempty"`
	TenantID     primitive.ObjectID  `json:"tenantId" bson:"tenantId" validate:"required"`
	BudgetItemID primitive.ObjectID  `json:"budgetItemId" bson:"budgetItemId" validate:"required"`
	VendorID     *primitive.ObjectID `json:"vendorId,omitempty" bson:"vendorId,omitempty"`
	Amount       int64               `json:"amount" bson:"amount" validate:"min=0"`
	Selected     bool                `json:"selected" bson:"selected"`
	ReceivedAt   time.Time           `json:"receivedAt" bson:"receivedAt"`
	Notes        string              `json:"notes" bson:"notes" validate:"max=2000"`
	CreatedAt    time.Time           `json:"createdAt" bson:"createdAt" validate:"required"`
	UpdatedAt    time.Time           `json:"updatedAt" bson:"updatedAt" validate:"required"`
}

// ── Vendor ────────────────────────────────────────────────────────────────────

type VendorStatus string

const (
	VendorResearching     VendorStatus = "Researching"
	VendorContacted       VendorStatus = "Contacted"
	VendorQuoted          VendorStatus = "Quoted"
	VendorBooked          VendorStatus = "Booked"
	VendorDepositPaid     VendorStatus = "Deposit Paid"
	VendorContractSigned  VendorStatus = "Contract Signed"
	VendorFinalPaymentDue VendorStatus = "Final Payment Due"
	VendorPaidInFull      VendorStatus = "Paid in Full"
)

func ValidVendorStatus(s VendorStatus) bool {
	switch s {
	case VendorResearching, VendorContacted, VendorQuoted, VendorBooked,
		VendorDepositPaid, VendorContractSigned, VendorFinalPaymentDue, VendorPaidInFull:
		return true
	}
	return false
}

type Vendor struct {
	ID               primitive.ObjectID `json:"id" bson:"_id,omitempty"`
	TenantID         primitive.ObjectID `json:"tenantId" bson:"tenantId" validate:"required"`
	Name             string             `json:"name" bson:"name" validate:"required,min=1,max=300"`
	Category         string             `json:"category" bson:"category" validate:"max=100"`
	ContactName      string             `json:"contactName" bson:"contactName" validate:"max=200"`
	ContactEmail     string             `json:"contactEmail" bson:"contactEmail" validate:"omitempty,email"`
	ContactPhone     string             `json:"contactPhone" bson:"contactPhone" validate:"max=50"`
	WebsiteURL       string             `json:"websiteUrl" bson:"websiteUrl" validate:"max=2000"`
	Status           VendorStatus       `json:"status" bson:"status" validate:"required,valid_vendor_status"`
	DepositPaidAt    *time.Time         `json:"depositPaidAt,omitempty" bson:"depositPaidAt,omitempty"`
	ContractSignedAt *time.Time         `json:"contractSignedAt,omitempty" bson:"contractSignedAt,omitempty"`
	FinalPaymentDue  *time.Time         `json:"finalPaymentDue,omitempty" bson:"finalPaymentDue,omitempty"`
	FinalPaidAt      *time.Time         `json:"finalPaidAt,omitempty" bson:"finalPaidAt,omitempty"`
	Notes            string             `json:"notes" bson:"notes" validate:"max=2000"`
	CreatedAt        time.Time          `json:"createdAt" bson:"createdAt" validate:"required"`
	UpdatedAt        time.Time          `json:"updatedAt" bson:"updatedAt" validate:"required"`
}

// ── Table ─────────────────────────────────────────────────────────────────────

type Table struct {
	ID        primitive.ObjectID `json:"id" bson:"_id,omitempty"`
	TenantID  primitive.ObjectID `json:"tenantId" bson:"tenantId" validate:"required"`
	Name      string             `json:"name" bson:"name" validate:"required,min=1,max=200"`
	Capacity  int                `json:"capacity" bson:"capacity" validate:"required,min=1"`
	Notes     string             `json:"notes" bson:"notes" validate:"max=2000"`
	CreatedAt time.Time          `json:"createdAt" bson:"createdAt" validate:"required"`
	UpdatedAt time.Time          `json:"updatedAt" bson:"updatedAt" validate:"required"`
}

// ── GuestGroup ────────────────────────────────────────────────────────────────

type GuestGroup struct {
	ID              primitive.ObjectID  `json:"id" bson:"_id,omitempty"`
	TenantID        primitive.ObjectID  `json:"tenantId" bson:"tenantId" validate:"required"`
	Name            string              `json:"name" bson:"name" validate:"required,min=1,max=300"`
	PrimaryEmail    string              `json:"primaryEmail" bson:"primaryEmail" validate:"required,email"`
	RSVPTokenHash   string              `json:"-" bson:"rsvpTokenHash,omitempty"`
	TokenExpiresAt  *time.Time          `json:"tokenExpiresAt,omitempty" bson:"tokenExpiresAt,omitempty"`
	InviteSentAt    *time.Time          `json:"inviteSentAt,omitempty" bson:"inviteSentAt,omitempty"`
	TableID         *primitive.ObjectID `json:"tableId,omitempty" bson:"tableId,omitempty"`
	RSVPSubmittedAt *time.Time          `json:"rsvpSubmittedAt,omitempty" bson:"rsvpSubmittedAt,omitempty"`
	Notes           string              `json:"notes" bson:"notes" validate:"max=2000"`
	CreatedAt       time.Time           `json:"createdAt" bson:"createdAt" validate:"required"`
	UpdatedAt       time.Time           `json:"updatedAt" bson:"updatedAt" validate:"required"`
}

// ── Guest ─────────────────────────────────────────────────────────────────────

type AttendingStatus string

const (
	AttendingYes     AttendingStatus = "yes"
	AttendingNo      AttendingStatus = "no"
	AttendingPending AttendingStatus = "pending"
)

type Guest struct {
	ID                  primitive.ObjectID `json:"id" bson:"_id,omitempty"`
	TenantID            primitive.ObjectID `json:"tenantId" bson:"tenantId" validate:"required"`
	GroupID             primitive.ObjectID `json:"groupId" bson:"groupId" validate:"required"`
	FirstName           string             `json:"firstName" bson:"firstName" validate:"required,min=1,max=100"`
	LastName            string             `json:"lastName" bson:"lastName" validate:"max=100"`
	Email               string             `json:"email" bson:"email" validate:"omitempty,email"`
	IsPrimary           bool               `json:"isPrimary" bson:"isPrimary"`
	IsPlusOne           bool               `json:"isPlusOne" bson:"isPlusOne"`
	Attending           AttendingStatus    `json:"attending" bson:"attending" validate:"required,oneof=yes no pending"`
	MealPreference      string             `json:"mealPreference" bson:"mealPreference" validate:"max=200"`
	DietaryRestrictions string             `json:"dietaryRestrictions" bson:"dietaryRestrictions" validate:"max=500"`
	SongRequest         string             `json:"songRequest" bson:"songRequest" validate:"max=500"`
	NoteToCouple        string             `json:"noteToCouple" bson:"noteToCouple" validate:"max=2000"`
	RSVPResponses       map[string]any     `json:"rsvpResponses,omitempty" bson:"rsvpResponses,omitempty"`
	CreatedAt           time.Time          `json:"createdAt" bson:"createdAt" validate:"required"`
	UpdatedAt           time.Time          `json:"updatedAt" bson:"updatedAt" validate:"required"`
}
```

- [ ] **Step 2: Build to verify no syntax errors**

```bash
cd backend && go build ./internal/models/...
```
Expected: no output (success)

- [ ] **Step 3: Commit**

```bash
git add backend/internal/models/wedding.go
git commit -m "feat(wedding): add wedding data models"
```

---

### Task 2: Register custom validators

**Files:**
- Modify: `backend/internal/validation/validate.go`

- [ ] **Step 1: Add `valid_vendor_status` registration to the `init()` function**

Add after the existing `valid_logo_mode` registration (before the closing `}`):

```go
	v.RegisterValidation("valid_vendor_status", func(fl validator.FieldLevel) bool {
		return models.ValidVendorStatus(models.VendorStatus(fl.Field().String()))
	})
```

- [ ] **Step 2: Build**

```bash
cd backend && go build ./internal/validation/...
```
Expected: no output

- [ ] **Step 3: Commit**

```bash
git add backend/internal/validation/validate.go
git commit -m "feat(wedding): register valid_vendor_status custom validator"
```

---

### Task 3: Write validation tests for wedding models

**Files:**
- Modify: `backend/internal/validation/validate_test.go`

- [ ] **Step 1: Write the failing tests**

Append to `validate_test.go`:

```go
// ── WeddingConfig ─────────────────────────────────────────────────────────────

func validWeddingConfig() models.WeddingConfig {
	return models.WeddingConfig{
		TenantID:  primitive.NewObjectID(),
		Title:     "Sarah & John",
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
}

func TestValidate_ValidWeddingConfig(t *testing.T) {
	wc := validWeddingConfig()
	if err := Validate(&wc); err != nil {
		t.Errorf("expected valid wedding config to pass: %v", err)
	}
}

func TestValidate_WeddingConfigMissingTitle(t *testing.T) {
	wc := validWeddingConfig()
	wc.Title = ""
	if err := Validate(&wc); err == nil {
		t.Fatal("expected validation error for missing title")
	}
}

func TestValidate_WeddingConfigInvalidTheme(t *testing.T) {
	wc := validWeddingConfig()
	wc.Theme = "neon_chaos"
	if err := Validate(&wc); err == nil {
		t.Fatal("expected validation error for invalid theme")
	}
}

func TestValidate_WeddingConfigNegativeBudget(t *testing.T) {
	wc := validWeddingConfig()
	wc.TotalBudget = -1
	if err := Validate(&wc); err == nil {
		t.Fatal("expected validation error for negative budget")
	}
}

// ── BudgetCategory ────────────────────────────────────────────────────────────

func validBudgetCategory() models.BudgetCategory {
	return models.BudgetCategory{
		TenantID:  primitive.NewObjectID(),
		Name:      "Catering",
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
}

func TestValidate_ValidBudgetCategory(t *testing.T) {
	bc := validBudgetCategory()
	if err := Validate(&bc); err != nil {
		t.Errorf("expected valid budget category to pass: %v", err)
	}
}

func TestValidate_BudgetCategoryMissingName(t *testing.T) {
	bc := validBudgetCategory()
	bc.Name = ""
	if err := Validate(&bc); err == nil {
		t.Fatal("expected validation error for missing name")
	}
}

func TestValidate_BudgetCategoryNegativeAllocation(t *testing.T) {
	bc := validBudgetCategory()
	bc.AllocatedAmount = -100
	if err := Validate(&bc); err == nil {
		t.Fatal("expected validation error for negative allocated amount")
	}
}

// ── BudgetItem ────────────────────────────────────────────────────────────────

func validBudgetItem() models.BudgetItem {
	return models.BudgetItem{
		TenantID:   primitive.NewObjectID(),
		CategoryID: primitive.NewObjectID(),
		Name:       "Main reception catering",
		CreatedAt:  time.Now(),
		UpdatedAt:  time.Now(),
	}
}

func TestValidate_ValidBudgetItem(t *testing.T) {
	bi := validBudgetItem()
	if err := Validate(&bi); err != nil {
		t.Errorf("expected valid budget item to pass: %v", err)
	}
}

func TestValidate_BudgetItemMissingName(t *testing.T) {
	bi := validBudgetItem()
	bi.Name = ""
	if err := Validate(&bi); err == nil {
		t.Fatal("expected validation error for missing name")
	}
}

// ── Quote ─────────────────────────────────────────────────────────────────────

func validQuote() models.Quote {
	return models.Quote{
		TenantID:     primitive.NewObjectID(),
		BudgetItemID: primitive.NewObjectID(),
		Amount:       500000,
		CreatedAt:    time.Now(),
		UpdatedAt:    time.Now(),
	}
}

func TestValidate_ValidQuote(t *testing.T) {
	q := validQuote()
	if err := Validate(&q); err != nil {
		t.Errorf("expected valid quote to pass: %v", err)
	}
}

func TestValidate_QuoteNegativeAmount(t *testing.T) {
	q := validQuote()
	q.Amount = -1
	if err := Validate(&q); err == nil {
		t.Fatal("expected validation error for negative amount")
	}
}

// ── Vendor ────────────────────────────────────────────────────────────────────

func validVendor() models.Vendor {
	return models.Vendor{
		TenantID:  primitive.NewObjectID(),
		Name:      "Fancy Flowers Co",
		Status:    models.VendorResearching,
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
}

func TestValidate_ValidVendor(t *testing.T) {
	v := validVendor()
	if err := Validate(&v); err != nil {
		t.Errorf("expected valid vendor to pass: %v", err)
	}
}

func TestValidate_VendorMissingName(t *testing.T) {
	v := validVendor()
	v.Name = ""
	if err := Validate(&v); err == nil {
		t.Fatal("expected validation error for missing vendor name")
	}
}

func TestValidate_VendorInvalidStatus(t *testing.T) {
	v := validVendor()
	v.Status = "Ghosted"
	if err := Validate(&v); err == nil {
		t.Fatal("expected validation error for invalid vendor status")
	}
}

func TestValidate_VendorInvalidEmail(t *testing.T) {
	v := validVendor()
	v.ContactEmail = "not-an-email"
	if err := Validate(&v); err == nil {
		t.Fatal("expected validation error for invalid vendor contact email")
	}
}

// ── Table ─────────────────────────────────────────────────────────────────────

func validTable() models.Table {
	return models.Table{
		TenantID:  primitive.NewObjectID(),
		Name:      "Table 1",
		Capacity:  8,
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
}

func TestValidate_ValidTable(t *testing.T) {
	tbl := validTable()
	if err := Validate(&tbl); err != nil {
		t.Errorf("expected valid table to pass: %v", err)
	}
}

func TestValidate_TableZeroCapacity(t *testing.T) {
	tbl := validTable()
	tbl.Capacity = 0
	if err := Validate(&tbl); err == nil {
		t.Fatal("expected validation error for zero capacity")
	}
}

// ── GuestGroup ────────────────────────────────────────────────────────────────

func validGuestGroup() models.GuestGroup {
	return models.GuestGroup{
		TenantID:     primitive.NewObjectID(),
		Name:         "The Smith Family",
		PrimaryEmail: "smith@example.com",
		CreatedAt:    time.Now(),
		UpdatedAt:    time.Now(),
	}
}

func TestValidate_ValidGuestGroup(t *testing.T) {
	gg := validGuestGroup()
	if err := Validate(&gg); err != nil {
		t.Errorf("expected valid guest group to pass: %v", err)
	}
}

func TestValidate_GuestGroupInvalidEmail(t *testing.T) {
	gg := validGuestGroup()
	gg.PrimaryEmail = "not-an-email"
	if err := Validate(&gg); err == nil {
		t.Fatal("expected validation error for invalid primary email")
	}
}

func TestValidate_GuestGroupMissingName(t *testing.T) {
	gg := validGuestGroup()
	gg.Name = ""
	if err := Validate(&gg); err == nil {
		t.Fatal("expected validation error for missing group name")
	}
}

// ── Guest ─────────────────────────────────────────────────────────────────────

func validGuest() models.Guest {
	return models.Guest{
		TenantID:  primitive.NewObjectID(),
		GroupID:   primitive.NewObjectID(),
		FirstName: "Jane",
		Attending: models.AttendingPending,
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
}

func TestValidate_ValidGuest(t *testing.T) {
	g := validGuest()
	if err := Validate(&g); err != nil {
		t.Errorf("expected valid guest to pass: %v", err)
	}
}

func TestValidate_GuestMissingFirstName(t *testing.T) {
	g := validGuest()
	g.FirstName = ""
	if err := Validate(&g); err == nil {
		t.Fatal("expected validation error for missing first name")
	}
}

func TestValidate_GuestInvalidAttending(t *testing.T) {
	g := validGuest()
	g.Attending = "maybe"
	if err := Validate(&g); err == nil {
		t.Fatal("expected validation error for invalid attending status")
	}
}

func TestValidate_GuestInvalidEmail(t *testing.T) {
	g := validGuest()
	g.Email = "bad"
	if err := Validate(&g); err == nil {
		t.Fatal("expected validation error for invalid guest email")
	}
}
```

- [ ] **Step 2: Run tests — expect failures (models not validated yet, but struct exists)**

```bash
cd backend && go test ./internal/validation/... -v -run "TestValidate_Valid|TestValidate_Wedding|TestValidate_Budget|TestValidate_Quote|TestValidate_Vendor|TestValidate_Table|TestValidate_Guest"
```
Expected: FAIL — `valid_vendor_status` not registered yet (done next step), or compile errors if imports missing

- [ ] **Step 3: Add missing import to validate_test.go if needed**

If `primitive` import is missing, add `"go.mongodb.org/mongo-driver/bson/primitive"` to the test file imports.

- [ ] **Step 4: Run tests — expect PASS after custom validator registered**

```bash
cd backend && go test ./internal/validation/... -v
```
Expected: all PASS

- [ ] **Step 5: Commit**

```bash
git add backend/internal/validation/validate_test.go
git commit -m "test(wedding): add validation tests for all wedding models"
```

---

## Chunk 2: DB Collections + Indexes + MongoDB Schemas

### Task 4: Add collection helpers to mongodb.go

**Files:**
- Modify: `backend/internal/db/mongodb.go`

- [ ] **Step 1: Add 8 collection helper methods**

Append before the final `}` of the file (after the last existing collection method):

```go
func (m *MongoDB) WeddingConfigs() *mongo.Collection {
	return m.Database.Collection("wedding_configs")
}

func (m *MongoDB) BudgetCategories() *mongo.Collection {
	return m.Database.Collection("budget_categories")
}

func (m *MongoDB) BudgetItems() *mongo.Collection {
	return m.Database.Collection("budget_items")
}

func (m *MongoDB) Quotes() *mongo.Collection {
	return m.Database.Collection("quotes")
}

func (m *MongoDB) Vendors() *mongo.Collection {
	return m.Database.Collection("vendors")
}

func (m *MongoDB) WeddingTables() *mongo.Collection {
	return m.Database.Collection("wedding_tables")
}

func (m *MongoDB) GuestGroups() *mongo.Collection {
	return m.Database.Collection("guest_groups")
}

func (m *MongoDB) Guests() *mongo.Collection {
	return m.Database.Collection("guests")
}
```

- [ ] **Step 2: Add index definitions inside `ensureIndexes()`**

Find the `indexes := []struct{...}{` slice in `ensureIndexes()`. Add the following entries before the closing `}` of the slice:

```go
		{
			"wedding_configs",
			[]mongo.IndexModel{
				{Keys: bson.D{{Key: "tenantId", Value: 1}}, Options: options.Index().SetUnique(true)},
			},
		},
		{
			"budget_categories",
			[]mongo.IndexModel{
				{Keys: bson.D{{Key: "tenantId", Value: 1}}},
				{Keys: bson.D{{Key: "tenantId", Value: 1}, {Key: "sortOrder", Value: 1}}},
			},
		},
		{
			"budget_items",
			[]mongo.IndexModel{
				{Keys: bson.D{{Key: "tenantId", Value: 1}}},
				{Keys: bson.D{{Key: "tenantId", Value: 1}, {Key: "categoryId", Value: 1}}},
			},
		},
		{
			"quotes",
			[]mongo.IndexModel{
				{Keys: bson.D{{Key: "tenantId", Value: 1}}},
				{Keys: bson.D{{Key: "tenantId", Value: 1}, {Key: "budgetItemId", Value: 1}}},
			},
		},
		{
			"vendors",
			[]mongo.IndexModel{
				{Keys: bson.D{{Key: "tenantId", Value: 1}}},
				{Keys: bson.D{{Key: "tenantId", Value: 1}, {Key: "status", Value: 1}}},
			},
		},
		{
			"wedding_tables",
			[]mongo.IndexModel{
				{Keys: bson.D{{Key: "tenantId", Value: 1}}},
			},
		},
		{
			"guest_groups",
			[]mongo.IndexModel{
				{Keys: bson.D{{Key: "tenantId", Value: 1}}},
				{Keys: bson.D{{Key: "rsvpTokenHash", Value: 1}}, Options: options.Index().SetSparse(true)},
			},
		},
		{
			"guests",
			[]mongo.IndexModel{
				{Keys: bson.D{{Key: "tenantId", Value: 1}}},
				{Keys: bson.D{{Key: "tenantId", Value: 1}, {Key: "groupId", Value: 1}}},
			},
		},
```

- [ ] **Step 3: Build**

```bash
cd backend && go build ./internal/db/...
```
Expected: no output

- [ ] **Step 4: Commit**

```bash
git add backend/internal/db/mongodb.go
git commit -m "feat(wedding): add collection helpers and indexes for wedding collections"
```

---

### Task 5: Add MongoDB JSON schema validators

**Files:**
- Modify: `backend/internal/db/schema.go`

- [ ] **Step 1: Add 8 schema functions**

Append after the last existing schema function in `schema.go`:

```go
func weddingConfigsSchema() CollectionSchema {
	return CollectionSchema{
		Collection: "wedding_configs",
		Schema: bson.M{
			"$jsonSchema": bson.M{
				"bsonType": "object",
				"required": bson.A{"tenantId", "title", "createdAt", "updatedAt"},
				"properties": bson.M{
					"tenantId": bson.M{"bsonType": "objectId"},
					"title": bson.M{
						"bsonType":  "string",
						"minLength": 1,
						"maxLength": 200,
					},
					"totalBudget": bson.M{"bsonType": "long", "minimum": 0},
					"rsvpLocked":  bson.M{"bsonType": "bool"},
					"theme": bson.M{
						"bsonType": "string",
						"enum":     bson.A{"dark_elegant", "light_romantic", "minimal", ""},
					},
					"createdAt": bson.M{"bsonType": "date"},
					"updatedAt": bson.M{"bsonType": "date"},
				},
			},
		},
	}
}

func budgetCategoriesSchema() CollectionSchema {
	return CollectionSchema{
		Collection: "budget_categories",
		Schema: bson.M{
			"$jsonSchema": bson.M{
				"bsonType": "object",
				"required": bson.A{"tenantId", "name", "createdAt", "updatedAt"},
				"properties": bson.M{
					"tenantId": bson.M{"bsonType": "objectId"},
					"name": bson.M{
						"bsonType":  "string",
						"minLength": 1,
						"maxLength": 200,
					},
					"allocatedAmount": bson.M{"bsonType": "long", "minimum": 0},
					"createdAt":       bson.M{"bsonType": "date"},
					"updatedAt":       bson.M{"bsonType": "date"},
				},
			},
		},
	}
}

func budgetItemsSchema() CollectionSchema {
	return CollectionSchema{
		Collection: "budget_items",
		Schema: bson.M{
			"$jsonSchema": bson.M{
				"bsonType": "object",
				"required": bson.A{"tenantId", "categoryId", "name", "createdAt", "updatedAt"},
				"properties": bson.M{
					"tenantId":   bson.M{"bsonType": "objectId"},
					"categoryId": bson.M{"bsonType": "objectId"},
					"name": bson.M{
						"bsonType":  "string",
						"minLength": 1,
						"maxLength": 300,
					},
					"estimatedAmount": bson.M{"bsonType": "long", "minimum": 0},
					"actualAmount":    bson.M{"bsonType": "long", "minimum": 0},
					"paid":            bson.M{"bsonType": "bool"},
					"createdAt":       bson.M{"bsonType": "date"},
					"updatedAt":       bson.M{"bsonType": "date"},
				},
			},
		},
	}
}

func quotesSchema() CollectionSchema {
	return CollectionSchema{
		Collection: "quotes",
		Schema: bson.M{
			"$jsonSchema": bson.M{
				"bsonType": "object",
				"required": bson.A{"tenantId", "budgetItemId", "createdAt", "updatedAt"},
				"properties": bson.M{
					"tenantId":     bson.M{"bsonType": "objectId"},
					"budgetItemId": bson.M{"bsonType": "objectId"},
					"amount":       bson.M{"bsonType": "long", "minimum": 0},
					"selected":     bson.M{"bsonType": "bool"},
					"createdAt":    bson.M{"bsonType": "date"},
					"updatedAt":    bson.M{"bsonType": "date"},
				},
			},
		},
	}
}

func vendorsSchema() CollectionSchema {
	return CollectionSchema{
		Collection: "vendors",
		Schema: bson.M{
			"$jsonSchema": bson.M{
				"bsonType": "object",
				"required": bson.A{"tenantId", "name", "status", "createdAt", "updatedAt"},
				"properties": bson.M{
					"tenantId": bson.M{"bsonType": "objectId"},
					"name": bson.M{
						"bsonType":  "string",
						"minLength": 1,
						"maxLength": 300,
					},
					"status": bson.M{
						"bsonType": "string",
						"enum": bson.A{
							"Researching", "Contacted", "Quoted", "Booked",
							"Deposit Paid", "Contract Signed", "Final Payment Due", "Paid in Full",
						},
					},
					"createdAt": bson.M{"bsonType": "date"},
					"updatedAt": bson.M{"bsonType": "date"},
				},
			},
		},
	}
}

func weddingTablesSchema() CollectionSchema {
	return CollectionSchema{
		Collection: "wedding_tables",
		Schema: bson.M{
			"$jsonSchema": bson.M{
				"bsonType": "object",
				"required": bson.A{"tenantId", "name", "capacity", "createdAt", "updatedAt"},
				"properties": bson.M{
					"tenantId": bson.M{"bsonType": "objectId"},
					"name": bson.M{
						"bsonType":  "string",
						"minLength": 1,
						"maxLength": 200,
					},
					"capacity":  bson.M{"bsonType": "int", "minimum": 1},
					"createdAt": bson.M{"bsonType": "date"},
					"updatedAt": bson.M{"bsonType": "date"},
				},
			},
		},
	}
}

func guestGroupsSchema() CollectionSchema {
	return CollectionSchema{
		Collection: "guest_groups",
		Schema: bson.M{
			"$jsonSchema": bson.M{
				"bsonType": "object",
				"required": bson.A{"tenantId", "name", "primaryEmail", "createdAt", "updatedAt"},
				"properties": bson.M{
					"tenantId": bson.M{"bsonType": "objectId"},
					"name": bson.M{
						"bsonType":  "string",
						"minLength": 1,
						"maxLength": 300,
					},
					"primaryEmail": bson.M{"bsonType": "string"},
					"createdAt":    bson.M{"bsonType": "date"},
					"updatedAt":    bson.M{"bsonType": "date"},
				},
			},
		},
	}
}

func guestsSchema() CollectionSchema {
	return CollectionSchema{
		Collection: "guests",
		Schema: bson.M{
			"$jsonSchema": bson.M{
				"bsonType": "object",
				"required": bson.A{"tenantId", "groupId", "firstName", "attending", "createdAt", "updatedAt"},
				"properties": bson.M{
					"tenantId": bson.M{"bsonType": "objectId"},
					"groupId":  bson.M{"bsonType": "objectId"},
					"firstName": bson.M{
						"bsonType":  "string",
						"minLength": 1,
						"maxLength": 100,
					},
					"attending": bson.M{
						"bsonType": "string",
						"enum":     bson.A{"yes", "no", "pending"},
					},
					"isPrimary": bson.M{"bsonType": "bool"},
					"isPlusOne": bson.M{"bsonType": "bool"},
					"createdAt": bson.M{"bsonType": "date"},
					"updatedAt": bson.M{"bsonType": "date"},
				},
			},
		},
	}
}
```

- [ ] **Step 2: Add entries to `AllSchemas()`**

In the `AllSchemas()` function, add 8 entries to the returned slice:

```go
		weddingConfigsSchema(),
		budgetCategoriesSchema(),
		budgetItemsSchema(),
		quotesSchema(),
		vendorsSchema(),
		weddingTablesSchema(),
		guestGroupsSchema(),
		guestsSchema(),
```

- [ ] **Step 3: Update the comment on `AllSchemas()` to reflect the new count**

Change `// AllSchemas returns the JSON Schema validators for all 15 validated collections.`
to `// AllSchemas returns the JSON Schema validators for all 24 validated collections.`

- [ ] **Step 4: Build**

```bash
cd backend && go build ./internal/db/...
```
Expected: no output

- [ ] **Step 5: Run validation tests**

```bash
cd backend && go test ./internal/validation/... -v
```
Expected: all PASS

- [ ] **Step 6: Commit**

```bash
git add backend/internal/db/schema.go
git commit -m "feat(wedding): add MongoDB JSON schema validators for all wedding collections"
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
Expected: all tests PASS
