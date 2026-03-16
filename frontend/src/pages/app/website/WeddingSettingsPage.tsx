import { useEffect, useState } from 'react';
import { Settings, Lock } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { weddingConfigApi } from '../../../api/wedding';

export default function WeddingSettingsPage() {
  const queryClient = useQueryClient();
  const { data: config, isLoading } = useQuery({ queryKey: ['weddingConfig'], queryFn: weddingConfigApi.get });

  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [venueName, setVenueName] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  const [dressCode, setDressCode] = useState('');
  const [totalBudgetDollars, setTotalBudgetDollars] = useState('');
  const [rsvpLocked, setRsvpLocked] = useState(false);

  useEffect(() => {
    if (!config) return;
    setTitle(config.title || '');
    setDate(config.date ? config.date.substring(0, 10) : '');
    setVenueName(config.venueName || '');
    setVenueAddress(config.venueAddress || '');
    setDressCode(config.dressCode || '');
    // totalBudget stored as cents, display as dollars
    setTotalBudgetDollars(config.totalBudget ? String(config.totalBudget / 100) : '');
    setRsvpLocked(config.rsvpLocked ?? false);
  }, [config]);

  const save = useMutation({
    mutationFn: (payload: Parameters<typeof weddingConfigApi.update>[0]) => weddingConfigApi.update(payload),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['weddingConfig'] }); toast.success('Settings saved'); },
    onError: () => toast.error('Failed to save settings'),
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!config) return;
    save.mutate({
      ...config,
      title,
      date: date ? new Date(date).toISOString() : null,
      venueName,
      venueAddress,
      dressCode,
      totalBudget: totalBudgetDollars ? Math.round(parseFloat(totalBudgetDollars) * 100) : 0,
      rsvpLocked,
    });
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Settings className="w-6 h-6" /> Wedding Settings
        </h1>
        <p className="text-dark-400 mt-1">Core wedding details and configuration.</p>
      </div>

      {isLoading ? (
        <div className="animate-pulse h-40 bg-dark-900/50 rounded-xl" />
      ) : (
      <form onSubmit={handleSubmit} className="space-y-6 max-w-2xl">
        <div className="bg-dark-900/50 border border-dark-800 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-medium text-dark-300 uppercase tracking-wider">Details</h2>

          <div>
            <label className="block text-sm text-dark-300 mb-1">Wedding title *</label>
            <input value={title} onChange={e => setTitle(e.target.value)} required placeholder="Sarah & John" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
          </div>

          <div>
            <label className="block text-sm text-dark-300 mb-1">Wedding date</label>
            <input type="date" value={date} onChange={e => setDate(e.target.value)} className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
          </div>

          <div>
            <label className="block text-sm text-dark-300 mb-1">Venue name</label>
            <input value={venueName} onChange={e => setVenueName(e.target.value)} placeholder="Grand Ballroom" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
          </div>

          <div>
            <label className="block text-sm text-dark-300 mb-1">Venue address</label>
            <input value={venueAddress} onChange={e => setVenueAddress(e.target.value)} placeholder="123 Main St, City, State" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
          </div>

          <div>
            <label className="block text-sm text-dark-300 mb-1">Dress code</label>
            <input value={dressCode} onChange={e => setDressCode(e.target.value)} placeholder="Black Tie" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
          </div>
        </div>

        <div className="bg-dark-900/50 border border-dark-800 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-medium text-dark-300 uppercase tracking-wider">Budget</h2>
          <div>
            <label className="block text-sm text-dark-300 mb-1">Total budget (dollars)</label>
            <input type="number" value={totalBudgetDollars} onChange={e => setTotalBudgetDollars(e.target.value)} min={0} step={0.01} placeholder="50000" className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500" />
            <p className="text-xs text-dark-500 mt-1">Leave blank or 0 to not set a budget envelope.</p>
          </div>
        </div>

        <div className="bg-dark-900/50 border border-dark-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 text-white font-medium">
                <Lock className="w-4 h-4" /> Lock RSVPs
              </div>
              <p className="text-sm text-dark-400 mt-0.5">When locked, guests cannot submit new RSVPs via magic links.</p>
            </div>
            <input type="checkbox" checked={rsvpLocked} onChange={e => setRsvpLocked(e.target.checked)} className="w-5 h-5 accent-primary-500 cursor-pointer" />
          </div>
        </div>

        <button type="submit" disabled={save.isPending} className="px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors disabled:opacity-50">
          {save.isPending ? 'Saving…' : 'Save Settings'}
        </button>
      </form>
      )}
    </div>
  );
}
