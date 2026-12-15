import { SymbolView } from 'expo-symbols';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { Button } from '@/components/button';
import { literalTextInput } from '@/components/literal-text-input';
import { MenuButton } from '@/components/menu-button';
import { OptionRow } from '@/components/option-row';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { SegmentedControl } from '@/components/segmented-control';
import { SwitchRow } from '@/components/switch-row';
import { useCopy } from '@/components/use-copy';
import { ValueRow } from '@/components/value-row';
import { monoFont, useTheme } from '@/theme';

import {
  buildTags,
  characterCount,
  DESCRIPTION_GUIDE,
  emptyFields,
  fieldWarnings,
  htmlStartTag,
  localeFromLanguage,
  OG_TYPES,
  previewHost,
  resolveFields,
  ROBOTS_DIRECTIVES,
  TITLE_GUIDE,
  type CardType,
  type MetaFields,
  type OgType,
} from './meta-tags';

type TextField = {
  [K in keyof MetaFields]: MetaFields[K] extends string ? K : never;
}[keyof MetaFields];

type GroupId = 'general' | 'openGraph' | 'card';

const OG_TYPE_OPTIONS = OG_TYPES.map((type) => ({ value: type, label: type }));

const CARD_TYPES = [
  { value: 'summary', label: 'Summary' },
  { value: 'summary_large_image', label: 'Large image' },
] as const;

const GROUP_FIELDS: Record<GroupId, readonly TextField[]> = {
  general: ['title', 'description', 'canonicalUrl', 'language', 'themeColor'],
  openGraph: ['siteName', 'ogUrl', 'ogTitle', 'ogDescription', 'imageUrl', 'imageWidth', 'imageHeight', 'imageAlt', 'locale'],
  card: ['twitterSite', 'twitterCreator'],
};

const urlInput = { ...literalTextInput, keyboardType: 'url', textContentType: 'URL' } as const;
const numberInput = { ...literalTextInput, keyboardType: 'number-pad' } as const;
const plainText = { autoCorrect: false, spellCheck: false, autoCapitalize: 'sentences' } as const;

export function MetaTagGeneratorScreen() {
  const colors = useTheme();
  const [fields, setFields] = useState<MetaFields>(emptyFields);
  const [open, setOpen] = useState<Record<GroupId, boolean>>({ general: true, openGraph: false, card: false });
  const { copiedKey, copy } = useCopy();

  const set = <K extends keyof MetaFields>(key: K) => (value: MetaFields[K]) =>
    setFields((current) => ({ ...current, [key]: value }));
  const toggle = (group: GroupId) => setOpen((current) => ({ ...current, [group]: !current[group] }));

  const tags = buildTags(fields);
  const output = tags.join('\n');
  const htmlTag = htmlStartTag(fields);
  const warnings = fieldWarnings(fields);
  const resolved = resolveFields(fields);
  const robotsOn = ROBOTS_DIRECTIVES.filter(({ directive }) => fields.robots[directive]).length;

  const filled = (group: GroupId) =>
    GROUP_FIELDS[group].filter((key) => fields[key].trim() !== '').length + (group === 'general' ? robotsOn : 0);

  const field = (key: TextField, label: string, props: TextInputProps & { placeholder: string }, hint?: string) => (
    <Field key={key} label={label} hint={hint}>
      <TextInput
        accessibilityLabel={label}
        value={fields[key]}
        onChangeText={set(key)}
        placeholderTextColor={colors.textSecondary}
        {...literalTextInput}
        {...props}
        style={[styles.input, props.multiline && styles.multiline, { color: colors.text }]}
      />
    </Field>
  );

  return (
    <Screen>
      <Group title="General" count={filled('general')} open={open.general} onToggle={() => toggle('general')}>
        {field(
          'title',
          'Title',
          { placeholder: 'Page title', ...plainText },
          `${characterCount(fields.title)} of about ${TITLE_GUIDE}`,
        )}
        {field(
          'description',
          'Description',
          { placeholder: 'One or two sentences about the page', multiline: true, ...plainText },
          `${characterCount(fields.description)} of about ${DESCRIPTION_GUIDE}`,
        )}
        {field('canonicalUrl', 'Canonical URL', { placeholder: 'https://example.com/page', ...urlInput })}
        {field('language', 'Language', { placeholder: 'en-US' })}
        {field('themeColor', 'Theme colour', { placeholder: '#0B5CC4' })}
        {ROBOTS_DIRECTIVES.map(({ directive, label }) => (
          <SwitchRow
            key={directive}
            label={label}
            value={fields.robots[directive]}
            onChange={(value) => set('robots')({ ...fields.robots, [directive]: value })}
          />
        ))}
      </Group>
      {open.general ? (
        <SectionFooter>
          Search results usually show about {TITLE_GUIDE} characters of a title and {DESCRIPTION_GUIDE} of a
          description. They cut by width, so these are guidance, not rules. The language goes on the html element.
        </SectionFooter>
      ) : null}

      <Group title="Open Graph" count={filled('openGraph')} open={open.openGraph} onToggle={() => toggle('openGraph')}>
        <OptionRow label="Type">
          <MenuButton<OgType> label="Type" options={OG_TYPE_OPTIONS} value={fields.ogType} onChange={set('ogType')} />
        </OptionRow>
        {field('siteName', 'Site name', { placeholder: 'Example', ...plainText })}
        {field('ogUrl', 'URL', { placeholder: resolved.canonicalUrl || 'Same as canonical URL', ...urlInput })}
        {field('ogTitle', 'Title', { placeholder: resolved.title || 'Same as title', ...plainText })}
        {field('ogDescription', 'Description', {
          placeholder: resolved.description || 'Same as description',
          multiline: true,
          ...plainText,
        })}
        {field('imageUrl', 'Image URL', { placeholder: 'https://example.com/card.png', ...urlInput })}
        <View style={styles.pair}>
          <View style={styles.half}>
            {field('imageWidth', 'Image width', { placeholder: '1200', ...numberInput })}
          </View>
          <View style={[styles.divider, { backgroundColor: colors.separator }]} />
          <View style={styles.half}>
            {field('imageHeight', 'Image height', { placeholder: '630', ...numberInput })}
          </View>
        </View>
        {field('imageAlt', 'Image alt text', { placeholder: 'What the image shows', ...plainText })}
        {field('locale', 'Locale', { placeholder: localeFromLanguage(fields.language) || 'en_US' })}
      </Group>
      {open.openGraph ? (
        <SectionFooter>Empty URL, title and description fields use the general ones.</SectionFooter>
      ) : null}

      <Group title="X card" count={filled('card')} open={open.card} onToggle={() => toggle('card')}>
        <OptionRow label="Card">
          <SegmentedControl<CardType>
            label="Card type"
            options={CARD_TYPES}
            value={fields.cardType}
            onChange={set('cardType')}
          />
        </OptionRow>
        {field('twitterSite', 'Site handle', { placeholder: '@example' })}
        {field('twitterCreator', 'Creator handle', { placeholder: '@writer' })}
      </Group>
      {open.card ? (
        <SectionFooter>X uses the Open Graph title, description and image, so they are not repeated.</SectionFooter>
      ) : null}

      {warnings.length > 0 ? (
        <View style={styles.warnings}>
          {warnings.map((warning) => (
            <SectionFooter key={warning.field} danger>
              {warning.message}
            </SectionFooter>
          ))}
        </View>
      ) : null}

      {tags.length > 0 ? (
        <>
          <Section
            title="Preview"
            footer="Roughly how a chat app might show the link. The image is not loaded: this app makes no network requests.">
            <PreviewCard
              host={previewHost(fields)}
              siteName={resolved.siteName}
              title={resolved.ogTitle}
              description={resolved.ogDescription}
              hasImage={resolved.imageUrl !== ''}
              large={fields.cardType === 'summary_large_image'}
              accent={fields.themeColor.trim()}
            />
          </Section>

          <Section title="Tags" footer="For the page's head. Tap to copy.">
            <ValueRow
              label={`${tags.length} ${tags.length === 1 ? 'tag' : 'tags'}`}
              layout="stacked"
              value={output}
              copied={copiedKey === 'tags'}
              onCopy={() => copy('tags', output)}
            />
            {htmlTag ? (
              <ValueRow
                label="Html element"
                layout="stacked"
                value={htmlTag}
                note="The language goes on the page's opening html tag."
                copied={copiedKey === 'html'}
                onCopy={() => copy('html', htmlTag)}
              />
            ) : null}
          </Section>
        </>
      ) : (
        <SectionFooter>Fill in a field to see the tags.</SectionFooter>
      )}

      <View style={styles.actions}>
        <Button
          variant="secondary"
          title="Clear"
          disabled={tags.length === 0 && htmlTag === ''}
          onPress={() => setFields(emptyFields)}
        />
      </View>
    </Screen>
  );
}

function Group({
  title,
  count,
  open,
  onToggle,
  children,
}: {
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const colors = useTheme();
  const status = count === 0 ? 'Empty' : `${count} set`;
  return (
    <Section>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${status}`}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={({ pressed }) => [styles.groupHeader, pressed && { backgroundColor: colors.separator }]}>
        <Text style={[styles.groupTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.groupStatus, { color: colors.textSecondary }]}>{status}</Text>
        <SymbolView
          name={open ? 'chevron.up' : 'chevron.down'}
          size={13}
          tintColor={colors.chevron}
          weight="semibold"
        />
      </Pressable>
      {open ? children : null}
    </Section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const colors = useTheme();
  return (
    <View style={styles.field}>
      <View style={styles.fieldLabels}>
        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{label}</Text>
        {hint ? <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{hint}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function PreviewCard({
  host,
  siteName,
  title,
  description,
  hasImage,
  large,
  accent,
}: {
  host: string;
  siteName: string;
  title: string;
  description: string;
  hasImage: boolean;
  large: boolean;
  accent: string;
}) {
  const colors = useTheme();
  // Only a plain hex colour is used for the bar, so a typo cannot reach the style.
  const bar = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(accent) ? accent : colors.accentFill;
  const image = (
    <View
      accessible
      accessibilityLabel="Image placeholder"
      style={[large ? styles.largeImage : styles.smallImage, { backgroundColor: colors.control }]}>
      <SymbolView name="photo" size={large ? 28 : 20} tintColor={colors.textSecondary} />
      {large ? <Text style={[styles.imageNote, { color: colors.textSecondary }]}>Image not loaded</Text> : null}
    </View>
  );
  return (
    <View style={styles.preview}>
      <View style={[styles.previewBar, { backgroundColor: bar }]} />
      <View style={styles.previewBody}>
        {hasImage && large ? image : null}
        <View style={styles.previewRow}>
          <View style={styles.previewText}>
            {siteName || host ? (
              <Text numberOfLines={1} style={[styles.previewSite, { color: colors.textSecondary }]}>
                {siteName || host}
              </Text>
            ) : null}
            <Text numberOfLines={2} style={[styles.previewTitle, { color: title ? colors.text : colors.textSecondary }]}>
              {title || 'No title'}
            </Text>
            {description ? (
              <Text numberOfLines={3} style={[styles.previewDescription, { color: colors.text }]}>
                {description}
              </Text>
            ) : null}
          </View>
          {hasImage && !large ? image : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 52,
    paddingHorizontal: 14,
  },
  groupTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '600',
  },
  groupStatus: {
    fontSize: 15,
  },
  field: {
    paddingTop: 10,
  },
  fieldLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
  },
  fieldLabel: {
    fontSize: 13,
  },
  input: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 12,
    fontFamily: monoFont,
    fontSize: 15,
  },
  multiline: {
    minHeight: 72,
    maxHeight: 160,
    textAlignVertical: 'top',
  },
  pair: {
    flexDirection: 'row',
  },
  half: {
    flex: 1,
  },
  divider: {
    width: StyleSheet.hairlineWidth,
  },
  warnings: {
    gap: 6,
  },
  preview: {
    flexDirection: 'row',
    padding: 12,
    gap: 10,
  },
  previewBar: {
    width: 4,
    borderRadius: 2,
  },
  previewBody: {
    flex: 1,
    gap: 8,
  },
  previewRow: {
    flexDirection: 'row',
    gap: 10,
  },
  previewText: {
    flex: 1,
    gap: 2,
  },
  previewSite: {
    fontSize: 13,
  },
  previewTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  previewDescription: {
    fontSize: 14,
    lineHeight: 19,
  },
  largeImage: {
    aspectRatio: 1.91,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  smallImage: {
    width: 64,
    height: 64,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageNote: {
    fontSize: 13,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
});
