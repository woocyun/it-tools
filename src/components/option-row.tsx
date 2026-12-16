import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';

import { useTheme } from '@/theme';

import { useLargeText } from './large-text';

const StackedContext = createContext(false);

/** Whether the control is in an `OptionRow` that puts it under its label, the full width of the row. */
export function useStackedOption(): boolean {
  return useContext(StackedContext);
}

/**
 * Added to the style of a text field in an `OptionRow` at the larger accessibility text
 * sizes (`useLargeText`), where the field goes under its label: the full width of the
 * row, with its text from the start.
 */
export const stackedField: TextStyle = {
  flexGrow: 0,
  flexShrink: 0,
  flexBasis: 'auto',
  width: '100%',
  marginLeft: 0,
  paddingLeft: 0,
  textAlign: 'left',
};

/**
 * A labelled control inside a `Section`, with the control at the end of the row.
 *
 * A control too wide to fit beside the label goes under it. At the larger accessibility
 * text sizes every control goes under its label and takes the full width.
 */
export function OptionRow({ label, children }: { label: string; children: ReactNode }) {
  const colors = useTheme();
  const stacked = useLargeText();
  return (
    <StackedContext.Provider value={stacked}>
      <View style={[styles.row, stacked && styles.stacked]}>
        <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
        {children}
      </View>
    </StackedContext.Provider>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
    rowGap: 8,
    minHeight: 56,
    paddingLeft: 14,
    paddingRight: 8,
    paddingVertical: 6,
  },
  stacked: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
    alignItems: 'stretch',
    paddingRight: 14,
    paddingVertical: 12,
  },
  label: {
    fontSize: 16,
  },
});
