/**
 * Synchronization: an ordered offline queue flushed to Supabase, plus a
 * realtime subscription helper for live match updates.
 *
 * Delivery writes are idempotent (client-generated UUID primary key and a
 * unique (match_id, sequence_no) index), so retries can never duplicate a
 * ball. Ops are applied strictly in queue order; a failed op pauses the
 * flush until the next attempt.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';

import { supabase } from '../../lib/supabase';
import type { DeliveryRow, InningsRow, MatchRow } from '../types/db';
import { StorageKeys, getJson, setJson } from './local-store';

export type QueuedOp =
  | { kind: 'delivery'; row: DeliveryRow }
  | { kind: 'delivery_delete'; id: string }
  | { kind: 'innings'; row: InningsRow }
  | { kind: 'match'; id: string; patch: Partial<MatchRow> };

export type ConnectionStatus = 'live' | 'syncing' | 'offline';

const listeners = new Set<(count: number) => void>();
let queue: QueuedOp[] | null = null;
let flushing = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

async function loadQueue(): Promise<QueuedOp[]> {
  if (queue === null) {
    queue = (await getJson<QueuedOp[]>(StorageKeys.syncQueue)) ?? [];
  }
  return queue;
}

async function persistQueue(): Promise<void> {
  if (queue !== null) await setJson(StorageKeys.syncQueue, queue);
}

function notify(): void {
  if (queue !== null) {
    for (const fn of listeners) fn(queue.length);
  }
}

export function enqueueOp(op: QueuedOp): void {
  void loadQueue().then((q) => {
    q.push(op);
    void persistQueue().then(() => {
      notify();
      void flushQueue();
    });
  });
}

/** Apply one op; throws on failure so the flush loop can pause. */
async function applyOp(op: QueuedOp): Promise<void> {
  switch (op.kind) {
    case 'delivery': {
      const { error } = await supabase.from('deliveries').upsert(op.row, { onConflict: 'id' });
      if (error) throw error;
      return;
    }
    case 'delivery_delete': {
      const { error } = await supabase.from('deliveries').delete().eq('id', op.id);
      if (error) throw error;
      return;
    }
    case 'innings': {
      const { error } = await supabase
        .from('innings')
        .upsert(op.row, { onConflict: 'match_id,number' });
      if (error) throw error;
      return;
    }
    case 'match': {
      const { error } = await supabase.from('matches').update(op.patch).eq('id', op.id);
      if (error) throw error;
      return;
    }
  }
}

const RETRY_DELAY_MS = 5000;
const MAX_RETRY_DELAY_MS = 60000;
let currentRetryDelay = RETRY_DELAY_MS;

export async function flushQueue(): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    const q = await loadQueue();
    while (q.length > 0) {
      notify(); // UI shows "syncing" while ops remain
      const op = q[0];
      try {
        await applyOp(op);
        q.shift();
        await persistQueue();
        currentRetryDelay = RETRY_DELAY_MS;
      } catch {
        scheduleRetry();
        break;
      }
    }
    notify();
  } finally {
    flushing = false;
  }
}

function scheduleRetry(): void {
  if (retryTimer !== null) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    currentRetryDelay = Math.min(currentRetryDelay * 2, MAX_RETRY_DELAY_MS);
    void flushQueue();
  }, currentRetryDelay);
}

/** Kick the queue at app start. */
export function startSyncLoop(): void {
  void loadQueue().then((q) => {
    notify();
    if (q.length > 0) void flushQueue();
  });
}

// ------------------------------------------------------------------ hooks --

/** Number of unsent operations; also triggers background flushes. */
export function usePendingOps(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const fn = (n: number) => setCount(n);
    listeners.add(fn);
    void loadQueue().then(notify);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return count;
}

// ---------------------------------------------------------------- realtime --

export interface MatchRealtimeHandlers {
  onDeliveryInsert: (row: DeliveryRow) => void;
  onMatchUpdate: (row: MatchRow) => void;
  onInningsUpsert: (row: InningsRow) => void;
  onStatusChange: (status: ConnectionStatus) => void;
}

/**
 * Subscribe to postgres_changes for one match. The client automatically
 * resubscribes after drops; status maps to the LIVE/SYNCING/OFFLINE badge.
 */
export function subscribeToMatch(
  matchId: string,
  handlers: MatchRealtimeHandlers,
): () => void {
  const channel: RealtimeChannel = supabase
    .channel(`match:${matchId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'deliveries', filter: `match_id=eq.${matchId}` },
      (payload) => handlers.onDeliveryInsert(payload.new as DeliveryRow),
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'matches', filter: `id=eq.${matchId}` },
      (payload) => handlers.onMatchUpdate(payload.new as MatchRow),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'innings', filter: `match_id=eq.${matchId}` },
      (payload) => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          handlers.onInningsUpsert(payload.new as InningsRow);
        }
      },
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') handlers.onStatusChange('live');
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') handlers.onStatusChange('offline');
      else handlers.onStatusChange('syncing');
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}

/** Stable per-install device id used to attribute local edits (no auth yet). */
const DEVICE_KEY = 'ffsp.device.id';
let cachedDeviceId: string | null = null;

export async function getDeviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;
  const existing = await AsyncStorage.getItem(DEVICE_KEY);
  if (existing) {
    cachedDeviceId = existing;
    return existing;
  }
  // RFC4122 v4 via crypto when available, otherwise a random fallback.
  const created =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-${Math.random()
          .toString(16)
          .slice(2)}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}${Math.random()
          .toString(16)
          .slice(2)}`;
  await AsyncStorage.setItem(DEVICE_KEY, created);
  cachedDeviceId = created;
  return created;
}
