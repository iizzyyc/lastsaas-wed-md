import { Link } from 'react-router-dom';
import type { SectionConfig } from '../../../types/wedding';
interface Props { section: SectionConfig; }
export default function RSVPCTASection({ section }: Props) {
  const ctaText = section.content.ctaText || 'RSVP';
  return (
    <section className="py-20 px-6 text-center">
      <h2 className="text-3xl font-serif font-bold mb-6">You're Invited</h2>
      <p className="opacity-70 mb-8">Please let us know if you can join us.</p>
      <Link to="/wedding/rsvp" className="inline-block px-8 py-4 border border-current rounded-lg text-lg font-semibold hover:bg-white/10 transition-opacity">
        {ctaText}
      </Link>
    </section>
  );
}
