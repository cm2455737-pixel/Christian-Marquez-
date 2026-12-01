import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { bookings } from './schema.ts';

export type DbBooking = typeof bookings.$inferSelect;
export type NewDbBooking = typeof bookings.$inferInsert;

export async function getDbBookings(filter?: {
  userId?: string;
  date?: string;
  barber?: string;
}): Promise<DbBooking[]> {
  try {
    const conditions = [];
    if (filter?.userId) conditions.push(eq(bookings.userId, filter.userId));
    if (filter?.date) conditions.push(eq(bookings.date, filter.date));
    if (filter?.barber) conditions.push(eq(bookings.barber, filter.barber));

    if (conditions.length > 0) {
      return await db
        .select()
        .from(bookings)
        .where(and(...conditions))
        .orderBy(desc(bookings.createdAt));
    }

    return await db.select().from(bookings).orderBy(desc(bookings.createdAt));
  } catch (error) {
    console.error('Database getDbBookings failed:', error);
    throw new Error('Failed to fetch bookings.', { cause: error });
  }
}

export async function getDbBookingById(id: string): Promise<DbBooking | null> {
  try {
    const rows = await db.select().from(bookings).where(eq(bookings.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database getDbBookingById failed:', error);
    throw new Error('Failed to fetch booking.', { cause: error });
  }
}

export async function insertDbBooking(data: NewDbBooking): Promise<DbBooking> {
  try {
    const rows = await db.insert(bookings).values(data).returning();
    return rows[0];
  } catch (error) {
    console.error('Database insertDbBooking failed:', error);
    throw new Error('Failed to create booking.', { cause: error });
  }
}

export async function cancelDbBooking(id: string): Promise<DbBooking | null> {
  try {
    const rows = await db
      .update(bookings)
      .set({ status: 'cancelled' })
      .where(eq(bookings.id, id))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database cancelDbBooking failed:', error);
    throw new Error('Failed to cancel booking.', { cause: error });
  }
}

export async function deleteDbBooking(id: string): Promise<boolean> {
  try {
    const rows = await db.delete(bookings).where(eq(bookings.id, id)).returning();
    return rows.length > 0;
  } catch (error) {
    console.error('Database deleteDbBooking failed:', error);
    throw new Error('Failed to delete booking.', { cause: error });
  }
}

export async function getActiveDbBookingsForDate(date: string): Promise<DbBooking[]> {
  try {
    return await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.date, date), eq(bookings.status, 'pending')));
  } catch (error) {
    console.error('Database getActiveDbBookingsForDate failed:', error);
    throw new Error('Failed to fetch slots for date.', { cause: error });
  }
}
