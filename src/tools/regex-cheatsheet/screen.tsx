import { useRouter } from 'expo-router';

import { CheatsheetList, type CheatsheetEntryAction } from '@/components/cheatsheet-list';
import { useToolHref } from '@/components/tool-href';
import { regexTester } from '@/tools/regex-tester';

import { regexSections, type RegexEntry } from './regex-syntax';

export function RegexCheatsheetScreen() {
  const router = useRouter();
  const toolHref = useToolHref();

  const tryInTester: CheatsheetEntryAction<RegexEntry> = {
    label: 'Try in regex tester',
    icon: 'arrow.up.forward.app',
    available: (entry) => entry.tryIt !== undefined,
    onPress: ({ command, tryIt }) => {
      if (!tryIt) return;
      router.push(
        toolHref(regexTester.id, {
          pattern: tryIt.pattern ?? command,
          text: tryIt.text,
          ...(tryIt.flags === undefined ? {} : { flags: tryIt.flags }),
          ...(tryIt.replacement === undefined ? {} : { replacement: tryIt.replacement }),
        }),
      );
    },
  };

  return (
    <CheatsheetList
      sections={regexSections}
      searchLabel="Search regex syntax"
      searchPlaceholder="Syntax or task"
      searchHint="Tap an entry to copy it. Features this app's engine does not support are marked."
      noun="entries"
      footer="JavaScript syntax, checked against MDN's regular expressions reference."
      placeholder={null}
      entryAction={tryInTester}
    />
  );
}
