// スイングノートのデータ処理（画面から独立した純粋な関数）
(function (global) {
  'use strict';

  const CLUBS = ['共通', 'ドライバー', 'ウッド', 'アイアン', 'ウェッジ', 'パター'];
  const KINDS = { principle: '全体の考え方', tip: 'ワンポイント' };
  const STAR_LIMIT = 3;
  const SCHEMA = 1;

  let counter = 0;
  function uid(prefix) {
    counter += 1;
    return prefix + Date.now().toString(36) + counter.toString(36) +
      Math.random().toString(36).slice(2, 6);
  }

  function today() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  class NoteError extends Error {}

  function emptyState() {
    const v = newVersion({ name: '今の理論', source: '' });
    v.active = true;
    return { schema: SCHEMA, versions: [v] };
  }

  function newVersion({ name, source = '', memo = '', startDate = today() }) {
    name = (name || '').trim();
    if (!name) throw new NoteError('理論の名前を入れてください。');
    return {
      id: uid('v'), name, source: source.trim(), memo: memo.trim(), startDate,
      active: false, createdAt: new Date().toISOString(), items: [],
    };
  }

  function findVersion(state, id) {
    const v = state.versions.find((x) => x.id === id);
    if (!v) throw new NoteError('その理論は見つかりません。');
    return v;
  }

  function activeVersion(state) {
    return state.versions.find((v) => v.active) || state.versions[0];
  }

  function addVersion(state, fields, copyFromId) {
    const v = newVersion(fields);
    if (copyFromId) {
      const src = findVersion(state, copyFromId);
      // lid（系統ID）を引き継ぐことで、あとで「何が変わったか」を比べられる
      v.items = src.items.map((it) => ({ ...it, id: uid('i') }));
      v.copiedFrom = src.id;
    }
    state.versions.push(v);
    return v;
  }

  function updateVersion(state, id, fields) {
    const v = findVersion(state, id);
    if ('name' in fields) {
      const name = (fields.name || '').trim();
      if (!name) throw new NoteError('理論の名前を入れてください。');
      v.name = name;
    }
    if ('source' in fields) v.source = (fields.source || '').trim();
    if ('memo' in fields) v.memo = (fields.memo || '').trim();
    if ('startDate' in fields) v.startDate = fields.startDate || v.startDate;
    return v;
  }

  function setActive(state, id) {
    findVersion(state, id);
    state.versions.forEach((v) => { v.active = v.id === id; });
  }

  function deleteVersion(state, id) {
    const v = findVersion(state, id);
    if (v.active) throw new NoteError('使用中の理論は削除できません。先に別の理論を使用中にしてください。');
    state.versions = state.versions.filter((x) => x.id !== id);
  }

  function checkClubKind(club, kind) {
    if (!CLUBS.includes(club)) throw new NoteError('クラブの種類が正しくありません。');
    if (!(kind in KINDS)) throw new NoteError('種類が正しくありません。');
  }

  function starCount(version, club, exceptId) {
    return version.items.filter((i) => i.club === club && i.star && i.id !== exceptId).length;
  }

  function addItem(state, versionId, { club, kind, text, star = false }) {
    const v = findVersion(state, versionId);
    checkClubKind(club, kind);
    text = (text || '').trim();
    if (!text) throw new NoteError('内容が空です。');
    if (star && starCount(v, club) >= STAR_LIMIT) {
      throw new NoteError(`★は1つのクラブにつき${STAR_LIMIT}つまでです。`);
    }
    const id = uid('i');
    const item = { id, lid: id, club, kind, text, star: !!star };
    v.items.push(item);
    return item;
  }

  // 複数行の貼り付けを、1行1項目として取り込む（行頭の記号は取り除く）
  function addMany(state, versionId, { club, kind, text }) {
    const lines = (text || '').split(/\r?\n/)
      .map((l) => l.replace(/^\s*([-・*●○◆◇■□>＞]|\d+[.)．）])\s*/, '').trim())
      .filter(Boolean);
    if (!lines.length) throw new NoteError('取り込む行がありません。');
    return lines.map((line) => addItem(state, versionId, { club, kind, text: line }));
  }

  function findItem(v, itemId) {
    const it = v.items.find((i) => i.id === itemId);
    if (!it) throw new NoteError('その項目は見つかりません。');
    return it;
  }

  function updateItem(state, versionId, itemId, fields) {
    const v = findVersion(state, versionId);
    const it = findItem(v, itemId);
    const next = { ...it, ...fields };
    next.text = (next.text || '').trim();
    checkClubKind(next.club, next.kind);
    if (!next.text) throw new NoteError('内容が空です。');
    if (next.star && starCount(v, next.club, it.id) >= STAR_LIMIT) {
      throw new NoteError(`★は1つのクラブにつき${STAR_LIMIT}つまでです。`);
    }
    Object.assign(it, next);
    return it;
  }

  function toggleStar(state, versionId, itemId) {
    const v = findVersion(state, versionId);
    const it = findItem(v, itemId);
    return updateItem(state, versionId, itemId, { star: !it.star });
  }

  function deleteItem(state, versionId, itemId) {
    const v = findVersion(state, versionId);
    findItem(v, itemId);
    v.items = v.items.filter((i) => i.id !== itemId);
  }

  // 同じクラブ・同じ種類の中だけで、項目を1つ前／後ろの項目と入れ替える
  // （画面の並びと一致させるため、クラブや種類をまたいで動かすことはしない）
  function moveItem(state, versionId, itemId, dir) {
    const v = findVersion(state, versionId);
    const it = findItem(v, itemId);
    const group = v.items.filter((i) => i.club === it.club && i.kind === it.kind);
    const pos = group.indexOf(it);
    const next = pos + (dir < 0 ? -1 : 1);
    if (next < 0 || next >= group.length) return it;
    const other = group[next];
    const a = v.items.indexOf(it);
    const b = v.items.indexOf(other);
    v.items[a] = other; v.items[b] = it;
    return it;
  }

  function itemsOf(version, club, kind) {
    return version.items.filter((i) => i.club === club && (!kind || i.kind === kind));
  }

  // 現場用サマリ：★の付いた項目だけ。共通以外のクラブでは共通の★も添える
  function summary(version, club) {
    const pick = (c) => ({
      principle: version.items.filter((i) => i.club === c && i.star && i.kind === 'principle'),
      tip: version.items.filter((i) => i.club === c && i.star && i.kind === 'tip'),
    });
    return { club: pick(club), common: club === '共通' ? null : pick('共通') };
  }

  // 2つの理論の違い（lid で対応づけ）
  function compare(oldV, newV) {
    const oldMap = new Map(oldV.items.map((i) => [i.lid, i]));
    const newMap = new Map(newV.items.map((i) => [i.lid, i]));
    const byClub = {};
    CLUBS.forEach((c) => { byClub[c] = { added: [], removed: [], changed: [] }; });
    newV.items.forEach((n) => {
      const o = oldMap.get(n.lid);
      if (!o) byClub[n.club].added.push(n);
      else if (o.text !== n.text || o.kind !== n.kind || o.club !== n.club) {
        byClub[n.club].changed.push({ before: o, after: n });
      }
    });
    oldV.items.forEach((o) => { if (!newMap.has(o.lid)) byClub[o.club].removed.push(o); });
    return byClub;
  }

  function validateImport(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.versions) || !data.versions.length) {
      throw new NoteError('スイングノートのバックアップファイルではないようです。');
    }
    data.versions.forEach((v) => {
      if (typeof v.id !== 'string' || typeof v.name !== 'string' || !Array.isArray(v.items)) {
        throw new NoteError('バックアップファイルの中身が壊れています。');
      }
      v.items.forEach((i) => {
        if (typeof i.text !== 'string') throw new NoteError('バックアップファイルの中身が壊れています。');
        checkClubKind(i.club, i.kind);
        if (!i.lid) i.lid = i.id;
      });
    });
    if (data.versions.filter((v) => v.active).length !== 1) {
      data.versions.forEach((v, n) => { v.active = n === 0; });
    }
    data.schema = SCHEMA;
    return data;
  }

  global.GN = {
    CLUBS, KINDS, STAR_LIMIT, NoteError, emptyState, activeVersion, findVersion,
    addVersion, updateVersion, setActive, deleteVersion, addItem, addMany,
    updateItem, toggleStar, deleteItem, moveItem, itemsOf, summary, compare, validateImport, today,
  };
})(typeof window !== 'undefined' ? window : globalThis);
