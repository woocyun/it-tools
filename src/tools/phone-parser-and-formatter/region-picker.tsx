import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { literalTextInput } from '@/components/literal-text-input';
import { useTheme } from '@/theme';

import { findRegion, searchRegions, type CountryCode, type Region } from './phone';

type RegionPickerProps = {
  value: CountryCode;
  onChange: (code: CountryCode) => void;
};

/** A row showing the chosen default country. Pressing it opens a searchable list of every country in a sheet. */
export function RegionPicker({ value, onChange }: RegionPickerProps) {
  const colors = useTheme();
  const [open, setOpen] = useState(false);
  const region = findRegion(value);
  const label = region ? `${region.name}, +${region.callingCode}` : value;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Default country, ${label}`}
        accessibilityHint="Opens the list of countries"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.separator }]}>
        <Text style={[styles.label, { color: colors.text }]}>Default country</Text>
        <Text numberOfLines={1} style={[styles.current, { color: colors.textSecondary }]}>
          {region ? `${region.flag} ${region.name} +${region.callingCode}` : value}
        </Text>
        <SymbolView name="chevron.right" size={13} tintColor={colors.chevron} weight="semibold" />
      </Pressable>
      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setOpen(false)}>
        <RegionList
          value={value}
          onPick={(code) => {
            onChange(code);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      </Modal>
    </>
  );
}

function RegionList({
  value,
  onPick,
  onClose,
}: {
  value: CountryCode;
  onPick: (code: CountryCode) => void;
  onClose: () => void;
}) {
  const colors = useTheme();
  const [query, setQuery] = useState('');
  const matches = searchRegions(query);

  function renderItem({ item }: { item: Region }) {
    const selected = item.code === value;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.name}, plus ${item.callingCode}`}
        accessibilityState={{ selected }}
        onPress={() => onPick(item.code)}
        style={({ pressed }) => [
          styles.item,
          { backgroundColor: pressed ? colors.separator : colors.card },
        ]}>
        <Text style={styles.flag}>{item.flag}</Text>
        <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
          {item.name}
        </Text>
        <Text style={[styles.code, { color: colors.textSecondary }]}>+{item.callingCode}</Text>
        <View style={styles.check}>
          {selected ? <SymbolView name="checkmark" size={15} tintColor={colors.accent} weight="semibold" /> : null}
        </View>
      </Pressable>
    );
  }

  return (
    <View style={[styles.sheet, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          Default country
        </Text>
        <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10}>
          <Text style={[styles.done, { color: colors.accent }]}>Done</Text>
        </Pressable>
      </View>
      <View style={[styles.search, { backgroundColor: colors.control }]}>
        <SymbolView name="magnifyingglass" size={15} tintColor={colors.textSecondary} />
        <TextInput
          accessibilityLabel="Search countries"
          value={query}
          onChangeText={setQuery}
          placeholder="Name, code or +calling code"
          placeholderTextColor={colors.textSecondary}
          clearButtonMode="while-editing"
          returnKeyType="search"
          {...literalTextInput}
          style={[styles.searchInput, { color: colors.text }]}
        />
      </View>
      <FlatList
        data={matches}
        keyExtractor={(item) => item.code}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={[styles.separator, { backgroundColor: colors.separator }]} />}
        ListEmptyComponent={
          <Text style={[styles.empty, { color: colors.textSecondary }]}>No country matches {`\u201C${query.trim()}\u201D`}.</Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingLeft: 14,
    paddingRight: 14,
    paddingVertical: 6,
  },
  label: {
    fontSize: 16,
  },
  current: {
    flex: 1,
    fontSize: 16,
    textAlign: 'right',
  },
  sheet: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
  },
  done: {
    fontSize: 17,
    fontWeight: '600',
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderCurve: 'continuous',
  },
  searchInput: {
    flex: 1,
    minHeight: 40,
    fontSize: 16,
  },
  list: {
    paddingBottom: 40,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingLeft: 16,
    paddingRight: 10,
  },
  flag: {
    fontSize: 22,
  },
  name: {
    flex: 1,
    fontSize: 16,
  },
  code: {
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  check: {
    width: 24,
    alignItems: 'center',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 48,
  },
  empty: {
    padding: 24,
    fontSize: 15,
    textAlign: 'center',
  },
});
