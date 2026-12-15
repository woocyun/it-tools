import { Stack, useLocalSearchParams } from 'expo-router';

import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { ToolRow } from '@/components/tool-row';
import { getCategory } from '@/tools/categories';
import { toolsInCategory } from '@/tools/registry';

export default function CategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const category = getCategory(id);
  const tools = category ? toolsInCategory(category.id) : [];

  return (
    <Screen>
      <Stack.Screen options={{ title: category?.name ?? 'Category' }} />
      {tools.length > 0 ? (
        <Section>
          {tools.map((tool) => (
            <ToolRow key={tool.id} tool={tool} detail="summary" />
          ))}
        </Section>
      ) : (
        <SectionFooter>There are no tools in this category.</SectionFooter>
      )}
    </Screen>
  );
}
