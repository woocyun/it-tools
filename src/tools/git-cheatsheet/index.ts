import type { Tool } from '../types';
import { GitCheatsheetScreen } from './screen';

export const gitCheatsheet: Tool = {
  id: 'git-cheatsheet',
  name: 'Git cheatsheet',
  category: 'development',
  summary: 'Everyday Git commands, searchable',
  keywords: ['git', 'commands', 'cheatsheet', 'reference', 'memo', 'vcs', 'version control', 'branch', 'commit', 'rebase', 'stash'],
  icon: 'arrow.triangle.branch',
  Screen: GitCheatsheetScreen,
};
