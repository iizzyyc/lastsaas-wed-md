import type { SectionConfig } from '../../../types/wedding';
interface Props { section: SectionConfig; }
export default function GallerySection({ section }: Props) {
  const photos = (section.content as any).photos as Array<{url: string; caption: string}> || [];
  return (
    <section className="py-20 px-6">
      <h2 className="text-3xl font-serif font-bold text-center mb-10">Gallery</h2>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 max-w-5xl mx-auto">
        {photos.map((photo, i) => (
          <div key={i} className="aspect-square overflow-hidden rounded-lg">
            <img src={photo.url} alt={photo.caption} className="w-full h-full object-cover hover:scale-105 transition-transform" />
          </div>
        ))}
      </div>
    </section>
  );
}
