import { CheatsheetList } from '@/components/cheatsheet-list';

import { gitSections, gitVersion } from './git-commands';

export function GitCheatsheetScreen() {
  return (
    <CheatsheetList
      sections={gitSections}
      searchLabel="Search Git commands"
      searchPlaceholder="Command or task"
      searchHint="Tap a command to copy it. Replace the highlighted placeholders, such as <branch>."
      noun="commands"
      footer={`Checked against the Git ${gitVersion} documentation.`}
    />
  );
}
