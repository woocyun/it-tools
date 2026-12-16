/** How the Tools screen lists the tools: grouped by category, or all of them by name. */
export type ToolListView = 'categories' | 'all';

/** Reads the saved view. Anything unknown counts as the default, categories. */
export function parseStoredView(stored: string | null): ToolListView {
  return stored === 'all' ? 'all' : 'categories';
}
