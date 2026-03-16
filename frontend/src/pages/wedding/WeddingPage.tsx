import { useQuery } from '@tanstack/react-query';
import { publicWeddingApi } from '../../api/wedding';
import HeroSection from './sections/HeroSection';
import StorySection from './sections/StorySection';
import GallerySection from './sections/GallerySection';
import PartySection from './sections/PartySection';
import ScheduleSection from './sections/ScheduleSection';
import RegistrySection from './sections/RegistrySection';
import RSVPCTASection from './sections/RSVPCTASection';
import type { SectionConfig } from '../../types/wedding';

const THEME_CLASS: Record<string, string> = {
  dark_elegant: 'bg-gray-950 text-white',
  light_romantic: 'bg-rose-50 text-gray-900',
  minimal: 'bg-white text-gray-900',
};

export default function WeddingPage() {
  const { data: config, isLoading, isError } = useQuery({
    queryKey: ['publicWedding'],
    queryFn: publicWeddingApi.get,
  });

  if (isLoading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center opacity-50">Loading…</div>
    </div>
  );

  if (isError || !config) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center opacity-50">Wedding site not available.</div>
    </div>
  );

  const themeClass = THEME_CLASS[config.theme] || 'bg-gray-950 text-white';

  const enabledSections = config.sections.filter((s: SectionConfig) => s.enabled);

  return (
    <div className={`min-h-screen font-serif ${themeClass}`}>
      {enabledSections.map((section: SectionConfig) => {
        switch (section.type) {
          case 'hero': return <HeroSection key="hero" config={config} />;
          case 'story': return <StorySection key="story" section={section} />;
          case 'gallery': return <GallerySection key="gallery" section={section} />;
          case 'party': return <PartySection key="party" section={section} />;
          case 'schedule': return <ScheduleSection key="schedule" section={section} />;
          case 'registry': return <RegistrySection key="registry" section={section} />;
          case 'rsvp': return <RSVPCTASection key="rsvp" section={section} />;
          default: return null;
        }
      })}
    </div>
  );
}
