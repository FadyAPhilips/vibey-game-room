import type { Options } from '@vibey/engine';
import type { Outcome } from '@vibey/protocol';
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { Clock } from '../rooms/clock.ts';

// The user, session, account and verification tables are defined by Better Auth. Their field names must match what it expects.

const time = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => time('created_at').notNull().defaultNow();
const updatedAt = () => time('updated_at').notNull().defaultNow();

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

const bytes = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

/** The photo a player uploaded, if that is their picture. A new one gets a new id. */
export const photo = pgTable('photo', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  id: text('id').notNull().unique(),
  /** A small JPEG. */
  data: bytes('data').notNull(),
});

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    expiresAt: time('expires_at').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('session_user_id_idx').on(table.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: time('access_token_expires_at'),
    refreshTokenExpiresAt: time('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('account_user_id_idx').on(table.userId)],
);

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: time('expires_at').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)],
);

export const room = pgTable(
  'room',
  {
    code: text('code').primaryKey(),
    gameId: text('game_id').notNull(),
    hostId: text('host_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    isPublic: boolean('is_public').notNull().default(false),
    /** Whether people with the link can watch, in games that allow it. */
    allowSpectators: boolean('allow_spectators').notNull().default(true),
    /** What the host chose, by option id. Options left alone are missing. */
    options: jsonb('options').$type<Options>().notNull().default({}),
    createdAt: createdAt(),
    /** When someone last had it open, give or take a day. */
    usedAt: time('used_at').notNull().defaultNow(),
  },
  (table) => [
    index('room_host_id_idx').on(table.hostId),
    index('room_used_at_idx').on(table.usedAt),
  ],
);

export const roomMember = pgTable(
  'room_member',
  {
    roomCode: text('room_code')
      .notNull()
      .references(() => room.code, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    joinedAt: time('joined_at').notNull().defaultNow(),
    /** Set when the host removes someone. The row stays so the invite link stops working for them. */
    removed: boolean('removed').notNull().default(false),
    /** For the next match. */
    ready: boolean('ready').notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.roomCode, table.userId] }),
    index('room_member_user_id_idx').on(table.userId),
  ],
);

/** What players have made for games, such as maps. */
export const creation = pgTable(
  'creation',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    gameId: text('game_id').notNull(),
    name: text('name').notNull(),
    /** Its shape depends on the game. It may be unfinished. */
    data: jsonb('data').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('creation_owner_id_idx').on(table.ownerId, table.gameId)],
);

/** Choices for a larger option that players saved under a name, such as a deck. */
export const preset = pgTable(
  'preset',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    gameId: text('game_id').notNull(),
    optionId: text('option_id').notNull(),
    name: text('name').notNull(),
    /** Its shape depends on the option. */
    value: jsonb('value').notNull(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('preset_name_idx').on(table.ownerId, table.gameId, table.optionId, table.name),
  ],
);

/** Links that let anyone see and copy a creation or preset. Each belongs to one of the two. */
export const share = pgTable(
  'share',
  {
    code: text('code').primaryKey(),
    creationId: text('creation_id')
      .unique()
      .references(() => creation.id, { onDelete: 'cascade' }),
    presetId: text('preset_id')
      .unique()
      .references(() => preset.id, { onDelete: 'cascade' }),
  },
  (table) => [
    check('share_one_thing', sql`num_nonnulls(${table.creationId}, ${table.presetId}) = 1`),
  ],
);

export const match = pgTable(
  'match',
  {
    id: text('id').primaryKey(),
    roomCode: text('room_code')
      .notNull()
      .references(() => room.code, { onDelete: 'cascade' }),
    gameId: text('game_id').notNull(),
    /** The version of the rules that its state was written for. */
    gameVersion: integer('game_version').notNull(),
    /** User ids by seat. */
    seats: text('seats').array().notNull(),
    /** Everything the game needs to continue. Contains secrets, so never send it to a browser. */
    state: jsonb('state').notNull(),
    /** The turn timer. Null when nothing is timed. */
    clock: jsonb('clock').$type<Clock>(),
    startedAt: time('started_at').notNull().defaultNow(),
    /** Set while the match is paused. */
    pausedAt: time('paused_at'),
    endedAt: time('ended_at'),
    /** Set when the match ended early because this player left or was removed. */
    leftBy: text('left_by'),
  },
  (table) => [
    index('match_room_code_idx').on(table.roomCode, table.startedAt),
    uniqueIndex('match_one_active_per_room').on(table.roomCode).where(sql`ended_at IS NULL`),
  ],
);

/** A match that has ended. Kept apart from its room, which can be closed. */
export const result = pgTable('result', {
  /** The id the match had. */
  id: text('id').primaryKey(),
  gameId: text('game_id').notNull(),
  startedAt: time('started_at').notNull(),
  endedAt: time('ended_at').notNull(),
  /** Set when the match ended early because this player left or was removed. */
  leftBy: text('left_by').references(() => user.id, { onDelete: 'set null' }),
  /** What it was played on, such as the map, for its players to copy. Null if there is nothing. */
  creation: jsonb('creation'),
});

export const resultPlayer = pgTable(
  'result_player',
  {
    resultId: text('result_id')
      .notNull()
      .references(() => result.id, { onDelete: 'cascade' }),
    seat: integer('seat').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    outcome: text('outcome').$type<Outcome>().notNull(),
    score: integer('score'),
    /** What the game counted, by stat id. */
    stats: jsonb('stats').$type<Record<string, number>>().notNull().default({}),
  },
  (table) => [
    primaryKey({ columns: [table.resultId, table.seat] }),
    index('result_player_user_id_idx').on(table.userId),
  ],
);

/** A friend request, and the friendship once it is accepted. */
export const friendship = pgTable(
  'friendship',
  {
    fromId: text('from_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    toId: text('to_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    acceptedAt: time('accepted_at'),
  },
  (table) => [
    primaryKey({ columns: [table.fromId, table.toId] }),
    index('friendship_to_id_idx').on(table.toId),
    // Two people have one between them, whoever asked.
    uniqueIndex('friendship_one_per_pair').on(
      sql`least(${table.fromId}, ${table.toId})`,
      sql`greatest(${table.fromId}, ${table.toId})`,
    ),
  ],
);

/** The code in each player's own friend link. They can replace it. */
export const friendLink = pgTable('friend_link', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  code: text('code').notNull().unique(),
});

/** How much the server sent in each month, such as 2026-12. See limits.ts. */
export const traffic = pgTable('traffic', {
  month: text('month').primaryKey(),
  bytes: bigint('bytes', { mode: 'number' }).notNull(),
});

/** Friends invited to a room who haven't answered yet. */
export const invitation = pgTable(
  'invitation',
  {
    roomCode: text('room_code')
      .notNull()
      .references(() => room.code, { onDelete: 'cascade' }),
    toId: text('to_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    fromId: text('from_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.roomCode, table.toId] }),
    index('invitation_to_id_idx').on(table.toId),
  ],
);
