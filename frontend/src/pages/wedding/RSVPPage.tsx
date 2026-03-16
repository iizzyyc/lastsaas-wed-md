import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { rsvpApi } from '../../api/wedding';
import type { Guest, AttendingStatus, GuestSubmission, RSVPGetResponse } from '../../types/wedding';

export default function RSVPPage() {
  const { token = '' } = useParams<{ token: string }>();
  const [submitted, setSubmitted] = useState(false);
  const [responses, setResponses] = useState<Record<string, Partial<GuestSubmission>>>({});

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['rsvp', token],
    queryFn: () => rsvpApi.get(token),
    enabled: !!token,
    retry: false,
  });

  const submit = useMutation({
    mutationFn: () => {
      const guests: GuestSubmission[] = (data?.guests || []).map((g: Guest) => ({
        guestId: g.id,
        attending: (responses[g.id]?.attending as AttendingStatus) || 'pending',
        mealPreference: responses[g.id]?.mealPreference || '',
        dietaryRestrictions: responses[g.id]?.dietaryRestrictions || '',
        songRequest: responses[g.id]?.songRequest || '',
        noteToCouple: responses[g.id]?.noteToCouple || '',
        plusOneName: responses[g.id]?.plusOneName || '',
      }));
      return rsvpApi.submit(token, guests);
    },
    onSuccess: () => setSubmitted(true),
  });

  function setGuestField(guestId: string, field: keyof GuestSubmission, value: string) {
    setResponses(prev => ({ ...prev, [guestId]: { ...(prev[guestId] || {}), [field]: value } }));
  }

  if (!token) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950 text-white">
      <p className="opacity-50">No RSVP token found. Please use the link from your invitation.</p>
    </div>
  );

  if (isLoading) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950 text-white">
      <p className="opacity-50">Loading your invitation…</p>
    </div>
  );

  if (isError) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    const msg = status === 403 ? 'RSVPs are currently closed.' : 'This invitation link is invalid or has expired.';
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-950 text-white">
        <p className="opacity-50">{msg}</p>
      </div>
    );
  }

  if (submitted) return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gray-950 text-white text-center px-6">
      <h1 className="text-3xl font-serif font-bold mb-4">Thank you!</h1>
      <p className="opacity-70">Your RSVP has been received. We can't wait to celebrate with you!</p>
    </div>
  );

  const rsvpData = data as RSVPGetResponse;
  const attendingField = rsvpData.rsvpFields.find(f => f.field === 'attending' && f.enabled);
  const mealField = rsvpData.rsvpFields.find(f => f.field === 'meal' && f.enabled);
  const dietaryField = rsvpData.rsvpFields.find(f => f.field === 'dietary' && f.enabled);
  const songField = rsvpData.rsvpFields.find(f => f.field === 'song_request' && f.enabled);
  const noteField = rsvpData.rsvpFields.find(f => f.field === 'note_to_couple' && f.enabled);
  const plusOneField = rsvpData.rsvpFields.find(f => f.field === 'plus_one' && f.enabled);

  return (
    <div className="min-h-screen bg-gray-950 text-white py-16 px-6">
      <div className="max-w-lg mx-auto">
        <h1 className="text-3xl font-serif font-bold text-center mb-2">RSVP</h1>
        <p className="text-center opacity-60 mb-10">{rsvpData.group.name}</p>

        <form onSubmit={e => { e.preventDefault(); submit.mutate(); }} className="space-y-8">
          {rsvpData.guests.map((guest: Guest) => (
            <div key={guest.id} className="bg-white/5 border border-white/10 rounded-2xl p-6">
              <h2 className="font-semibold text-lg mb-4">
                {guest.firstName} {guest.lastName}
                {guest.isPrimary && <span className="ml-2 text-xs opacity-50">(Primary)</span>}
              </h2>

              {attendingField && (
                <div className="mb-4">
                  <label className="block text-sm opacity-70 mb-2">{attendingField.label}</label>
                  <div className="flex gap-3">
                    {(['yes', 'no', 'pending'] as AttendingStatus[]).map(val => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setGuestField(guest.id, 'attending', val)}
                        className={`flex-1 py-2 rounded-lg border capitalize text-sm transition-colors ${
                          (responses[guest.id]?.attending || guest.attending) === val
                            ? 'border-white bg-white/10'
                            : 'border-white/20 hover:border-white/40'
                        }`}
                      >
                        {val === 'yes' ? 'Attending' : val === 'no' ? 'Not Attending' : 'Undecided'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {mealField && (
                <div className="mb-4">
                  <label htmlFor={`meal-${guest.id}`} className="block text-sm opacity-70 mb-1">{mealField.label}</label>
                  <input id={`meal-${guest.id}`} value={responses[guest.id]?.mealPreference || ''} onChange={e => setGuestField(guest.id, 'mealPreference', e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none" />
                </div>
              )}

              {dietaryField && (
                <div className="mb-4">
                  <label htmlFor={`dietary-${guest.id}`} className="block text-sm opacity-70 mb-1">{dietaryField.label}</label>
                  <input id={`dietary-${guest.id}`} value={responses[guest.id]?.dietaryRestrictions || ''} onChange={e => setGuestField(guest.id, 'dietaryRestrictions', e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none" />
                </div>
              )}

              {songField && (
                <div className="mb-4">
                  <label htmlFor={`song-${guest.id}`} className="block text-sm opacity-70 mb-1">{songField.label}</label>
                  <input id={`song-${guest.id}`} value={responses[guest.id]?.songRequest || ''} onChange={e => setGuestField(guest.id, 'songRequest', e.target.value)} className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none" />
                </div>
              )}

              {noteField && (
                <div className="mb-4">
                  <label htmlFor={`note-${guest.id}`} className="block text-sm opacity-70 mb-1">{noteField.label}</label>
                  <textarea id={`note-${guest.id}`} value={responses[guest.id]?.noteToCouple || ''} onChange={e => setGuestField(guest.id, 'noteToCouple', e.target.value)} rows={2} className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none" />
                </div>
              )}

              {plusOneField && (responses[guest.id]?.attending || guest.attending) === 'yes' && (
                <div>
                  <label htmlFor={`plusone-${guest.id}`} className="block text-sm opacity-70 mb-1">{plusOneField.label} — Guest name</label>
                  <input id={`plusone-${guest.id}`} value={responses[guest.id]?.plusOneName || ''} onChange={e => setGuestField(guest.id, 'plusOneName', e.target.value)} placeholder="Plus one's name" className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none" />
                </div>
              )}
            </div>
          ))}

          <button
            type="submit"
            disabled={submit.isPending}
            className="w-full py-4 bg-white text-gray-900 font-semibold rounded-xl hover:bg-gray-100 transition-colors disabled:opacity-50"
          >
            {submit.isPending ? 'Submitting…' : 'Submit RSVP'}
          </button>
        </form>
      </div>
    </div>
  );
}
