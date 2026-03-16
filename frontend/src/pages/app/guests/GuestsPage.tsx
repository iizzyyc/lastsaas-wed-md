import { useState, useEffect } from 'react';
import { Users, Plus, Mail, Trash2, ChevronDown, ChevronRight, UserPlus } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { guestGroupsApi, guestsApi } from '../../../api/wedding';
import type { GuestGroup, Guest } from '../../../types/wedding';

const ATTENDING_COLORS: Record<string, string> = {
  yes: 'bg-green-500/20 text-green-400',
  no: 'bg-red-500/20 text-red-400',
  pending: 'bg-dark-700 text-dark-400',
};

export default function GuestsPage() {
  const queryClient = useQueryClient();
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [editingGroup, setEditingGroup] = useState<GuestGroup | null>(null);
  const [groupName, setGroupName] = useState('');
  const [groupEmail, setGroupEmail] = useState('');
  const [groupNotes, setGroupNotes] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [hasAutoExpanded, setHasAutoExpanded] = useState(false);
  const [addingGuestToGroup, setAddingGuestToGroup] = useState<string | null>(null);
  const [guestFirstName, setGuestFirstName] = useState('');
  const [guestLastName, setGuestLastName] = useState('');

  const { data: groups = [], isLoading } = useQuery({
    queryKey: ['groups'],
    queryFn: guestGroupsApi.list,
  });

  const { data: allGuests = [] } = useQuery({
    queryKey: ['guests'],
    queryFn: () => guestsApi.list(),
  });

  // Auto-expand all groups on initial load so guests are visible in the DOM
  useEffect(() => {
    if (groups.length > 0 && !hasAutoExpanded) {
      setExpandedGroups(new Set(groups.map((g: GuestGroup) => g.id)));
      setHasAutoExpanded(true);
    }
  }, [groups, hasAutoExpanded]);

  const createGroup = useMutation({
    mutationFn: () => guestGroupsApi.create({ name: groupName, primaryEmail: groupEmail, notes: groupNotes }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['groups'] }); toast.success('Group added'); closeGroupModal(); },
    onError: () => toast.error('Failed to add group'),
  });

  const updateGroup = useMutation({
    mutationFn: () => guestGroupsApi.update(editingGroup!.id, { name: groupName, primaryEmail: groupEmail, notes: groupNotes }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['groups'] }); toast.success('Group updated'); closeGroupModal(); },
    onError: () => toast.error('Failed to update group'),
  });

  const deleteGroup = useMutation({
    mutationFn: (id: string) => guestGroupsApi.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['groups'] }); queryClient.invalidateQueries({ queryKey: ['guests'] }); toast.success('Group deleted'); },
    onError: () => toast.error('Failed to delete group'),
  });

  const sendInvite = useMutation({
    mutationFn: (id: string) => guestGroupsApi.sendInvite(id),
    onSuccess: () => toast.success('Invite sent'),
    onError: () => toast.error('Failed to send invite'),
  });

  const addGuest = useMutation({
    mutationFn: (groupId: string) => guestsApi.addToGroup(groupId, { firstName: guestFirstName, lastName: guestLastName }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['guests'] }); toast.success('Guest added'); setAddingGuestToGroup(null); setGuestFirstName(''); setGuestLastName(''); },
    onError: () => toast.error('Failed to add guest'),
  });

  const deleteGuest = useMutation({
    mutationFn: (id: string) => guestsApi.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['guests'] }); toast.success('Guest removed'); },
    onError: () => toast.error('Failed to remove guest'),
  });

  function openCreate() { setGroupName(''); setGroupEmail(''); setGroupNotes(''); setEditingGroup(null); setShowGroupModal(true); }
  function openEdit(g: GuestGroup) { setGroupName(g.name); setGroupEmail(g.primaryEmail); setGroupNotes(g.notes); setEditingGroup(g); setShowGroupModal(true); }
  function closeGroupModal() { setShowGroupModal(false); setEditingGroup(null); }

  function toggleExpanded(id: string) {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  const guestsByGroup: Record<string, Guest[]> = {};
  allGuests.forEach((g: Guest) => {
    guestsByGroup[g.groupId] = [...(guestsByGroup[g.groupId] || []), g];
  });

  const totalGuests = allGuests.length;
  const attendingYes = allGuests.filter((g: Guest) => g.attending === 'yes').length;

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Users className="w-6 h-6" /> Guests
          </h1>
          <p className="text-dark-400 mt-1">{totalGuests} invited · {attendingYes} attending</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg transition-colors">
          <Plus className="w-4 h-4" /> Add Group
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-16 bg-dark-900/50 rounded-xl animate-pulse" />)}</div>
      ) : groups.length === 0 ? (
        <div className="text-center py-16 text-dark-400">
          <Users className="w-12 h-12 mx-auto mb-4 opacity-30" />
          <p>No groups yet. Add a group to start building your guest list.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {groups.map((group: GuestGroup) => {
            const guests = guestsByGroup[group.id] || [];
            const isExpanded = expandedGroups.has(group.id);
            return (
              <div key={group.id} className="bg-dark-900/50 border border-dark-800 rounded-xl overflow-hidden">
                <div className="flex items-center gap-3 p-4">
                  <button onClick={() => toggleExpanded(group.id)} className="text-dark-400 hover:text-white transition-colors">
                    {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <span className="font-medium text-white">{group.name}</span>
                    {group.primaryEmail && <span className="text-sm text-dark-400 ml-2">{group.primaryEmail}</span>}
                    <span className="text-xs text-dark-500 ml-2">{guests.length} guest{guests.length !== 1 ? 's' : ''}</span>
                    {group.rsvpSubmittedAt && <span className="ml-2 text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full">RSVP'd</span>}
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button onClick={() => sendInvite.mutate(group.id)} disabled={sendInvite.isPending} title="Send invite" className="p-1.5 text-dark-400 hover:text-primary-400 transition-colors">
                      <Mail className="w-4 h-4" />
                    </button>
                    <button onClick={() => openEdit(group)} className="p-1.5 text-dark-400 hover:text-white transition-colors text-sm">Edit</button>
                    <button onClick={() => { if (confirm(`Delete "${group.name}" and all guests?`)) deleteGroup.mutate(group.id); }} className="p-1.5 text-dark-400 hover:text-red-400 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {isExpanded && (
                  <div className="border-t border-dark-800 px-4 pb-3">
                    <div className="space-y-1 pt-2">
                      {guests.map((guest: Guest) => (
                        <div key={guest.id} className="flex items-center gap-2 text-sm py-1">
                          <span className="flex-1 text-white">{guest.firstName} {guest.lastName}</span>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${ATTENDING_COLORS[guest.attending] || ''}`}>{guest.attending}</span>
                          {guest.mealPreference && <span className="text-xs text-dark-500">{guest.mealPreference}</span>}
                          <button onClick={() => { if (confirm(`Remove ${guest.firstName}?`)) deleteGuest.mutate(guest.id); }} className="p-1 text-dark-500 hover:text-red-400 transition-colors">
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                    {addingGuestToGroup === group.id ? (
                      <form onSubmit={e => { e.preventDefault(); addGuest.mutate(group.id); }} className="flex items-center gap-2 mt-2">
                        <input value={guestFirstName} onChange={e => setGuestFirstName(e.target.value)} placeholder="First name" required className="flex-1 bg-dark-800 border border-dark-700 rounded-lg px-2 py-1 text-sm text-white focus:outline-none focus:border-primary-500" />
                        <input value={guestLastName} onChange={e => setGuestLastName(e.target.value)} placeholder="Last name" className="flex-1 bg-dark-800 border border-dark-700 rounded-lg px-2 py-1 text-sm text-white focus:outline-none focus:border-primary-500" />
                        <button type="submit" disabled={addGuest.isPending} className="px-3 py-1 bg-primary-600 text-white rounded-lg text-sm">Add</button>
                        <button type="button" onClick={() => setAddingGuestToGroup(null)} className="px-3 py-1 text-dark-400 text-sm">Cancel</button>
                      </form>
                    ) : (
                      <button onClick={() => { setAddingGuestToGroup(group.id); setGuestFirstName(''); setGuestLastName(''); }} className="flex items-center gap-1 mt-2 text-xs text-dark-400 hover:text-white transition-colors">
                        <UserPlus className="w-3 h-3" /> Add guest
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showGroupModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-900 border border-dark-800 rounded-2xl p-6 w-full max-w-sm">
            <h2 className="text-lg font-semibold text-white mb-4">{editingGroup ? 'Edit Group' : 'New Group'}</h2>
            <form onSubmit={e => { e.preventDefault(); editingGroup ? updateGroup.mutate() : createGroup.mutate(); }} className="space-y-3">
              <div>
                <label className="block text-sm text-dark-300 mb-1">Group name *</label>
                <input value={groupName} onChange={e => setGroupName(e.target.value)} required placeholder="e.g. The Smiths" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
              </div>
              <div>
                <label className="block text-sm text-dark-300 mb-1">Primary email</label>
                <input type="email" value={groupEmail} onChange={e => setGroupEmail(e.target.value)} className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
              </div>
              <div>
                <label className="block text-sm text-dark-300 mb-1">Notes</label>
                <input value={groupNotes} onChange={e => setGroupNotes(e.target.value)} className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={closeGroupModal} className="flex-1 py-2 border border-dark-700 text-dark-300 rounded-lg">Cancel</button>
                <button type="submit" disabled={createGroup.isPending || updateGroup.isPending} className="flex-1 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg disabled:opacity-50">
                  {editingGroup ? 'Save' : 'Add Group'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
