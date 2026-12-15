import { ListRow } from '@/components/list-row';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { ACKNOWLEDGEMENTS, type Acknowledgement } from '@/acknowledgements/acknowledgements';

function subtitle(entry: Acknowledgement): string {
  const version = entry.versionLabel ? `${entry.versionLabel} ${entry.version}` : entry.version;
  return [version, entry.licence].filter(Boolean).join(' · ');
}

function Rows({ kind }: { kind: Acknowledgement['kind'] }) {
  return ACKNOWLEDGEMENTS.filter((entry) => entry.kind === kind).map((entry) => (
    <ListRow
      key={entry.id}
      title={entry.name}
      subtitle={subtitle(entry)}
      href={{ pathname: '/settings/acknowledgements/[id]', params: { id: entry.id } }}
    />
  ));
}

export default function AcknowledgementsScreen() {
  return (
    <Screen>
      <Section title="Inspiration">{Rows({ kind: 'credit' })}</Section>
      <Section title="Data" footer="Data sets bundled with the tools, with the date or commit they were taken at.">
        {Rows({ kind: 'data' })}
      </Section>
      <Section title="Packages" footer="Open-source packages in the app, with their licences.">
        {Rows({ kind: 'package' })}
      </Section>
    </Screen>
  );
}
