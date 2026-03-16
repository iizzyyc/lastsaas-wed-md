import type { SectionConfig } from '../../../types/wedding';
interface Props { section: SectionConfig; }
export default function RegistrySection({ section }: Props) {
  const links = (section.content as any).links as Array<{label: string; url: string}> || [];
  return (
    <section className="py-20 px-6 text-center">
      <h2 className="text-3xl font-serif font-bold mb-8">Registry</h2>
      <div className="flex flex-wrap justify-center gap-4">
        {links.map((link, i) => (
          <a key={i} href={link.url} target="_blank" rel="noopener noreferrer" className="px-6 py-3 border border-current rounded-lg hover:bg-white/10 transition-colors">
            {link.label}
          </a>
        ))}
      </div>
    </section>
  );
}
