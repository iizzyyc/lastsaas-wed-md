// Wedding app types

export type WeddingTheme = 'dark_elegant' | 'light_romantic' | 'minimal';

export type VendorStatus =
  | 'Researching'
  | 'Contacted'
  | 'Quoted'
  | 'Booked'
  | 'Deposit Paid'
  | 'Contract Signed'
  | 'Final Payment Due'
  | 'Paid in Full';

export type AttendingStatus = 'yes' | 'no' | 'pending';

export interface WeddingConfig {
  id: string;
  tenantId: string;
  title: string;
  date: string | null;
  venueName: string;
  venueAddress: string;
  heroImageUrl: string;
  dressCode: string;
  customDomain: string;
  slug: string;
  totalBudget: number;
  rsvpLocked: boolean;
  rsvpFields: RSVPFieldConfig[];
  sections: SectionConfig[];
  theme: WeddingTheme;
  createdAt: string;
  updatedAt: string;
}

export interface RSVPFieldConfig {
  field: string;
  label: string;
  enabled: boolean;
  required: boolean;
  key: string;
}

export interface SectionConfig {
  type: string;
  enabled: boolean;
  content: SectionContent;
}

export interface GalleryPhoto {
  url: string;
  caption: string;
}

export interface PartyMember {
  name: string;
  title: string;
  photoUrl: string;
  role: string;
}

export interface ScheduleEvent {
  time: string;
  title: string;
  description: string;
  location: string;
}

export interface RegistryLink {
  label: string;
  url: string;
}

export interface SectionContent {
  heading?: string;
  body?: string;
  imageUrl?: string;
  subtitle?: string;
  text?: string;
  photoUrl?: string;
  ctaText?: string;
  photos?: GalleryPhoto[];
  members?: PartyMember[];
  events?: ScheduleEvent[];
  links?: RegistryLink[];
}

export interface BudgetCategory {
  id: string;
  tenantId: string;
  name: string;
  allocatedAmount: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetItem {
  id: string;
  tenantId: string;
  categoryId: string;
  name: string;
  estimatedAmount: number | null;
  actualAmount: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Quote {
  id: string;
  tenantId: string;
  budgetItemId: string;
  vendorId?: string;
  vendorName: string;
  amount: number;
  notes: string;
  isSelected: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Vendor {
  id: string;
  tenantId: string;
  name: string;
  category: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  websiteUrl: string;
  status: VendorStatus;
  notes: string;
  depositPaidAt?: string;
  contractSignedAt?: string;
  finalPaymentDue?: string;
  finalPaidAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WeddingTable {
  id: string;
  tenantId: string;
  name: string;
  capacity: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface GuestGroup {
  id: string;
  tenantId: string;
  name: string;
  primaryEmail: string;
  notes: string;
  tableId?: string;
  rsvpSubmittedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Guest {
  id: string;
  tenantId: string;
  groupId: string;
  firstName: string;
  lastName: string;
  email: string;
  isPrimary: boolean;
  isPlusOne: boolean;
  attending: AttendingStatus;
  mealPreference: string;
  dietaryRestrictions: string;
  songRequest: string;
  noteToCouple: string;
  rsvpResponses?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

// Public wedding site types (no auth)
export interface PublicWeddingConfig {
  title: string;
  date: string | null;
  venueName: string;
  venueAddress: string;
  heroImageUrl: string;
  dressCode: string;
  theme: WeddingTheme;
  sections: SectionConfig[];
}

// RSVP types
export interface RSVPGetResponse {
  group: GuestGroup;
  guests: Guest[];
  rsvpFields: RSVPFieldConfig[];
}

export interface GuestSubmission {
  guestId: string;
  attending: AttendingStatus;
  mealPreference: string;
  dietaryRestrictions: string;
  songRequest: string;
  noteToCouple: string;
  plusOneName: string;
}

// Budget rollup response types
export interface BudgetResponse {
  totalBudget: number;
  totalEstimated: number;
  totalActual: number;
  totalRemaining: number | null;
  categories: BudgetCategoryResponse[];
}

export interface BudgetCategoryResponse {
  category: BudgetCategory;
  items: BudgetItemResponse[];
  totalEstimated: number;
  totalActual: number;
  remaining: number | null;
}

export interface BudgetItemResponse {
  item: BudgetItem;
  quotes: Quote[];
}
