import { ListRow } from '@/components/list-row';
import { useToolHref } from '@/components/tool-href';
import { categoryName } from '@/tools/categories';
import type { Tool } from '@/tools/types';

type ToolRowProps = {
  tool: Tool;
  /** What to show under the name. Defaults to the tool's category. */
  detail?: 'category' | 'summary';
};

/** A list row that opens a tool, in the tab it is shown in. */
export function ToolRow({ tool, detail = 'category' }: ToolRowProps) {
  const toolHref = useToolHref();
  return (
    <ListRow
      title={tool.name}
      subtitle={detail === 'summary' ? tool.summary : categoryName(tool.category)}
      icon={tool.icon}
      href={toolHref(tool.id)}
    />
  );
}
