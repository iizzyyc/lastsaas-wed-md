import type { SectionConfig } from '../../../types/wedding';
interface Props { section: SectionConfig; }
export default function ScheduleSection({ section }: Props) {
  const events = (section.content as any).events as Array<{time: string; title: string; description?: string; location?: string}> || [];
  return (
    <section className="py-20 px-6 max-w-2xl mx-auto">
      <h2 className="text-3xl font-serif font-bold text-center mb-10">Schedule</h2>
      <div className="space-y-6">
        {events.map((ev, i) => (
          <div key={i} className="flex gap-4">
            <div className="text-right w-20 flex-shrink-0 opacity-60 text-sm pt-0.5">{ev.time}</div>
            <div className="flex-1 pl-4 border-l border-current/20">
              <p className="font-semibold">{ev.title}</p>
              {ev.description && <p className="text-sm opacity-70 mt-1">{ev.description}</p>}
              {ev.location && <p className="text-xs opacity-50 mt-0.5">{ev.location}</p>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
