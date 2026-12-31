/*
 * 1日の下落ランキング(歴代)を、出典の表 + それ以降の実データで最新に保つ。
 *
 * 入力:
 *   base : History/events/features/daily-drops.json(出典つきの手入力。by_rate / by_points の上位10件)
 *   rows : loadData() の日次終値 [{ date, close }](Stooq/FRED)
 * 出力:
 *   History/events/features/daily-ranking.json(build_feature_data.mjs が書き出す。形は daily-drops.json と同じ)
 *
 * 方針:
 *   - 出典の表の日付(as_of)以前は、表の値をそのまま使う。
 *     FRED などの日次データには1989年まであった土曜の立会いが入っておらず、
 *     古い月曜の騰落率を金曜比で計算してしまうため、全期間を実データから計算し直すことはしない。
 *   - as_of より後の営業日だけ、前営業日の終値から下落率・下げ幅を計算し、表の上位に入るものを差し込む。
 *     差し込んだ行には auto: true を付け、ページ側で「終値から計算」と分かるようにする。
 *   - 各表に through(何日の終値まで反映したか)を付ける。
 */
import fs from "node:fs";
import path from "node:path";

const r2 = (x) => Math.round(x * 100) / 100;

/** as_of より後の日の、前営業日比の騰落(dir = "down" は下落のみ、"up" は上昇のみ) */
export function movesAfter(rows, asOf, dir = "down") {
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const cur = rows[i], prev = rows[i - 1];
    if (cur.date <= asOf || !(prev.close > 0) || !(cur.close > 0)) continue;
    // データの欠落で数日分の下落を1日にまとめて数えないよう、前の終値から10日以上空いた日は使わない
    if ((Date.parse(cur.date) - Date.parse(prev.date)) / 86400000 > 10) continue;
    const change = cur.close - prev.close;
    if (dir === "down" ? change >= 0 : change <= 0) continue;
    out.push({ date: cur.date, pct: r2((cur.close / prev.close - 1) * 100), change: r2(change), close: r2(cur.close), prev_close: r2(prev.close), auto: true });
  }
  return out;
}

export const dropsAfter = (rows, asOf) => movesAfter(rows, asOf, "down");
export const risesAfter = (rows, asOf) => movesAfter(rows, asOf, "up");

function mergeList(list, rows, key, dir = "down") {
  if (!list || !Array.isArray(list.items) || !list.as_of || !rows.length) return list;
  const size = list.items.length;
  const known = new Set(list.items.map((it) => it.date));
  const extra = movesAfter(rows, list.as_of, dir).filter((it) => !known.has(it.date));
  // 下落は値の小さい順(マイナスが大きい順)、上昇は値の大きい順
  const items = [...list.items, ...extra].sort((a, b) => (dir === "down" ? a[key] - b[key] : b[key] - a[key])).slice(0, size);
  const through = rows[rows.length - 1].date;
  return { ...list, items, through: through > list.as_of ? through : list.as_of };
}

/** daily-drops.json(base)に、as_of 以降の実データの下落を差し込んだランキングを返す */
export function mergeDailyRanking(base, rows) {
  if (!base) return null;
  const sorted = [...rows].filter((r) => r && r.date && r.close > 0).sort((a, b) => a.date.localeCompare(b.date));
  return {
    ...base,
    _comment: "自動生成(build_feature_data.mjs)。daily-drops.json の出典の表に、as_of より後の終値(Stooq/FRED)から計算した下落を差し込んだもの。直接編集しない。",
    by_rate: mergeList(base.by_rate, sorted, "pct"),
    by_points: mergeList(base.by_points, sorted, "change"),
  };
}

/** daily-rises.json(base)に、as_of 以降の実データの上昇を差し込んだランキングを返す(/rise-ranking 用) */
export function mergeDailyRises(base, rows) {
  if (!base) return null;
  const sorted = [...rows].filter((r) => r && r.date && r.close > 0).sort((a, b) => a.date.localeCompare(b.date));
  return {
    ...base,
    _comment: "自動生成(build_feature_data.mjs)。daily-rises.json の出典の表に、as_of より後の終値(Stooq/FRED)から計算した上昇を差し込んだもの。直接編集しない。",
    by_rate: mergeList(base.by_rate, sorted, "pct", "up"),
    by_points: mergeList(base.by_points, sorted, "change", "up"),
  };
}

/** ページ生成用: 自動更新版(daily-rise-ranking.json)があればそれを、無ければ出典の表(daily-rises.json)を読む */
export function loadDailyRises(featuresDir) {
  for (const f of ["daily-rise-ranking.json", "daily-rises.json"]) {
    const p = path.join(featuresDir, f);
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, "utf8"));
  }
  return null;
}

/** ページ生成用: 自動更新版(daily-ranking.json)があればそれを、無ければ出典の表(daily-drops.json)を読む */
export function loadDailyRanking(featuresDir) {
  for (const f of ["daily-ranking.json", "daily-drops.json"]) {
    const p = path.join(featuresDir, f);
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, "utf8"));
  }
  return null;
}
