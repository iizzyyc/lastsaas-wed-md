import { useState } from 'react';
import { LayoutGrid, Plus, Trash2, AlertTriangle } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { tablesApi, guestGroupsApi } from '../../../api/wedding';
import type { WeddingTable, GuestGroup } from '../../../types/wedding';

export default function SeatingPage() {
  const queryClient = useQueryClient();
  const [showTableModal, setShowTableModal] = useState(false);
  const [editingTable, setEditingTable] = useState<WeddingTable | null>(null);
  const [tableName, setTableName] = useState('');
  const [tableCapacity, setTableCapacity] = useState(8);
  const [tableNotes, setTableNotes] = useState('');
  const [assignSelectKey, setAssignSelectKey] = useState(0);

  const { data: tables = [], isLoading: loadingTables } = useQuery({
    queryKey: ['tables'],
    queryFn: tablesApi.list,
  });

  const { data: groups = [] } = useQuery({
    queryKey: ['groups'],
    queryFn: guestGroupsApi.list,
  });

  const createTable = useMutation({
    mutationFn: () => tablesApi.create({ name: tableName, capacity: tableCapacity, notes: tableNotes }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['tables'] }); toast.success('Table created'); closeTableModal(); },
    onError: () => toast.error('Failed to create table'),
  });

  const updateTable = useMutation({
    mutationFn: () => tablesApi.update(editingTable!.id, { name: tableName, capacity: tableCapacity, notes: tableNotes }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['tables'] }); toast.success('Table updated'); closeTableModal(); },
    onError: () => toast.error('Failed to update table'),
  });

  const deleteTable = useMutation({
    mutationFn: (id: string) => tablesApi.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['tables'] }); queryClient.invalidateQueries({ queryKey: ['groups'] }); toast.success('Table deleted'); },
    onError: () => toast.error('Failed to delete table'),
  });

  const assignGroup = useMutation({
    mutationFn: ({ groupId, tableId }: { groupId: string; tableId: string | null }) =>
      guestGroupsApi.assignTable(groupId, tableId),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      if (data.warning) toast.warning(data.warning);
    },
    onError: () => toast.error('Failed to assign group'),
  });

  function openCreate() {
    setTableName(''); setTableCapacity(8); setTableNotes('');
    setEditingTable(null);
    setShowTableModal(true);
  }

  function openEdit(table: WeddingTable) {
    setTableName(table.name); setTableCapacity(table.capacity); setTableNotes(table.notes || '');
    setEditingTable(table);
    setShowTableModal(true);
  }

  function closeTableModal() { setShowTableModal(false); setEditingTable(null); }

  // Compute assigned groups per table
  const groupsByTable: Record<string, GuestGroup[]> = {};
  const unassignedGroups: GuestGroup[] = [];
  groups.forEach((g: GuestGroup) => {
    if (g.tableId) {
      groupsByTable[g.tableId] = [...(groupsByTable[g.tableId] || []), g];
    } else {
      unassignedGroups.push(g);
    }
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <LayoutGrid className="w-6 h-6" /> Seating
          </h1>
          <p className="text-dark-400 mt-1">{tables.length} table{tables.length !== 1 ? 's' : ''}</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg transition-colors">
          <Plus className="w-4 h-4" /> Add Table
        </button>
      </div>

      {loadingTables ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1,2,3].map(i => <div key={i} className="h-40 bg-dark-900/50 rounded-xl animate-pulse" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tables.map((table: WeddingTable) => {
            const assigned = groupsByTable[table.id] || [];
            const occupied = assigned.length;
            const isFull = occupied >= table.capacity;
            return (
              <div key={table.id} className="bg-dark-900/50 border border-dark-800 rounded-xl p-4">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-white">{table.name}</h3>
                    <p className="text-sm text-dark-400">Capacity: {table.capacity}</p>
                    {isFull && (
                      <span className="flex items-center gap-1 text-xs text-yellow-400 mt-1">
                        <AlertTriangle className="w-3 h-3" /> At or over capacity
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(table)} className="p-1.5 text-dark-400 hover:text-white transition-colors text-xs">Edit</button>
                    <button onClick={() => { if (confirm(`Delete "${table.name}"?`)) deleteTable.mutate(table.id); }} className="p-1.5 text-dark-400 hover:text-red-400 transition-colors">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="space-y-1 min-h-8">
                  {assigned.map((g: GuestGroup) => (
                    <div key={g.id} className="flex items-center justify-between text-sm">
                      <span className="text-white">{g.name}</span>
                      <button
                        onClick={() => assignGroup.mutate({ groupId: g.id, tableId: null })}
                        className="text-dark-500 hover:text-red-400 transition-colors text-xs"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
                {unassignedGroups.length > 0 && (
                  <select
                    key={assignSelectKey}
                    className="mt-3 w-full bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-300 focus:outline-none"
                    defaultValue=""
                    onChange={e => {
                      if (e.target.value) {
                        assignGroup.mutate({ groupId: e.target.value, tableId: table.id });
                        setAssignSelectKey(k => k + 1);
                      }
                    }}
                  >
                    <option value="" disabled>Assign a group…</option>
                    {unassignedGroups.map((g: GuestGroup) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </select>
                )}
              </div>
            );
          })}
        </div>
      )}

      {unassignedGroups.length > 0 && (
        <div className="mt-8">
          <h2 className="text-sm font-medium text-dark-400 uppercase tracking-wider mb-3">Unassigned Groups</h2>
          <div className="space-y-2">
            {unassignedGroups.map((g: GuestGroup) => (
              <div key={g.id} className="bg-dark-900/30 border border-dark-800 rounded-lg px-4 py-2 flex items-center justify-between text-sm">
                <span className="text-white">{g.name}</span>
                <span className="text-dark-500">No table assigned</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {showTableModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-900 border border-dark-800 rounded-2xl p-6 w-full max-w-sm">
            <h2 className="text-lg font-semibold text-white mb-4">{editingTable ? 'Edit Table' : 'New Table'}</h2>
            <form onSubmit={e => { e.preventDefault(); editingTable ? updateTable.mutate() : createTable.mutate(); }} className="space-y-4">
              <div>
                <label className="block text-sm text-dark-300 mb-1">Table name *</label>
                <input value={tableName} onChange={e => setTableName(e.target.value)} required placeholder="e.g. Table 1" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
              </div>
              <div>
                <label className="block text-sm text-dark-300 mb-1">Capacity *</label>
                <input type="number" value={tableCapacity} onChange={e => setTableCapacity(Number(e.target.value))} min={1} required className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
              </div>
              <div>
                <label className="block text-sm text-dark-300 mb-1">Notes</label>
                <input value={tableNotes} onChange={e => setTableNotes(e.target.value)} className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={closeTableModal} className="flex-1 py-2 border border-dark-700 text-dark-300 rounded-lg">Cancel</button>
                <button type="submit" disabled={createTable.isPending || updateTable.isPending} className="flex-1 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg disabled:opacity-50">
                  {editingTable ? 'Save' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
