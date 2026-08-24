import { describe, expect, it } from 'vitest';

import { recordFromRow, rowFromRecord } from '../services/delivery-mapping';
import type { DeliveryRecord } from '../types/cricket';
import {
    applyDelivery,
    createInnings,
    replayInnings,
    setOpeningPlayers,
} from './scoring';

function readyInnings(number = 1) {
  return setOpeningPlayers(
    createInnings({
      number,
      battingTeamId: 'batting-team',
      bowlingTeamId: 'bowling-team',
    }),
    'striker',
    'non-striker',
    'bowler',
  );
}

describe('scoring replay integrity', () => {
  it('starts delivery sequence numbers at one for each innings', () => {
    const first = applyDelivery(readyInnings(1), {
      id: 'innings-one-ball-one',
      runsOffBat: 1,
    }).record;
    const second = applyDelivery(readyInnings(2), {
      id: 'innings-two-ball-one',
      runsOffBat: 1,
    }).record;

    expect(first.sequenceNo).toBe(1);
    expect(second.sequenceNo).toBe(1);
    expect(first.inningsNo).not.toBe(second.inningsNo);
  });

  it('keeps completed run-out runs separate from extras through replay', () => {
    const start = readyInnings();
    const applied = applyDelivery(start, {
      id: 'run-out-ball',
      runsOffBat: 0,
      wicket: {
        type: 'run_out',
        dismissedPlayerId: 'striker',
        runOutRuns: 2,
      },
    });

    const persisted = rowFromRecord(applied.record, 'match', 'innings');
    const restoredRecord = recordFromRow(persisted);
    const replayed = replayInnings(start, [restoredRecord]);

    expect(persisted.extra_runs).toBe(0);
    expect(persisted.run_out_runs).toBe(2);
    expect(replayed.runs).toBe(2);
    expect(replayed.wickets).toBe(1);
  });

  it('restores retired hurt without counting a wicket', () => {
    const start = readyInnings();
    const applied = applyDelivery(start, {
      id: 'retired-hurt-ball',
      runsOffBat: 1,
      wicket: {
        type: 'retired_hurt',
        dismissedPlayerId: 'striker',
      },
    });
    const restoredRecord = recordFromRow(rowFromRecord(applied.record, 'match', 'innings'));
    const replayed = replayInnings(start, [restoredRecord]);

    expect(replayed.runs).toBe(1);
    expect(replayed.wickets).toBe(0);
    expect(replayed.batters.striker.isRetired).toBe(true);
    expect(replayed.batters.striker.isOut).toBe(false);
  });

  it('replays an ordered delivery log deterministically', () => {
    let state = readyInnings();
    const records: DeliveryRecord[] = [];
    for (const [index, runsOffBat] of [4, 0, 2].entries()) {
      const result = applyDelivery(state, {
        id: `ball-${index + 1}`,
        runsOffBat,
      });
      state = result.innings;
      records.push(result.record);
    }

    const replayed = replayInnings(readyInnings(), records);

    expect(replayed.runs).toBe(state.runs);
    expect(replayed.legalBalls).toBe(state.legalBalls);
    expect(replayed.timeline.map((record) => record.id)).toEqual([
      'ball-1',
      'ball-2',
      'ball-3',
    ]);
  });
});
