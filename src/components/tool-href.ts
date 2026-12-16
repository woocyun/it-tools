import { useSegments, type Href } from 'expo-router';

type ToolParams = Record<string, string>;

/**
 * The route that opens a tool in the tab the user is in. The Favorites tab has its own
 * copy of the tool route, so a tool opened there stays in that tab and Back returns to
 * Favorites. Every other screen uses `/tool/[id]`, which deep links also open.
 */
export function toolHref(segments: readonly string[], id: string, params: ToolParams = {}): Href {
  const pathname = segments[0] === 'favorites' ? '/favorites/tool/[id]' : '/tool/[id]';
  return { pathname, params: { ...params, id } };
}

/** `toolHref` for the tab the current screen is in. */
export function useToolHref(): (id: string, params?: ToolParams) => Href {
  const segments = useSegments();
  return (id, params) => toolHref(segments, id, params);
}
