import { useEffect, useState } from 'react';
import { Globe, ExternalLink } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { weddingConfigApi } from '../../../api/wedding';
import type { SectionConfig, RSVPFieldConfig, WeddingTheme } from '../../../types/wedding';

const SECTION_LABELS: Record<string, string> = {
  hero: 'Hero Banner', story: 'Our Story', gallery: 'Photo Gallery',
  party: 'Wedding Party', schedule: 'Schedule', registry: 'Registry Links', rsvp: 'RSVP Call-to-Action',
};

const THEMES: { value: WeddingTheme; label: string }[] = [
  { value: 'dark_elegant', label: 'Dark Elegant' },
  { value: 'light_romantic', label: 'Light Romantic' },
  { value: 'minimal', label: 'Minimal' },
];

export default function WebsiteConfigPage() {
  const queryClient = useQueryClient();
  const { data: config, isLoading } = useQuery({ queryKey: ['weddingConfig'], queryFn: weddingConfigApi.get });

  const [sections, setSections] = useState<SectionConfig[]>([]);
  const [rsvpFields, setRsvpFields] = useState<RSVPFieldConfig[]>([]);
  const [theme, setTheme] = useState<WeddingTheme>('dark_elegant');

  useEffect(() => {
    if (!config) return;
    setSections(config.sections || []);
    setRsvpFields(config.rsvpFields || []);
    setTheme(config.theme || 'dark_elegant');
  }, [config]);

  const save = useMutation({
    mutationFn: (payload: Parameters<typeof weddingConfigApi.update>[0]) => weddingConfigApi.update(payload),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['weddingConfig'] }); toast.success('Website config saved'); },
    onError: () => toast.error('Failed to save config'),
  });

  function toggleSection(index: number) {
    setSections(prev => prev.map((s, i) => i === index ? { ...s, enabled: !s.enabled } : s));
  }

  function toggleRsvpField(index: number) {
    setRsvpFields(prev => prev.map((f, i) => i === index ? { ...f, enabled: !f.enabled } : f));
  }

  function toggleRsvpRequired(index: number) {
    setRsvpFields(prev => prev.map((f, i) => i === index ? { ...f, required: !f.required } : f));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!config) return;
    save.mutate({ ...config, sections, rsvpFields, theme });
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Globe className="w-6 h-6" /> Website Config
          </h1>
          <p className="text-dark-400 mt-1">Configure your public wedding site.</p>
        </div>
        <a href="/wedding" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-primary-400 hover:text-primary-300 transition-colors">
          Preview <ExternalLink className="w-4 h-4" />
        </a>
      </div>

      {isLoading ? (
        <div className="animate-pulse h-40 bg-dark-900/50 rounded-xl" />
      ) : (
      <form onSubmit={handleSubmit} className="space-y-6 max-w-2xl">

        {/* Theme */}
        <div className="bg-dark-900/50 border border-dark-800 rounded-xl p-6">
          <h2 className="text-sm font-medium text-dark-300 uppercase tracking-wider mb-4">Theme</h2>
          <div className="flex gap-3">
            {THEMES.map(t => (
              <button
                key={t.value}
                type="button"
                onClick={() => setTheme(t.value)}
                className={`px-4 py-2 rounded-lg border text-sm transition-colors ${theme === t.value ? 'border-primary-500 bg-primary-500/10 text-primary-300' : 'border-dark-700 text-dark-300 hover:border-dark-600'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Sections */}
        <div className="bg-dark-900/50 border border-dark-800 rounded-xl p-6">
          <h2 className="text-sm font-medium text-dark-300 uppercase tracking-wider mb-4">Sections</h2>
          <p className="text-xs text-dark-500 mb-4">Toggle sections to show/hide on your public site.</p>
          <div className="space-y-3">
            {sections.map((section, i) => (
              <div key={section.type} className="flex items-center justify-between py-2 border-b border-dark-800 last:border-0">
                <span className="text-white text-sm">{SECTION_LABELS[section.type] || section.type}</span>
                <label className="flex items-center gap-2 cursor-pointer">
                  <span className="text-xs text-dark-400">{section.enabled ? 'Visible' : 'Hidden'}</span>
                  <div
                    onClick={() => toggleSection(i)}
                    className={`w-10 h-6 rounded-full transition-colors cursor-pointer ${section.enabled ? 'bg-primary-600' : 'bg-dark-700'}`}
                  >
                    <div className={`w-4 h-4 mt-1 rounded-full bg-white transition-transform ${section.enabled ? 'translate-x-5' : 'translate-x-1'}`} />
                  </div>
                </label>
              </div>
            ))}
          </div>
        </div>

        {/* RSVP Fields */}
        <div className="bg-dark-900/50 border border-dark-800 rounded-xl p-6">
          <h2 className="text-sm font-medium text-dark-300 uppercase tracking-wider mb-4">RSVP Form Fields</h2>
          <div className="space-y-3">
            {rsvpFields.map((field, i) => (
              <div key={field.field} className="flex items-center gap-4 py-2 border-b border-dark-800 last:border-0">
                <div className="flex-1">
                  <p className="text-white text-sm">{field.label || field.field}</p>
                </div>
                <label className="flex items-center gap-1 text-xs text-dark-400 cursor-pointer">
                  <input type="checkbox" checked={field.required} onChange={() => toggleRsvpRequired(i)} disabled={!field.enabled} className="accent-primary-500" />
                  Required
                </label>
                <div
                  onClick={() => toggleRsvpField(i)}
                  className={`w-10 h-6 rounded-full transition-colors cursor-pointer flex-shrink-0 ${field.enabled ? 'bg-primary-600' : 'bg-dark-700'}`}
                >
                  <div className={`w-4 h-4 mt-1 rounded-full bg-white transition-transform ${field.enabled ? 'translate-x-5' : 'translate-x-1'}`} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <button type="submit" disabled={save.isPending} className="px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors disabled:opacity-50">
          {save.isPending ? 'Saving…' : 'Save Config'}
        </button>
      </form>
      )}
    </div>
  );
}
