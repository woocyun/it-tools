import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, ButtonRow } from '@/components/button';
import { ListRow } from '@/components/list-row';
import { literalTextInput } from '@/components/literal-text-input';
import { Screen } from '@/components/screen';
import { Section, SectionFooter } from '@/components/section';
import { monoFont, useTheme, type ThemeColors } from '@/theme';

import { commonPasswordCount } from './patterns';
import {
  analysePassword,
  ATTACK_SPEEDS,
  CHARACTER_CLASSES,
  CLASS_NAMES,
  formatBits,
  formatCrackTime,
  formatGuesses,
  groupDigits,
  RATING_TEXT,
  RATINGS,
  type Rating,
} from './strength';
import { everydayWords } from './words';

/**
 * What is typed here is someone's password. It lives only in this screen's state: it is not saved, logged or sent.
 * iOS is asked neither to save it nor to fill in a saved one: of the content types React Native passes on, a one-time
 * code is the only one for which iOS offers no saved passwords. The email keyboard of `literalTextInput` keeps
 * quotes and dashes as typed and still offers other scripts and emoji.
 */
const passwordInput = {
  ...literalTextInput,
  autoComplete: 'off',
  textContentType: 'oneTimeCode',
  passwordRules: '',
} as const;

function ratingColor(rating: Rating, colors: ThemeColors): string {
  if (rating === 'very-weak' || rating === 'weak') return colors.danger;
  if (rating === 'fair') return colors.textSecondary;
  return colors.accent;
}

export function PasswordStrengthAnalyserScreen() {
  const colors = useTheme();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const analysis = useMemo(() => analysePassword(password), [password]);

  return (
    <Screen>
      <Section title="Password" footer="Analyzed on this device as you type. Nothing you type is stored or sent.">
        <View style={styles.passwordRow}>
          <TextInput
            accessibilityLabel="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="Password to check"
            placeholderTextColor={colors.textSecondary}
            secureTextEntry={!showPassword}
            {...passwordInput}
            style={[styles.input, { color: colors.text }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
            hitSlop={8}
            onPress={() => setShowPassword((shown) => !shown)}
            style={styles.eye}>
            <SymbolView name={showPassword ? 'eye.slash' : 'eye'} size={22} tintColor={colors.accent} />
          </Pressable>
        </View>
      </Section>

      {analysis ? (
        <>
          <Section title="Strength">
            <View
              accessible
              accessibilityLabel={`${RATING_TEXT[analysis.rating].label}. ${RATING_TEXT[analysis.rating].description}`}
              style={styles.rating}>
              <Text style={[styles.ratingLabel, { color: ratingColor(analysis.rating, colors) }]}>
                {RATING_TEXT[analysis.rating].label}
              </Text>
              <View style={styles.meter}>
                {RATINGS.map((rating, index) => (
                  <View
                    key={rating}
                    style={[
                      styles.meterStep,
                      {
                        backgroundColor:
                          index <= RATINGS.indexOf(analysis.rating)
                            ? ratingColor(analysis.rating, colors)
                            : colors.control,
                      },
                    ]}
                  />
                ))}
              </View>
              <Text style={[styles.ratingDescription, { color: colors.textSecondary }]}>
                {RATING_TEXT[analysis.rating].description}
              </Text>
            </View>
            <ListRow title="Estimated guesses" trailing={<Value>{formatGuesses(analysis.log10Guesses)}</Value>} />
            <ListRow title="Entropy" trailing={<Value>{formatBits(analysis.entropyBits)}</Value>} />
            <ListRow title="Length" trailing={<Value>{String(analysis.length)}</Value>} />
            <ListRow
              title="Character classes"
              subtitle={CHARACTER_CLASSES.filter((kind) => analysis.classes.has(kind))
                .map((kind) => CLASS_NAMES[kind])
                .join(', ')}
              trailing={<Value>{`${analysis.classes.size} of ${CHARACTER_CLASSES.length}`}</Value>}
            />
          </Section>

          <Section
            title="Time to guess"
            footer="How long an attacker who tries likely passwords first would take to reach this one.">
            {ATTACK_SPEEDS.map((speed) => (
              <ListRow
                key={speed.id}
                title={speed.label}
                subtitle={speed.detail}
                trailing={<Value wide>{formatCrackTime(analysis.log10Guesses, speed.perSecond)}</Value>}
              />
            ))}
          </Section>

          <Section
            title="Weaknesses"
            footer={
              analysis.weaknesses.length > 0 && !showPassword
                ? 'Show the password to see which parts these are about.'
                : undefined
            }>
            {analysis.weaknesses.length > 0 ? (
              analysis.weaknesses.map((weakness, index) => (
                <ListRow key={index} title={showPassword ? weakness.revealed : weakness.hidden} />
              ))
            ) : (
              <ListRow title="No common patterns found." />
            )}
          </Section>
        </>
      ) : null}

      <ButtonRow>
        <Button variant="secondary" title="Clear" disabled={password === ''} onPress={() => setPassword('')} />
      </ButtonRow>

      <SectionFooter>{limitsNote()}</SectionFooter>
    </Screen>
  );
}

/** What the estimate knows and what it cannot, with the sizes of the bundled lists. */
function limitsNote(): string {
  return (
    `This is an estimate, not a guarantee. It knows the ${groupDigits(commonPasswordCount())} most common passwords ` +
    `and about ${groupDigits(Math.floor(everydayWords().size / 100) * 100)} everyday English words, and reads other ` +
    'words by their letters. It does not know names, other languages, well-known phrases or anything about you, and ' +
    'it cannot tell whether the password has appeared in a data breach. Any of these makes a password far easier to ' +
    'guess than its rating here.'
  );
}

function Value({ children, wide }: { children: string; wide?: boolean }) {
  const colors = useTheme();
  return (
    <Text style={[styles.value, wide && styles.wideValue, { color: colors.textSecondary }]}>{children}</Text>
  );
}

const styles = StyleSheet.create({
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontFamily: monoFont,
    fontSize: 15,
  },
  eye: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rating: {
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  ratingLabel: {
    fontSize: 22,
    fontWeight: '600',
  },
  meter: {
    flexDirection: 'row',
    gap: 4,
  },
  meterStep: {
    flex: 1,
    height: 6,
    borderRadius: 3,
  },
  ratingDescription: {
    fontSize: 15,
  },
  value: {
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  wideValue: {
    maxWidth: '45%',
    textAlign: 'right',
  },
});
