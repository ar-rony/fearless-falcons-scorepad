/** Row ↔ engine record mapping shared by the live hook and analytics. */
import type { DeliveryRecord } from '../types/cricket';
import type { DeliveryRow } from '../types/db';

export function recordFromRow(row: DeliveryRow): DeliveryRecord {
  return {
    id: row.id,
    inningsNo: row.innings_no,
    sequenceNo: row.sequence_no,
    overNumber: row.over_number,
    ballInOver: row.ball_in_over,
    strikerId: row.striker_id,
    nonStrikerId: row.non_striker_id,
    bowlerId: row.bowler_id,
    runsOffBat: row.runs_off_bat,
    extraType: row.extra_type ?? undefined,
    extraRuns: row.extra_runs,
    totalRuns: row.total_runs,
    ...(row.wicket_type
      ? {
          wicket: {
            type: row.wicket_type,
            dismissedPlayerId: row.dismissed_player_id ?? '',
            fielderId: row.fielder_id ?? undefined,
            runOutRuns: row.run_out_runs ?? undefined,
          },
        }
      : {}),
  };
}

export function toDeliveryRecords(rows: DeliveryRow[]): DeliveryRecord[] {
  return rows.map(recordFromRow);
}

function isLegal(r: DeliveryRecord): boolean {
  return r.extraType !== 'wide' && r.extraType !== 'no_ball' && r.extraType !== 'penalty';
}

export function rowFromRecord(
  record: DeliveryRecord,
  matchId: string,
  inningsId: string,
): DeliveryRow {
  return {
    id: record.id,
    match_id: matchId,
    innings_id: inningsId,
    innings_no: record.inningsNo,
    sequence_no: record.sequenceNo,
    over_number: record.overNumber,
    ball_in_over: record.ballInOver,
    striker_id: record.strikerId,
    non_striker_id: record.nonStrikerId,
    bowler_id: record.bowlerId,
    runs_off_bat: record.runsOffBat,
    extra_type: record.extraType ?? null,
    extra_runs: record.extraRuns,
    total_runs: record.totalRuns,
    is_legal: isLegal(record),
    is_wicket: record.wicket !== undefined && record.wicket.type !== 'retired_hurt',
    wicket_type: record.wicket?.type ?? null,
    dismissed_player_id: record.wicket?.dismissedPlayerId ?? null,
    fielder_id: record.wicket?.fielderId ?? null,
    run_out_runs: record.wicket?.runOutRuns ?? null,
    created_at: new Date().toISOString(),
  };
}
