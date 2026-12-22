import { Router } from "express";
import { db } from "@workspace/db";
import { eventsTable, eventAttendeesTable, matchesTable, usersTable } from "@workspace/db";
import { eq, ne, gte, asc, and, or, sql, desc, type SQL } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { optionalAuth } from "../middlewares/optionalAuth";
import { userToJson } from "./users";
import { DEMO_AUTH_ID, nextDemoDate } from "../lib/demoEvents";

const router = Router();

const FEED_LIMIT = 50;

function eventToJson(event: any, createdBy: any, attendeesCount: number, isAttending: boolean) {
  const isDemo = createdBy?.authId === DEMO_AUTH_ID;
  const date = isDemo ? nextDemoDate(event.date, new Date()) : event.date;
  return {
    id: event.id,
    title: event.title,
    artistName: event.artistName,
    venueName: event.venueName,
    venueAddress: event.venueAddress ?? null,
    date: date instanceof Date ? date.toISOString() : date,
    lat: event.lat,
    lng: event.lng,
    genre: event.genre ?? null,
    imageUrl: event.imageUrl ?? null,
    createdByUserId: event.createdByUserId,
    createdBy: createdBy ? userToJson(createdBy) : null,
    attendeesCount,
    isAttending,
    isDemo,
    createdAt: event.createdAt instanceof Date ? event.createdAt.toISOString() : event.createdAt,
  };
}

export async function enrichEvent(event: any, currentUserId: number) {
  const [createdBy, attendees] = await Promise.all([
    db.query.usersTable.findFirst({ where: eq(usersTable.id, event.createdByUserId) }),
    db.select().from(eventAttendeesTable).where(eq(eventAttendeesTable.eventId, event.id)),
  ]);
  const isAttending = attendees.some((a) => a.userId === currentUserId);
  return eventToJson(event, createdBy, attendees.length, isAttending);
}

router.get("/events/stats", requireAuth, async (req, res) => {
  const [totalEvents, totalUsers, upcomingEvents, genreRows] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(eventsTable),
    db.select({ count: sql<number>`count(*)::int` }).from(usersTable).where(ne(usersTable.authId, DEMO_AUTH_ID)),
    db.select({ count: sql<number>`count(*)::int` }).from(eventsTable)
      .innerJoin(usersTable, eq(usersTable.id, eventsTable.createdByUserId))
      .where(or(eq(usersTable.authId, DEMO_AUTH_ID), gte(eventsTable.date, new Date()))),
    db.select({
      genre: eventsTable.genre,
      count: sql<number>`count(*)::int`,
    }).from(eventsTable).groupBy(eventsTable.genre).orderBy(desc(sql`count(*)`)).limit(5),
  ]);

  res.json({
    totalEvents: totalEvents[0]?.count ?? 0,
    totalUsers: totalUsers[0]?.count ?? 0,
    upcomingEvents: upcomingEvents[0]?.count ?? 0,
    topGenres: genreRows.filter(r => r.genre).map(r => ({ genre: r.genre!, count: r.count })),
  });
});

router.get("/events", optionalAuth, async (req, res) => {
  const user = (req as any).dbUser;
  const { genre } = req.query as { genre?: string };

  const find = (scope: SQL | undefined) =>
    db
      .select({ event: eventsTable })
      .from(eventsTable)
      .innerJoin(usersTable, eq(usersTable.id, eventsTable.createdByUserId))
      .where(and(scope, genre ? eq(eventsTable.genre, genre) : undefined))
      .$dynamic();

  // Only concerts that haven't started. Past ones stay in the database and at /events/:eventId, with
  // their RSVPs, matches and chats. Demo concerts are always upcoming, whatever date is stored.
  const [upcoming, demo] = await Promise.all([
    find(and(ne(usersTable.authId, DEMO_AUTH_ID), gte(eventsTable.date, new Date())))
      .orderBy(asc(eventsTable.date))
      .limit(FEED_LIMIT),
    find(eq(usersTable.authId, DEMO_AUTH_ID)),
  ]);

  const enriched = await Promise.all(
    [...upcoming, ...demo].map(({ event }) => enrichEvent(event, user?.id ?? -1)),
  );
  // Dates are ISO strings in UTC, so they sort as text. Soonest first.
  enriched.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  res.json(enriched.slice(0, FEED_LIMIT));
});

router.post("/events", requireAuth, async (req, res) => {
  const user = (req as any).dbUser;
  const { title, artistName, venueName, venueAddress, date, lat, lng, genre, imageUrl } = req.body;

  const [event] = await db.insert(eventsTable).values({
    title,
    artistName,
    venueName,
    venueAddress: venueAddress ?? null,
    date: new Date(date),
    lat: Number(lat),
    lng: Number(lng),
    genre: genre ?? null,
    imageUrl: imageUrl ?? null,
    createdByUserId: user.id,
  }).returning();

  await db.insert(eventAttendeesTable).values({ eventId: event.id, userId: user.id }).onConflictDoNothing();

  const enriched = await enrichEvent(event, user.id);
  res.status(201).json(enriched);
});

router.get("/events/:eventId", optionalAuth, async (req, res) => {
  const user = (req as any).dbUser;
  const event = await db.query.eventsTable.findFirst({
    where: eq(eventsTable.id, Number(req.params.eventId)),
  });
  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }
  const enriched = await enrichEvent(event, user?.id ?? -1);
  res.json(enriched);
});

router.delete("/events/:eventId", requireAuth, async (req, res) => {
  const user = (req as any).dbUser;
  const event = await db.query.eventsTable.findFirst({
    where: eq(eventsTable.id, Number(req.params.eventId)),
  });
  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }
  if (event.createdByUserId !== user.id) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  await db.delete(eventsTable).where(eq(eventsTable.id, event.id));
  res.status(204).send();
});

router.post("/events/:eventId/attend", requireAuth, async (req, res) => {
  const user = (req as any).dbUser;
  const eventId = Number(req.params.eventId);

  const event = await db.query.eventsTable.findFirst({ where: eq(eventsTable.id, eventId) });
  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  await db.insert(eventAttendeesTable).values({ eventId, userId: user.id }).onConflictDoNothing();

  const otherAttendees = await db
    .select()
    .from(eventAttendeesTable)
    .where(and(eq(eventAttendeesTable.eventId, eventId), sql`user_id != ${user.id}`));

  for (const attendee of otherAttendees) {
    const u1 = Math.min(user.id, attendee.userId);
    const u2 = Math.max(user.id, attendee.userId);
    await db.insert(matchesTable).values({ eventId, userId1: u1, userId2: u2 }).onConflictDoNothing();
  }

  const enriched = await enrichEvent(event, user.id);
  res.json(enriched);
});

router.delete("/events/:eventId/attend", requireAuth, async (req, res) => {
  const user = (req as any).dbUser;
  const eventId = Number(req.params.eventId);

  await db
    .delete(eventAttendeesTable)
    .where(and(eq(eventAttendeesTable.eventId, eventId), eq(eventAttendeesTable.userId, user.id)));

  // Remove any matches for this event involving the user (cascade removes their messages),
  // so only current attendees remain matched and able to chat.
  await db
    .delete(matchesTable)
    .where(
      and(
        eq(matchesTable.eventId, eventId),
        or(eq(matchesTable.userId1, user.id), eq(matchesTable.userId2, user.id))
      )
    );

  res.status(204).send();
});

export default router;
