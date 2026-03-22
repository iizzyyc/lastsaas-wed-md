import { useState, useEffect } from 'react';
import { DollarSign, Plus, ChevronDown, ChevronRight, Trash2, Check } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { budgetApi } from '../../../api/wedding';
import type { BudgetCategoryResponse, BudgetItemResponse, Quote } from '../../../types/wedding';

function formatCurrency(amount: number | null | undefined): string {
  if (amount == null) return '—';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(amount);
}

export default function BudgetPage() {
  const queryClient = useQueryClient();

  // Category modal state
  const [showCatModal, setShowCatModal] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catAllocated, setCatAllocated] = useState(0);
  const [catNotes, setCatNotes] = useState('');

  // Item modal state
  const [addingItemToCat, setAddingItemToCat] = useState<string | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [newItemName, setNewItemName] = useState('');
  const [newItemNotes, setNewItemNotes] = useState('');
  const [editItemName, setEditItemName] = useState('');
  const [editItemNotes, setEditItemNotes] = useState('');

  // Quote state
  const [addingQuoteToItem, setAddingQuoteToItem] = useState<string | null>(null);
  const [quoteVendorName, setQuoteVendorName] = useState('');
  const [quoteAmount, setQuoteAmount] = useState(0);
  const [quoteNotes, setQuoteNotes] = useState('');

  // Expanded categories
  const [expandedCats, setExpandedCats] = useState<Set<string>>(new Set());
  const [hasAutoExpanded, setHasAutoExpanded] = useState(false);

  const { data: budget, isLoading } = useQuery({
    queryKey: ['budget'],
    queryFn: budgetApi.get,
  });

  // Auto-expand all categories on initial load so items are visible in the DOM
  useEffect(() => {
    if (budget && budget.categories.length > 0 && !hasAutoExpanded) {
      setExpandedCats(new Set(budget.categories.map((c: BudgetCategoryResponse) => c.category.id)));
      setHasAutoExpanded(true);
    }
  }, [budget, hasAutoExpanded]);

  const createCategory = useMutation({
    mutationFn: () => budgetApi.createCategory({ name: catName, allocatedAmount: catAllocated, notes: catNotes }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['budget'] }); toast.success('Category created'); closeCatModal(); },
    onError: () => toast.error('Failed to create category'),
  });

  const updateCategory = useMutation({
    mutationFn: () => budgetApi.updateCategory(editingCatId!, { name: catName, allocatedAmount: catAllocated, notes: catNotes }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['budget'] }); toast.success('Category updated'); closeCatModal(); },
    onError: () => toast.error('Failed to update category'),
  });

  const deleteCategory = useMutation({
    mutationFn: (id: string) => budgetApi.deleteCategory(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['budget'] }); toast.success('Category deleted'); },
    onError: (err: Error) => toast.error(err.message || 'Failed to delete category'),
  });

  const createItem = useMutation({
    mutationFn: (categoryId: string) => budgetApi.createItem(categoryId, { name: newItemName, notes: newItemNotes }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['budget'] }); toast.success('Item added'); setAddingItemToCat(null); setNewItemName(''); setNewItemNotes(''); },
    onError: () => toast.error('Failed to add item'),
  });

  const updateItem = useMutation({
    mutationFn: () => budgetApi.updateItem(editingItemId!, { name: editItemName, notes: editItemNotes }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['budget'] }); toast.success('Item updated'); setEditingItemId(null); setEditItemName(''); setEditItemNotes(''); },
    onError: () => toast.error('Failed to update item'),
  });

  const deleteItem = useMutation({
    mutationFn: (id: string) => budgetApi.deleteItem(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['budget'] }); toast.success('Item deleted'); },
    onError: () => toast.error('Failed to delete item'),
  });

  const createQuote = useMutation({
    mutationFn: (itemId: string) => budgetApi.createQuote(itemId, { vendorName: quoteVendorName, amount: quoteAmount, notes: quoteNotes }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['budget'] }); toast.success('Quote added'); setAddingQuoteToItem(null); setQuoteVendorName(''); setQuoteAmount(0); setQuoteNotes(''); },
    onError: () => toast.error('Failed to add quote'),
  });

  const selectQuote = useMutation({
    mutationFn: (quoteId: string) => budgetApi.selectQuote(quoteId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['budget'] }),
    onError: () => toast.error('Failed to select quote'),
  });

  const deleteQuote = useMutation({
    mutationFn: (quoteId: string) => budgetApi.deleteQuote(quoteId),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['budget'] }); toast.success('Quote deleted'); },
    onError: () => toast.error('Failed to delete quote'),
  });

  function openCreateCat() { setCatName(''); setCatAllocated(0); setCatNotes(''); setEditingCatId(null); setShowCatModal(true); }
  function openEditCat(cat: BudgetCategoryResponse['category']) { setCatName(cat.name); setCatAllocated(cat.allocatedAmount); setCatNotes(cat.notes); setEditingCatId(cat.id); setShowCatModal(true); }
  function closeCatModal() { setShowCatModal(false); setEditingCatId(null); }

  function toggleCat(id: string) {
    setExpandedCats(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <DollarSign className="w-6 h-6" /> Budget
          </h1>
          {budget && (
            <p className="text-dark-400 mt-1">
              Total: {formatCurrency(budget.totalBudget)} · Estimated: {formatCurrency(budget.totalEstimated)} · Remaining: {formatCurrency(budget.totalRemaining)}
            </p>
          )}
        </div>
        <button onClick={openCreateCat} className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg transition-colors">
          <Plus className="w-4 h-4" /> Add Category
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-20 bg-dark-900/50 rounded-xl animate-pulse" />)}</div>
      ) : !budget || budget.categories.length === 0 ? (
        <div className="text-center py-16 text-dark-400">
          <DollarSign className="w-12 h-12 mx-auto mb-4 opacity-30" />
          <p>No budget categories yet. Add a category to start tracking expenses.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {budget.categories.map((catResp: BudgetCategoryResponse) => {
            const cat = catResp.category;
            const isExpanded = expandedCats.has(cat.id);
            return (
              <div key={cat.id} className="bg-dark-900/50 border border-dark-800 rounded-xl overflow-hidden">
                <div className="flex items-center gap-3 p-4 cursor-pointer" onClick={() => toggleCat(cat.id)}>
                  <button className="text-dark-400 hover:text-white" onClick={e => { e.stopPropagation(); toggleCat(cat.id); }}>
                    {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <span className="font-medium text-white">{cat.name}</span>
                    <span className="text-sm text-dark-400 ml-3">
                      {formatCurrency(cat.allocatedAmount)} allocated · {formatCurrency(catResp.totalEstimated)} est
                      {catResp.remaining != null && ` · ${formatCurrency(catResp.remaining)} left`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0" onClick={e => e.stopPropagation()}>
                    <button onClick={() => openEditCat(cat)} className="p-1.5 text-dark-400 hover:text-white text-sm">Edit</button>
                    <button onClick={() => { if (confirm(`Delete "${cat.name}"?`)) deleteCategory.mutate(cat.id); }} className="p-1.5 text-dark-400 hover:text-red-400">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-dark-800 px-4 pb-4">
                    {catResp.items.map((itemResp: BudgetItemResponse) => {
                      const item = itemResp.item;
                      return (
                        <div key={item.id} className="mt-3">
                          <div className="flex items-center gap-2">
                            <span className="flex-1 text-white text-sm font-medium">{item.name}</span>
                            {item.estimatedAmount != null && <span className="text-xs text-dark-400">{formatCurrency(item.estimatedAmount)} est</span>}
                            {item.actualAmount != null && <span className="text-xs text-green-400">{formatCurrency(item.actualAmount)} actual</span>}
                            <button
                              onClick={() => { setEditingItemId(item.id); setEditItemName(item.name); setEditItemNotes(item.notes); setAddingItemToCat(null); setNewItemName(''); setNewItemNotes(''); }}
                              className="p-1 text-dark-500 hover:text-white text-xs"
                            >Edit</button>
                            <button onClick={() => { if (confirm(`Delete "${item.name}"?`)) deleteItem.mutate(item.id); }} className="p-1 text-dark-500 hover:text-red-400">
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          {/* Edit item inline */}
                          {editingItemId === item.id && (
                            <form onSubmit={e => { e.preventDefault(); updateItem.mutate(); }} className="flex items-center gap-2 mt-1">
                              <input value={editItemName} onChange={e => setEditItemName(e.target.value)} required className="flex-1 bg-dark-800 border border-dark-700 rounded px-2 py-1 text-sm text-white" />
                              <button type="submit" className="px-2 py-1 bg-primary-600 text-white rounded text-xs">Save</button>
                              <button type="button" onClick={() => setEditingItemId(null)} className="px-2 py-1 text-dark-400 text-xs">Cancel</button>
                            </form>
                          )}
                          {/* Quotes */}
                          {itemResp.quotes.length > 0 && (
                            <div className="mt-2 space-y-1 ml-2">
                              {itemResp.quotes.map((q: Quote) => (
                                <div key={q.id} className={`flex items-center gap-2 text-xs rounded px-2 py-1 ${q.isSelected ? 'bg-green-500/10 border border-green-500/30' : 'bg-dark-800/50'}`}>
                                  <span className="flex-1 text-dark-300">{q.vendorName}: {formatCurrency(q.amount)}</span>
                                  {q.notes && <span className="text-dark-500 truncate max-w-24">{q.notes}</span>}
                                  <button onClick={() => selectQuote.mutate(q.id)} className={`p-0.5 ${q.isSelected ? 'text-green-400' : 'text-dark-500 hover:text-green-400'}`} title="Select quote">
                                    <Check className="w-3 h-3" />
                                  </button>
                                  <button onClick={() => { if (confirm('Delete quote?')) deleteQuote.mutate(q.id); }} className="p-0.5 text-dark-500 hover:text-red-400">
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                          {/* Add quote inline */}
                          {addingQuoteToItem === item.id ? (
                            <form onSubmit={e => { e.preventDefault(); createQuote.mutate(item.id); }} className="flex items-center gap-2 mt-2 ml-2">
                              <input value={quoteVendorName} onChange={e => setQuoteVendorName(e.target.value)} placeholder="Vendor" required className="flex-1 bg-dark-800 border border-dark-700 rounded px-2 py-1 text-xs text-white" />
                              <input type="number" value={quoteAmount} onChange={e => setQuoteAmount(Number(e.target.value))} placeholder="Amount" min={0} required className="w-24 bg-dark-800 border border-dark-700 rounded px-2 py-1 text-xs text-white" />
                              <button type="submit" className="px-2 py-1 bg-primary-600 text-white rounded text-xs">Add</button>
                              <button type="button" onClick={() => setAddingQuoteToItem(null)} className="px-2 py-1 text-dark-400 text-xs">Cancel</button>
                            </form>
                          ) : (
                            <button onClick={() => setAddingQuoteToItem(item.id)} className="mt-1 ml-2 text-xs text-dark-500 hover:text-white">+ Add quote</button>
                          )}
                        </div>
                      );
                    })}
                    {/* Add item */}
                    {addingItemToCat === cat.id ? (
                      <form onSubmit={e => { e.preventDefault(); createItem.mutate(cat.id); }} className="flex items-center gap-2 mt-3">
                        <input value={newItemName} onChange={e => setNewItemName(e.target.value)} placeholder="Item name" required className="flex-1 bg-dark-800 border border-dark-700 rounded-lg px-2 py-1 text-sm text-white" />
                        <button type="submit" className="px-3 py-1 bg-primary-600 text-white rounded-lg text-sm">Add</button>
                        <button type="button" onClick={() => setAddingItemToCat(null)} className="px-3 py-1 text-dark-400 text-sm">Cancel</button>
                      </form>
                    ) : (
                      <button onClick={() => { setAddingItemToCat(cat.id); setEditingItemId(null); setNewItemName(''); setNewItemNotes(''); setEditItemName(''); setEditItemNotes(''); }} className="mt-3 flex items-center gap-1 text-xs text-dark-500 hover:text-white">
                        <Plus className="w-3 h-3" /> Add item
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Category Modal */}
      {showCatModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-900 border border-dark-800 rounded-2xl p-6 w-full max-w-sm">
            <h2 className="text-lg font-semibold text-white mb-4">{editingCatId ? 'Edit Category' : 'New Category'}</h2>
            <form onSubmit={e => { e.preventDefault(); editingCatId ? updateCategory.mutate() : createCategory.mutate(); }} className="space-y-3">
              <div>
                <label className="block text-sm text-dark-300 mb-1">Name *</label>
                <input value={catName} onChange={e => setCatName(e.target.value)} required placeholder="e.g. Catering" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
              </div>
              <div>
                <label className="block text-sm text-dark-300 mb-1">Allocated amount ($)</label>
                <input type="number" value={catAllocated} onChange={e => setCatAllocated(Number(e.target.value))} min={0} className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
              </div>
              <div>
                <label className="block text-sm text-dark-300 mb-1">Notes</label>
                <input value={catNotes} onChange={e => setCatNotes(e.target.value)} className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={closeCatModal} className="flex-1 py-2 border border-dark-700 text-dark-300 rounded-lg">Cancel</button>
                <button type="submit" disabled={createCategory.isPending || updateCategory.isPending} className="flex-1 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg disabled:opacity-50">
                  {editingCatId ? 'Save' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
