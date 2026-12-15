import { Children, Fragment, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

type SectionProps = {
  title?: string;
  /** Explanatory text under the card. */
  footer?: ReactNode;
  /** Rows. A hairline is drawn between them. */
  children: ReactNode;
};

/** A titled card of rows, in the style of an iOS grouped list. */
export function Section({ title, footer, children }: SectionProps) {
  const colors = useTheme();
  const rows = Children.toArray(children);
  return (
    <View style={styles.section}>
      {title ? (
        <Text style={[styles.title, { color: colors.textSecondary }]} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <View style={[styles.card, { backgroundColor: colors.card }]}>
        {rows.map((row, index) => (
          <Fragment key={index}>
            {index > 0 ? (
              <View style={[styles.separator, { backgroundColor: colors.separator }]} />
            ) : null}
            {row}
          </Fragment>
        ))}
      </View>
      {typeof footer === 'string' ? <SectionFooter>{footer}</SectionFooter> : footer}
    </View>
  );
}

export function SectionFooter({ children, danger }: { children: ReactNode; danger?: boolean }) {
  const colors = useTheme();
  return (
    <Text style={[styles.footer, { color: danger ? colors.danger : colors.textSecondary }]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  title: {
    marginLeft: 12,
    fontSize: 13,
    lineHeight: 18,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  card: {
    borderRadius: 12,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
  },
  footer: {
    marginHorizontal: 12,
    fontSize: 13,
    lineHeight: 18,
  },
});
