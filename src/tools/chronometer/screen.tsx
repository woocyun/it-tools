import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { useCopy } from '@/components/use-copy';
import { formatStopwatch } from '@/date/format';
import { monoFont, useTheme } from '@/theme';

import { hasMonotonicClock, readClock } from './clock';
import {
  currentLap,
  elapsed,
  isRunning,
  lap,
  type LapRow,
  lapRows,
  lapsText,
  NEW_STOPWATCH,
  pause,
  start,
  type Stopwatch,
} from './stopwatch';

/** How often the time on screen is redrawn while running. */
const TICK_MS = 40;

const KEEP_AWAKE_TAG = 'chronometer';

/** Keeps the screen from dimming and locking while it is mounted. */
function KeepAwake() {
  useKeepAwake(KEEP_AWAKE_TAG);
  return null;
}

/**
 * The time. It holds the ticking clock, so that only it re-renders while running: the controls and laps do not. The
 * time is worked out from the clock at each tick, so a late or skipped tick only delays the redraw.
 */
function Readout({ watch }: { watch: Stopwatch }) {
  const colors = useTheme();
  const running = isRunning(watch);
  const [now, setNow] = useState(readClock);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(readClock()), TICK_MS);
    return () => clearInterval(timer);
  }, [running]);

  const time = formatStopwatch(elapsed(watch, now));
  const lapNumber = watch.splits.length + 1;
  return (
    <View style={[styles.readout, { backgroundColor: colors.card }]}>
      <Text
        accessibilityRole="timer"
        accessibilityLabel={`Elapsed time ${time}`}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[styles.time, { color: colors.text }]}>
        {time}
      </Text>
      {watch.splits.length > 0 ? (
        <Text style={[styles.currentLap, { color: colors.textSecondary }]}>
          {`Lap ${lapNumber}  ${formatStopwatch(currentLap(watch, now))}`}
        </Text>
      ) : null}
    </View>
  );
}

type BigButtonProps = {
  title: string;
  onPress: () => void;
  filled?: boolean;
  disabled?: boolean;
};

function BigButton({ title, onPress, filled, disabled }: BigButtonProps) {
  const colors = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.bigButton,
        { backgroundColor: filled ? colors.accentFill : colors.control },
        (pressed || disabled) && styles.dimmed,
      ]}>
      <Text style={[styles.bigButtonTitle, { color: filled ? colors.onFill : colors.accent }]}>{title}</Text>
    </Pressable>
  );
}

function LapLine({ row }: { row: LapRow }) {
  const colors = useTheme();
  const lapTime = formatStopwatch(row.lapMs);
  const total = formatStopwatch(row.totalMs);
  return (
    <View
      accessible
      accessibilityLabel={`Lap ${row.number}, ${lapTime}, total ${total}${row.mark ? `, ${row.mark}` : ''}`}
      style={styles.lapRow}>
      <View style={styles.lapName}>
        <Text style={[styles.lapNumber, { color: colors.text }]}>{`Lap ${row.number}`}</Text>
        {row.mark ? (
          <Text style={[styles.mark, { color: colors.accent }]}>{row.mark === 'fastest' ? 'Fastest' : 'Slowest'}</Text>
        ) : null}
      </View>
      <View style={styles.lapTimes}>
        <Text style={[styles.lapTime, { color: colors.text }]}>{lapTime}</Text>
        <Text style={[styles.lapTotal, { color: colors.textSecondary }]}>{total}</Text>
      </View>
    </View>
  );
}

const NOTE = [
  'The time is measured from the moment you start, not counted tick by tick, so it stays right when the display skips',
  'or you switch apps for a while. The screen stays awake while it runs. If the phone locks, the time is right again',
  'when you come back. It does not run in the background: leaving this screen or quitting the app loses the time.',
].join(' ');

const WALL_CLOCK_NOTE =
  ' This device gives no steady clock, so the stopwatch uses the time of day: changing the clock changes the time.';

export function ChronometerScreen() {
  const colors = useTheme();
  const [watch, setWatch] = useState<Stopwatch>(NEW_STOPWATCH);
  const { copiedKey, copy } = useCopy();
  const running = isRunning(watch);
  const started = running || watch.banked > 0;
  const rows = lapRows(watch.splits);

  function act(action: (watch: Stopwatch, now: number) => Stopwatch) {
    const now = readClock();
    setWatch((current) => action(current, now));
  }

  return (
    <Screen>
      {running ? <KeepAwake /> : null}
      <Readout watch={watch} />

      <View style={styles.controls}>
        {running || !started ? (
          <BigButton title="Lap" disabled={!running} onPress={() => act(lap)} />
        ) : (
          <BigButton title="Reset" onPress={() => setWatch(NEW_STOPWATCH)} />
        )}
        {running ? (
          <BigButton title="Pause" filled onPress={() => act(pause)} />
        ) : (
          <BigButton title={started ? 'Resume' : 'Start'} filled onPress={() => act(start)} />
        )}
      </View>

      {rows.length > 0 ? (
        <>
          <Section title="Laps" footer="Each lap's time, then the total at its end. Newest first.">
            {rows
              .slice()
              .reverse()
              .map((row) => (
                <LapLine key={row.number} row={row} />
              ))}
          </Section>
          <View style={styles.actions}>
            <Button
              variant="secondary"
              title={copiedKey === 'laps' ? 'Copied' : 'Copy laps'}
              onPress={() => copy('laps', lapsText(rows))}
            />
          </View>
        </>
      ) : null}

      <Section title="About the time">
        <Text style={[styles.note, { color: colors.textSecondary }]}>
          {NOTE}
          {hasMonotonicClock ? '' : WALL_CLOCK_NOTE}
        </Text>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  readout: {
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 24,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  time: {
    fontFamily: monoFont,
    fontSize: 54,
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
  },
  currentLap: {
    fontFamily: monoFont,
    fontSize: 17,
    fontVariant: ['tabular-nums'],
  },
  controls: {
    flexDirection: 'row',
    gap: 12,
  },
  bigButton: {
    flex: 1,
    height: 72,
    borderRadius: 16,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigButtonTitle: {
    fontSize: 21,
    fontWeight: '600',
  },
  dimmed: {
    opacity: 0.5,
  },
  lapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 12,
  },
  lapName: {
    flex: 1,
    gap: 2,
  },
  lapNumber: {
    fontSize: 16,
  },
  mark: {
    fontSize: 13,
    fontWeight: '600',
  },
  lapTimes: {
    alignItems: 'flex-end',
    gap: 2,
  },
  lapTime: {
    fontFamily: monoFont,
    fontSize: 17,
    fontVariant: ['tabular-nums'],
  },
  lapTotal: {
    fontFamily: monoFont,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
  },
  note: {
    padding: 14,
    fontSize: 15,
    lineHeight: 20,
  },
});
