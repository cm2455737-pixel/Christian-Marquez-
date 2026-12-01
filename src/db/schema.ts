import { relations } from 'drizzle-orm';
import { boolean, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID
  email: text('email').notNull(),
  name: text('name'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const bookings = pgTable('bookings', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  name: text('name').notNull(),
  phone: text('phone'),
  service: text('service').notNull(),
  barber: text('barber').notNull(),
  anyBarber: boolean('any_barber').default(false),
  date: text('date').notNull(), // Format: YYYY-MM-DD
  time: text('time').notNull(), // Format: HH:mm
  price: integer('price').notNull(),
  duration: text('duration').notNull(),
  status: text('status').notNull().default('pending'),
  slotId: text('slot_id').notNull(),
  notes: text('notes'),
  promoCode: text('promo_code'),
  discountUsd: integer('discount_usd').default(0),
  createdAt: timestamp('created_at').defaultNow(),
});

export const usersRelations = relations(users, ({ many }) => ({
  bookings: many(bookings),
}));

export const bookingsRelations = relations(bookings, ({ one }) => ({
  user: one(users, {
    fields: [bookings.userId],
    references: [users.uid],
  }),
}));
