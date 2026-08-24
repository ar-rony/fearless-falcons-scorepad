/**
 * Pure cricket scoring engine.
 *
 * The engine is a deterministic reducer: an ordered list of DeliveryRecords
 * fully describes an innings. The UI never performs cricket arithmetic — it
 * renders state produced here and records deliveries through `applyDelivery`.
 * Replaying the same events always yields the same state, which makes undo,
 * offline replay and realtime sync safe.
 *
 * Relative imports only: this module stays compilable standalone.
 */
import {
    BALLS_PER_OVER,
    BatterStats,
    BowlerStats,
    DeliveryInput,
    DeliveryRecord,
    ExtraType,
    InningsState,
    isBowlerCreditedWicket,
    isRetirement,
    MatchResult,
    MatchState,
    MAX_WICKETS,
    WicketInfo,
} from '../types/cricket';

// ------------------------------------------------------------------ format --

export function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / BALLS_PER_OVER)}.${legalBalls % BALLS_PER_OVER}`;
}

export function runRate(runs: number, legalBalls: number): number {
  if (legalBalls === 0) return 0;
  return round2((runs / legalBalls) * BALLS_PER_OVER);
}

export function requiredRunRate(
  target: number,
  runs: number,
  legalBalls: number,
  oversLimit: number,
): number {
  const ballsRemaining = Math.round(oversLimit * BALLS_PER_OVER) - legalBalls;
  if (ballsRemaining <= 0) return 0;
  return round2(((target - runs) / ballsRemaining) * BALLS_PER_OVER);
}

export function strikeRate(runs: number, balls: number): number {
  if (balls === 0) return 0;
  return round2((runs / balls) * 100);
}

export function economy(runsConceded: number, legalBalls: number): number {
  return runRate(runsConceded, legalBalls);
}

/** "20" → 120 balls, "19.5" → 119 balls. */
export function oversLimitToBalls(oversLimit: number): number {
  const full = Math.floor(oversLimit + 1e-6);
  const tenths = Math.round((oversLimit - full) * 10);
  return full * BALLS_PER_OVER + (tenths >= 5 ? BALLS_PER_OVER / 2 : 0);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ------------------------------------------------------------- innings init --

export function createInnings(params: {
  number: number;
  battingTeamId: string;
  bowlingTeamId: string;
  target?: number;
}): InningsState {
  return {
    number: params.number,
    battingTeamId: params.battingTeamId,
    bowlingTeamId: params.bowlingTeamId,
    status: 'in_progress',
    target: params.target,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0, penalties: 0 },
    batterOrder: [],
    batters: {},
    bowlers: {},
    fow: [],
    partnership: { batter1Id: '', batter2Id: '', runs: 0, balls: 0 },
    timeline: [],
    awaitingNewBatter: true,
    awaitingNewBowler: true,
    awaitingNewOver: false,
  };
}

/** Register opening batters and the first bowler once chosen in the UI. */
export function setOpeningPlayers(
  innings: InningsState,
  strikerId: string,
  nonStrikerId: string,
  bowlerId: string,
): InningsState {
  if (strikerId === nonStrikerId) throw new Error('Select two different batters.');
  let next = ensureBatter(innings, strikerId);
  next = ensureBatter(next, nonStrikerId);
  next = ensureBowler(next, bowlerId);
  return {
    ...next,
    strikerId,
    nonStrikerId,
    bowlerId,
    awaitingNewBatter: false,
    awaitingNewBowler: false,
    partnership: { batter1Id: strikerId, batter2Id: nonStrikerId, runs: 0, balls: 0 },
  };
}

export function setBowler(innings: InningsState, bowlerId: string): InningsState {
  const next = ensureBowler(innings, bowlerId);
  return { ...next, bowlerId, awaitingNewBowler: false, awaitingNewOver: false };
}

/** A new batter joins at the striker's end after a wicket/retirement. */
export function setNewBatter(innings: InningsState, batterId: string): InningsState {
  if (batterId === innings.nonStrikerId) throw new Error('Batter is already at the crease.');
  let next = ensureBatter(innings, batterId);

  if (batterId === innings.strikerId && !innings.nonStrikerId) {
    throw new Error('Select a different opening batter.');
  }
  if (!next.strikerId) {
    return {
      ...next,
      strikerId: batterId,
      awaitingNewBatter: true,
      partnership: { batter1Id: batterId, batter2Id: '', runs: 0, balls: 0 },
    };
  }
  if (!next.nonStrikerId) {
    return {
      ...next,
      nonStrikerId: batterId,
      awaitingNewBatter: false,
      partnership: { batter1Id: next.strikerId, batter2Id: batterId, runs: 0, balls: 0 },
    };
  }
  next = {
    ...next,
    strikerId: batterId,
    awaitingNewBatter: false,
    partnership: {
      batter1Id: batterId,
      batter2Id: next.nonStrikerId ?? '',
      runs: 0,
      balls: 0,
    },
  };
  return next;
}

function ensureBatter(innings: InningsState, id: string): InningsState {
  if (!id || innings.batters[id]) return innings;
  return {
    ...innings,
    batterOrder: [...innings.batterOrder, id],
    batters: {
      ...innings.batters,
      [id]: {
        id,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        isOut: false,
        isRetired: false,
        order: innings.batterOrder.length,
      },
    },
  };
}

function ensureBowler(innings: InningsState, id: string): InningsState {
  if (!id || innings.bowlers[id]) return innings;
  return {
    ...innings,
    bowlers: { ...innings.bowlers, [id]: freshBowler(id) },
  };
}

function freshBowler(id: string): BowlerStats {
  return {
    id,
    legalBalls: 0,
    runsConceded: 0,
    maidens: 0,
    wickets: 0,
    dots: 0,
    wides: 0,
    noBalls: 0,
    currentOverRuns: 0,
    currentOverLegalBalls: 0,
  };
}

// ------------------------------------------------------------ apply delivery --

export interface ApplyResult {
  innings: InningsState;
  record: DeliveryRecord;
}

/**
 * Apply one delivery. Throws on illegal actions so callers can surface a
 * friendly message instead of corrupting data.
 *
 * Documented simplifications:
 *  - Strike does not rotate for batter crossing during run-outs; the new
 *    batter takes the dismissed batter's end.
 *  - Penalty runs are recorded as team extras without batter/bowler credit.
 */
export function applyDelivery(
  innings: InningsState,
  input: DeliveryInput & { id: string },
): ApplyResult {
  assertCanBowl(innings);

  const extraType = input.extraType;
  const extraRuns = input.extraRuns ?? (extraType ? 1 : 0);
  const wicket = input.wicket;

  validateDelivery(extraType, input.runsOffBat, extraRuns);

  const striker = innings.strikerId ?? '';
  const nonStriker = innings.nonStrikerId ?? '';
  const bowlerId = innings.bowlerId ?? '';

  const overNumber = Math.floor(innings.legalBalls / BALLS_PER_OVER);
  const isLegal = extraType !== 'wide' && extraType !== 'no_ball' && extraType !== 'penalty';
  const ballInOver = isLegal ? (innings.legalBalls % BALLS_PER_OVER) + 1 : 0;

  const isWide = extraType === 'wide';
  const isNoBall = extraType === 'no_ball';
  const isByeLike = extraType === 'bye' || extraType === 'leg_bye';

  // Personal runs credited to the striker's score.
  let batterRuns = isByeLike ? 0 : input.runsOffBat;
  // Team-only runs (extras + run-out runs completed before the dismissal).
  let additionalTeamRuns: number;
  if (isWide) {
    // Wide: penalty (+ any further byes) is extraRuns; bat runs impossible.
    additionalTeamRuns = extraRuns;
    batterRuns = 0;
  } else if (isNoBall) {
    // No-ball: penalty runs plus any runs off the bat.
    additionalTeamRuns = extraRuns;
  } else if (isByeLike) {
    additionalTeamRuns = extraRuns;
  } else {
    additionalTeamRuns = 0;
  }

  const runOutRuns =
    wicket?.type === 'run_out' ? Math.max(0, wicket.runOutRuns ?? 0) : 0;
  const totalRuns = batterRuns + additionalTeamRuns + runOutRuns;

  const record: DeliveryRecord = {
    id: input.id,
    inningsNo: innings.number,
    sequenceNo: innings.timeline.length + 1,
    overNumber,
    ballInOver,
    strikerId: striker,
    nonStrikerId: nonStriker,
    bowlerId,
    runsOffBat: batterRuns,
    extraType,
    extraRuns: additionalTeamRuns,
    totalRuns,
  };
  if (wicket) record.wicket = wicket;

  let next: InningsState = {
    ...innings,
    runs: innings.runs + totalRuns,
    legalBalls: innings.legalBalls + (isLegal ? 1 : 0),
    timeline: [...innings.timeline, record],
  };

  if (extraType) next = addExtras(next, extraType, extraRuns);

  // Batter accounting — the striker faces every legal ball and no-balls, but
  // never wides or penalty balls. Byes/leg-byes don't credit personal runs.
  if (!isWide && !isPenaltyBall(extraType)) {
    next = updateBatter(next, striker, (b) => ({ ...b, balls: b.balls + 1 }));
    if (batterRuns > 0) {
      next = updateBatter(next, striker, (b) => ({
        ...b,
        runs: b.runs + batterRuns,
        fours: b.fours + (batterRuns === 4 ? 1 : 0),
        sixes: b.sixes + (batterRuns === 6 ? 1 : 0),
      }));
    }
  }

  // Bowler accounting — byes, leg-byes and penalties are not charged.
  let bowlerCharged = 0;
  if (isWide) bowlerCharged = extraRuns;
  else if (isNoBall) bowlerCharged = extraRuns + batterRuns;
  else if (!isByeLike) bowlerCharged = batterRuns;
  next = updateBowler(next, bowlerId, (b) => ({
    ...b,
    legalBalls: b.legalBalls + (isLegal ? 1 : 0),
    runsConceded: b.runsConceded + bowlerCharged,
    dots: b.dots + (isLegal && totalRuns === 0 ? 1 : 0),
    wides: b.wides + (isWide ? 1 : 0),
    noBalls: b.noBalls + (isNoBall ? 1 : 0),
    currentOverRuns: b.currentOverRuns + bowlerCharged,
    currentOverLegalBalls: b.currentOverLegalBalls + (isLegal ? 1 : 0),
  }));

  // Strike rotation on crossed singles (not on wides/no-balls).
  const crossed =
    !isWide && !isNoBall && (batterRuns + (isByeLike ? extraRuns : 0)) % 2 === 1;
  if (crossed) next = swapStrike(next);

  // Partnership accounting (includes extras + run-out runs).
  next = {
    ...next,
    partnership: {
      ...next.partnership,
      runs: next.partnership.runs + totalRuns,
      balls: next.partnership.balls + (isLegal ? 1 : 0),
    },
  };

  if (wicket) next = applyWicket(next, wicket);

  if (isLegal && next.legalBalls % BALLS_PER_OVER === 0) {
    next = completeOver(next);
  }

  next = evaluateCompletionByWicketsOrTarget(next);

  return { innings: next, record };
}

function isPenaltyBall(extraType: ExtraType | undefined): boolean {
  return extraType === 'penalty';
}

function assertCanBowl(innings: InningsState): void {
  if (innings.status !== 'in_progress') {
    throw new Error('This innings is not in progress.');
  }
  if (!innings.bowlerId) throw new Error('Select a bowler first.');
  if (!innings.strikerId || !innings.nonStrikerId) {
    throw new Error('Select both batters first.');
  }
}

function validateDelivery(
  extraType: ExtraType | undefined,
  runsOffBat: number,
  extraRuns: number,
): void {
  if (!Number.isInteger(runsOffBat) || runsOffBat < 0 || runsOffBat > 6) {
    throw new Error('Runs off the bat must be an integer between 0 and 6.');
  }
  if (extraType && extraRuns < 1) {
    throw new Error('An extra must award at least one run.');
  }
  if (!extraType && extraRuns !== 0) {
    throw new Error('Extras require an extra type.');
  }
}

function addExtras(innings: InningsState, type: ExtraType, amount: number): InningsState {
  switch (type) {
    case 'wide':
      return { ...innings, extras: { ...innings.extras, wides: innings.extras.wides + amount } };
    case 'no_ball':
      return { ...innings, extras: { ...innings.extras, noBalls: innings.extras.noBalls + amount } };
    case 'bye':
      return { ...innings, extras: { ...innings.extras, byes: innings.extras.byes + amount } };
    case 'leg_bye':
      return { ...innings, extras: { ...innings.extras, legByes: innings.extras.legByes + amount } };
    case 'penalty':
      return { ...innings, extras: { ...innings.extras, penalties: innings.extras.penalties + amount } };
  }
}

export function swapStrike(innings: InningsState): InningsState {
  return { ...innings, strikerId: innings.nonStrikerId, nonStrikerId: innings.strikerId };
}

function applyWicket(innings: InningsState, wicket: WicketInfo): InningsState {
  const wasOnStrike =
    wicket.dismissedPlayerId === innings.strikerId ||
    wicket.dismissedPlayerId === innings.nonStrikerId;
  if (!wasOnStrike) throw new Error('Dismissed player is not at the crease.');
  const wasStrikerEnd = wicket.dismissedPlayerId === innings.strikerId;

  const currentBowlerId = innings.bowlerId;
  let next = updateBatter(innings, wicket.dismissedPlayerId, (b) => ({
    ...b,
    isRetired: isRetirement(wicket.type),
    isOut: wicket.type !== 'retired_hurt',
    dismissal: { type: wicket.type, fielderId: wicket.fielderId, bowlerId: currentBowlerId },
  }));

  if (wicket.type !== 'retired_hurt') {
    next = {
      ...next,
      wickets: next.wickets + 1,
      fow: [
        ...next.fow,
        {
          wicketNumber: next.wickets + 1,
          runsAtFall: next.runs,
          overDisplay: formatOvers(next.legalBalls),
          batterId: wicket.dismissedPlayerId,
          partnershipRuns: next.partnership.runs,
        },
      ],
    };
    if (isBowlerCreditedWicket(wicket.type)) {
      next = updateBowler(next, next.bowlerId ?? '', (b) => ({
        ...b,
        wickets: b.wickets + 1,
      }));
    }
  }

  const remainingId = wasStrikerEnd ? innings.nonStrikerId : innings.strikerId;
  return {
    ...next,
    strikerId: undefined,
    nonStrikerId: remainingId ?? undefined,
    awaitingNewBatter: true,
    partnership: { batter1Id: '', batter2Id: '', runs: 0, balls: 0 },
  };
}

function completeOver(innings: InningsState): InningsState {
  let next = innings;
  const bowlerId = next.bowlerId ?? '';
  const bowler = bowlerId ? next.bowlers[bowlerId] : undefined;
  if (bowler) {
    const maiden = bowler.currentOverRuns === 0 && bowler.currentOverLegalBalls === BALLS_PER_OVER;
    next = updateBowler(next, bowlerId, (b) => ({
      ...b,
      maidens: b.maidens + (maiden ? 1 : 0),
      currentOverRuns: 0,
      currentOverLegalBalls: 0,
    }));
  }
  return {
    ...next,
    previousBowlerId: bowlerId,
    bowlerId: undefined,
    awaitingNewBowler: true,
    awaitingNewOver: true,
    strikerId: next.nonStrikerId,
    nonStrikerId: next.strikerId,
  };
}

function evaluateCompletionByWicketsOrTarget(innings: InningsState): InningsState {
  const allOut = innings.wickets >= MAX_WICKETS;
  const chased = innings.target !== undefined && innings.runs >= innings.target;
  if (allOut || chased) {
    return { ...innings, status: 'completed', awaitingNewBatter: false };
  }
  return innings;
}

/** Mark innings complete because its overs are exhausted. */
export function completeInnings(innings: InningsState): InningsState {
  if (innings.status !== 'in_progress') return innings;
  return { ...innings, status: 'completed', awaitingNewBatter: false };
}

export function isInningsOversComplete(innings: InningsState, oversLimit: number): boolean {
  return (
    innings.status === 'in_progress' &&
    innings.legalBalls >= oversLimitToBalls(oversLimit)
  );
}

function updateBatter(
  innings: InningsState,
  id: string,
  fn: (b: BatterStats) => BatterStats,
): InningsState {
  const current = innings.batters[id];
  if (!current) return innings;
  return { ...innings, batters: { ...innings.batters, [id]: fn(current) } };
}

function updateBowler(
  innings: InningsState,
  id: string,
  fn: (b: BowlerStats) => BowlerStats,
): InningsState {
  const current = innings.bowlers[id];
  if (!current) return innings;
  return { ...innings, bowlers: { ...innings.bowlers, [id]: fn(current) } };
}

// ------------------------------------------------------------------ replay --

/**
 * Rebuild innings state by replaying its ordered delivery records.
 *
 * Batter/bowler selections between deliveries are recovered from the records
 * themselves: each record stores the on-field personnel at delivery time, so
 * whenever the replayed state awaits a new player we take them from the
 * upcoming record. The delivery log is therefore a complete, deterministic
 * description of the innings.
 */
export function replayInnings(start: InningsState, records: DeliveryRecord[]): InningsState {
  let state = start;
  for (const r of [...records].sort(bySequence)) {
    state = hydrateFromRecord(state, r);
    state = applyDelivery(state, r).innings;
  }
  return state;
}

function hydrateFromRecord(state: InningsState, r: DeliveryRecord): InningsState {
  let s = state;
  if (!s.strikerId || !s.nonStrikerId) {
    if (!r.strikerId || !r.nonStrikerId || r.strikerId === r.nonStrikerId) {
      throw new Error('Cannot rebuild innings: missing batter information.');
    }
    s = ensureBatter(s, r.strikerId);
    s = ensureBatter(s, r.nonStrikerId);
    const freshPartnership = s.partnership.batter1Id === '';
    s = {
      ...s,
      strikerId: r.strikerId,
      nonStrikerId: r.nonStrikerId,
      awaitingNewBatter: false,
      ...(freshPartnership
        ? {
            partnership: {
              batter1Id: r.strikerId,
              batter2Id: r.nonStrikerId,
              runs: 0,
              balls: 0,
            },
          }
        : {}),
    };
  }
  if (!s.bowlerId && r.bowlerId) {
    s = {
      ...ensureBowler(s, r.bowlerId),
      bowlerId: r.bowlerId,
      awaitingNewBowler: false,
      awaitingNewOver: false,
    };
  }
  return s;
}

function bySequence(a: DeliveryRecord, b: DeliveryRecord): number {
  return a.sequenceNo - b.sequenceNo;
}

/** Human-readable dismissal composed from player names at render time. */
export function describeDismissal(
  d: import('../types/cricket').Dismissal | undefined,
  resolveName: (id: string) => string,
): string | undefined {
  if (!d) return undefined;
  const bowler = d.bowlerId ? resolveName(d.bowlerId) : '';
  switch (d.type) {
    case 'bowled':
      return `b ${bowler}`;
    case 'lbw':
      return `lbw b ${bowler}`;
    case 'stumped':
      return `st b ${bowler}`;
    case 'hit_wicket':
      return `hit wkt b ${bowler}`;
    case 'caught':
      return d.fielderId
        ? `c ${resolveName(d.fielderId)} b ${bowler}`
        : `c & b ${bowler}`;
    case 'run_out':
      return d.fielderId ? `run out (${resolveName(d.fielderId)})` : 'run out';
    case 'retired_hurt':
      return 'retired hurt';
    case 'retired_out':
      return 'retired out';
    default:
      return 'out';
  }
}

// --------------------------------------------------------------- match end --

/** Result once both innings exist; null while the match is undecided. */
export function computeMatchResult(state: MatchState): MatchResult | null {
  const first = state.innings[0];
  const second = state.innings[1];
  if (!first || first.status !== 'completed') return null;
  if (!second || second.status !== 'completed') return null;
  return chaseResult(first, second);
}

function chaseResult(first: InningsState, second: InningsState): MatchResult {
  if (second.runs === first.runs) {
    return { resultType: 'tie', text: 'Match Tied' };
  }
  if (second.runs > first.runs) {
    const wicketsLeft = MAX_WICKETS - second.wickets;
    return {
      resultType: 'wickets',
      winnerTeamId: second.battingTeamId,
      margin: wicketsLeft,
      text: `won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`,
    };
  }
  const margin = first.runs - second.runs;
  return {
    resultType: 'runs',
    winnerTeamId: first.battingTeamId,
    margin,
    text: `won by ${margin} run${margin === 1 ? '' : 's'}`,
  };
}
