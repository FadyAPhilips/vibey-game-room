import type { IncomingMessage, Server } from 'node:http';
import type { Socket } from 'node:net';
import { sql } from 'drizzle-orm';
import type { Database } from './db/index.ts';
import { traffic } from './db/schema.ts';

const MINUTE = 60_000;
const MB = 1024 * 1024;
/** For each address. A page is a handful of requests, and a move is one. */
const REQUESTS_A_MINUTE = 600;
/** For each address. An evening of games is a few megabytes. */
const BYTES_A_DAY = 500 * MB;
/** How much may be sent before the count is saved. A crash forgets at most this much. */
const SAVE_EVERY = 5 * MB;

const monthOf = (now: Date) => now.toISOString().slice(0, 7);

/** Adds up what each visitor uses, and starts again after every `windowMs`. */
export function createBudget(max: number, windowMs: number) {
  let used = new Map<string, number>();
  let window = 0;
  return {
    /** Returns whether they are still within it. */
    spend(who: string, amount: number, now = Date.now()) {
      const current = Math.floor(now / windowMs);
      if (current !== window) {
        used = new Map();
        window = current;
      }
      const total = (used.get(who) ?? 0) + amount;
      used.set(who, total);
      return total <= max;
    },
  };
}

/** One home has a whole range of IPv6 addresses, so those count together. */
export function visitorOf(address: string) {
  if (!address.includes(':') || address.includes('.')) return address;
  const [start = '', end] = address.toLowerCase().split('::');
  const first = start.split(':').filter(Boolean);
  const last = end?.split(':').filter(Boolean) ?? [];
  const missing = end === undefined ? 0 : 8 - first.length - last.length;
  return [...first, ...Array<string>(missing).fill('0'), ...last].slice(0, 4).join(':');
}

/**
 * Counts everything this server sends, as our host charges for that, and says when to stop for the
 * month. The count is saved, so a restart doesn't start again.
 */
export function createTraffic(db: Database, max: number, onFull: () => void) {
  const open = new Map<Socket, number>();
  let month = '';
  let saved = 0;
  let unsaved = 0;
  let saving: Promise<void> | undefined;
  let wasFull = false;

  function count(socket: Socket) {
    const sent = socket.bytesWritten;
    unsaved += sent - (open.get(socket) ?? 0);
    open.set(socket, sent);
  }

  async function write() {
    const adding = unsaved;
    const [row] = await db
      .insert(traffic)
      .values({ month, bytes: adding })
      .onConflictDoUpdate({
        target: traffic.month,
        set: { bytes: sql`${traffic.bytes} + ${adding}` },
      })
      .returning();
    saved = row?.bytes ?? saved;
    unsaved -= adding;
  }

  /** Also reads the saved count. If it fails, the next one tries again. */
  function save() {
    saving ??= write()
      .catch((error) => console.error('Could not save the traffic count', error.message))
      .finally(() => {
        saving = undefined;
      });
    return saving;
  }

  function check(now = new Date()) {
    for (const socket of open.keys()) count(socket);
    if (monthOf(now) !== month && !saving) {
      month = monthOf(now);
      saved = 0;
      unsaved = 0;
      save();
    } else if (unsaved >= SAVE_EVERY) save();
    const isFull = saved + unsaved >= max;
    if (isFull && !wasFull) {
      console.error('Sent as much as we allow in a month. The site is closed until the next one.');
      onFull();
    }
    wasFull = isFull;
    return isFull;
  }

  return {
    watch(socket: Socket) {
      open.set(socket, socket.bytesWritten);
      socket.once('close', () => {
        count(socket);
        open.delete(socket);
      });
    },
    /** Whether to refuse everything until next month. */
    isFull: check,
    async close() {
      check();
      await saving;
      if (unsaved > 0) await save();
    },
  };
}

/** Limits on each visitor. Without the header with their address, nobody is limited. */
export function createVisitorLimits(http: Server, header: string | undefined) {
  const requests = createBudget(REQUESTS_A_MINUTE, MINUTE);
  const bytes = createBudget(BYTES_A_DAY, 24 * 60 * MINUTE);
  const whoIs = (value: string | string[] | undefined) =>
    typeof value === 'string' ? visitorOf(value) : 'unknown';

  /** One connection answers one request at a time, so the difference is what this one was sent. */
  function countBytes(req: IncomingMessage, done: { once(event: 'close', run: () => void): void }) {
    if (!header) return;
    const { socket } = req;
    const before = socket.bytesWritten;
    done.once('close', () => bytes.spend(whoIs(req.headers[header]), socket.bytesWritten - before));
  }
  http.on('request', countBytes);
  http.on('upgrade', (req) => countBytes(req, req.socket));

  return {
    allows(headerOf: (name: string) => string | string[] | undefined) {
      if (!header) return true;
      const who = whoIs(headerOf(header));
      return requests.spend(who, 1) && bytes.spend(who, 0);
    },
  };
}
