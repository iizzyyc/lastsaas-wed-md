import { useEffect, useState } from 'react';
import { Settings, Lock } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { weddingConfigApi } from '../../../api/wedding';

function titleToSlug(t: string): string {
  return t
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 50);
}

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
  const [slug, setSlug] = useState('');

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
    setSlug(config.slug || '');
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
      slug,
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

          <div>
            <label className="block text-sm text-dark-300 mb-1">Public URL slug</label>
            <div className="flex gap-2">
              <input
                value={slug}
                onChange={e => setSlug(
                  e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '').substring(0, 50)
                )}
                placeholder="zach-and-sarah"
                className="flex-1 bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-primary-500 font-mono text-sm"
              />
              <button
                type="button"
                onClick={() => { const s = titleToSlug(title); if (s) setSlug(s); }}
                className="px-3 py-2 bg-dark-700 hover:bg-dark-600 text-dark-300 rounded-lg text-sm transition-colors"
              >
                Auto
              </button>
            </div>
            <p className="text-xs text-dark-500 mt-1">Lowercase letters, digits, and hyphens only.</p>
            {slug && (
              <div className="mt-2 p-3 bg-dark-800/50 rounded-lg text-xs text-dark-400 space-y-1">
                <p className="font-medium text-dark-300">Your public wedding URLs:</p>
                <p>Local dev: <code className="text-primary-400">{slug}.wed-md.localtest.me:4280/wedding</code></p>
                <p>Production: <code className="text-primary-400">{slug}.wed-md.com/wedding</code></p>
              </div>
            )}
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
