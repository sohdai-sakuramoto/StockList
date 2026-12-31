/**
 * 横断ページ「日経平均 上昇率ランキング」(/rise-ranking) の静的HTML生成
 *
 * 入力: daily-rise-ranking.json(無ければ daily-rises.json。出典つきの手入力 + 出典の日付より後は終値から計算)
 *       と events.json の設定(各出来事の期間 window。上位の日が暴落の期間中かどうかの判定に使う)。
 * 表示する数値はすべてデータから機械的に出す(手書きの数値は置かない)。
 * 狙う検索: 「日経平均 上昇率 ランキング」「日経平均 上げ幅 過去最大」「一番上がった日」など。
 */
import { siteHeaderHtml, breadcrumbLd } from "./site_header.mjs";

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ymd = (d) => { const [y, m, dd] = d.split("-"); return `${y}年${Number(m)}月${Number(dd)}日`; };
const pct2 = (p) => `+${Math.abs(p).toFixed(2)}%`;
const yenUp = (v) => `${Math.round(Math.abs(v)).toLocaleString("ja-JP")}円`;
const close2 = (v) => `${Number(v).toLocaleString("ja-JP", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}円`;

/**
 * 並べ直しと、暴落の期間中かどうかの判定。
 * 手入力データなので、順位はファイルの並びではなく値から決める(入力ミスで順位が狂わないように)。
 * events: events.json の配列({ id, slug, title, window: [from, to] })
 */
export function rankRises(daily, events = []) {
  const byId = Object.fromEntries(events.map((e) => [e.id, e]));
  // 日付がどの出来事の期間(window)に入るか。手入力の event があればそれを優先
  const during = (date) => events.find((e) => Array.isArray(e.window) && e.window[0] <= date && date <= e.window[1]) || null;
  const link = (it) => {
    const ev = (it.event && byId[it.event]) || during(it.date);
    return { ...it, slug: ev ? ev.slug : "", label: it.label || (ev ? ev.title : ""), during: !!ev };
  };
  const byRate = daily.by_rate.items.map(link).sort((a, b) => b.pct - a.pct);
  const byPoints = daily.by_points.items.map(link).sort((a, b) => b.change - a.change);
  const rateDuring = byRate.filter((it) => it.during);
  const latestYear = Math.max(...byPoints.map((it) => Number(it.date.slice(0, 4))));
  const recentPoints = byPoints.filter((it) => Number(it.date.slice(0, 4)) >= latestYear - 2);
  return { byRate, byPoints, facts: { rateDuring, recentPoints, recentFrom: latestYear - 2 } };
}

// 出典の表の日付より後を、終値から計算して反映したことの注記
function afterNote(list, items) {
  if (!list.through || list.through <= list.as_of) return "";
  const marked = items.some((it) => it.auto) ? "（※の日は、この計算によるものです）" : "";
  return `${esc(ymd(list.as_of))}より後は、${esc(ymd(list.through))}までの日経平均株価の終値（Stooq/FRED）から計算して順位に反映しています${marked}。`;
}

export function riseRankingHtml({ daily, events = [], siteUrl }) {
  const { byRate, byPoints, facts: f } = rankRises(daily, events);
  const r1 = byRate[0], p1 = byPoints[0];
  const url = `${siteUrl}/rise-ranking`;
  const title = "日経平均 上昇率ランキング｜1日の最大上昇率・上げ幅の歴代記録｜StockList";
  const lab = (it) => (it.label ? `（${it.label}）` : "");
  const desc = `日経平均株価が1日で最も大きく上昇したのは${ymd(r1.date)}の${pct2(r1.pct)}${lab(r1)}、上げ幅の最大は${ymd(p1.date)}の${yenUp(p1.change)}高${lab(p1)}。歴代の上昇率・上げ幅の上位10日と、そのときの出来事をまとめました。`;
  const ogImg = `${siteUrl}/IMG_3857.jpg`;
  const dayName = (it) => (it.slug ? `<a href="/events/${esc(it.slug)}">${esc(ymd(it.date))}</a>` : esc(ymd(it.date))) + (it.auto ? "※" : "") + (it.label ? `<small>${esc(it.label)}</small>` : "");
  const nDuring = f.rateDuring.length;

  const faq = [
    {
      q: "日経平均が1日で一番上がった日は?",
      a: `上昇率では${ymd(r1.date)}${lab(r1)}の${pct2(r1.pct)}が歴代最大です。上げ幅（円）では${ymd(p1.date)}${lab(p1)}の${yenUp(p1.change)}高が最大です。`,
    },
    {
      q: "大きく上がった日は、どんなときが多い?",
      a: `上昇率の上位${byRate.length}日のうち${nDuring}日は、暴落の最中や直後の期間でした。大きな下落のあとに、急な反発が起きた日が多く並んでいます。`,
    },
    {
      q: "上げ幅と上昇率は、どちらで比べればいい?",
      a: "株価の水準が高いほど、同じ上昇率でも上げ幅（円）は大きくなります。時代の違う日を比べるときは、上昇率で比べるのが基本です。",
    },
    {
      q: "上昇率や上げ幅はどうやって計算している?",
      a: "前の営業日の終値から、その日の終値までの変化です。出典の表の日付より後の日は、日経平均株価の終値から同じ方法で計算しています。",
    },
  ];

  const article = {
    "@context": "https://schema.org", "@type": "Article", headline: title, description: desc,
    dateModified: new Date().toISOString().slice(0, 10), mainEntityOfPage: url, image: ogImg,
    author: { "@type": "Organization", name: "StockList" },
    publisher: { "@type": "Organization", name: "StockList", url: `${siteUrl}/` },
  };
  const crumbs = [{ label: "上昇率ランキング" }];
  const breadcrumb = breadcrumbLd(siteUrl, crumbs, url);
  const faqLd = {
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: faq.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })),
  };

  const rateRows = byRate.map((it, i) => `<tr>
          <td class="rk">${i + 1}</td>
          <th scope="row">${dayName(it)}</th>
          <td class="pos">${pct2(it.pct)}</td>
          <td class="opt">${yenUp(it.change)}高</td>
          <td class="opt">${close2(it.close)}</td>
        </tr>`).join("\n        ");
  const ptRows = byPoints.map((it, i) => `<tr>
          <td class="rk">${i + 1}</td>
          <th scope="row">${dayName(it)}</th>
          <td class="pos">${yenUp(it.change)}高</td>
          <td class="opt">${it.close ? close2(it.close) : "—"}</td>
        </tr>`).join("\n        ");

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
  <script type="application/ld+json">${JSON.stringify(article)}</script>
  <script type="application/ld+json">${JSON.stringify(breadcrumb)}</script>
  <script type="application/ld+json">${JSON.stringify(faqLd)}</script>
  <script defer src="/site-config.js"></script>
  <script defer src="/analytics-config.js"></script>
  <style>
    .sl-legal { display:flex; flex-wrap:wrap; justify-content:center; gap:4px 18px; margin:14px 0 0; padding-top:14px; border-top:1px solid var(--line); font-size:12.5px; } .sl-legal a { color:var(--ink-2); text-decoration:none; padding:6px 0; } .sl-legal a:hover { text-decoration:underline; }
    :root{ --navy:#1b2538; --red:#da3c41; --good:#1a7f4b; --ink:#16202e; --ink-2:#56606e; --muted:#8a929e;
      --line:#e7e9ee; --surface:#fff; --plane:#f4f6f9; --accent:#2f6fd0;
      --shadow:0 1px 2px rgba(16,32,46,.06), 0 8px 24px rgba(16,32,46,.07); }
    @media (prefers-color-scheme: dark){ :root{ --navy:#0f1626; --red:#e0575c; --good:#35c07d; --ink:#e9edf4; --ink-2:#aab3c2;
      --muted:#7d8695; --line:#263042; --surface:#161d2b; --plane:#0e131d; --accent:#6ea3f0;
      --shadow:0 1px 2px rgba(0,0,0,.3), 0 10px 30px rgba(0,0,0,.35); } }
    *{box-sizing:border-box;} [hidden]{display:none !important;}
    body{margin:0;background:var(--plane);color:var(--ink);line-height:1.8;padding-bottom:76px;
      font-family:"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic UI",system-ui,-apple-system,sans-serif;}
    a{color:var(--accent);text-decoration:none;} a:hover{text-decoration:underline;}
    .wrap{max-width:1040px;margin:0 auto;padding:20px 20px 72px;}
    .pg-head h1{font-size:clamp(22px,4.4vw,32px);margin:0 0 6px;font-weight:800;letter-spacing:-.01em;line-height:1.35;}
    .pg-head p{margin:0 0 14px;color:var(--ink-2);font-size:14.5px;line-height:1.7;}
    .rk-seg{display:flex;gap:3px;background:color-mix(in srgb,var(--muted) 18%,var(--plane));border-radius:12px;padding:4px;margin:0 0 18px;position:sticky;top:0;z-index:5;}
    .rk-seg a{flex:1;text-align:center;font-size:13.5px;font-weight:800;color:var(--ink-2);padding:9px 4px;border-radius:9px;white-space:nowrap;}
    .rk-seg a:hover{text-decoration:none;color:var(--ink);}
    .rk-tabs.js .rk-seg a[aria-current="true"]{background:var(--surface);color:var(--ink);box-shadow:0 1px 3px rgba(16,32,46,.14);}
    .rk-tabs:not(.js) .rk-seg{position:static;}
    .rk-tabs.js section{margin-bottom:28px;} .rk-tabs.js section h2{scroll-margin-top:70px;}
    .rk-dock{display:flex;justify-content:center;gap:10px;position:fixed;left:0;right:0;bottom:0;z-index:40;padding:10px 20px calc(10px + env(safe-area-inset-bottom));
      background:var(--surface);border-top:1px solid var(--line);box-shadow:0 -4px 16px rgba(16,32,46,.08);}
    .rk-dock a{flex:0 1 260px;text-align:center;font-size:14px;font-weight:800;padding:11px 6px;border-radius:10px;border:1px solid var(--line);color:var(--ink);}
    .rk-dock a.p{background:var(--navy);border-color:var(--navy);color:#fff;}
    .rk-dock a:hover{text-decoration:none;filter:brightness(1.04);}
    section{margin:0 0 44px;}
    h2{font-size:21px;margin:0 0 6px;letter-spacing:-.01em;padding-left:12px;border-left:4px solid var(--accent);}
    .lead{color:var(--ink-2);font-size:15px;margin:0 0 12px;}
    .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:0 0 14px;}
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
    td.pos{color:var(--good);font-weight:800;}
    .points{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:16px 20px;margin:10px 0 0;}
    .points ul{margin:0;padding-left:1.2em;} .points li{margin:4px 0;color:var(--ink-2);}
    .faq details{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:12px 16px;margin:10px 0 0;}
    .faq summary{cursor:pointer;font-weight:700;} .faq p{margin:8px 0 0;color:var(--ink-2);font-size:14.5px;}
    .note{color:var(--muted);font-size:12px;margin:10px 0 0;line-height:1.7;}
    .xlink{background:var(--surface);border:1px solid var(--line);border-left:4px solid var(--red);border-radius:12px;padding:16px 20px;margin:0 0 44px;}
    .xlink b{font-size:15.5px;} .xlink p{color:var(--ink-2);font-size:14px;margin:4px 0 8px;}
    .foot{color:var(--muted);font-size:12px;margin-top:30px;border-top:1px solid var(--line);padding-top:14px;}
    @media (max-width:760px){ .rk-dock{gap:8px;padding:8px 10px calc(8px + env(safe-area-inset-bottom));} .rk-dock a{flex:1;font-size:13.5px;} body{padding-bottom:72px;} }
    @media (max-width:560px){ .tile .v{font-size:26px;} th,td{padding:9px 8px;font-size:13.5px;} .opt{display:none;}
      tbody th{white-space:normal;min-width:8.5em;} td small{white-space:normal;} td.rk{width:2.2em;} }
  </style>
  <!-- Vercel Web Analytics -->
  <script defer src="/_vercel/insights/script.js"></script>
</head>
<body>
  ${siteHeaderHtml({ active: "", crumbs })}
  <main class="wrap">
    <div class="pg-head">
      <h1>日経平均 上昇率ランキング</h1>
      <p>日経平均株価が1日で大きく上がった日の、上昇率と上げ幅の歴代ランキングです。日付の下の名前は、その日が含まれる出来事です。下線のある日付から、チャートと当時のニュースを見られます。</p>
    </div>

    <div class="rk-tabs" data-rk-tabs>
    <nav class="rk-seg" aria-label="ランキングの種類"><a href="#h-rate">1日の上昇率</a><a href="#h-pts">1日の上げ幅</a></nav>

    <section aria-labelledby="h-rate">
      <h2 id="h-rate">【歴代】1日の上昇率ランキング</h2>
      <p class="lead">前日の終値から1日で大きく上げた日を、上昇率の大きい順に並べました。</p>
      <div class="tbl"><table>
        <thead><tr><th scope="col">順位</th><th scope="col">日付</th><th scope="col">上昇率</th><th scope="col" class="opt">上げ幅</th><th scope="col" class="opt">終値</th></tr></thead>
        <tbody>
        ${rateRows}
        </tbody>
      </table></div>
      <p class="note">${esc(ymd(daily.by_rate.as_of))}時点の表の出典：${esc(daily.by_rate.source)}（<a href="${esc(daily.by_rate.url)}" rel="nofollow noopener" target="_blank">PDF</a>）。${daily.by_rate.change_source ? esc(daily.by_rate.change_source) + "。" : ""}${afterNote(daily.by_rate, byRate)}上げ幅は円未満を四捨五入しています。</p>
    </section>

    <section aria-labelledby="h-pts">
      <h2 id="h-pts">【歴代】1日の上げ幅ランキング</h2>
      <p class="lead">同じく1日の上昇を、上げ幅（円）の大きい順に並べました。株価の水準が高い近年ほど、上げ幅は大きくなりやすくなります。</p>
      <div class="tbl"><table>
        <thead><tr><th scope="col">順位</th><th scope="col">日付</th><th scope="col">上げ幅</th><th scope="col" class="opt">終値</th></tr></thead>
        <tbody>
        ${ptRows}
        </tbody>
      </table></div>
      <p class="note">${esc(ymd(daily.by_points.as_of))}時点の表の出典：${esc(daily.by_points.source)}（<a href="${esc(daily.by_points.url)}" rel="nofollow noopener" target="_blank">PDF</a>）。${afterNote(daily.by_points, byPoints)}円未満は四捨五入しています。</p>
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
    </script>

    <section aria-labelledby="h-pt">
      <h2 id="h-pt">ランキングから分かること</h2>
      <div class="tiles">
        <div class="tile"><div class="k">1日の上昇率が最も大きい</div><div class="v" style="color:var(--good)">${pct2(r1.pct)}</div><div class="n">${esc(ymd(r1.date))}${esc(lab(r1))}</div></div>
        <div class="tile"><div class="k">1日の上げ幅が最も大きい</div><div class="v" style="color:var(--good)">${yenUp(p1.change)}</div><div class="n">${esc(ymd(p1.date))}${esc(lab(p1))}</div></div>
        <div class="tile"><div class="k">上昇率の上位${byRate.length}日のうち、暴落の期間中</div><div class="v">${nDuring}<span style="font-size:16px">／${byRate.length}日</span></div><div class="n">${esc([...new Set(f.rateDuring.map((it) => it.label))].join("、"))}</div></div>
      </div>
      <div class="points"><ul>
        <li>上昇率の上位${byRate.length}日のうち${nDuring}日は、暴落の最中や直後の期間でした。歴史的な急騰の多くは、大きな下落とセットで起きています。</li>
        ${f.recentPoints.length ? `<li>上げ幅（円）の上位${byPoints.length}日のうち${f.recentPoints.length}日は${f.recentFrom}年以降です。株価の水準が高いと、同じ上昇率でも上げ幅は大きくなります。</li>` : ""}
        <li>これは過去の結果をまとめたもので、今後の値動きを示すものではありません。</li>
      </ul></div>
    </section>

    <aside class="xlink">
      <b>急騰の前には、何が起きていたのか。</b>
      <p>1日の下落率・下げ幅の歴代ランキングと、暴落から高値を回復するまでの期間を比べられます。</p>
      <a href="/crash-ranking">暴落ランキングを見る →</a>
    </aside>

    <section class="faq" aria-labelledby="h-faq">
      <h2 id="h-faq">よくある質問</h2>
      ${faq.map((x) => `<details><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join("\n      ")}
    </section>

    <p class="foot">※ 教育・情報提供目的のページです。投資助言ではありません。出典は各表の下に記載しています。</p>
    <nav class="sl-legal" aria-label="規約・ポリシー"><a href="/privacy">プライバシーポリシー</a><a href="/privacy#external-transmission">外部送信について</a><a href="/disclosure">アフィリエイト表記・免責事項</a></nav>
  </main>
  <nav class="rk-dock" aria-label="次に見る"><a href="/history">出来事一覧</a><a class="p" href="/crash-ranking">暴落ランキング</a></nav>
</body>
</html>
`;
}
