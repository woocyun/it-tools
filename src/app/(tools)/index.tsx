import { Stack } from 'expo-router';
import { useState } from 'react';

import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { ListRow } from '@/components/list-row';
import { SegmentedControl } from '@/components/segmented-control';
import { ToolRow } from '@/components/tool-row';
import { useFavorites } from '@/favorites/favorites';
import type { ToolListView } from '@/home/stored';
import { useToolListView } from '@/home/use-tool-list-view';
import { toolCount } from '@/tools/format';
import { categoriesWithTools, getTool, searchTools, tools, toolsInCategory } from '@/tools/registry';

const VIEWS: readonly { value: ToolListView; label: string }[] = [
  { value: 'categories', label: 'Categories' },
  { value: 'all', label: 'A–Z' },
];

export default function ToolsScreen() {
  const [query, setQuery] = useState('');
  const [view, setView] = useToolListView();
  const favorites = useFavorites();
  const searching = query.trim() !== '';
  const matches = searchTools(query);
  const favoriteTools = favorites.ids.map(getTool).filter((tool) => tool !== undefined);

  return (
    <Screen>
      <Stack.SearchBar
        placeholder="Search tools"
        placement="stacked"
        hideWhenScrolling={false}
        autoCapitalize="none"
        onChangeText={(event) => setQuery(event.nativeEvent.text)}
        onCancelButtonPress={() => setQuery('')}
      />

      {searching ? (
        matches.length > 0 ? (
          <Section title="Results">
            {matches.map((tool) => (
              <ToolRow key={tool.id} tool={tool} />
            ))}
          </Section>
        ) : (
          <SectionFooter>No tools match “{query.trim()}”.</SectionFooter>
        )
      ) : (
        <>
          {favoriteTools.length > 0 ? (
            <Section title="Favorites">
              {favoriteTools.map((tool) => (
                <ToolRow key={tool.id} tool={tool} />
              ))}
            </Section>
          ) : null}
          <SegmentedControl label="List tools by" options={VIEWS} value={view} onChange={setView} fullWidth />
          {view === 'all' ? (
            <Section>
              {tools.map((tool) => (
                <ToolRow key={tool.id} tool={tool} detail="summary" />
              ))}
            </Section>
          ) : (
            <Section>
              {categoriesWithTools().map((category) => (
                <ListRow
                  key={category.id}
                  title={category.name}
                  subtitle={toolCount(toolsInCategory(category.id).length)}
                  icon={category.icon}
                  iconTone="neutral"
                  href={{ pathname: '/category/[id]', params: { id: category.id } }}
                />
              ))}
            </Section>
          )}
        </>
      )}
    </Screen>
  );
}
