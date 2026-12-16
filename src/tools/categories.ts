import type { Category, CategoryId } from './types';

const registered: readonly Category[] = [
  { id: 'crypto', name: 'Crypto', icon: 'key' },
  { id: 'converter', name: 'Converter', icon: 'arrow.left.arrow.right' },
  { id: 'web', name: 'Web', icon: 'globe' },
  { id: 'network', name: 'Network', icon: 'network' },
  { id: 'text', name: 'Text', icon: 'textformat' },
  { id: 'math', name: 'Math', icon: 'plus.forwardslash.minus' },
  { id: 'measurement', name: 'Measurement', icon: 'ruler' },
  { id: 'development', name: 'Development', icon: 'chevron.left.forwardslash.chevron.right' },
  { id: 'images', name: 'Images and videos', icon: 'photo.on.rectangle' },
  { id: 'data', name: 'Data', icon: 'list.bullet.rectangle' },
];

/** Every category, ordered by name. One with no tools is not shown. */
export const categories: readonly Category[] = [...registered].sort((a, b) => a.name.localeCompare(b.name));

export function getCategory(id: string): Category | undefined {
  return categories.find((category) => category.id === id);
}

export function categoryName(id: CategoryId): string {
  return getCategory(id)?.name ?? id;
}
