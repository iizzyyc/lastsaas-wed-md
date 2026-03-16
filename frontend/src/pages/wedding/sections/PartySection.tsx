import type { SectionConfig } from '../../../types/wedding';
interface Props { section: SectionConfig; }
export default function PartySection({ section }: Props) {
  const members = (section.content as any).members as Array<{name: string; title: string; photoUrl?: string}> || [];
  return (
    <section className="py-20 px-6">
      <h2 className="text-3xl font-serif font-bold text-center mb-10">Wedding Party</h2>
      <div className="flex flex-wrap justify-center gap-8 max-w-4xl mx-auto">
        {members.map((m, i) => (
          <div key={i} className="text-center w-32">
            {m.photoUrl
              ? <img src={m.photoUrl} alt={m.name} className="w-24 h-24 rounded-full object-cover mx-auto mb-3" />
              : <div className="w-24 h-24 rounded-full bg-gray-700 mx-auto mb-3 flex items-center justify-center text-2xl">{m.name[0]}</div>
            }
            <p className="font-semibold text-sm">{m.name}</p>
            <p className="text-xs opacity-60">{m.title}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
