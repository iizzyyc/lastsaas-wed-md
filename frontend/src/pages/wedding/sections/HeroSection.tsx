import type { PublicWeddingConfig } from '../../../types/wedding';
interface Props { config: PublicWeddingConfig; }
export default function HeroSection({ config }: Props) {
  const dateStr = config.date ? new Date(config.date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '';
  const heroSection = config.sections.find(s => s.type === 'hero');
  const subtitle = heroSection?.content.subtitle;
  return (
    <section className="min-h-screen flex flex-col items-center justify-center text-center px-6 py-20 relative">
      {/^(https?:\/\/|\/)/.test(config.heroImageUrl) && (
        <div className="absolute inset-0 bg-cover bg-center opacity-20" style={{ backgroundImage: `url(${config.heroImageUrl})` }} />
      )}
      <div className="relative z-10">
        <h1 className="text-5xl md:text-7xl font-serif font-bold mb-4">{config.title}</h1>
        {subtitle && <p className="text-xl md:text-2xl mb-6 opacity-80">{subtitle}</p>}
        {dateStr && !subtitle && <p className="text-xl md:text-2xl mb-2 opacity-80">{dateStr}</p>}
        {config.venueName && <p className="text-lg opacity-60">{config.venueName}</p>}
        {config.venueAddress && <p className="text-base opacity-50">{config.venueAddress}</p>}
        {config.dressCode && <p className="mt-4 text-sm opacity-50 uppercase tracking-widest">Dress code: {config.dressCode}</p>}
      </div>
    </section>
  );
}
