// =============================================================
//  Numer0n ONLINE - ルールエンジン（純粋関数）
//  すべての状態遷移はここで行う。Firebase / ローカル共通。
// =============================================================

export const ITEM_DEFS = {
  double:  { key: 'double',  name: 'DOUBLE',   jp: 'ダブル',     kind: 'attack',  color: '#f08a1c',
    desc: 'このターン2回連続でコールできる。代償として自分の番号の1桁（どの桁かは相手が指定）を開示する。2回目のコール時はアイテム使用不可。' },
  highlow: { key: 'highlow', name: 'HIGH&LOW', jp: 'ハイ＆ロー', kind: 'attack',  color: '#d23a48',
    desc: '相手の番号の各桁が HIGH(5〜9) か LOW(0〜4) かを左から順に知ることができる。' },
  target:  { key: 'target',  name: 'TARGET',   jp: 'ターゲット', kind: 'attack',  color: '#8b4fd8',
    desc: '0〜9から数字を1つ指定。相手の番号に含まれていればその位置が、含まれていなければ「無い」ことがわかる。' },
  slash:   { key: 'slash',   name: 'SLASH',    jp: 'スラッシュ', kind: 'attack',  color: '#1f9a72',
    desc: '相手の番号の「最大の数字 − 最小の数字」（スラッシュナンバー）を知ることができる。' },
  shuffle: { key: 'shuffle', name: 'SHUFFLE',  jp: 'シャッフル', kind: 'defense', color: '#36a24a',
    desc: '自分の番号のカードを並べ替える。並べ替えたと見せかけてそのままにするフェイントも可能。' },
  change:  { key: 'change',  name: 'CHANGE',   jp: 'チェンジ',   kind: 'defense', color: '#d8407e',
    desc: '自分の番号の1桁を、手持ちの同じ分類（HIGH同士・LOW同士）の数字と交換する。交換した桁とHIGH/LOWは相手に伝わる。' },
};
export const ITEM_ORDER = ['double', 'highlow', 'target', 'slash', 'shuffle', 'change'];

export const DEFAULT_SETTINGS = {
  digits: 3,            // 桁数 3/4/5
  equip: 3,             // 最大アイテム持込数
  useMax: -1,           // 最大アイテム使用数（-1 = 持込数と同じ）
  hlVer: 'v4',          // HIGH&LOWの仕様：v12=1桁指定 / v3=HIGH・LOWの個数 / v4=全桁（現行）
  pool: { double: true, highlow: true, target: true, slash: true, shuffle: true, change: true },
  noHLSlash: false,     // HIGH&LOW と SLASH の同時使用禁止（装備はできるが、1試合で両方は使えない）
  noRandom: false,      // ランダム禁止（番号設定・SHUFFLEの「ランダム」ボタンを使えない）
  turnSec: 90,          // 考慮時間（0 = 無制限）
  cooldownSec: 10,      // 相手のジャッジ後、攻撃側が行動できない時間（防御タイム）
  winsNeeded: 1,        // 何ゲーム先取
  finalChance: false,   // 先攻が当てたら後攻に最後の1ターン（同時なら引き分け）
  firstMode: 'pick',    // 先攻後攻：pick=ランダム（伏せた0〜9から各自が選ぶ） / auto=ランダム（演出なし） / p1=P1が先攻 / p2=P2が先攻
  itemMovie: true,      // アイテム使用時にモニターで映像を流す
  revealButton: true,   // 判定・アイテム結果を「公開ボタン」で公開（人間同士のオンライン対戦）
  startMs: 2200,        // ゲームスタートBGMの長さ(ms)。ホストが開始時に書き込む
  perPlayer: {},        // { uid: { items: [使用可能アイテム] | null, nums: '使用可能な数字' | null } }
};

export const ITEMS_SHOW_MS = 4000;
export const ORDER_PICK_MS = 15000;  // 先攻後攻カードを選ぶ制限時間  // 試合開始前に両者の装備アイテムを見せる時間
export const ORDER_MS = 4400;       // 先攻決め演出の時間（このあとゲームスタートBGM）
export const REVEAL_MS = 4200;      // コール判定演出の最低時間
export const INFO_MS = 3000;
export const JUDGE_MS = 4200;       // 判定表示の時間（この後ターン交代音→防御タイム→コール可能）        // アイテム結果演出の時間
export const ITEM_FX_MS = 6900;     // アイテム演出（モニター注目6秒＋カメラ移動）
export const REVEAL_LIMIT_MS = 30000; // 情報公開ボタンを押さなかった場合の自動公開
export const EFFECT_LIMIT_MS = 30000; // アイテム効果を決めるまでの制限（映像のあと）
export const DECLARE_MS = 25000;    // アイテムボタンを押してから宣言するまでの制限
export const MAX_MEMBERS = 12;      // ルームの最大人数（観戦者含む）
const INFO_ITEMS = ['highlow', 'slash', 'target', 'double'];

/** アイテム演出（映像）の長さ */
export function fxMs() { return ITEM_FX_MS; }

const ALL_NUMS = '0123456789';
/** プレイヤーごとの使用可能アイテム */
export function allowedItems(st, uid) {
  const pp = st.perPlayer && st.perPlayer[uid];
  return ITEM_ORDER.filter((k) => st.pool[k] && (!pp || !pp.items || pp.items.includes(k)));
}
/** プレイヤーごとの使用可能ナンバー（文字列） */
export function allowedNums(st, uid) {
  const pp = st.perPlayer && st.perPlayer[uid];
  return pp && pp.nums ? pp.nums : ALL_NUMS;
}

export const hlOf = (d) => (Number(d) >= 5 ? 'H' : 'L');

export function judge(secret, call) {
  let eat = 0, bite = 0;
  for (let i = 0; i < call.length; i++) {
    if (secret[i] === call[i]) eat++;
    else if (secret.includes(call[i])) bite++;
  }
  return { eat, bite };
}

export function isValidNumber(str, digits, allowed) {
  return typeof str === 'string' && str.length === digits && /^\d+$/.test(str) && new Set(str).size === digits
    && (!allowed || str.split('').every((c) => allowed.includes(c)));
}

export function slashOf(num) {
  const ds = num.split('').map(Number);
  return Math.max(...ds) - Math.min(...ds);
}

/** HIGH&LOW ver3：HIGH・LOWの個数（例 "2H1L"） */
export function highLowCount(num) {
  const h = num.split('').filter((d) => hlOf(d) === 'H').length;
  return `${h}H${num.length - h}L`;
}
/** 使用できるアイテム数の上限 */
export function useLimit(st) { return st.useMax < 0 ? st.equip : st.useMax; }
export function usedCount(s, uid) { return Object.values((s.items && s.items[uid]) || {}).filter((v) => v === 'used').length; }
/** 設定に応じたアイテム説明 */
export function itemDesc(key, st) {
  if (key === 'highlow' && st) {
    if (st.hlVer === 'v12') return '相手の番号の桁を1つ指定し、その数字が HIGH(5〜9) か LOW(0〜4) かを知ることができる。';
    if (st.hlVer === 'v3') return '相手の番号に HIGH(5〜9)・LOW(0〜4) の数字がそれぞれいくつ含まれているかを知る（桁の指定はできない）。';
  }
  return ITEM_DEFS[key].desc;
}

export function highLowOf(num) {
  return num.split('').map(hlOf).join('');
}

export function targetOf(num, digit) {
  return num.indexOf(String(digit));
}

/** CHANGEで使える数字（同じHIGH/LOW・番号に含まれない） */
export function changeCandidates(num, pos, allowed = ALL_NUMS) {
  const cls = hlOf(num[pos]);
  const out = [];
  for (let d = 0; d <= 9; d++) {
    const c = String(d);
    if (hlOf(d) === cls && !num.includes(c) && allowed.includes(c)) out.push(c);
  }
  return out;
}

export function posLabel(i, digits) {
  if (digits === 3) return ['百の位', '十の位', '一の位'][i];
  if (digits === 4) return ['千の位', '百の位', '十の位', '一の位'][i];
  return `左から${i + 1}番目`;
}

export function sanitizeSettings(raw) {
  const s = Object.assign({}, DEFAULT_SETTINGS, raw || {});
  s.pool = Object.assign({}, DEFAULT_SETTINGS.pool, (raw && raw.pool) || {});
  s.digits = [3, 4, 5].includes(+s.digits) ? +s.digits : 3;
  const poolCount = ITEM_ORDER.filter((k) => s.pool[k]).length;
  s.equip = Math.max(0, Math.min(+s.equip || 0, poolCount));
  s.turnSec = Math.max(0, +s.turnSec || 0);
  s.cooldownSec = Math.max(0, +s.cooldownSec || 0);
  delete s.timeItemSec;
  if (s.pool) delete s.pool.time;
  s.winsNeeded = Math.max(1, Math.min(5, +s.winsNeeded || 1));
  s.finalChance = !!s.finalChance;
  s.noHLSlash = !!s.noHLSlash;
  s.noRandom = !!s.noRandom;
  s.useMax = Number.isFinite(+s.useMax) ? Math.max(-1, Math.min(+s.useMax, s.equip)) : -1;
  s.hlVer = ['v12', 'v3', 'v4'].includes(s.hlVer) ? s.hlVer : 'v4';
  s.itemMovie = s.itemMovie !== false;
  s.revealButton = s.revealButton !== false;
  s.firstMode = ['pick', 'auto', 'p1', 'p2'].includes(s.firstMode) ? s.firstMode : 'pick';
  const vm = {};
  for (const k of ITEM_ORDER) { const v = Number(s.videoMs && s.videoMs[k]); if (v > 0) vm[k] = Math.min(v, 15000); }
  s.videoMs = vm;
  s.startMs = Math.max(500, Math.min(20000, +s.startMs || 2200));
  const pp = {};
  for (const [u, v] of Object.entries(s.perPlayer || {})) {
    if (!v) continue;
    const items = Array.isArray(v.items) ? v.items.filter((k) => ITEM_DEFS[k]) : null;
    const nums = typeof v.nums === 'string' ? [...new Set(v.nums.replace(/[^0-9]/g, ''))].sort().join('') : null;
    pp[u] = { items, nums: nums && nums.length < 10 ? nums : null };
  }
  s.perPlayer = pp;
  return s;
}

export function validateItems(items, settings, uid) {
  if (!Array.isArray(items)) return false;
  if (items.length > settings.equip) return false;   // 最大装備数以内ならOK
  if (new Set(items).size !== items.length) return false;
  const ok = allowedItems(settings, uid);
  if (!items.every((k) => ITEM_DEFS[k] && ok.includes(k))) return false;
  return true;
}

// -------------------------------------------------------------
//  状態ヘルパー
// -------------------------------------------------------------

/** Firebaseは空配列・空オブジェクトを消すので、読み込み後に補完する */
export function norm(s) {
  if (!s) return s;
  s.log = Array.isArray(s.log) ? s.log.filter(Boolean) : (s.log ? Object.values(s.log) : []);
  s.setup = s.setup || {};
  s.items = s.items || {};
  s.reveals = s.reveals || {};
  s.wins = s.wins || {};
  s.final = s.final || {};
  s.nextReady = s.nextReady || {};
  s.secretVer = s.secretVer || {};
  s.settings = sanitizeSettings(s.settings);
  for (const u of s.seats || []) {
    s.items[u] = s.items[u] || {};
    s.reveals[u] = s.reveals[u] || {};
    s.wins[u] = s.wins[u] || 0;
    s.secretVer[u] = s.secretVer[u] || 0;
  }
  if (s.pending === undefined) s.pending = null;
  if (s.order && s.order.mode === 'pick') {
    s.order.picks = s.order.picks || {};
    if (s.order.cards && !Array.isArray(s.order.cards)) s.order.cards = Object.values(s.order.cards);
  }
  return s;
}

export const other = (s, uid) => (s.seats[0] === uid ? s.seats[1] : s.seats[0]);

function nextId(s) { s.seq = (s.seq || 0) + 1; return s.seq; }

function pushLog(s, e, now) {
  e.id = nextId(s);
  e.t = now;
  e.game = s.game;
  s.log.push(e);
  return e;
}

export function canAct(s, uid, now) {
  return !!s && s.phase === 'play' && s.turn === uid && !s.pending && now >= s.cooldownUntil - 250;
}

export function canDefend(s, uid, now) {
  return !!s && s.phase === 'play' && s.seats.includes(uid) && s.turn !== uid && !s.pending && !s.defenseLocked && !s.defenseUsed
    && (now == null || now >= (s.turnStartAt || 0) - 250);
}

/** HIGH&LOW と SLASH の同時使用禁止で、このアイテムが使えなくなっているか */
export function itemBlocked(s, uid, key) {
  if (!s || !s.settings || !s.settings.noHLSlash) return false;
  const pair = key === 'highlow' ? 'slash' : key === 'slash' ? 'highlow' : null;
  return !!(pair && s.items && s.items[uid] && s.items[uid][pair] === 'used');
}

export function hasUnused(s, uid, kind) {
  if (s.settings && usedCount(s, uid) >= useLimit(s.settings)) return false;   // 使用数の上限
  return Object.entries((s.items && s.items[uid]) || {}).some(([k, v]) => v === 'unused' && ITEM_DEFS[k] && ITEM_DEFS[k].kind === kind && !itemBlocked(s, uid, k));
}

/** アイテムボタンを押せるか（'attack' | 'defense' | null） */
export function declareSide(s, uid, now) {
  if (!s || s.phase !== 'play') return null;
  if (canAct(s, uid, now) && !s.attackUsed && !s.itemsLocked && hasUnused(s, uid, 'attack')) return 'attack';
  if (canDefend(s, uid, now) && hasUnused(s, uid, 'defense')) return 'defense';
  return null;
}

/** アイテムボタンを押す（＝相手の行動をロックしてアイテムを宣言する時間に入る） */
export function actDeclare(s, uid, now) {
  s = norm(s);
  const side = declareSide(s, uid, now);
  if (!side) return undefined;
  s.pending = { id: nextId(s), type: 'declare', by: uid, responder: uid, side, at: now, until: now + DECLARE_MS };
  return s;
}

function takeDeclare(s, uid, side, now) {
  const p = s.pending;
  if (!p || p.type !== 'declare' || p.by !== uid || p.side !== side) return false;
  s.pending = null;
  // 防御側の宣言中は攻撃側の時間を止めていた扱い
  if (side === 'defense' && s.turnDeadline) s.turnDeadline += Math.max(0, now - p.at);
  return true;
}

export function actCancelDeclare(s, uid, now, force) {
  s = norm(s);
  const p = s.pending;
  if (!p || p.type !== 'declare') return undefined;
  if (p.by !== uid && !(force && now > p.until)) return undefined;
  takeDeclare(s, p.by, p.side, now);
  return s;
}

// -------------------------------------------------------------
//  マッチ / ゲーム進行
// -------------------------------------------------------------

export function newMatch(seats, settings, now, opts = {}) {
  const s = {
    v: 1, seats: seats.slice(0, 2), settings: sanitizeSettings(settings),
    phase: 'setup', game: 1, seq: 0, wins: {}, setup: {}, log: [], createdAt: now,
    spectators: (opts.spectators || []).slice(0, MAX_MEMBERS),
    host: opts.host || null,
    specRep: null, specView: null,                     // 観戦者の代表と、代表が選んだ視点（ゲーム中は固定）
    manualReveal: !!opts.manualReveal,                 // 情報公開をボタンで行う（人間同士のオンライン対戦）
  };
  pickSpecRep(s);
  return norm(s);
}

export function submitSetup(s, uid, items, now) {
  s = norm(s);
  if (!s || s.phase !== 'setup' || !s.seats.includes(uid)) return undefined;
  if (!validateItems(items, s.settings, uid)) return undefined;
  s.setup[uid] = { ready: true, items: items.slice() };
  if (s.seats.every((u) => s.setup[u] && s.setup[u].ready)) {
    if (s.settings.firstMode === 'pick') enterOrder(s, now);
    else startGame(s, now);
  }
  return s;
}

export function cancelSetup(s, uid) {
  s = norm(s);
  if (!s || s.phase !== 'setup') return undefined;
  delete s.setup[uid];
  return s;
}

/** 先攻・後攻：伏せた 0〜9 のカードから各自が1枚選ぶフェーズへ */
function enterOrder(s, now) {
  const cards = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  s.phase = 'order';
  s.order = { mode: 'pick', cards, picks: {}, until: now + ORDER_PICK_MS };
}

/** 先攻・後攻カードを選ぶ（idx = 並んだカードの位置 0〜9） */
export function actPickOrder(s, uid, idx, now) {
  s = norm(s);
  if (!s || s.phase !== 'order' || !s.seats.includes(uid) || !s.order) return undefined;
  const o = s.order;
  if (o.picks[uid] != null || !(idx >= 0 && idx < 10)) return undefined;
  if (Object.values(o.picks).includes(idx)) return undefined;
  o.picks[uid] = idx;
  if (s.seats.every((u) => o.picks[u] != null)) startGame(s, now);
  return s;
}

/** 時間切れ：選んでいない人のカードをランダムに決める */
export function actOrderTimeout(s, now) {
  s = norm(s);
  if (!s || s.phase !== 'order' || !s.order || now < s.order.until) return undefined;
  const o = s.order;
  for (const u of s.seats) {
    if (o.picks[u] != null) continue;
    const free = [...Array(10).keys()].filter((i) => !Object.values(o.picks).includes(i));
    o.picks[u] = free[Math.floor(Math.random() * free.length)];
    o.auto = Object.assign(o.auto || {}, { [u]: true });
  }
  startGame(s, now);
  return s;
}

function startGame(s, now) {
  const [u0, u1] = s.seats;
  const mode = s.settings.firstMode;
  if (mode === 'p1' || mode === 'p2') {
    // 設定で先攻を固定（カードは引かない）
    s.order = { draws: null, first: mode === 'p1' ? u0 : u1, fixed: true };
  } else if (mode === 'pick' && s.order && s.order.mode === 'pick') {
    // 各自が選んだカード
    const o = s.order;
    const a = o.cards[o.picks[u0]], b = o.cards[o.picks[u1]];
    s.order = { draws: { [u0]: a, [u1]: b }, first: a < b ? u0 : u1, picked: true };
  } else if (mode === 'auto') {
    // ランダム（演出なし）
    s.order = { draws: null, first: s.seats[Math.floor(Math.random() * 2)], random: true };
  } else {
    const a = Math.floor(Math.random() * 10);
    let b = Math.floor(Math.random() * 9);
    if (b >= a) b++;
    s.order = { draws: { [u0]: a, [u1]: b }, first: a < b ? u0 : u1 };
  }
  const first = s.order.first;
  // 観戦の視点：代表者が選んでいなければランダム。ゲーム中は固定
  if (!s.specView || !s.seats.includes(s.specView)) s.specView = s.seats[Math.floor(Math.random() * 2)];
  s.items = {};
  for (const u of s.seats) {
    s.items[u] = {};
    for (const k of s.setup[u].items || []) s.items[u][k] = 'unused';
  }
  s.reveals = {}; s.final = {}; s.nextReady = {}; s.secretVer = {};
  s.result = null; s.finalChance = null; s.pending = null; s.matchOver = false;
  s.phase = 'play';
  s.turnNo = 0;
  s.log = [];
  const anyItems = s.seats.some((u) => Object.keys(s.items[u]).length);
  s.startAt = now + ORDER_MS + (anyItems ? ITEMS_SHOW_MS : 0) + s.settings.startMs + 300;
  pushLog(s, { type: 'start', first, draws: s.order.draws || null, fixed: !!s.order.fixed, random: !!s.order.random, picked: !!s.order.picked }, now);
  beginTurn(s, first, s.startAt, true);
  norm(s);
}

function beginTurn(s, uid, base, isFirst) {
  const st = s.settings;
  s.turn = uid;
  s.turnNo = (s.turnNo || 0) + 1;
  // 判定表示 → ターン交代 → 防御タイム → コール可能
  s.turnStartAt = isFirst ? base : base + JUDGE_MS;
  // 防御側が防御アイテムを持っていなければ防御タイムは省略
  const defender = other(s, uid);
  const canGuard = hasUnused(s, defender, 'defense');
  s.cooldownUntil = s.turnStartAt + (isFirst || !canGuard ? 0 : st.cooldownSec * 1000);
  s.turnDeadline = st.turnSec > 0 ? s.cooldownUntil + st.turnSec * 1000 : 0;
  s.callsLeft = 1;
  s.attackUsed = false;
  s.defenseUsed = false;
  s.defenseLocked = false;
  s.itemsLocked = false;
}

function endTurn(s, now) {
  if (s.finalChance && s.turn !== s.finalChance.hitter) {
    // 後攻のラストチャンスが外れた
    return finishGame(s, s.finalChance.hitter, 'hit', now);
  }
  beginTurn(s, other(s, s.turn), now, false);
  return s;
}

function onHit(s, by, now) {
  if (s.finalChance) return finishGame(s, null, 'draw', now);
  if (s.settings.finalChance && s.order && by === s.order.first) {
    s.finalChance = { hitter: by };
    pushLog(s, { type: 'finalchance', hitter: by }, now);
    beginTurn(s, other(s, by), now, false);
    return s;
  }
  return finishGame(s, by, 'hit', now);
}

function finishGame(s, winner, reason, now) {
  s.phase = 'gameover';
  s.pending = null;
  s.result = { winner: winner || null, reason };
  if (winner) s.wins[winner] = (s.wins[winner] || 0) + 1;
  s.matchOver = !!(winner && s.wins[winner] >= s.settings.winsNeeded);
  pushLog(s, { type: 'end', winner: winner || null, reason }, now);
  return s;
}

// -------------------------------------------------------------
//  プレイヤーのアクション（不正なら undefined を返す）
// -------------------------------------------------------------

export function actCall(s, uid, num, now) {
  s = norm(s);
  if (!canAct(s, uid, now) || !isValidNumber(num, s.settings.digits)) return undefined;
  s.pending = { id: nextId(s), type: 'call', by: uid, responder: other(s, uid), num, at: now };
  s.defenseLocked = true;
  return s;
}

export function actAttack(s, uid, key, args, now) {
  s = norm(s);
  const def = ITEM_DEFS[key];
  if (!def || def.kind !== 'attack') return undefined;
  if (s.items[uid][key] !== 'unused') return undefined;
  if (usedCount(s, uid) >= useLimit(s.settings)) return undefined;
  if (itemBlocked(s, uid, key)) return undefined;
  if (!takeDeclare(s, uid, 'attack', now)) return undefined;
  if (!canAct(s, uid, now) || s.attackUsed || s.itemsLocked) return undefined;
  s.items[uid][key] = 'used';
  s.attackUsed = true;
  s.defenseLocked = true;
  const opp = other(s, uid);
  const e = { type: 'item', by: uid, item: key };
  pushLog(s, e, now);
  const fx = fxMs(s, key);
  const extra = fx + INFO_MS;
  s.cooldownUntil = Math.max(s.cooldownUntil, now + extra);
  if (s.turnDeadline) s.turnDeadline += extra;
  switch (key) {
    case 'double':
      s.pending = { id: nextId(s), type: 'double_choose', by: uid, responder: opp, at: now };
      break;
    case 'highlow':
      if (s.settings.hlVer === 'v12') {
        // 映像のあとで桁を指定する
        s.pending = { id: nextId(s), type: 'effect', key, by: uid, responder: uid, at: now, from: now + fx, until: now + fx + EFFECT_LIMIT_MS };
      } else {
        s.pending = { id: nextId(s), type: key, by: uid, responder: opp, at: now, mode: s.settings.hlVer };
      }
      break;
    case 'slash':
      s.pending = { id: nextId(s), type: key, by: uid, responder: opp, at: now };
      break;
    case 'target':
      // 映像のあとで数字を指定する
      s.pending = { id: nextId(s), type: 'effect', key, by: uid, responder: uid, at: now, from: now + fx, until: now + fx + EFFECT_LIMIT_MS };
      break;
  }
  return s;
}

/** 防御アイテム：使用（映像）→ そのあとで actEffect で効果を決める */
export function actDefense(s, uid, key, info, now) {
  s = norm(s);
  const def = ITEM_DEFS[key];
  if (!def || def.kind !== 'defense') return undefined;
  if (s.items[uid][key] !== 'unused') return undefined;
  if (usedCount(s, uid) >= useLimit(s.settings)) return undefined;
  if (!takeDeclare(s, uid, 'defense', now)) return undefined;
  if (!canDefend(s, uid, now)) return undefined;
  s.items[uid][key] = 'used';
  s.defenseUsed = true;
  pushLog(s, { type: 'item', by: uid, item: key }, now);
  const fx = fxMs(s, key);
  s.pending = { id: nextId(s), type: 'effect', key, by: uid, responder: uid, at: now, from: now + fx, until: now + fx + EFFECT_LIMIT_MS };
  s.cooldownUntil = Math.max(s.cooldownUntil, now + fx + INFO_MS);
  return s;
}

/**
 * アイテムの効果を決める（映像のあと）
 *  target: { digit } / shuffle: {} / change: { pos, hl }
 *  ※ SHUFFLE / CHANGE の新しい番号はクライアント側で secretVer に対応させて保持する
 */
export function actEffect(s, uid, args, now) {
  s = norm(s);
  const p = s.pending;
  if (!p || p.type !== 'effect' || p.by !== uid) return undefined;
  const elapsed = Math.max(0, now - (p.at || now));
  if (p.key === 'highlow') {
    const pos = Number(args && args.pos);
    if (!(pos >= 0 && pos < s.settings.digits)) return undefined;
    s.pending = { id: nextId(s), type: 'highlow', by: uid, responder: other(s, uid), mode: 'v12', pos, at: now };
    return s;
  }
  if (p.key === 'target') {
    const d = Number(args && args.digit);
    if (!(d >= 0 && d <= 9)) return undefined;
    s.pending = { id: nextId(s), type: 'target', by: uid, responder: other(s, uid), digit: d, at: now };
    // 攻撃側自身の時間なので延長しない（映像ぶんは使用時に延長済み）
    return s;
  }
  if (p.key === 'change') {
    const pos = Number(args && args.pos);
    if (!(pos >= 0 && pos < s.settings.digits) || (args.hl !== 'H' && args.hl !== 'L')) return undefined;
    delete s.reveals[uid][pos];
    s.pending = null;
    s.secretVer[uid] = (s.secretVer[uid] || 0) + 1;
    pushLog(s, { type: 'effect', item: 'change', by: uid, pos, hl: args.hl }, now);
  } else if (p.key === 'shuffle') {
    s.reveals[uid] = {};
    s.pending = null;
    s.secretVer[uid] = (s.secretVer[uid] || 0) + 1;
    pushLog(s, { type: 'effect', item: 'shuffle', by: uid }, now);
  } else return undefined;
  // 防御側が選んでいる間、攻撃側の時間は止まっていた扱い
  if (s.turnDeadline) s.turnDeadline += elapsed;
  s.cooldownUntil = Math.max(s.cooldownUntil, now + INFO_MS);
  return s;
}

/** 防御側（または開示側）の自動応答 */
export function resolvePending(s, uid, pid, result, now) {
  s = norm(s);
  const p = s.pending;
  if (!p || p.id !== pid || p.responder !== uid || p.type === 'declare' || p.type === 'effect') return undefined;
  const D = s.settings.digits;
  if (s.turnDeadline) s.turnDeadline += Math.max(0, now - (p.at || now)) + (p.type !== 'call' ? INFO_MS : 0);

  switch (p.type) {
    case 'call': {
      const { eat, bite } = result;
      s.pending = null;
      pushLog(s, { type: 'call', by: p.by, num: p.num, eat, bite }, now);
      if (eat === D) return onHit(s, p.by, now);
      s.callsLeft = (s.callsLeft || 1) - 1;
      if (s.callsLeft > 0) {
        s.itemsLocked = true;
        s.cooldownUntil = now + REVEAL_MS;
        if (s.turnDeadline) s.turnDeadline += REVEAL_MS;
        return s;
      }
      return endTurn(s, now);
    }
    case 'highlow':
      s.pending = null;
      pushLog(s, { type: 'highlow', by: p.by, result: String(result), mode: p.mode || 'v4', pos: p.pos != null ? p.pos : -1 }, now);
      break;
    case 'slash':
      s.pending = null;
      pushLog(s, { type: 'slash', by: p.by, value: Number(result) }, now);
      break;
    case 'target':
      s.pending = null;
      pushLog(s, { type: 'target', by: p.by, digit: p.digit, pos: Number(result) }, now);
      break;
    case 'double_choose': {
      const pos = Number(result);
      if (!(pos >= 0 && pos < D)) return undefined;
      // 開示するのはDOUBLEを使った本人
      s.pending = { id: nextId(s), type: 'double_reveal', by: p.by, responder: p.by, pos, at: now };
      return s;
    }
    case 'double_reveal':
      s.pending = null;
      s.reveals[p.by][p.pos] = String(result);
      pushLog(s, { type: 'double', by: p.by, pos: p.pos, digit: String(result) }, now);
      s.callsLeft = 2;
      break;
    default:
      return undefined;
  }
  s.cooldownUntil = Math.max(s.cooldownUntil, now + INFO_MS);
  return s;
}

export function actTimeout(s, now) {
  s = norm(s);
  if (!s || s.phase !== 'play' || s.pending || !s.turnDeadline || now < s.turnDeadline) return undefined;
  pushLog(s, { type: 'timeout', by: s.turn }, now);
  return endTurn(s, now);
}

export function actResign(s, uid, now) {
  s = norm(s);
  if (!s || s.phase !== 'play' || !s.seats.includes(uid)) return undefined;
  pushLog(s, { type: 'resign', by: uid }, now);
  return finishGame(s, other(s, uid), 'resign', now);
}

export function setFinal(s, uid, num, hist) {
  s = norm(s);
  if (!s || s.phase !== 'gameover' || s.final[uid]) return undefined;
  s.final[uid] = num;
  // 防御アイテムで変わった番号の履歴（最初の番号 → … → 最後）
  if (Array.isArray(hist) && hist.length > 1) { s.finalHist = s.finalHist || {}; s.finalHist[uid] = hist.slice(0, 8); }
  return s;
}

export function actNext(s, uid, now) {
  s = norm(s);
  if (!s || s.phase !== 'gameover') return undefined;
  s.nextReady[uid] = true;
  if (s.seats.every((u) => s.nextReady[u])) {
    if (s.matchOver) {
      for (const u of s.seats) s.wins[u] = 0;
      s.game = 0;
    }
    s.game = (s.game || 0) + 1;
    s.phase = 'setup';
    s.setup = {}; s.log = []; s.nextReady = {}; s.pending = null;
    s.result = null; s.order = null; s.finalChance = null; s.matchOver = false;
    s.items = {}; s.reveals = {}; s.final = {}; s.secretVer = {}; s.finalHist = null;
    pickSpecRep(s);
  }
  return norm(s);
}

/** 観戦者の中からランダムに代表者を決める（ゲームごと） */
function pickSpecRep(s) {
  const sp = (s.spectators || []).filter((u) => !s.seats.includes(u));
  // ルームマスターが観戦者にいれば優先して代表者にする
  if (s.host && sp.includes(s.host)) s.specRep = s.host;
  else s.specRep = sp.length ? sp[Math.floor(Math.random() * sp.length)] : null;
  s.specView = null;
}

/** 観戦者の代表が視点を選ぶ（準備中のみ） */
export function actSpecView(s, uid, view, now) {
  s = norm(s);
  if (!s || s.phase !== 'setup' || s.specRep !== uid || !s.seats.includes(view)) return undefined;
  s.specView = view;
  return s;
}

/** ログ1件分の情報が、ある番号候補と矛盾しないか（CPU・候補計算用） */
export function allNumbers(D, allowed = ALL_NUMS) {
  const out = [];
  const rec = (pre, used) => {
    if (pre.length === D) { out.push(pre); return; }
    for (let d = 0; d <= 9; d++) {
      if (used & (1 << d) || !allowed.includes(String(d))) continue;
      rec(pre + d, used | (1 << d));
    }
  };
  rec('', 0);
  return out;
}
