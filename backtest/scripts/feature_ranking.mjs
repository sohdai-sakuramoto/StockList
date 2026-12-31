/**
 * 横断ページ「日経平均 暴落の歴史ランキング」(/crash-ranking) の静的HTML生成
 *
 * 入力: build_event_pages.mjs が集めたイベントごとの結論データ(<id>.json の conclusion)と events.json の設定。
 * 表示する数値はすべて結論データから機械的に算出する(手書きの数値は置かない)。
 * 狙う検索: 「株 暴落 歴史」「日経平均 暴落 ランキング」「暴落 回復 期間」など。
 */
import { siteHeaderHtml, breadcrumbLd } from "./site_header.mjs";

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ym = (d) => { const [y, m] = d.split("-"); return `${y}年${Number(m)}月`; };
const ymd = (d) => { const [y, m, dd] = d.split("-"); return `${y}年${Number(m)}月${Number(dd)}日`; };
// 上位が僅差(例: −63.5% と −63.2%)でも順位の理由が分かるよう、小数第1位まで出す
const ddPct = (dd) => `${dd < 0 ? "−" : ""}${Math.abs(dd * 100).toFixed(1)}%`;
const yen = (v) => `${Math.round(v).toLocaleString("ja-JP")}円`;
const recoverStr = (c) => (!c.recovered ? "未回復" : c.months_to_recover >= 24 ? `約${Math.round(c.months_to_recover / 12)}年` : `約${c.months_to_recover}ヶ月`);
const bottomStr = (c) => (c.months_to_bottom >= 1 ? `約${c.months_to_bottom}ヶ月` : `${c.bdays_to_bottom}営業日`);

/**
 * ランキング用の行を作る。rows: [{ cfg, c }](c = conclusion)
 * 返り値: { byDrawdown, byRecovery, facts }
 *   byDrawdown : 最大下落率の深い順
 *   byRecovery : 高値回復までの期間が短い順(未回復は末尾)
 */
export function rankCrashes(rows) {
  const list = rows.filter((r) => r.c).map(({ cfg, c }) => ({
    id: cfg.id, slug: cfg.slug, title: cfg.title, year: cfg.date.slice(0, 4), note: cfg.recoveryNote || "", c,
  }));
  const byDrawdown = [...list].sort((a, b) => a.c.drawdown - b.c.drawdown);
  const rec = (r) => (r.c.recovered ? r.c.months_to_recover : Infinity);
  const byRecovery = [...list].sort((a, b) => rec(a) - rec(b) || a.c.drawdown - b.c.drawdown);
  const recovered = list.filter((r) => r.c.recovered);
  const withinYear = byRecovery.filter((r) => rec(r) <= 12);
  const overFiveYears = recovered.filter((r) => r.c.months_to_recover >= 60);
  const top3 = byDrawdown.slice(0, 3);
  const deepestLater = list.filter((r) => r.c.later_low).sort((a, b) => a.c.later_low.drawdown - b.c.later_low.drawdown)[0] || null;
  return {
    byDrawdown, byRecovery,
    facts: {
      n: list.length,
      deepest: byDrawdown[0],
      deepestLater: deepestLater && deepestLater.c.later_low.drawdown < byDrawdown[0].c.drawdown ? deepestLater : null,
      fastest: recovered.length ? byRecovery[0] : null,
      slowest: recovered.length ? [...recovered].sort((a, b) => b.c.months_to_recover - a.c.months_to_recover)[0] : null,
      withinYear, overFiveYears, top3,
      top3MinYears: Math.floor(Math.min(...top3.map(rec)) / 12),
    },
  };
}

/**
 * 1日の下落ランキング(History/events/features/daily-drops.json)を並べ直す。
 * 手入力データなので、順位はファイルの並びではなく値から決める(入力ミスで順位が狂わないように)。
 * slugOf: events.json の id → ページの slug(関連ページへのリンク用)
 */
export function rankDaily(daily, slugOf = {}) {
  const link = (it) => ({ ...it, slug: it.event && slugOf[it.event] ? slugOf[it.event] : "" });
  const byRate = daily.by_rate.items.map(link).sort((a, b) => a.pct - b.pct);
  const byPoints = daily.by_points.items.map(link).sort((a, b) => a.change - b.change);
  const recent = (daily.recent ? daily.recent.items : []).map(link).sort((a, b) => a.date.localeCompare(b.date));
  return { byRate, byPoints, recent };
}

export function crashRankingHtml({ rows, daily = null, slugOf = {}, siteUrl }) {
  const { byDrawdown, byRecovery, facts: f } = rankCrashes(rows);
  const d = daily ? rankDaily(daily, slugOf) : null;
  const pct2 = (p) => `−${Math.abs(p).toFixed(2)}%`;
  const yenDown = (v) => `${Math.round(Math.abs(v)).toLocaleString("ja-JP")}円`;
  const dayName = (it) => (it.slug ? `<a href="/events/${esc(it.slug)}" data-ga="rank_row">${esc(ymd(it.date))}</a>` : esc(ymd(it.date))) + (it.auto ? "※" : "") + (it.label ? `<small>${esc(it.label)}</small>` : "");
  const url = `${siteUrl}/crash-ranking`;
  const years = byDrawdown.map((r) => Number(r.year));
  const y0 = Math.min(...years), y1 = Math.max(...years);
  // 検索は「日経平均 下落率 最大」「一番下がった日」「下げ幅 ランキング」など1日の下落が中心(2026-11 Search Console)。
  // 1日のランキングを先頭に出し、title/description もそれに合わせる。年の範囲は古く見えるので title に入れない
  const r1 = d && d.byRate[0], p1 = d && d.byPoints[0];
  const title = d
    ? `日経平均 暴落ランキング｜1日の最大下落率・下げ幅と歴代の暴落${f.n}件｜StockList`
    : `日経平均 暴落ランキング｜歴代の暴落${f.n}件の下落率と回復までの期間｜StockList`;
  const desc = (d
    ? `日経平均株価が1日で最も大きく下落したのは${ymd(r1.date)}の${pct2(r1.pct)}${r1.label ? `（${r1.label}）` : ""}、下げ幅の最大は${ymd(p1.date)}の${yenDown(p1.change)}安。`
    : "") +
    `高値から底までの下落率でも過去の暴落${f.n}件をランキングし、最大は${f.deepest.title}の${ddPct(f.deepest.c.drawdown)}。回復までの期間も比べられます。`;
  const ogImg = `${siteUrl}/IMG_3857.jpg`;
  const names = (rs) => rs.map((r) => r.title).join("、");

  const faq = [
    ...(d ? [{
      q: "日経平均が1日で一番下がった日は?",
      a: `下落率では${ymd(r1.date)}${r1.label ? `（${r1.label}）` : ""}の${pct2(r1.pct)}が歴代最大です。下げ幅（円）では${ymd(p1.date)}${p1.label ? `（${p1.label}）` : ""}の${yenDown(p1.change)}安が最大です。` +
        "株価の水準が高いほど同じ下落率でも下げ幅は大きくなるため、近年の下落は下げ幅の上位に入りやすくなります。",
    }] : []),
    {
      q: "日経平均で過去最大の暴落は?",
      a: `高値から底までの下落率で比べると、${f.deepest.title}（${f.deepest.year}年）の約${ddPct(f.deepest.c.drawdown)}が最大です（${f.n}件の比較）。` +
        (f.deepestLater ? `その後の安値まで含めると、${f.deepestLater.title}は${ym(f.deepestLater.c.later_low.date)}に高値から約${ddPct(f.deepestLater.c.later_low.drawdown)}の水準まで下げています。` : "") +
        (d ? "1日の下落率で比べた場合は、下の質問をご覧ください。" : ""),
    },
    {
      q: "暴落から回復するまで、どのくらいかかった?",
      a: `${f.n}件のうち、1年以内に下落前の高値を回復したのは${f.withinYear.length}件（${names(f.withinYear)}）、5年以上かかったのは${f.overFiveYears.length}件です。` +
        (f.fastest && f.slowest ? `最短は${f.fastest.title}の${recoverStr(f.fastest.c)}、最長は${f.slowest.title}の${recoverStr(f.slowest.c)}でした。` : ""),
    },
    {
      q: "下落率や回復期間はどうやって計算している?",
      a: "日経平均の終値をもとに、下落前の高値から、その局面の最安値（底）までの下落率を計算しています。回復までの期間は、高値をつけた日から、終値で初めて高値を上回った日までです。",
    },
  ];

  const article = {
    "@context": "https://schema.org", "@type": "Article", headline: title, description: desc,
    dateModified: new Date().toISOString().slice(0, 10), mainEntityOfPage: url, image: ogImg,
    author: { "@type": "Organization", name: "StockList" },
    publisher: { "@type": "Organization", name: "StockList", url: `${siteUrl}/` },
  };
  const crumbs = [{ label: "暴落ランキング" }];
  const breadcrumb = breadcrumbLd(siteUrl, crumbs, url);
  const itemList = {
    "@context": "https://schema.org", "@type": "ItemList", name: "日経平均 暴落の下落率ランキング",
    itemListElement: byDrawdown.map((r, i) => ({ "@type": "ListItem", position: i + 1, name: r.title, url: `${siteUrl}/events/${r.slug}` })),
  };
  const faqLd = {
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: faq.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })),
  };

  const ddRows = byDrawdown.map((r, i) => {
    const c = r.c, ll = c.later_low;
    return `<tr>
          <td class="rk">${i + 1}</td>
          <th scope="row"><a href="/events/${esc(r.slug)}">${esc(r.title)}</a><small>${esc(r.year)}年</small></th>
          <td class="neg">${ddPct(c.drawdown)}${ll ? `<small>その後${esc(ym(ll.date))}に${ddPct(ll.drawdown)}</small>` : ""}</td>
          <td class="opt">${yen(c.peak.close)} → ${yen(c.trough.close)}<small>${esc(ym(c.peak.date))} → ${esc(ym(c.trough.date))}</small></td>
          <td class="opt">${bottomStr(c)}</td>
          <td class="rec">${recoverStr(c)}</td>
        </tr>`;
  }).join("\n        ");
  const recRows = byRecovery.map((r, i) => {
    const c = r.c;
    return `<tr>
          <td class="rk">${i + 1}</td>
          <th scope="row"><a href="/events/${esc(r.slug)}">${esc(r.title)}</a><small>${esc(r.year)}年</small></th>
          <td class="rec">${recoverStr(c)}</td>
          <td class="opt">${c.recovered ? esc(ymd(c.recovery_date)) : "—"}</td>
          <td class="neg">${ddPct(c.drawdown)}</td>
          <td class="txt opt">${esc(r.note)}</td>
        </tr>`;
  }).join("\n        ");

  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}" />
  <link rel="canonical" href="${url}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="StockList" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(desc)}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="${ogImg}" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="stylesheet" href="/site-header.css" />
  <link rel="stylesheet" href="/newsletter.css" />
  <script src="/newsletter-config.js" defer></script>
  <script type="application/ld+json">${JSON.stringify(article)}</script>
  <script type="application/ld+json">${JSON.stringify(breadcrumb)}</script>
  <script type="application/ld+json">${JSON.stringify(itemList)}</script>
  <script type="application/ld+json">${JSON.stringify(faqLd)}</script>
  <script defer src="/site-config.js"></script>
  <script defer src="/analytics-config.js"></script>
  <style>
    .sl-legal { display:flex; flex-wrap:wrap; justify-content:center; gap:4px 18px; margin:14px 0 0; padding-top:14px; border-top:1px solid var(--line); font-size:12.5px; } .sl-legal a { color:var(--ink-2); text-decoration:none; padding:6px 0; } .sl-legal a:hover { text-decoration:underline; }
    :root{ --navy:#1b2538; --navy-2:#243149; --red:#da3c41; --good:#1a7f4b; --ink:#16202e; --ink-2:#56606e; --muted:#8a929e;
      --line:#e7e9ee; --surface:#fff; --plane:#f4f6f9; --accent:#2f6fd0;
      --shadow:0 1px 2px rgba(16,32,46,.06), 0 8px 24px rgba(16,32,46,.07); }
    @media (prefers-color-scheme: dark){ :root{ --navy:#0f1626; --navy-2:#16203a; --red:#e0575c; --good:#35c07d; --ink:#e9edf4; --ink-2:#aab3c2;
      --muted:#7d8695; --line:#263042; --surface:#161d2b; --plane:#0e131d; --accent:#6ea3f0;
      --shadow:0 1px 2px rgba(0,0,0,.3), 0 10px 30px rgba(0,0,0,.35); } }
    *{box-sizing:border-box;} [hidden]{display:none !important;}
    body{margin:0;background:var(--plane);color:var(--ink);line-height:1.8;
      font-family:"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic UI",system-ui,-apple-system,sans-serif;}
    a{color:var(--accent);text-decoration:none;} a:hover{text-decoration:underline;}
    .wrap{max-width:1040px;margin:0 auto;padding:20px 20px 72px;}
    .pg-head h1{font-size:clamp(22px,4.4vw,32px);margin:0 0 6px;font-weight:800;letter-spacing:-.01em;line-height:1.35;}
    .pg-head p{margin:0 0 14px;color:var(--ink-2);font-size:14.5px;line-height:1.7;}
    /* タブ(JS有効時のみ切り替え。JSなしは全表を表示) */
    .rk-seg{display:flex;gap:3px;background:color-mix(in srgb,var(--muted) 18%,var(--plane));border-radius:12px;padding:4px;margin:0 0 18px;position:sticky;top:0;z-index:5;}
    .rk-seg a{flex:1;text-align:center;font-size:13.5px;font-weight:800;color:var(--ink-2);padding:9px 4px;border-radius:9px;white-space:nowrap;}
    .rk-seg a:hover{text-decoration:none;color:var(--ink);}
    .rk-tabs.js .rk-seg a[aria-current="true"]{background:var(--surface);color:var(--ink);box-shadow:0 1px 3px rgba(16,32,46,.14);}
    .rk-tabs:not(.js) .rk-seg{position:static;}
    .rk-tabs.js section{margin-bottom:28px;}
    .rk-tabs.js section h2{scroll-margin-top:70px;}
    /* 画面下の「次の一歩」(PC・スマホ共通) */
    .rk-dock{display:flex;justify-content:center;gap:10px;position:fixed;left:0;right:0;bottom:0;z-index:40;padding:10px 20px calc(10px + env(safe-area-inset-bottom));
      background:var(--surface);border-top:1px solid var(--line);box-shadow:0 -4px 16px rgba(16,32,46,.08);}
    .rk-dock a{flex:0 1 260px;text-align:center;font-size:14px;font-weight:800;padding:11px 6px;border-radius:10px;border:1px solid var(--line);color:var(--ink);}
    .rk-dock a.p{background:var(--red);border-color:var(--red);color:#fff;}
    .rk-dock a:hover{text-decoration:none;filter:brightness(1.04);}
    body{padding-bottom:76px;}
    @media (max-width:760px){
      .rk-dock{gap:8px;padding:8px 10px calc(8px + env(safe-area-inset-bottom));}
      .rk-dock a{flex:1;font-size:13.5px;}
      body{padding-bottom:72px;}
      .rk-seg a{font-size:12px;padding:8px 2px;}
    }
    section{margin:0 0 44px;}
    h2{font-size:21px;margin:0 0 6px;letter-spacing:-.01em;padding-left:12px;border-left:4px solid var(--accent);}
    .lead{color:var(--ink-2);font-size:15px;margin:0 0 12px;}
    .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:0 0 34px;}
    .tile{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:14px 16px;}
    .tile .k{font-size:12.5px;color:var(--muted);} .tile .v{font-size:30px;font-weight:800;line-height:1.25;margin:2px 0;}
    .tile .n{font-size:12.5px;color:var(--ink-2);}
    table{border-collapse:collapse;width:100%;font-size:14px;}
    .tbl{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:10px 0 0;background:var(--surface);border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow);}
    th,td{border-bottom:1px solid var(--line);padding:10px 12px;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;vertical-align:top;}
    tbody tr:last-child th, tbody tr:last-child td{border-bottom:0;}
    thead th{color:var(--muted);font-size:12px;font-weight:700;} thead th:nth-child(2){text-align:left;}
    tbody th{text-align:left;font-weight:700;}
    th small,td small{display:block;font-weight:400;font-size:11.5px;color:var(--muted);}
    td.rk{text-align:center;color:var(--muted);font-weight:800;width:3em;}
    td.neg{color:var(--red);font-weight:800;} td.rec{font-weight:800;} td.txt{text-align:left;color:var(--ink-2);font-size:13px;white-space:normal;min-width:12em;}
    .points{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:16px 20px;margin:10px 0 0;}
    .points ul{margin:0;padding-left:1.2em;} .points li{margin:4px 0;color:var(--ink-2);}
    .faq details{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:12px 16px;margin:10px 0 0;}
    .faq summary{cursor:pointer;font-weight:700;} .faq p{margin:8px 0 0;color:var(--ink-2);font-size:14.5px;}
    .note{color:var(--muted);font-size:12px;margin:10px 0 0;line-height:1.7;}
    tr.lk{cursor:pointer;} tr.lk:hover{background:var(--bg);}
    th.go,td.go{width:1em;padding-left:0;color:var(--muted);font-size:18px;line-height:1.1;}
    .nr{background:var(--surface);border:2px solid var(--red);border-radius:14px;padding:16px;margin:16px 0 0;}
    .nr h3{margin:0 0 4px;font-size:17px;} .nr>p{margin:0 0 12px;color:var(--ink-2);font-size:13.5px;line-height:1.6;}
    .nr-card{display:flex;align-items:center;gap:12px;padding:12px;margin:10px 0 0;border:1px solid var(--line);border-radius:12px;color:inherit;line-height:1.45;}
    .nr-card:hover{text-decoration:none;background:var(--bg);}
    .nr-rk{font-weight:800;color:var(--red);font-size:13px;min-width:2.4em;} .nr-t{flex:1;min-width:0;}
    .nr-t b{display:block;font-size:15px;} .nr-t span{font-size:12.5px;color:var(--ink-2);}
    .nr-t b .nr-y{font-size:inherit;color:inherit;white-space:nowrap;}
    .nr-go{font-size:12.5px;font-weight:800;color:var(--accent);white-space:nowrap;}
    .src{margin:10px 0 0;} .src summary{cursor:pointer;font-size:12.5px;font-weight:700;color:var(--muted);}
    .cta{background:var(--surface);border:1px solid var(--line);border-left:4px solid var(--red);border-radius:12px;padding:18px 20px;margin:10px 0 0;}
    .cta b{font-size:15.5px;} .cta p{color:var(--ink-2);font-size:14px;margin:4px 0 12px;}
    .btn{display:inline-block;background:var(--red);color:#fff;font-weight:700;padding:11px 20px;border-radius:10px;} .btn:hover{text-decoration:none;filter:brightness(1.05);}
    .foot{color:var(--muted);font-size:12px;margin-top:30px;border-top:1px solid var(--line);padding-top:14px;}
    /* スマホは主役の列(順位・出来事・下落率・回復まで)だけにして、横スクロールなしで読めるようにする */
    @media (max-width:560px){ .tile .v{font-size:26px;} th,td{padding:9px 8px;font-size:13.5px;} .opt{display:none;}
      tbody th{white-space:normal;min-width:8.5em;} td small{white-space:normal;} td.rk{width:2.2em;} }
  </style>
  <!-- Vercel Web Analytics -->
  <script defer src="/_vercel/insights/script.js"></script>
</head>
<body>
  ${siteHeaderHtml({ active: "ranking", crumbs })}
  <main class="wrap">
    <div class="pg-head">
      <h1>日経平均 暴落ランキング</h1>
      <p>${d ? "日経平均株価が1日で大きく下げた日の下落率・下げ幅の歴代ランキングと、" : ""}${y0}年から${y1}年まで大きく下げた${f.n}の局面の、最大下落率と下落前の高値を回復するまでの期間を比べます。</p>
    </div>

    <!-- ランキングはタブで切り替え(JSなしでは全表を縦に表示。どの表もHTMLに入っているのでクローラブル) -->
    <div class="rk-tabs" data-rk-tabs>
    <nav class="rk-seg" aria-label="ランキングの種類">
      ${d ? `<a href="#h-day">1日の下落率</a><a href="#h-pt-day">1日の下げ幅</a>` : ""}<a href="#h-dd">高値から</a><a href="#h-rec">回復の早さ</a>
    </nav>


${d ? dailyHtml(d, daily, { pct2, yenDown, dayName, crashes: byDrawdown }) : ""}
    <section aria-labelledby="h-dd">
      <h2 id="h-dd">高値から底までの下落率ランキング</h2>
      <p class="lead">1日ではなく、下落前の高値から、その局面の底までの下落率が大きい順です。出来事の名前から、チャートと当時のニュースを見られます。</p>
      <div class="tbl"><table>
        <thead><tr><th scope="col">順位</th><th scope="col">出来事</th><th scope="col">最大下落率</th><th scope="col" class="opt">高値 → 底</th><th scope="col" class="opt">底まで</th><th scope="col">高値回復まで</th></tr></thead>
        <tbody>
        ${ddRows}
        </tbody>
      </table></div>
      <p class="note">「その後」は、高値を回復するまでの間に最初の底よりさらに安くなった値です。期間は高値をつけた日から数えています。</p>
    </section>

    <section aria-labelledby="h-rec">
      <h2 id="h-rec">回復が早かった順</h2>
      <p class="lead">下落前の高値を、終値で初めて上回るまでの期間が短い順です。</p>
      <div class="tbl"><table>
        <thead><tr><th scope="col">順位</th><th scope="col">出来事</th><th scope="col">高値回復まで</th><th scope="col" class="opt">回復した日</th><th scope="col">最大下落率</th><th scope="col" class="opt">回復の背景</th></tr></thead>
        <tbody>
        ${recRows}
        </tbody>
      </table></div>
    </section>

    </div>
    <script>
    (function () {
      var box = document.querySelector("[data-rk-tabs]"); if (!box) return;
      var tabs = [].slice.call(box.querySelectorAll(".rk-seg a"));
      var secs = tabs.map(function (a) { var h = document.getElementById(a.hash.slice(1)); return h && h.closest("section"); });
      function show(i, push) {
        tabs.forEach(function (a, j) { a.setAttribute("aria-current", j === i ? "true" : "false"); if (secs[j]) secs[j].hidden = j !== i; });
        if (push && history.replaceState) history.replaceState(null, "", tabs[i].hash);
      }
      box.classList.add("js");
      tabs.forEach(function (a, i) { a.addEventListener("click", function (e) { e.preventDefault(); show(i, true); }); });
      var i0 = tabs.findIndex(function (a) { return a.hash === location.hash; });
      show(i0 < 0 ? 0 : i0, false);
      if (i0 >= 0) box.scrollIntoView();
      window.addEventListener("hashchange", function () { var k = tabs.findIndex(function (a) { return a.hash === location.hash; }); if (k >= 0) { show(k, false); box.scrollIntoView(); } });
    })();
    // リンクのある行は、行のどこを押しても行内のリンクを開く(リンク自体・文字選択中は除く)
    document.addEventListener("click", function (e) {
      var tr = e.target.closest && e.target.closest("tr.lk"); if (!tr || e.target.closest("a")) return;
      if (window.getSelection && String(window.getSelection())) return;
      var a = tr.querySelector("a[href]"); if (a) a.click();
    });
    </script>

    <section aria-labelledby="h-pt">
      <h2 id="h-pt">ランキングから分かること</h2>
      <div class="tiles">
      ${d ? `<div class="tile"><div class="k">1日の下落率が最も大きい</div><div class="v" style="color:var(--red)">${pct2(r1.pct)}</div><div class="n">${esc(ymd(r1.date))}${r1.label ? `（${esc(r1.label)}）` : ""}</div></div>` : ""}
      <div class="tile"><div class="k">高値から底までの下落率が最も大きい</div><div class="v" style="color:var(--red)">${ddPct(f.deepest.c.drawdown)}</div><div class="n">${esc(f.deepest.title)}（${esc(f.deepest.year)}年）</div></div>
      ${f.fastest ? `<div class="tile"><div class="k">高値の回復が最も早い</div><div class="v">${esc(recoverStr(f.fastest.c))}</div><div class="n">${esc(f.fastest.title)}（${esc(f.fastest.year)}年）</div></div>` : ""}
      <div class="tile"><div class="k">1年以内に高値を回復</div><div class="v">${f.withinYear.length}<span style="font-size:16px">／${f.n}件</span></div><div class="n">${esc(names(f.withinYear))}</div></div>
      </div>
      <div class="points"><ul>
        ${d ? `<li>1日の下げ幅（円）の上位には近年の下落が多く入りますが、下落率の上位は${esc(ymd(r1.date))}など過去の暴落が中心です。株価の水準が高いと、同じ下落率でも下げ幅は大きくなります。</li>` : ""}
        <li>下落率が大きい上位3件（${esc(names(f.top3))}）は、いずれも高値の回復に${f.top3MinYears}年以上かかりました。</li>
        <li>1年以内に高値を回復したのは${f.withinYear.length}件（${esc(names(f.withinYear))}）です。下落の大きさと回復の早さは、局面ごとに大きく異なります。</li>
        <li>暴落の最中や直後には、歴史的な急騰も起きています。1日の上昇率・上げ幅の歴代記録は<a href="/rise-ranking">上昇率ランキング</a>にまとめています。</li>
        <li>これは過去の結果をまとめたもので、今後の値動きを示すものではありません。</li>
      </ul></div>
    </section>

    <section class="faq" aria-labelledby="h-faq">
      <h2 id="h-faq">よくある質問</h2>
      ${faq.map((x) => `<details><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join("\n      ")}
    </section>

    <aside class="cta">
      <b>暴落は、歴史的にはいつか戻ってきました。</b>
      <p>焦って売るより、次の下落に備えて少額から。長期・積立の第一歩は口座づくりから。</p>
      <a class="btn" href="/start">はじめての証券口座を見る →</a>
    </aside>
    <section class="nl" data-newsletter-block hidden>
      <h2>急落モードの日に、一通だけ。</h2>
      <p class="nl-sub">相場が大きく動いた日に、過去の暴落との比較を1通だけお届けします。しつこい配信はしません。いつでも解除できます。</p>
      <form class="nl-form" data-newsletter novalidate>
        <input type="email" required placeholder="メールアドレス" autocomplete="email" aria-label="メールアドレス" />
        <button type="submit">登録する</button>
        <p class="nl-msg" data-nl-msg style="display:none"></p>
      </form>
      <p class="nl-fine">登録は無料・配信は必要なときだけ。<a href="/privacy">プライバシーポリシー</a></p>
    </section>
    <p class="foot">
      ※ 教育・情報提供目的のページです。投資助言ではありません。高値から底までの数値は、検証用データ（Stooq/FRED）の日経平均の終値から算出した参考値です。${d ? "1日の下落ランキングの出典は、各表の下に記載しています。" : ""}
    </p>
    <nav class="sl-legal" aria-label="規約・ポリシー"><a href="/privacy">プライバシーポリシー</a><a href="/privacy#external-transmission">外部送信について</a><a href="/disclosure">アフィリエイト表記・免責事項</a></nav>
  </main>
  <nav class="rk-dock" aria-label="次に見る"><a href="/history">出来事一覧</a><a class="p" href="/now">いまの下落と比べる</a></nav>
</body>
</html>
`;
}

// 出典の表の日付より後を、終値から計算して反映したことの注記(daily_ranking.mjs の through / auto)
function afterNote(list, items) {
  if (!list.through || list.through <= list.as_of) return "";
  const marked = items.some((it) => it.auto) ? "※の日は、" : "";
  return `${esc(ymd(list.as_of))}より後は、${esc(ymd(list.through))}までの日経平均株価の終値（Stooq/FRED）から計算して順位に反映しています${marked ? `（${marked}この計算によるものです）` : ""}。`;
}

// 1日の下落ランキングの節(/crash-ranking の先頭)。数値はすべて daily-drops.json(出典つきの手入力)から
function dailyHtml(d, daily, { pct2, yenDown, dayName, crashes = [] }) {
  // 行全体を押せるように(リンクのある行だけ。押すと行内のリンクを開く。末尾の › は目印)
  const rowOpen = (it) => (it.slug ? `<tr class="lk">` : `<tr>`);
  const go = (it) => `<td class="go" aria-hidden="true">${it.slug ? "›" : ""}</td>`;
  const next = nextReadHtml(d.byRate, crashes, pct2);
  const rateRows = d.byRate.map((it, i) => `${rowOpen(it)}
          <td class="rk">${i + 1}</td>
          <th scope="row">${dayName(it)}</th>
          <td class="neg">${pct2(it.pct)}</td>
          <td class="opt">${yenDown(it.change)}安</td>
          <td class="opt">${Number(it.close).toLocaleString("ja-JP", { minimumFractionDigits: 2 })}円</td>
          ${go(it)}
        </tr>`).join("\n        ");
  const ptRows = d.byPoints.map((it, i) => `${rowOpen(it)}
          <td class="rk">${i + 1}</td>
          <th scope="row">${dayName(it)}</th>
          <td class="neg">${yenDown(it.change)}安</td>
          ${go(it)}
        </tr>`).join("\n        ");
  const recent = d.recent.length ? `
      <p class="note">${esc(daily.recent.title)}：${d.recent.map((it) => `${esc(ymd(it.date))}は${pct2(it.pct)}（${yenDown(it.change)}安、終値${Number(it.close).toLocaleString("ja-JP", { minimumFractionDigits: 2 })}円）`).join("、")}。出典：${d.recent.map((it) => esc(it.source)).join("／")}。</p>` : "";
  return `
    <section aria-labelledby="h-day">
      <h2 id="h-day">【歴代】1日の下落率ランキング</h2>
      <p class="lead">日経平均株価が、前日の終値から1日で大きく下げた日を、下落率の大きい順に並べました。日付に下線があるものは、その出来事のチャートと当時のニュースを見られます。</p>
      <div class="tbl"><table>
        <thead><tr><th scope="col">順位</th><th scope="col">日付</th><th scope="col">下落率</th><th scope="col" class="opt">下げ幅</th><th scope="col" class="opt">終値</th><th class="go" aria-hidden="true"></th></tr></thead>
        <tbody>
        ${rateRows}
        </tbody>
      </table></div>${next}
      <details class="src"><summary>出典と注記</summary>
      <p class="note">${esc(ymd(daily.by_rate.as_of))}時点の表の出典：${esc(daily.by_rate.source)}（<a href="${esc(daily.by_rate.url)}" rel="nofollow noopener" target="_blank">PDF</a>）。${daily.by_rate.change_source ? esc(daily.by_rate.change_source) + "。" : ""}${afterNote(daily.by_rate, d.byRate)}下げ幅は円未満を四捨五入しています。</p>${recent}
      </details>
    </section>

    <section aria-labelledby="h-pt-day">
      <h2 id="h-pt-day">【歴代】1日の下げ幅ランキング</h2>
      <p class="lead">同じ日の下落を、下げ幅（円）の大きい順に並べました。株価の水準が高い近年ほど、下げ幅は大きくなりやすくなります。</p>
      <div class="tbl"><table>
        <thead><tr><th scope="col">順位</th><th scope="col">日付</th><th scope="col">下げ幅</th><th class="go" aria-hidden="true"></th></tr></thead>
        <tbody>
        ${ptRows}
        </tbody>
      </table></div>
      <details class="src"><summary>出典と注記</summary>
      <p class="note">${esc(ymd(daily.by_points.as_of))}の取引までの出典：${esc(daily.by_points.source)}（<a href="${esc(daily.by_points.url)}" rel="nofollow noopener" target="_blank">株トレ</a>）。${afterNote(daily.by_points, d.byPoints)}円未満は四捨五入しています。</p>
      </details>
    </section>
`;
}

/**
 * 1日の下落率ランキングの直下に置く「次に読む」カード(表を見て帰る人に、次の1ページを見せる)。
 * 上位から、イベントページのある出来事を重複なしで3つ。高値回復までの期間はそのイベントの結論データから。
 */
export function nextReadHtml(byRate, crashes, pct2) {
  const bySlug = new Map(crashes.map((r) => [r.slug, r]));
  const seen = new Set(), picks = [];
  byRate.forEach((it, i) => {
    if (picks.length >= 3 || !it.slug || seen.has(it.slug) || !bySlug.has(it.slug)) return;
    seen.add(it.slug);
    picks.push({ it, rank: i + 1, ev: bySlug.get(it.slug) });
  });
  if (!picks.length) return "";
  const cards = picks.map(({ it, rank, ev }, k) => `<a class="nr-card" href="/events/${esc(ev.slug)}" data-ga="next_read" data-ga-slot="${k + 1}">
          <span class="nr-rk">${rank}位</span>
          <span class="nr-t"><b>${esc(ev.title)}<span class="nr-y">（${esc(ev.year)}年）</span></b><span>1日で${pct2(it.pct)} → 高値回復まで${recoverStr(ev.c)}</span></span>
          <span class="nr-go">見る ›</span>
        </a>`).join("\n        ");
  return `
      <div class="nr">
        <h3>上位の暴落、その後どうなった？</h3>
        <p>1日の下落率が大きくても、下落前の高値を回復するまでの期間はさまざまです。当時のチャートとニュースで確かめられます。</p>
        ${cards}
      </div>`;
}
