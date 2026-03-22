// Wedding API client

import api from './client';
import axios from 'axios';
import type {
  WeddingConfig,
  BudgetCategory,
  BudgetItem,
  Quote,
  Vendor,
  VendorStatus,
  WeddingTable,
  GuestGroup,
  Guest,
  BudgetResponse,
  PublicWeddingConfig,
  RSVPGetResponse,
  GuestSubmission,
} from '../types/wedding';

// Config
export const weddingConfigApi = {
  get: (): Promise<WeddingConfig> =>
    api.get<WeddingConfig>('/wedding/config').then(r => r.data),
  update: (data: Partial<WeddingConfig>): Promise<WeddingConfig> =>
    api.put<WeddingConfig>('/wedding/config', data).then(r => r.data),
};

// Budget
export const budgetApi = {
  get: (): Promise<BudgetResponse> =>
    api.get<BudgetResponse>('/wedding/budget').then(r => r.data),
  createCategory: (data: { name: string; allocatedAmount: number; notes?: string }): Promise<BudgetCategory> =>
    api.post<BudgetCategory>('/wedding/budget/categories', data).then(r => r.data),
  updateCategory: (id: string, data: { name: string; allocatedAmount: number; notes?: string }): Promise<BudgetCategory> =>
    api.put<BudgetCategory>(`/wedding/budget/categories/${id}`, data).then(r => r.data),
  deleteCategory: (id: string): Promise<{ message: string }> =>
    api.delete<{ message: string }>(`/wedding/budget/categories/${id}`).then(r => r.data),
  createItem: (categoryId: string, data: { name: string; notes?: string }): Promise<BudgetItem> =>
    api.post<BudgetItem>(`/wedding/budget/categories/${categoryId}/items`, data).then(r => r.data),
  updateItem: (id: string, data: { name: string; notes?: string }): Promise<BudgetItem> =>
    api.put<BudgetItem>(`/wedding/budget/items/${id}`, data).then(r => r.data),
  deleteItem: (id: string): Promise<{ message: string }> =>
    api.delete<{ message: string }>(`/wedding/budget/items/${id}`).then(r => r.data),
  createQuote: (itemId: string, data: { vendorName: string; amount: number; notes?: string; vendorId?: string }): Promise<Quote> =>
    api.post<Quote>(`/wedding/budget/items/${itemId}/quotes`, data).then(r => r.data),
  selectQuote: (quoteId: string): Promise<Quote> =>
    api.put<Quote>(`/wedding/budget/quotes/${quoteId}/select`).then(r => r.data),
  deleteQuote: (quoteId: string): Promise<{ message: string }> =>
    api.delete<{ message: string }>(`/wedding/budget/quotes/${quoteId}`).then(r => r.data),
};

// Vendors
export const vendorsApi = {
  list: (): Promise<Vendor[]> =>
    api.get<Vendor[]>('/wedding/vendors').then(r => r.data),
  create: (data: {
    name: string; category: string; contactName: string; contactEmail: string;
    contactPhone: string; websiteUrl: string; notes: string; status: VendorStatus;
  }): Promise<Vendor> =>
    api.post<Vendor>('/wedding/vendors', data).then(r => r.data),
  update: (id: string, data: Partial<Vendor>): Promise<Vendor> =>
    api.put<Vendor>(`/wedding/vendors/${id}`, data).then(r => r.data),
  delete: (id: string): Promise<{ message: string }> =>
    api.delete<{ message: string }>(`/wedding/vendors/${id}`).then(r => r.data),
  updateStatus: (id: string, status: VendorStatus): Promise<Vendor> =>
    api.put<Vendor>(`/wedding/vendors/${id}/status`, { status }).then(r => r.data),
};

// Tables
export const tablesApi = {
  list: (): Promise<WeddingTable[]> =>
    api.get<WeddingTable[]>('/wedding/tables').then(r => r.data),
  create: (data: { name: string; capacity: number; notes?: string }): Promise<WeddingTable> =>
    api.post<WeddingTable>('/wedding/tables', data).then(r => r.data),
  update: (id: string, data: { name: string; capacity: number; notes?: string }): Promise<WeddingTable> =>
    api.put<WeddingTable>(`/wedding/tables/${id}`, data).then(r => r.data),
  delete: (id: string): Promise<{ message: string }> =>
    api.delete<{ message: string }>(`/wedding/tables/${id}`).then(r => r.data),
};

// Guest Groups
export const guestGroupsApi = {
  list: (): Promise<GuestGroup[]> =>
    api.get<GuestGroup[]>('/wedding/groups').then(r => r.data),
  create: (data: { name: string; primaryEmail: string; notes?: string }): Promise<GuestGroup> =>
    api.post<GuestGroup>('/wedding/groups', data).then(r => r.data),
  update: (id: string, data: { name: string; primaryEmail: string; notes?: string }): Promise<GuestGroup> =>
    api.put<GuestGroup>(`/wedding/groups/${id}`, data).then(r => r.data),
  delete: (id: string): Promise<{ message: string }> =>
    api.delete<{ message: string }>(`/wedding/groups/${id}`).then(r => r.data),
  sendInvite: (id: string): Promise<{ message: string }> =>
    api.post<{ message: string }>(`/wedding/groups/${id}/invite`).then(r => r.data),
  assignTable: (groupId: string, tableId: string | null): Promise<{ group: GuestGroup; warning?: string }> =>
    api.put<{ group: GuestGroup; warning?: string }>(`/wedding/groups/${groupId}/table`, { tableId }).then(r => r.data),
};

// Public wedding site (no auth — uses plain axios, not the authenticated `api` instance)
const publicAxios = axios.create({ baseURL: '' });
export const publicWeddingApi = {
  get: (slug: string): Promise<PublicWeddingConfig> =>
    publicAxios.get<PublicWeddingConfig>(`/api/public/wedding/${slug}`).then(r => r.data),
};

export const rsvpApi = {
  get: (token: string): Promise<RSVPGetResponse> =>
    publicAxios.get<RSVPGetResponse>(`/api/public/rsvp/${token}`).then(r => r.data),
  submit: (token: string, guests: GuestSubmission[]): Promise<{ message: string }> =>
    publicAxios.post<{ message: string }>(`/api/public/rsvp/${token}`, { guests }).then(r => r.data),
};

// Guests
export const guestsApi = {
  list: (groupId?: string): Promise<Guest[]> =>
    api.get<Guest[]>(`/wedding/guests${groupId ? `?group_id=${groupId}` : ''}`).then(r => r.data),
  addToGroup: (groupId: string, data: { firstName: string; lastName: string; email?: string }): Promise<Guest> =>
    api.post<Guest>(`/wedding/groups/${groupId}/guests`, data).then(r => r.data),
  update: (id: string, data: Partial<Guest>): Promise<Guest> =>
    api.put<Guest>(`/wedding/guests/${id}`, data).then(r => r.data),
  delete: (id: string): Promise<{ message: string }> =>
    api.delete<{ message: string }>(`/wedding/guests/${id}`).then(r => r.data),
};
