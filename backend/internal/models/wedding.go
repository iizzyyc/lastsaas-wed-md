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
	ThemeDarkElegant   WeddingTheme = "dark_elegant"
	ThemeLightRomantic WeddingTheme = "light_romantic"
	ThemeMinimal       WeddingTheme = "minimal"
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
	Slug         string             `json:"slug" bson:"slug,omitempty" validate:"omitempty,max=50,slug"`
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
