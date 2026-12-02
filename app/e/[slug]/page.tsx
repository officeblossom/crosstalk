"use client";

import { CSSProperties, FormEvent, useEffect, useState } from "react";
import { useParams } from "next/navigation";

type EventData = { id: number; slug: string; edition: number; eventDate: string; venue: string; defaultVenue: string; address: string; participationFee: string; oneDrinkOrder: boolean; locationName: string; keyColor: string; isOpen: boolean };

function longDate(value: string) {
  return new Intl.DateTimeFormat("ja-JP", { year: "numeric", month: "long", day: "numeric", weekday: "short" }).format(new Date(`${value}T00:00:00`));
}

export default function EventPage() {
  const { slug } = useParams<{ slug: string }>();
  const [event, setEvent] = useState<EventData | null>(null);
  const [loading, setLoading] = useState(true);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { fetch(`/api/events/${slug}`).then((r) => r.json()).then((d) => setEvent(d.event ?? null)).finally(() => setLoading(false)); }, [slug]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError("");
    const form = new FormData(e.currentTarget);
    const response = await fetch("/api/registrations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
      eventId: event?.id, name: form.get("name"), status: form.get("status"), affiliation: form.get("affiliation"), socialMedia: form.get("socialMedia"), email: form.get("email"), talkLevel: form.get("talkLevel"), songRequest: form.get("songRequest"),
      isFirstTime: form.get("firstTime") === "yes", comesByCar: form.get("comesByCar") === "on", topic: form.get("topic"), photoConsent: form.get("photoConsent"),
    }) });
    const data = await response.json();
    if (!response.ok) return setError(data.error ?? "送信できませんでした");
    setSent(true); window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (loading) return <main className="form-shell"><div className="loading">読み込み中…</div></main>;
  if (!event) return <main className="form-shell"><div className="not-found"><h1>イベントが見つかりません</h1><a href="/">開催一覧へ戻る</a></div></main>;
  if (sent) return <main className="form-shell"><section className="thanks"><div className="thanks-mark">✓</div><p>THANK YOU</p><h1>お申し込みを<br/>受け付けました。</h1><p className="thanks-copy">当日、会場でお会いできることを楽しみにしています。</p><a href="/">開催一覧へ戻る →</a></section></main>;
  if (!event.isOpen) return <main className="form-shell"><div className="not-found"><h1>受付は終了しました</h1><p>参加申し込みの受付は終了しました。</p><a href="/">開催一覧へ戻る</a></div></main>;

  const isLight = event.keyColor.toLowerCase() === "#f1e6d4";
  const venueChanged = event.venue.trim() !== event.defaultVenue.trim();
  const isMojiThird = event.locationName.toLowerCase() === "moji" && event.edition === 3;
  return <main className={`form-shell ${isLight ? "light-key" : ""}`} style={{ "--event-key": event.keyColor } as CSSProperties}>
    <header className="topbar form-top"><a href="/" className="home-logo" aria-label="トップへ戻る"><img src={isLight ? "/logoA.png" : "/logoB.png"} alt="Cross Talk"/></a><span>ENTRY FORM</span></header>
    <section className="form-hero">
      <div className="edition">第{event.edition}回</div><p>CROSS TALK / {event.locationName.toUpperCase()}</p>
      <h1>Cross Talk<br/><em>{event.locationName}</em></h1>
      <div className="event-meta"><div><small>DATE</small><strong>{longDate(event.eventDate)}</strong></div><div><small>VENUE</small><strong>{event.venue}</strong><span>{event.address}</span>{venueChanged && <b className="venue-alert">会場が通常と異なります。ご注意ください。</b>}</div>{event.participationFee && <div><small>FEE</small><strong>{event.participationFee}</strong>{event.oneDrinkOrder && <span>ワンドリンクオーダー</span>}</div>}</div>
    </section>
    {isMojiThird && <section className="access-guide" aria-labelledby="access-guide-title"><div><p>ACCESS</p><h2 id="access-guide-title">会場・駐車場のご案内</h2></div><img src="/moji-3-access.png" alt="第3回Cross Talk Mojiの会場と駐車場の案内図" /></section>}
    <section className="entry-section">
      <div className="entry-intro"><p>ENTRY</p><h2>参加申し込み</h2><span>必要事項をご入力ください。<br/>所要時間は約1分です。</span></div>
      <form onSubmit={submit} className="entry-form">
        <label><span>お名前 <b>必須</b></span><input name="name" required placeholder="例：山田 太郎" autoComplete="name" /></label>
        <label><span>メールアドレス <b>必須</b></span><input type="email" name="email" required autoComplete="email" placeholder="例：name@example.com" /></label>
        <fieldset><legend>ステータス <b>必須</b></legend><div className="choice-row">
          {[['student','学生'],['worker','社会人'],['other','その他']].map(([v,l]) => <label className="radio" key={v}><input type="radio" name="status" value={v} required/><span>{l}</span></label>)}
        </div></fieldset>
        <fieldset><legend>喋りたいレベル <b>必須</b></legend><p className="talk-level-hint">1（聞くことを中心に）〜 5（たくさん話したい）</p><div className="choice-row talk-level">{[1,2,3,4,5].map((level) => <label className="radio" key={level}><input type="radio" name="talkLevel" value={level} required/><span>{level}</span></label>)}</div></fieldset>
        <label><span>リクエスト曲／アーティスト名 <i>任意</i></span><input name="songRequest" placeholder="曲名やアーティスト名" /></label>
        <label><span>所属 <b>必須</b></span><input name="affiliation" required placeholder="学校名・会社名など" /></label>
        <label><span>SNS等 <i>任意</i></span><input name="socialMedia" placeholder="instagram　@cross_talk00" autoComplete="off" /></label>
        <fieldset><legend>Cross Talkへの参加 <b>必須</b></legend><div className="choice-row two">
          <label className="radio"><input type="radio" name="firstTime" value="yes" required/><span>初参加です</span></label>
          <label className="radio"><input type="radio" name="firstTime" value="no" required/><span>参加経験あり</span></label>
        </div></fieldset>
        {isMojiThird && <fieldset className="parking-field"><legend>来場方法 <i>任意</i></legend><label className="parking-check"><input type="checkbox" name="comesByCar"/><span>自家用車で来場する</span></label><p>駐車場は事前予約制です。必要な方はチェックを入れてください。</p></fieldset>}
        <label><span>話してみたいこと <i>任意</i></span><textarea name="topic" rows={5} placeholder="気になっているテーマや、みんなに聞いてみたいことがあればご自由にどうぞ。"/></label>
        <fieldset><legend>撮影した写真のSNS等での公開 <b>必須</b></legend><div className="choice-row two"><label className="radio"><input type="radio" name="photoConsent" value="ok" required/><span>OK</span></label><label className="radio"><input type="radio" name="photoConsent" value="ng" required/><span>NG</span></label></div></fieldset>
        <p className="recording-notice">※トークは撮影・録音をして、YouTube等で公開します。予めご了承ください。</p>
        {error && <p className="form-error">{error}</p>}
        <button type="submit" className="submit">この内容で申し込む <span>→</span></button>
        <p className="privacy">※いただいたご連絡先やSNSなどの情報は、中止や順延などの変更が生じた場合に、連絡するために使用させていただきます。</p>
      </form>
    </section>
  </main>;
}
