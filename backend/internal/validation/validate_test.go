package validation

import (
	"strings"
	"testing"
	"time"

	"lastsaas/internal/models"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

func validUser() models.User {
	return models.User{
		Email:       "test@example.com",
		DisplayName: "Test User",
		AuthMethods: []models.AuthMethod{models.AuthMethodPassword},
		CreatedAt:   time.Now(),
		UpdatedAt:   time.Now(),
	}
}

func TestValidate_ValidUser(t *testing.T) {
	u := validUser()
	if err := Validate(&u); err != nil {
		t.Errorf("expected valid user to pass: %v", err)
	}
}

func TestValidate_UserMissingEmail(t *testing.T) {
	u := validUser()
	u.Email = ""
	err := Validate(&u)
	if err == nil {
		t.Fatal("expected validation error for missing email")
	}
	if !strings.Contains(err.Error(), "Email") {
		t.Errorf("expected error to mention Email, got: %v", err)
	}
}

func TestValidate_UserInvalidEmail(t *testing.T) {
	u := validUser()
	u.Email = "not-an-email"
	if err := Validate(&u); err == nil {
		t.Fatal("expected validation error for invalid email")
	}
}

func TestValidate_UserMissingDisplayName(t *testing.T) {
	u := validUser()
	u.DisplayName = ""
	if err := Validate(&u); err == nil {
		t.Fatal("expected validation error for missing display name")
	}
}

func TestValidate_UserEmptyAuthMethods(t *testing.T) {
	u := validUser()
	u.AuthMethods = nil
	if err := Validate(&u); err == nil {
		t.Fatal("expected validation error for empty auth methods")
	}
}

func TestValidate_UserInvalidAuthMethod(t *testing.T) {
	u := validUser()
	u.AuthMethods = []models.AuthMethod{"carrier_pigeon"}
	if err := Validate(&u); err == nil {
		t.Fatal("expected validation error for invalid auth method")
	}
}

func TestValidate_UserValidThemePreference(t *testing.T) {
	for _, theme := range []string{"light", "dark", "system", ""} {
		u := validUser()
		u.ThemePreference = theme
		if err := Validate(&u); err != nil {
			t.Errorf("theme %q should be valid: %v", theme, err)
		}
	}
}

func TestValidate_UserInvalidThemePreference(t *testing.T) {
	u := validUser()
	u.ThemePreference = "neon"
	if err := Validate(&u); err == nil {
		t.Fatal("expected validation error for invalid theme preference")
	}
}

func TestValidate_ValidTenant(t *testing.T) {
	tenant := models.Tenant{
		Name:      "Acme Corp",
		Slug:      "acme-corp",
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
	if err := Validate(&tenant); err != nil {
		t.Errorf("expected valid tenant to pass: %v", err)
	}
}

func TestValidate_TenantMissingName(t *testing.T) {
	tenant := models.Tenant{Slug: "slug", CreatedAt: time.Now(), UpdatedAt: time.Now()}
	if err := Validate(&tenant); err == nil {
		t.Fatal("expected validation error for missing tenant name")
	}
}

func TestValidate_TenantInvalidBillingStatus(t *testing.T) {
	tenant := models.Tenant{
		Name: "Test", Slug: "test", CreatedAt: time.Now(), UpdatedAt: time.Now(),
		BillingStatus: "bogus",
	}
	if err := Validate(&tenant); err == nil {
		t.Fatal("expected validation error for invalid billing status")
	}
}

func TestValidate_ValidMembership(t *testing.T) {
	m := models.TenantMembership{
		UserID:    primitive.NewObjectID(),
		TenantID:  primitive.NewObjectID(),
		Role:      models.RoleAdmin,
		JoinedAt:  time.Now(),
		UpdatedAt: time.Now(),
	}
	if err := Validate(&m); err != nil {
		t.Errorf("expected valid membership to pass: %v", err)
	}
}

func TestValidate_MembershipInvalidRole(t *testing.T) {
	m := models.TenantMembership{
		UserID: primitive.NewObjectID(), TenantID: primitive.NewObjectID(),
		Role: "superadmin", JoinedAt: time.Now(), UpdatedAt: time.Now(),
	}
	if err := Validate(&m); err == nil {
		t.Fatal("expected validation error for invalid role")
	}
}

func TestValidate_ValidAPIKey(t *testing.T) {
	k := models.APIKey{
		Name: "test-key", KeyHash: "hash", KeyPreview: "prev",
		Authority: models.APIKeyAuthorityAdmin,
		CreatedBy: primitive.NewObjectID(), CreatedAt: time.Now(),
	}
	if err := Validate(&k); err != nil {
		t.Errorf("expected valid API key to pass: %v", err)
	}
}

func TestValidate_APIKeyInvalidAuthority(t *testing.T) {
	k := models.APIKey{
		Name: "test-key", KeyHash: "hash", KeyPreview: "prev",
		Authority: "superuser",
		CreatedBy: primitive.NewObjectID(), CreatedAt: time.Now(),
	}
	if err := Validate(&k); err == nil {
		t.Fatal("expected validation error for invalid authority")
	}
}

func TestValidate_ValidPlan(t *testing.T) {
	p := models.Plan{
		Name: "Pro", PricingModel: models.PricingModelFlat,
		CreditResetPolicy: models.CreditResetPolicyReset,
		CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}
	if err := Validate(&p); err != nil {
		t.Errorf("expected valid plan to pass: %v", err)
	}
}

func TestValidate_PlanInvalidPricingModel(t *testing.T) {
	p := models.Plan{
		Name: "Bad", PricingModel: "usage_based",
		CreditResetPolicy: models.CreditResetPolicyReset,
		CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}
	if err := Validate(&p); err == nil {
		t.Fatal("expected validation error for invalid pricing model")
	}
}

func TestValidate_PlanNegativePrice(t *testing.T) {
	p := models.Plan{
		Name: "Bad", PricingModel: models.PricingModelFlat,
		CreditResetPolicy: models.CreditResetPolicyReset,
		MonthlyPriceCents: -100,
		CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}
	if err := Validate(&p); err == nil {
		t.Fatal("expected validation error for negative price")
	}
}

func TestValidate_ValidWebhook(t *testing.T) {
	w := models.Webhook{
		Name: "test", URL: "https://example.com/hook",
		Secret: "whsec_test", SecretPreview: "test1234",
		Events:    []models.WebhookEventType{models.WebhookEventPaymentReceived},
		CreatedBy: primitive.NewObjectID(),
		CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}
	if err := Validate(&w); err != nil {
		t.Errorf("expected valid webhook to pass: %v", err)
	}
}

func TestValidate_WebhookInvalidEvent(t *testing.T) {
	w := models.Webhook{
		Name: "test", URL: "https://example.com/hook",
		Secret: "whsec_test", SecretPreview: "test1234",
		Events:    []models.WebhookEventType{"bogus.event"},
		CreatedBy: primitive.NewObjectID(),
		CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}
	if err := Validate(&w); err == nil {
		t.Fatal("expected validation error for invalid webhook event")
	}
}

func TestValidate_ValidInvitation(t *testing.T) {
	inv := models.Invitation{
		TenantID: primitive.NewObjectID(), Email: "user@test.com",
		Role: models.RoleUser, Token: "tok123",
		Status: models.InvitationPending, InvitedBy: primitive.NewObjectID(),
		ExpiresAt: time.Now().Add(24 * time.Hour), CreatedAt: time.Now(),
	}
	if err := Validate(&inv); err != nil {
		t.Errorf("expected valid invitation to pass: %v", err)
	}
}

func TestValidate_InvitationInvalidStatus(t *testing.T) {
	inv := models.Invitation{
		TenantID: primitive.NewObjectID(), Email: "user@test.com",
		Role: models.RoleUser, Token: "tok123",
		Status: "expired", InvitedBy: primitive.NewObjectID(),
		ExpiresAt: time.Now(), CreatedAt: time.Now(),
	}
	if err := Validate(&inv); err == nil {
		t.Fatal("expected validation error for invalid invitation status")
	}
}

func TestValidate_ValidConfigVar(t *testing.T) {
	cv := models.ConfigVar{
		Name: "app.title", Type: models.ConfigTypeString,
		CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}
	if err := Validate(&cv); err != nil {
		t.Errorf("expected valid config var to pass: %v", err)
	}
}

func TestValidate_ConfigVarInvalidType(t *testing.T) {
	cv := models.ConfigVar{
		Name: "test", Type: "yaml",
		CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}
	if err := Validate(&cv); err == nil {
		t.Fatal("expected validation error for invalid config var type")
	}
}

func TestValidate_CreditBundleZeroCredits(t *testing.T) {
	cb := models.CreditBundle{
		Name: "Small", Credits: 0, PriceCents: 100,
		CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}
	if err := Validate(&cb); err == nil {
		t.Fatal("expected validation error for zero credits")
	}
}

func TestValidate_ValidFinancialTransaction(t *testing.T) {
	ft := models.FinancialTransaction{
		TenantID: primitive.NewObjectID(), UserID: primitive.NewObjectID(),
		Type: models.TransactionSubscription, Currency: "usd",
		InvoiceNumber: "INV-000001", CreatedAt: time.Now(),
	}
	if err := Validate(&ft); err != nil {
		t.Errorf("expected valid transaction to pass: %v", err)
	}
}

func TestValidate_TransactionInvalidType(t *testing.T) {
	ft := models.FinancialTransaction{
		TenantID: primitive.NewObjectID(), UserID: primitive.NewObjectID(),
		Type: "chargeback", Currency: "usd",
		InvoiceNumber: "INV-000001", CreatedAt: time.Now(),
	}
	if err := Validate(&ft); err == nil {
		t.Fatal("expected validation error for invalid transaction type")
	}
}

func TestValidate_ErrorFormatting(t *testing.T) {
	u := models.User{} // all required fields missing
	err := Validate(&u)
	if err == nil {
		t.Fatal("expected validation error")
	}
	msg := err.Error()
	if !strings.HasPrefix(msg, "validation failed: ") {
		t.Errorf("expected 'validation failed:' prefix, got: %s", msg)
	}
}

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

// ── WeddingConfig Slug ────────────────────────────────────────────────────────

func validWeddingSlugConfig() models.WeddingConfig {
	return models.WeddingConfig{
		TenantID:  primitive.NewObjectID(),
		Title:     "Z & S",
		Slug:      "z-and-s",
		Theme:     models.ThemeDarkElegant,
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
}

func TestValidate_WeddingConfig_ValidSlug(t *testing.T) {
	cfg := validWeddingSlugConfig()
	if err := Validate(&cfg); err != nil {
		t.Errorf("expected valid wedding config to pass: %v", err)
	}
}

func TestValidate_WeddingConfig_SlugInvalidChars(t *testing.T) {
	cfg := validWeddingSlugConfig()
	cfg.Slug = "My Wedding!"
	err := Validate(&cfg)
	if err == nil {
		t.Fatal("expected validation error for invalid slug chars")
	}
}

func TestValidate_WeddingConfig_SlugLeadingHyphen(t *testing.T) {
	cfg := validWeddingSlugConfig()
	cfg.Slug = "-invalid"
	err := Validate(&cfg)
	if err == nil {
		t.Fatal("expected validation error for slug starting with hyphen")
	}
}

func TestValidate_WeddingConfig_SlugTrailingHyphen(t *testing.T) {
	cfg := validWeddingSlugConfig()
	cfg.Slug = "invalid-"
	err := Validate(&cfg)
	if err == nil {
		t.Fatal("expected validation error for slug ending with hyphen")
	}
}

func TestValidate_WeddingConfig_SingleCharSlug(t *testing.T) {
	cfg := validWeddingSlugConfig()
	cfg.Slug = "a"
	if err := Validate(&cfg); err != nil {
		t.Errorf("expected single-char slug to be valid: %v", err)
	}
}

func TestValidate_WeddingConfig_SlugUppercase(t *testing.T) {
	cfg := validWeddingSlugConfig()
	cfg.Slug = "MyWedding"
	err := Validate(&cfg)
	if err == nil {
		t.Fatal("expected validation error for uppercase slug")
	}
}

func TestValidate_WeddingConfig_SlugTooLong(t *testing.T) {
	cfg := validWeddingSlugConfig()
	cfg.Slug = strings.Repeat("a", 51)
	err := Validate(&cfg)
	if err == nil {
		t.Fatal("expected validation error for slug too long")
	}
}

func TestValidate_WeddingConfig_EmptySlugAllowed(t *testing.T) {
	cfg := validWeddingSlugConfig()
	cfg.Slug = ""
	if err := Validate(&cfg); err != nil {
		t.Errorf("expected empty slug to be allowed (optional): %v", err)
	}
}
