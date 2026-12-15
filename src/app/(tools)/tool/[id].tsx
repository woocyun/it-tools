import { Stack, useLocalSearchParams } from 'expo-router';

import { FavoriteButton } from '@/components/favorite-button';
import { Screen } from '@/components/screen';
import { SectionFooter } from '@/components/section';
import { getTool } from '@/tools/registry';

export default function ToolScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const tool = getTool(id);

  if (!tool) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Tool not found' }} />
        <SectionFooter>This tool is not part of this version of the app.</SectionFooter>
      </Screen>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: tool.name,
          headerRight: () => <FavoriteButton toolId={tool.id} />,
        }}
      />
      <tool.Screen />
    </>
  );
}
