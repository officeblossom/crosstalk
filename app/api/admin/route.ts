import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { events, locations, registrations } from "@/db/schema";
import { isRegistrationOpen } from "@/lib/event-availability";

const DEFAULT_LOCATIONS = [
  { name: "Kokura", slug: "kokura", venue: "Tanga Table", address: "福岡県北九州市小倉北区馬借1丁目5-25 ホラヤビル4F", keyColor: "#1b3e51", lastCount: 12 },
  { name: "Orio", slug: "orio", venue: "おっちーハウスA棟", address: "福岡県北九州市八幡西区折尾1丁目5-6", keyColor: "#42210b", lastCount: 7 },
  { name: "Moji", slug: "moji", venue: "YARD（岡野バルブ製造株式会社 1F）", address: "福岡県北九州市門司区中町1-14", keyColor: "#c1272d", lastCount: 1 },
];

const KOKURA_VENUES = [
  { name: "Tanga Table", address: "福岡県北九州市小倉北区馬借1丁目5-25 ホラヤビル4F" },
  { name: "COMPASS小倉", address: "福岡県北九州市小倉北区浅野3丁目8-1 AIMビル6階" },
];

function authorized(request: Request) {
  return request.headers.get("x-admin-password") === (process.env.ADMIN_PASSWORD || "crosstalk2025");
}

async function seed() {
  const db = getDb();
  const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(locations);
  if (!Number(count)) await db.insert(locations).values(DEFAULT_LOCATIONS);
}

export async function GET(request: Request) {
  if (!authorized(request)) return Response.json({ error: "パスコードが違います" }, { status: 401 });
  await seed();
  const db = getDb();
  const locationRows = await db.select().from(locations).orderBy(locations.id);
  const eventRows = await db.select({
    id: events.id, locationId: events.locationId, slug: events.slug, edition: events.edition, eventDate: events.eventDate,
    venue: events.venue, address: events.address, participationFee: events.participationFee,
    oneDrinkOrder: events.oneDrinkOrder, isOpen: events.isOpen, locationName: locations.name,
  }).from(events).innerJoin(locations, eq(events.locationId, locations.id)).orderBy(desc(events.eventDate));
  const registrationRows = await db.select({
    id: registrations.id, eventId: registrations.eventId, name: registrations.name,
    status: registrations.status, affiliation: registrations.affiliation, email: registrations.email, talkLevel: registrations.talkLevel, songRequest: registrations.songRequest, photoConsent: registrations.photoConsent, socialMedia: registrations.socialMedia,
    isFirstTime: registrations.isFirstTime, comesByCar: registrations.comesByCar, topic: registrations.topic,
    createdAt: registrations.createdAt,
  }).from(registrations).orderBy(desc(registrations.createdAt));
  const eventsWithCounts = eventRows.map((event) => ({
    ...event,
    registrationOpen: isRegistrationOpen(event.eventDate, event.isOpen),
    registrationCount: registrationRows.filter((registration) => registration.eventId === event.id).length,
  }));
  const resolvedLocations = locationRows.map((location) => ({
    ...location,
    lastCount: Math.max(location.lastCount, ...eventRows.filter((event) => event.locationId === location.id).map((event) => event.edition)),
  }));
  return Response.json({ locations: resolvedLocations, events: eventsWithCounts, registrations: registrationRows });
}

export async function POST(request: Request) {
  if (!authorized(request)) return Response.json({ error: "パスコードが違います" }, { status: 401 });
  const body = await request.json() as Record<string, unknown>;
  const db = getDb();
  if (body.action === "createLocation") {
    const name = String(body.name ?? "").trim();
    const venue = String(body.venue ?? "").trim();
    const address = String(body.address ?? "").trim();
    const keyColor = String(body.keyColor ?? "").trim().toLowerCase();
    const slug = String(body.slug ?? "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");
    if (!name || !venue || !address || !slug || !/^#[0-9a-f]{6}$/.test(keyColor)) return Response.json({ error: "地域名・URL名・会場・住所・カラーコードを確認してください" }, { status: 400 });
    await db.insert(locations).values({ name, venue, address, keyColor, slug, lastCount: Number(body.lastCount) || 0 });
  } else if (body.action === "createEvent") {
    const locationId = Number(body.locationId);
    const edition = Number(body.edition);
    const eventDate = String(body.eventDate ?? "");
    let venue = String(body.venue ?? "").trim();
    let address = String(body.address ?? "").trim();
    const participationFee = String(body.participationFee ?? "").trim();
    const oneDrinkOrder = body.oneDrinkOrder === true;
    const [location] = await db.select().from(locations).where(eq(locations.id, locationId)).limit(1);
    if (location?.name === "Kokura") {
      const selectedVenue = KOKURA_VENUES.find((item) => item.name === venue);
      if (!selectedVenue) return Response.json({ error: "Kokuraの会場を選択してください" }, { status: 400 });
      venue = selectedVenue.name;
      address = selectedVenue.address;
    }
    if (!location || !edition || !eventDate || !venue || !address) return Response.json({ error: "開催情報を確認してください" }, { status: 400 });
    const slug = `${location.slug}-${eventDate.replaceAll("-", "")}-${edition}`;
    await db.insert(events).values({ locationId, edition, eventDate, venue, address, participationFee, oneDrinkOrder, slug });
    if (edition > location.lastCount) await db.update(locations).set({ lastCount: edition }).where(eq(locations.id, locationId));
  } else if (body.action === "toggleEvent") {
    await db.update(events).set({ isOpen: body.isOpen === true }).where(eq(events.id, Number(body.eventId)));
  } else if (body.action === "deleteEvent") {
    const eventId = Number(body.eventId);
    if (!eventId) return Response.json({ error: "削除するフォームを確認してください" }, { status: 400 });
    await db.delete(registrations).where(eq(registrations.eventId, eventId));
    await db.delete(events).where(eq(events.id, eventId));
  } else if (body.action === "deleteLocation") {
    await db.delete(locations).where(eq(locations.id, Number(body.locationId)));
  } else {
    return Response.json({ error: "不明な操作です" }, { status: 400 });
  }
  return Response.json({ ok: true });
}
