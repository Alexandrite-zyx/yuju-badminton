import {sqliteTable, text, integer, index} from 'drizzle-orm/sqlite-core';

export const rooms = sqliteTable('rooms', {
  id: text('id').primaryKey(),
  owner: text('owner').notNull(),
  token: text('token').notNull().unique(),
  title: text('title').notNull(),
  event: text('event').notNull(),
  rev: integer('rev').notNull(),
  locked: integer('locked').notNull(),
  updated: integer('updated').notNull(),
}, (t) => [index('rooms_by_owner').on(t.owner, t.updated)]);
