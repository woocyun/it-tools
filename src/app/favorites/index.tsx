import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { ToolRow } from '@/components/tool-row';
import { useFavorites } from '@/favorites/favorites';
import { getTool } from '@/tools/registry';

export default function FavoritesScreen() {
  const favorites = useFavorites();
  const tools = favorites.ids.map(getTool).filter((tool) => tool !== undefined);

  return (
    <Screen>
      {tools.length > 0 ? (
        <Section>
          {tools.map((tool) => (
            <ToolRow key={tool.id} tool={tool} />
          ))}
        </Section>
      ) : (
        <SectionFooter>
          No favorites yet. Open a tool and tap the star to keep it here.
        </SectionFooter>
      )}
    </Screen>
  );
}
