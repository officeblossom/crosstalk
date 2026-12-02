import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { events, locations, registrations } from "@/db/schema";
import { isRegistrationOpen } from "@/lib/event-availability";

const STATUS_LABELS: Record<string, string> = { student: "学生", worker: "社会人", other: "その他" };

function discordValue(value: string, fallback = "未入力") {
  return (value || fallback).slice(0, 1024);
}

async function notifyDiscord(details: {
  eventName: string; eventDate: string; name: string; status: string; affiliation: string;
  socialMedia: string; email: string; talkLevel: number; songRequest: string; photoConsent: boolean; isFirstTime: boolean; comesByCar: boolean; showParking: boolean; topic: string;
}) {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return;
  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      username: "Cross Talk 参加フォーム",
      allowed_mentions: { parse: [] },
      embeds: [{
        title: "新しい参加申し込みがありました",
        color: 0x1b3e51,
        fields: [
          { name: "イベント", value: discordValue(details.eventName), inline: false },
          { name: "開催日", value: discordValue(details.eventDate), inline: true },
          { name: "お名前", value: discordValue(details.name), inline: true },
          { name: "ステータス", value: discordValue(STATUS_LABELS[details.status] ?? details.status), inline: true },
          { name: "所属", value: discordValue(details.affiliation), inline: true },
          { name: "メールアドレス", value: discordValue(details.email), inline: false },
          { name: "喋りたいレベル", value: String(details.talkLevel), inline: true },
          { name: "リクエスト曲／アーティスト名", value: discordValue(details.songRequest), inline: false },
          { name: "写真のSNS等での公開", value: details.photoConsent ? "OK" : "NG", inline: true },
          { name: "参加経験", value: details.isFirstTime ? "初参加" : "参加経験あり", inline: true },
          ...(details.showParking ? [{ name: "自家用車で来場", value: details.comesByCar ? "はい（駐車場予約希望）" : "いいえ", inline: true }] : []),
          { name: "SNS等", value: discordValue(details.socialMedia), inline: false },
          { name: "話してみたいこと", value: discordValue(details.topic), inline: false },
        ],
        timestamp: new Date().toISOString(),
      }],
    }),
  });
  if (!response.ok) throw new Error(`Discord webhook failed: ${response.status}`);
}

export async function POST(request: Request) {
  const body = await request.json() as Record<string, unknown>;
  const eventId = Number(body.eventId);
  const name = String(body.name ?? "").trim();
  const status = String(body.status ?? "");
  const affiliation = String(body.affiliation ?? "").trim();
  const email = String(body.email ?? "").trim();
  const talkLevel = Number(body.talkLevel);
  const songRequest = String(body.songRequest ?? "").trim();
  const photoConsent = body.photoConsent;
  const socialMedia = String(body.socialMedia ?? "").trim();
  const topic = String(body.topic ?? "").trim();
  const isFirstTime = body.isFirstTime === true;
  const comesByCar = body.comesByCar === true;
  if (!eventId || !name || !affiliation || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !Number.isInteger(talkLevel) || talkLevel < 1 || talkLevel > 5 || !["ok", "ng"].includes(String(photoConsent)) || !["student", "worker", "other"].includes(status)) {
    return Response.json({ error: "必須項目を入力してください" }, { status: 400 });
  }
  const db = getDb();
  const [event] = await db.select({
    id: events.id, edition: events.edition, eventDate: events.eventDate, isOpen: events.isOpen,
    locationName: locations.name,
  }).from(events).innerJoin(locations, eq(events.locationId, locations.id)).where(eq(events.id, eventId)).limit(1);
  if (!event || !isRegistrationOpen(event.eventDate, event.isOpen)) return Response.json({ error: "このフォームは受付を終了しています" }, { status: 400 });
  await db.insert(registrations).values({ eventId, name, status, affiliation, email, talkLevel, songRequest, photoConsent: photoConsent === "ok", socialMedia, isFirstTime, comesByCar, topic });
  try {
    await notifyDiscord({
      eventName: `第${event.edition}回 Cross Talk${event.locationName}`,
      eventDate: event.eventDate, name, status, affiliation, email, talkLevel, songRequest, photoConsent: photoConsent === "ok", socialMedia, isFirstTime, comesByCar,
      showParking: event.locationName.toLowerCase() === "moji" && event.edition === 3, topic,
    });
  } catch (error) {
    console.error("Failed to send Discord registration notification", error);
  }
  return Response.json({ ok: true }, { status: 201 });
}
