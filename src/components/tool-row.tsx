import { ListRow } from '@/components/list-row';
import { categoryName } from '@/tools/categories';
import type { Tool } from '@/tools/types';

type ToolRowProps = {
  tool: Tool;
  /** What to show under the name. Defaults to the tool's category. */
  detail?: 'category' | 'summary';
};

/** A list row that opens a tool. */
export function ToolRow({ tool, detail = 'category' }: ToolRowProps) {
  return (
    <ListRow
      title={tool.name}
      subtitle={detail === 'summary' ? tool.summary : categoryName(tool.category)}
      icon={tool.icon}
      href={{ pathname: '/tool/[id]', params: { id: tool.id } }}
    />
  );
}
