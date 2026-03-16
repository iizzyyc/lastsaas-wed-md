import type { SectionConfig } from '../../../types/wedding';
interface Props { section: SectionConfig; }
export default function StorySection({ section }: Props) {
  return (
    <section className="py-20 px-6 max-w-3xl mx-auto text-center">
      <h2 className="text-3xl font-serif font-bold mb-8">Our Story</h2>
      <div className="flex flex-col md:flex-row items-center gap-8">
        {section.content.photoUrl && <img src={section.content.photoUrl} alt="Our story" className="w-64 h-64 object-cover rounded-full flex-shrink-0" />}
        {section.content.text && <p className="text-lg opacity-80 leading-relaxed text-left">{section.content.text}</p>}
      </div>
    </section>
  );
}
