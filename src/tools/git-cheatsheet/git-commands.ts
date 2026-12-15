/**
 * Everyday Git commands, grouped by task.
 *
 * Written for Git 2.56 and checked against the reference manual at https://git-scm.com/docs.
 * Current commands come first (`git switch`, `git restore`); the older form each one replaces
 * is named in its description. Placeholders are written as `<name>` in angle brackets.
 */

import type { CheatsheetSection } from '@/cheatsheet/cheatsheet';

/** The Git release these commands were checked against. */
export const gitVersion = '2.56';

export const gitSections: readonly CheatsheetSection[] = [
  {
    title: 'Setup and config',
    entries: [
      {
        command: 'git config --global user.name "<name>"',
        description: 'Sets the name recorded as the author of your commits, for every repository.',
        keywords: ['identity', 'author', 'username'],
      },
      {
        command: 'git config --global user.email "<email>"',
        description: 'Sets the email address recorded with your commits, for every repository.',
        keywords: ['identity', 'author', 'mail'],
      },
      {
        command: 'git config user.email "<email>"',
        description: 'Sets the email for the current repository only, overriding the global one.',
        keywords: ['identity', 'local', 'per repository'],
      },
      {
        command: 'git config --global init.defaultBranch main',
        description: 'Names the first branch of new repositories `main`.',
        keywords: ['master', 'default branch', 'init'],
      },
      {
        command: 'git config --global core.editor "<editor>"',
        description: 'Chooses the editor Git opens for commit messages and interactive rebases.',
        keywords: ['vim', 'nano', 'code'],
      },
      {
        command: 'git config --global pull.rebase true',
        description: 'Makes `git pull` rebase your local commits instead of creating a merge commit.',
        keywords: ['pull', 'rebase', 'merge'],
      },
      {
        command: 'git config --list --show-origin',
        description: 'Lists every setting in effect and the file it comes from.',
        keywords: ['show', 'settings', 'view'],
      },
      {
        command: 'git config --global alias.<alias> "<command>"',
        description: 'Creates a shortcut, so `git <alias>` runs `git <command>`.',
        keywords: ['shortcut', 'alias'],
      },
    ],
  },
  {
    title: 'Starting a repository',
    entries: [
      {
        command: 'git init',
        description: 'Turns the current folder into a new, empty repository.',
        keywords: ['create', 'new', 'repository'],
      },
      {
        command: 'git init -b <branch>',
        description: 'Creates a repository whose first branch is called `<branch>`. Long form: `--initial-branch`.',
        keywords: ['create', 'new', 'main'],
      },
      {
        command: 'git clone <url>',
        description: 'Downloads a repository and its history into a new folder named after it.',
        keywords: ['copy', 'download', 'checkout'],
      },
      {
        command: 'git clone <url> <directory>',
        description: 'Clones into the folder you name.',
        keywords: ['copy', 'download', 'folder'],
      },
      {
        command: 'git clone --depth 1 <url>',
        description: 'Clones only the latest commit, which is much faster for large histories.',
        keywords: ['shallow', 'fast', 'copy'],
      },
    ],
  },
  {
    title: 'Staging and committing',
    entries: [
      {
        command: 'git status',
        description: 'Shows the current branch, staged changes, unstaged changes and untracked files.',
        keywords: ['changes', 'state', 'modified'],
      },
      {
        command: 'git status -s',
        description: 'The same, one short line per file.',
        keywords: ['short', 'changes'],
      },
      {
        command: 'git add <file>',
        description: 'Stages a file, so its current content goes into the next commit.',
        keywords: ['stage', 'index', 'track'],
      },
      {
        command: 'git add -p',
        description: 'Goes through your changes hunk by hunk, asking which ones to stage.',
        keywords: ['patch', 'partial', 'interactive', 'stage'],
      },
      {
        command: 'git add -A',
        description: 'Stages every change in the repository, including new and deleted files.',
        keywords: ['all', 'stage', 'everything'],
      },
      {
        command: 'git commit -m "<message>"',
        description: 'Records the staged changes as a new commit with this message.',
        keywords: ['save', 'snapshot'],
      },
      {
        command: 'git commit -a -m "<message>"',
        description: 'Stages every change to tracked files and commits them in one step. New files are left out.',
        keywords: ['all', 'save'],
      },
      {
        command: 'git rm <file>',
        description: 'Deletes a file and stages the deletion.',
        keywords: ['remove', 'delete'],
      },
      {
        command: 'git rm --cached <file>',
        description: 'Stops tracking a file but keeps it on disk, for example before adding it to `.gitignore`.',
        keywords: ['untrack', 'ignore', 'remove', 'keep'],
      },
      {
        command: 'git mv <old-path> <new-path>',
        description: 'Moves or renames a file and stages the change.',
        keywords: ['rename', 'move'],
      },
    ],
  },
  {
    title: 'Branches',
    entries: [
      {
        command: 'git branch',
        description: 'Lists local branches; the current one is marked with an asterisk.',
        keywords: ['list', 'show'],
      },
      {
        command: 'git branch -a',
        description: 'Lists local branches and the remote-tracking branches from your last fetch.',
        keywords: ['all', 'remote', 'list'],
      },
      {
        command: 'git switch <branch>',
        description: 'Moves to another branch. Older form: `git checkout <branch>`.',
        keywords: ['checkout', 'change', 'go to'],
      },
      {
        command: 'git switch -c <branch>',
        description: 'Creates a branch from the current commit and moves to it. Older form: `git checkout -b <branch>`.',
        keywords: ['create', 'new', 'checkout'],
      },
      {
        command: 'git switch -',
        description: 'Goes back to the branch you were on before.',
        keywords: ['previous', 'back', 'toggle'],
      },
      {
        command: 'git switch --detach <commit>',
        description: 'Looks at an old commit without being on a branch. Older form: `git checkout <commit>`.',
        keywords: ['detached head', 'checkout', 'old version'],
      },
      {
        command: 'git branch -d <branch>',
        description: 'Deletes a branch once it is merged into its upstream, or into the current branch if it has none.',
        keywords: ['delete', 'remove'],
      },
      {
        command: 'git branch -D <branch>',
        description: 'Deletes a branch even if it has unmerged commits.',
        warning: 'Commits only on that branch are left unreachable; `git reflog` can still find them for a while.',
        keywords: ['delete', 'force', 'remove'],
      },
      {
        command: 'git branch -vv',
        description: 'Lists branches with their last commit and the remote branch each one tracks.',
        keywords: ['verbose', 'upstream', 'tracking'],
      },
    ],
  },
  {
    title: 'Merging and rebasing',
    entries: [
      {
        command: 'git merge <branch>',
        description: 'Brings the commits of `<branch>` into the current branch, with a merge commit if needed.',
        keywords: ['combine', 'integrate'],
      },
      {
        command: 'git merge --no-ff <branch>',
        description: 'Always creates a merge commit, even when a fast-forward would do.',
        keywords: ['fast-forward', 'merge commit'],
      },
      {
        command: 'git merge --abort',
        description: 'Gives up on a merge with conflicts and goes back to how things were before it.',
        keywords: ['cancel', 'conflict', 'stop'],
      },
      {
        command: 'git rebase <branch>',
        description: 'Replays the current branch’s own commits on top of `<branch>`.',
        warning: 'Rewrites history: the replayed commits get new IDs. Avoid it on commits others already have.',
        keywords: ['update', 'linear', 'replay'],
      },
      {
        command: 'git rebase -i HEAD~<n>',
        description: 'Opens the last `<n>` commits in your editor to reorder, squash, reword or drop them.',
        warning: 'Rewrites history. Dropped commits are gone from the branch.',
        keywords: ['interactive', 'squash', 'fixup', 'reword', 'reorder'],
      },
      {
        command: 'git rebase --continue',
        description: 'Carries on with a rebase after you have resolved and staged a conflict.',
        keywords: ['conflict', 'resume'],
      },
      {
        command: 'git rebase --abort',
        description: 'Cancels a rebase in progress and puts the branch back as it was.',
        keywords: ['cancel', 'stop', 'conflict'],
      },
      {
        command: 'git cherry-pick <commit>',
        description: 'Copies a single commit from elsewhere onto the current branch.',
        keywords: ['copy', 'pick', 'apply'],
      },
    ],
  },
  {
    title: 'Remotes',
    entries: [
      {
        command: 'git remote -v',
        description: 'Lists the remotes and their fetch and push URLs.',
        keywords: ['list', 'url', 'origin'],
      },
      {
        command: 'git remote add origin <url>',
        description: 'Connects the repository to a remote called `origin`.',
        keywords: ['add', 'connect', 'github'],
      },
      {
        command: 'git remote set-url origin <url>',
        description: 'Changes the address of the `origin` remote.',
        keywords: ['change', 'url', 'move'],
      },
      {
        command: 'git fetch',
        description: 'Downloads new commits and branches from the remote without changing your own branches.',
        keywords: ['download', 'update'],
      },
      {
        command: 'git fetch --prune',
        description: 'Fetches, and removes remote-tracking branches that were deleted on the remote.',
        keywords: ['clean', 'deleted', 'stale'],
      },
      {
        command: 'git pull',
        description: 'Fetches and then merges the remote branch into the current one.',
        keywords: ['download', 'update', 'sync'],
      },
      {
        command: 'git pull --rebase',
        description: 'Fetches and then rebases your local commits on top of the remote branch.',
        keywords: ['update', 'sync', 'linear'],
      },
      {
        command: 'git push',
        description: 'Uploads the current branch’s new commits to the branch it tracks.',
        keywords: ['upload', 'publish', 'send'],
      },
      {
        command: 'git push -u origin <branch>',
        description: 'Pushes a new branch and makes it track the remote one, so plain `git push` and `git pull` work.',
        keywords: ['upstream', 'set-upstream', 'first push', 'track'],
      },
      {
        command: 'git push --force-with-lease',
        description: 'Replaces the remote branch with yours after a rebase or amend, but only if nobody else pushed meanwhile.',
        warning: 'Overwrites the remote branch’s history. Plain `--force` does not even check for others’ commits.',
        keywords: ['force', 'overwrite', 'rewrite'],
      },
    ],
  },
  {
    title: 'History and diffs',
    entries: [
      {
        command: 'git log --oneline --graph --all',
        description: 'Draws every branch’s history, one line per commit.',
        keywords: ['history', 'tree', 'branches', 'commits'],
      },
      {
        command: 'git log -p <file>',
        description: 'Shows each commit that touched a file, with its changes.',
        keywords: ['history', 'patch', 'file'],
      },
      {
        command: 'git log -S "<text>"',
        description: 'Finds the commits that added or removed `<text>`.',
        keywords: ['search', 'pickaxe', 'find', 'grep'],
      },
      {
        command: 'git show <commit>',
        description: 'Shows a commit’s message and changes.',
        keywords: ['view', 'details', 'inspect'],
      },
      {
        command: 'git diff',
        description: 'Shows changes you have not staged yet.',
        keywords: ['changes', 'unstaged', 'compare'],
      },
      {
        command: 'git diff --staged',
        description: 'Shows what is staged for the next commit. Same as `--cached`.',
        keywords: ['cached', 'index', 'changes'],
      },
      {
        command: 'git diff <branch>...<other-branch>',
        description: 'Shows what `<other-branch>` changed since it split off from `<branch>`.',
        keywords: ['compare', 'branches', 'three dots'],
      },
      {
        command: 'git blame <file>',
        description: 'Shows, for each line of a file, the commit and author that last changed it.',
        keywords: ['annotate', 'who', 'author'],
      },
    ],
  },
  {
    title: 'Undoing things',
    entries: [
      {
        command: 'git restore <file>',
        description: 'Discards your unstaged changes to a file. Older form: `git checkout -- <file>`.',
        warning: 'The discarded changes were never committed and cannot be recovered.',
        keywords: ['discard', 'revert file', 'checkout'],
      },
      {
        command: 'git restore --staged <file>',
        description: 'Unstages a file and keeps its changes in the working tree. Older form: `git reset HEAD <file>`.',
        keywords: ['unstage', 'reset'],
      },
      {
        command: 'git restore --source=<commit> <file>',
        description: 'Brings back a file as it was in an earlier commit.',
        warning: 'Replaces the file’s current uncommitted changes.',
        keywords: ['old version', 'checkout', 'recover'],
      },
      {
        command: 'git reset --soft HEAD~1',
        description: 'Undoes the last commit and keeps its changes staged.',
        warning: 'Rewrites history if the commit was already pushed.',
        keywords: ['uncommit', 'undo commit'],
      },
      {
        command: 'git reset HEAD~1',
        description: 'Undoes the last commit and keeps its changes, unstaged. This is `--mixed`, the default.',
        warning: 'Rewrites history if the commit was already pushed.',
        keywords: ['uncommit', 'mixed', 'undo commit'],
      },
      {
        command: 'git reset --hard <commit>',
        description: 'Moves the branch to `<commit>` and makes the working tree match it.',
        warning: 'Discards all uncommitted changes, and the later commits drop off the branch.',
        keywords: ['discard', 'go back', 'throw away'],
      },
      {
        command: 'git revert <commit>',
        description: 'Adds a new commit that undoes `<commit>`, leaving history as it is. Safe on shared branches.',
        keywords: ['undo', 'inverse', 'pushed'],
      },
      {
        command: 'git reflog',
        description: 'Lists where `HEAD` has pointed recently, to find commits lost after a reset, rebase or deleted branch.',
        keywords: ['recover', 'lost', 'history', 'reference log'],
      },
      {
        command: 'git clean -n',
        description: 'Lists the untracked files `git clean -f` would delete, without deleting anything.',
        keywords: ['dry run', 'untracked', 'preview'],
      },
      {
        command: 'git clean -fd',
        description: 'Deletes untracked files and folders. Ignored files are kept unless you add `-x`.',
        warning: 'Untracked files are not in Git, so they cannot be recovered.',
        keywords: ['untracked', 'delete', 'remove'],
      },
    ],
  },
  {
    title: 'Stashing',
    entries: [
      {
        command: 'git stash',
        description: 'Puts your uncommitted changes aside and leaves a clean working tree.',
        keywords: ['save', 'shelve', 'set aside'],
      },
      {
        command: 'git stash push -m "<message>"',
        description: 'Stashes with a description, so you can tell stashes apart later.',
        keywords: ['save', 'name', 'message'],
      },
      {
        command: 'git stash -u',
        description: 'Stashes untracked files too. Long form: `--include-untracked`.',
        keywords: ['untracked', 'new files'],
      },
      {
        command: 'git stash list',
        description: 'Lists your stashes, newest first, as `stash@{0}`, `stash@{1}` and so on.',
        keywords: ['show', 'list'],
      },
      {
        command: 'git stash pop',
        description: 'Applies the newest stash and removes it from the list. After a conflict it stays listed until you drop it.',
        keywords: ['restore', 'apply', 'unstash'],
      },
      {
        command: 'git stash apply stash@{<n>}',
        description: 'Applies a stash and keeps it in the list.',
        keywords: ['restore', 'keep'],
      },
      {
        command: 'git stash drop stash@{<n>}',
        description: 'Deletes one stash.',
        warning: 'The stashed changes are gone from the list; only the commit ID it printed can bring them back.',
        keywords: ['delete', 'remove'],
      },
    ],
  },
  {
    title: 'Tags',
    entries: [
      {
        command: 'git tag',
        description: 'Lists the tags.',
        keywords: ['list', 'versions', 'releases'],
      },
      {
        command: 'git tag -a <tag> -m "<message>"',
        description: 'Creates an annotated tag on the current commit, with your name, the date and a message.',
        keywords: ['release', 'version', 'create'],
      },
      {
        command: 'git tag <tag> <commit>',
        description: 'Creates a lightweight tag, a plain name for a commit.',
        keywords: ['create', 'lightweight', 'version'],
      },
      {
        command: 'git push origin <tag>',
        description: 'Pushes one tag. Plain `git push` does not send tags.',
        keywords: ['publish', 'upload', 'release'],
      },
      {
        command: 'git push origin --tags',
        description: 'Pushes every tag you have.',
        keywords: ['publish', 'all tags'],
      },
      {
        command: 'git tag -d <tag>',
        description: 'Deletes a tag locally.',
        keywords: ['delete', 'remove'],
      },
      {
        command: 'git push origin --delete <tag>',
        description: 'Deletes a tag on the remote.',
        keywords: ['delete', 'remove', 'remote'],
      },
    ],
  },
  {
    title: 'How do I…',
    entries: [
      {
        command: 'git commit --amend -m "<message>"',
        description: 'Fix the last commit’s message.',
        warning: 'Rewrites the last commit. If it was pushed, you will need to force-push.',
        keywords: ['amend', 'reword', 'typo', 'change message'],
      },
      {
        command: 'git commit --amend --no-edit',
        description: 'Add forgotten changes to the last commit: stage them first, then run this.',
        warning: 'Rewrites the last commit. If it was pushed, you will need to force-push.',
        keywords: ['amend', 'forgot', 'add file'],
      },
      {
        command: 'git reset --soft HEAD~1',
        description: 'Undo the last commit but keep its changes, staged and ready to commit again.',
        warning: 'Rewrites history if the commit was already pushed.',
        keywords: ['uncommit', 'undo last commit', 'keep changes'],
      },
      {
        command: 'git branch -m <new-name>',
        description: 'Rename the current branch. Name another one with `git branch -m <old-name> <new-name>`.',
        keywords: ['rename', 'move', 'branch name'],
      },
      {
        command: 'git push origin --delete <branch>',
        description: 'Delete a branch on the remote. Same as `git push origin :<branch>`.',
        keywords: ['remove', 'remote branch', 'delete branch'],
      },
      {
        command: 'git commit --amend --no-edit --reset-author',
        description: 'Change the last commit’s author to you, as set in `user.name` and `user.email`.',
        warning: 'Rewrites the last commit. If it was pushed, you will need to force-push.',
        keywords: ['author', 'email', 'identity', 'wrong name'],
      },
      {
        command: 'git restore .',
        description: 'Discard local changes to tracked files in the current folder; `git restore :/` covers the whole repository. Add `git clean -fd` for untracked files.',
        warning: 'Uncommitted changes are lost for good.',
        keywords: ['discard', 'reset', 'throw away', 'clean'],
      },
      {
        command: 'git reset --hard @{upstream}',
        description: 'Make the current branch exactly match the remote branch it tracks, after `git fetch`.',
        warning: 'Discards local commits and all uncommitted changes.',
        keywords: ['match remote', 'origin', 'start over', 'u'],
      },
    ],
  },
];
