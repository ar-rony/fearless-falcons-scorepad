import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  describeDismissal,
  economy,
  formatOvers,
  strikeRate,
} from '@/engine/scoring';
import type { InningsState } from '@/types/cricket';

type Props = {
  states: InningsState[];
  resolveName: (id: string) => string;
};

/** Full professional scorecard for one or both innings. */
export function ScorecardView({ states, resolveName }: Props) {
  return (
    <View style={styles.gap}>
      {states.map((state) => (
        <InningsCard key={state.number} state={state} resolveName={resolveName} />
      ))}
    </View>
  );
}

function InningsCard({ state, resolveName }: { state: InningsState; resolveName: (id: string) => string }) {
  const batters = state.batterOrder.map((id) => state.batters[id]).filter(Boolean);
  const didNotBat = batters.filter(
    (b) =>
      b.balls === 0 &&
      b.runs === 0 &&
      !b.isOut &&
      !b.isRetired &&
      b.id !== state.strikerId &&
      b.id !== state.nonStrikerId,
  );
  const bowlers = Object.values(state.bowlers).sort(
    (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded,
  );
  const extrasTotal =
    state.extras.wides +
    state.extras.noBalls +
    state.extras.byes +
    state.extras.legByes +
    state.extras.penalties;

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.headerRow}>
        <ThemedText type="default" style={styles.bold}>
          Innings {state.number}
        </ThemedText>
        <ThemedText themeColor="textSecondary">
          {state.runs}/{state.wickets} ({formatOvers(state.legalBalls)} ov)
        </ThemedText>
      </View>

      {/* Batting */}
      <Row head label="Batting" r1="R" r2="B" r3="4s" r4="6s" r5="SR" />
      {batters.map((b) => (
        <View key={b.id} style={styles.batRow}>
          <View style={styles.nameCol}>
            <ThemedText style={styles.bold}>{resolveName(b.id)}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {b.isOut
                ? (describeDismissal(b.dismissal, resolveName) ?? 'out')
                : b.isRetired
                  ? 'retired'
                  : 'not out'}
            </ThemedText>
          </View>
          <Cell text={String(b.runs)} bold />
          <Cell text={String(b.balls)} />
          <Cell text={String(b.fours)} />
          <Cell text={String(b.sixes)} />
          <Cell text={strikeRate(b.runs, b.balls).toFixed(1)} />
        </View>
      ))}

      <View style={[styles.batRow, { marginTop: Spacing.one }]}>
        <ThemedText themeColor="textSecondary" style={styles.nameCol}>
          Extras
        </ThemedText>
        <Cell text={String(extrasTotal)} bold />
        <Cell text="" />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        wd {state.extras.wides} · nb {state.extras.noBalls} · b {state.extras.byes} · lb{' '}
        {state.extras.legByes}
        {state.extras.penalties ? ` · pen ${state.extras.penalties}` : ''}
      </ThemedText>

      <ThemedText type="smallBold" style={{ marginTop: Spacing.two }}>
        Total: {state.runs}/{state.wickets} ({formatOvers(state.legalBalls)})
      </ThemedText>

      {didNotBat.length > 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          Yet to bat: {didNotBat.map((b) => resolveName(b.id)).join(', ')}
        </ThemedText>
      ) : null}

      {/* Fall of wickets */}
      {state.fow.length > 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          Fall: {state.fow.map((f) => `${f.runsAtFall}-${f.wicketNumber} (${resolveName(f.batterId)}, ${f.overDisplay})`).join(' · ')}
        </ThemedText>
      ) : null}

      {/* Partnerships */}
      {state.fow.length > 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          Partnerships:{' '}
          {state.fow
            .map((f, i) => {
              const ordinal =
                i === 0 ? '1st' : i === 1 ? '2nd' : i === 2 ? '3rd' : `${i + 1}th`;
              return `${ordinal} ${f.partnershipRuns}`;
            })
            .join(', ')}
          {!state.awaitingNewBatter && state.partnership.runs > 0
            ? `, *${state.partnership.runs}`
            : ''}
        </ThemedText>
      ) : null}

      {/* Bowling */}
      <View style={{ marginTop: Spacing.three }}>
        <Row head label="Bowling" r1="O" r2="M" r3="R" r4="W" r5="ECON" />
        {bowlers.map((bw) => (
          <View key={bw.id} style={styles.batRow}>
            <ThemedText style={styles.nameCol} numberOfLines={1}>
              {resolveName(bw.id)}
            </ThemedText>
            <Cell text={formatOvers(bw.legalBalls)} />
            <Cell text={String(bw.maidens)} />
            <Cell text={String(bw.runsConceded)} />
            <Cell text={String(bw.wickets)} bold />
            <Cell text={economy(bw.runsConceded, bw.legalBalls).toFixed(2)} />
          </View>
        ))}
      </View>
    </ThemedView>
  );
}

function Row({
  head,
  label,
  r1,
  r2,
  r3,
  r4,
  r5,
}: {
  head?: boolean;
  label: string;
  r1: string;
  r2: string;
  r3: string;
  r4: string;
  r5: string;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.batRow, head && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border }]}>
      <ThemedText type="small" themeColor={head ? 'textSecondary' : 'text'} style={styles.nameCol}>
        {label.toUpperCase()}
      </ThemedText>
      <HeadText text={r1} head={head} />
      <HeadText text={r2} head={head} />
      <HeadText text={r3} head={head} />
      <HeadText text={r4} head={head} />
      <HeadText text={r5} head={head} />
    </View>
  );
}

function HeadText({ text, head }: { text: string; head?: boolean }) {
  return (
    <View style={styles.cell}>
      <ThemedText type="small" themeColor={head ? 'textSecondary' : undefined}>
        {text}
      </ThemedText>
    </View>
  );
}

function Cell({ text, bold }: { text: string; bold?: boolean }) {
  return (
    <View style={styles.cell}>
      <ThemedText type="small" style={bold ? styles.bold : undefined}>
        {text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: {
    gap: Spacing.three,
  },
  card: {
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: Spacing.two,
    borderWidth: StyleSheet.hairlineWidth,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  batRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  nameCol: {
    flex: 1,
    paddingRight: Spacing.one * 2,
  },
  cell: {
    width: 38,
    alignItems: 'flex-end',
  },
  bold: {
    fontWeight: '700',
  },
});
