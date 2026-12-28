// スイングノートの画面
(function () {
  'use strict';
  const { CLUBS, KINDS, STAR_LIMIT } = GN;
  const KEY = 'swingnote.data.v1';
  const META_KEY = 'swingnote.meta.v1';
  const APP_VERSION = '1.1.0';

  // ---------- 保存 ----------
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return GN.validateImport(JSON.parse(raw));
    } catch (e) {
      console.error(e);
      // 読めない時は上書きせず、別名で退避してから新しく始める
      try { localStorage.setItem(KEY + '.broken.' + Date.now(), localStorage.getItem(KEY)); } catch (_) {}
    }
    return GN.emptyState();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { toast('保存できませんでした（空き容量を確認してください）', true); }
  }
  function meta() {
    try { return JSON.parse(localStorage.getItem(META_KEY)) || {}; } catch (_) { return {}; }
  }
  function setMeta(m) { localStorage.setItem(META_KEY, JSON.stringify({ ...meta(), ...m })); }

  let state = load();
  const ui = { tab: 'summary', club: '共通', noteVersionId: null, cmp: null };

  // ---------- 小物 ----------
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let toastTimer;
  function toast(msg, isErr) {
    const t = $('#toast');
    t.textContent = msg; t.className = 'toast' + (isErr ? ' err' : ''); t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, isErr ? 3600 : 2000);
  }
  function run(fn, okMsg) {
    try { const r = fn(); save(); render(); if (okMsg) toast(okMsg); return r; }
    catch (e) { if (e instanceof GN.NoteError) toast(e.message, true); else { console.error(e); toast('うまくいきませんでした', true); } }
  }
  const active = () => GN.activeVersion(state);
  function noteVersion() {
    return state.versions.find((v) => v.id === ui.noteVersionId) || active();
  }
  const fmtDate = (d) => (d ? d.replace(/-/g, '/') : '');

  function clubChips(version) {
    return '<div class="clubs" role="group" aria-label="クラブ">' + CLUBS.map((c) => {
      const n = version ? version.items.filter((i) => i.club === c && i.star).length : 0;
      return `<button class="chip" data-act="club" data-club="${esc(c)}" aria-pressed="${ui.club === c}">${esc(c)}${version ? `<small>★${n}</small>` : ''}</button>`;
    }).join('') + '</div>';
  }

  // ---------- サマリ ----------
  function viewSummary() {
    const v = active();
    const sm = GN.summary(v, ui.club);
    const cards = (arr, cls) => arr.map((i) => `<div class="big ${cls}">${esc(i.text)}</div>`).join('');
    const smalls = (arr) => arr.map((i) => `<div class="small-card">${esc(i.text)}</div>`).join('');
    let body = '';
    const has = sm.club.principle.length + sm.club.tip.length;
    if (sm.club.principle.length) body += `<div class="sec">全体の考え方</div>${cards(sm.club.principle, '')}`;
    if (sm.club.tip.length) body += `<div class="sec">ワンポイント</div>${cards(sm.club.tip, 'tip')}`;
    if (!has) {
      body += `<div class="empty"><b>${esc(ui.club)}</b> のサマリはまだありません。<br>ノートで大事な項目に <b>★</b> を付けると、ここに大きく表示されます。<div class="actions"><button class="btn" data-act="goto" data-tab="notes">ノートを開く</button></div></div>`;
    }
    if (sm.common && (sm.common.principle.length + sm.common.tip.length)) {
      body += `<div class="common-box"><div class="sec">スイング共通</div>${smalls(sm.common.principle)}${smalls(sm.common.tip)}</div>`;
    }
    return `
      <div class="vbar"><span class="badge">使用中</span><span class="vname">${esc(v.name)}</span>
      ${v.source ? `<div class="vsrc">${esc(v.source)}</div>` : ''}</div>
      ${clubChips(v)}
      ${body}`;
  }

  // ---------- ノート ----------
  function viewNotes() {
    const v = noteVersion();
    const opts = state.versions.slice().sort(byNewest).map((x) =>
      `<option value="${esc(x.id)}" ${x.id === v.id ? 'selected' : ''}>${esc(x.name)}${x.active ? '（使用中）' : ''}</option>`).join('');
    const stars = v.items.filter((i) => i.club === ui.club && i.star).length;
    const list = (kind) => {
      const arr = GN.itemsOf(v, ui.club, kind);
      if (!arr.length) return '<div class="list"><div class="row none">まだありません</div></div>';
      return '<div class="list">' + arr.map((i, n) => `
        <div class="row">
          <button class="star" data-act="star" data-id="${esc(i.id)}" aria-pressed="${!!i.star}" aria-label="サマリに表示">★</button>
          <button class="text" data-act="edit" data-id="${esc(i.id)}">${esc(i.text)}</button>
          <span class="movers">
            <button class="mv" data-act="up" data-id="${esc(i.id)}" aria-label="上へ移動" ${n === 0 ? 'disabled' : ''}>↑</button>
            <button class="mv" data-act="down" data-id="${esc(i.id)}" aria-label="下へ移動" ${n === arr.length - 1 ? 'disabled' : ''}>↓</button>
          </span>
        </div>`).join('') + '</div>';
    };
    return `
      <div class="selectwrap"><label class="f" for="nv">表示中の理論</label>
        <select id="nv" data-act="pickNoteVersion">${opts}</select></div>
      ${v.active ? '' : '<div class="pastnote">使用中ではない理論を表示しています。ここで書き換えても、サマリには出ません。</div>'}
      ${clubChips(v)}
      <div class="kindhead"><h2>全体の考え方<span class="hint">土台になる考え</span></h2>
        <button class="btn ghost" data-act="add" data-kind="principle">＋ 追加</button></div>
      ${list('principle')}
      <div class="kindhead"><h2>ワンポイント<span class="hint">現場で思い出すコツ</span></h2>
        <button class="btn ghost" data-act="add" data-kind="tip">＋ 追加</button></div>
      ${list('tip')}
      <p class="sec" style="font-weight:400">★ はサマリに出す印です（${esc(ui.club)}：${stars} / ${STAR_LIMIT}）</p>
      <button class="btn sub wide" data-act="bulk">メモからまとめて取り込む</button>`;
  }

  // ---------- 理論 ----------
  const byNewest = (a, b) => (b.startDate || '').localeCompare(a.startDate || '') || (b.createdAt || '').localeCompare(a.createdAt || '');
  function viewVersions() {
    const cards = state.versions.slice().sort(byNewest).map((v) => {
      const stars = v.items.filter((i) => i.star).length;
      return `
      <div class="vcard ${v.active ? 'on' : ''}">
        <h3>${esc(v.name)} ${v.active ? '<span class="badge">使用中</span>' : '<span class="badge past">過去</span>'}</h3>
        <div class="meta">${v.startDate ? fmtDate(v.startDate) + ' から' : ''}${v.source ? '・' + esc(v.source) : ''}</div>
        <div class="meta">項目 ${v.items.length}・★ ${stars}</div>
        ${v.memo ? `<div class="memo">${esc(v.memo)}</div>` : ''}
        <div class="actions">
          ${v.active ? '' : `<button class="btn" data-act="activate" data-id="${esc(v.id)}">使用中にする</button>`}
          <button class="btn sub" data-act="openNotes" data-id="${esc(v.id)}">ノート</button>
          <button class="btn sub" data-act="editVersion" data-id="${esc(v.id)}">編集</button>
          ${state.versions.length > 1 ? `<button class="btn sub" data-act="compare" data-id="${esc(v.id)}">比較</button>` : ''}
        </div>
      </div>`;
    }).join('');
    return `
      <button class="btn wide" data-act="newVersion">＋ 新しい理論を作る</button>
      <p class="sec" style="font-weight:400;margin:10px 2px">コーチや動画で考え方を変えるときは、今の理論をコピーして新しい理論を作ると、前の理論も残せます。</p>
      ${cards}`;
  }

  // ---------- 設定 ----------
  function viewSettings() {
    const m = meta();
    const last = m.lastBackup ? new Date(m.lastBackup) : null;
    const days = last ? Math.floor((Date.now() - last) / 86400000) : null;
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    return `
      <div class="panel">
        <h2>バックアップ</h2>
        <p>データはこの iPhone の中だけに保存されています。機種変更やアプリを消したときに備えて、ときどき書き出してください。</p>
        ${last ? `<p>最後の書き出し：${last.toLocaleDateString('ja-JP')}（${days}日前）</p>` : '<p class="warn">まだ一度も書き出していません。</p>'}
        <div class="actions">
          <button class="btn" data-act="export">書き出す</button>
          <button class="btn sub" data-act="import">読み込む</button>
        </div>
        <input type="file" id="importFile" accept="application/json,.json" hidden>
      </div>
      ${standalone ? '' : `
      <div class="panel">
        <h2>iPhone のホーム画面に追加する</h2>
        <ol>
          <li>Safari でこのページを開く（Wi-Fi のある場所で）</li>
          <li>下の <b>共有ボタン</b>（四角から矢印）をタップ</li>
          <li><b>「ホーム画面に追加」</b>を選ぶ</li>
        </ol>
        <p>追加したあとは、圏外でもアイコンから使えます。</p>
      </div>`}
      <div class="panel">
        <h2>このアプリについて</h2>
        <p>スイングノート ${APP_VERSION}・理論 ${state.versions.length} 件・項目 ${state.versions.reduce((n, v) => n + v.items.length, 0)} 件</p>
      </div>`;
  }

  // ---------- シート（下から出る入力画面） ----------
  // 開いた直後の入力値を控えておき、閉じる前に「書きかけかどうか」を判定する
  let sheetSnapshot = null;
  function sheetValues() {
    const out = {};
    $('#sheet').querySelectorAll('[name]').forEach((el) => {
      if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
      else if (el.type === 'checkbox') out[el.name] = el.checked;
      else out[el.name] = el.value;
    });
    return out;
  }
  function sheetDirty() {
    if (!sheetSnapshot) return false;
    const now = sheetValues();
    const keys = new Set([...Object.keys(sheetSnapshot), ...Object.keys(now)]);
    for (const k of keys) { if (sheetSnapshot[k] !== now[k]) return true; }
    return false;
  }
  function openSheet(html) {
    $('#sheet').innerHTML = '<div class="grab"></div>' + html;
    $('#sheet').hidden = false; $('#sheet-backdrop').hidden = false;
    sheetSnapshot = sheetValues();
    const first = $('#sheet').querySelector('textarea, input[type=text]');
    if (first) setTimeout(() => first.focus(), 50);
  }
  function closeSheet() { sheetSnapshot = null; $('#sheet').hidden = true; $('#sheet-backdrop').hidden = true; $('#sheet').innerHTML = ''; }
  // 書きかけのまま閉じようとしたら、保存するか破棄するかを選んでもらう（フェールセーフ）
  function requestCloseSheet() {
    if ($('#sheet .guard')) return; // 選択が出ている間は、閉じる操作では消えないようにする
    if (!sheetDirty()) return closeSheet();
    const box = document.createElement('div');
    box.className = 'guard';
    box.innerHTML = `
      <p><b>保存していない内容があります。</b><br>このまま閉じると、書いた内容は消えてしまいます。</p>
      <div class="actions">
        <button class="btn" data-act="guardSave">保存する</button>
        <button class="btn danger" data-act="guardDiscard">破棄する</button>
        <button class="btn sub" data-act="guardBack">編集に戻る</button>
      </div>`;
    const grab = $('#sheet .grab');
    if (grab) grab.after(box); else $('#sheet').prepend(box);
    box.scrollIntoView({ block: 'start' });
  }

  const seg = (name, options, value) => '<div class="seg">' + Object.entries(options).map(([k, label]) =>
    `<label><input type="radio" name="${name}" value="${esc(k)}" ${k === value ? 'checked' : ''}><span>${esc(label)}</span></label>`).join('') + '</div>';
  const clubSelect = (value) => '<select name="club">' + CLUBS.map((c) => `<option ${c === value ? 'selected' : ''}>${esc(c)}</option>`).join('') + '</select>';
  const val = (name) => { const el = $('#sheet').querySelector(`[name="${name}"]:checked`) || $('#sheet').querySelector(`[name="${name}"]`); return el ? (el.type === 'checkbox' ? el.checked : el.value) : ''; };

  function itemSheet(kind, item) {
    const v = noteVersion();
    openSheet(`
      <div class="sheetbar"><h2>${item ? '項目を編集' : '項目を追加'}</h2><button class="btn ghost" data-act="close">閉じる</button></div>
      <label class="f">内容</label>
      <textarea name="text" placeholder="例：トップで左肩をあごの下へ">${esc(item ? item.text : '')}</textarea>
      <label class="f">種類</label>${seg('kind', KINDS, item ? item.kind : kind)}
      <label class="f">クラブ</label>${clubSelect(item ? item.club : ui.club)}
      <label class="check"><input type="checkbox" name="star" ${item && item.star ? 'checked' : ''}>★ サマリに表示する</label>
      <div class="actions">
        <button class="btn" data-act="saveItem" data-id="${item ? esc(item.id) : ''}">保存</button>
      </div>
      ${item ? `<div class="actions"><button class="btn danger" data-act="deleteItem" data-id="${esc(item.id)}">この項目を削除</button></div>` : ''}
      <input type="hidden" name="vid" value="${esc(v.id)}">`);
  }

  function bulkSheet() {
    openSheet(`
      <div class="sheetbar"><h2>メモからまとめて取り込む</h2><button class="btn ghost" data-act="close">閉じる</button></div>
      <p class="sec" style="font-weight:400">メモ帳の文章を貼り付けてください。<b>1行が1項目</b>になります。行の先頭の「・」「-」「1.」などは自動で消えます。</p>
      <textarea name="text" style="min-height:180px" placeholder="・グリップは軽く&#10;・アドレスで右ひざを内側へ"></textarea>
      <label class="f">クラブ</label>${clubSelect(ui.club)}
      <label class="f">種類</label>${seg('kind', KINDS, 'tip')}
      <div class="actions"><button class="btn" data-act="saveBulk">取り込む</button></div>`);
  }

  function versionSheet(v) {
    const isNew = !v;
    openSheet(`
      <div class="sheetbar"><h2>${isNew ? '新しい理論' : '理論を編集'}</h2><button class="btn ghost" data-act="close">閉じる</button></div>
      <label class="f">名前</label>
      <input type="text" name="name" value="${esc(v ? v.name : '')}" placeholder="例：2026冬 〇〇コーチ版">
      <label class="f">どこから学んだか（コーチ・動画など）</label>
      <input type="text" name="source" value="${esc(v ? v.source : '')}" placeholder="例：〇〇プロのYouTube">
      <label class="f">使い始めた日</label>
      <input type="date" name="startDate" value="${esc(v ? v.startDate : GN.today())}">
      <label class="f">メモ（変えた理由など）</label>
      <textarea name="memo" placeholder="例：スライスが直らないので、体の回転を重視する理論に変更">${esc(v ? v.memo : '')}</textarea>
      ${isNew ? `
        <label class="f">はじめの中身</label>
        ${seg('from', { copy: '使用中の理論をコピー', blank: '空から' }, 'copy')}
        <label class="check"><input type="checkbox" name="activate" checked>作ったらすぐ使用中にする</label>` : ''}
      <div class="actions"><button class="btn" data-act="saveVersion" data-id="${v ? esc(v.id) : ''}">保存</button></div>
      ${v && !v.active ? `<div class="actions"><button class="btn danger" data-act="deleteVersion" data-id="${esc(v.id)}">この理論を削除</button></div>` : ''}`);
  }

  function compareSheet(newId) {
    const others = state.versions.filter((x) => x.id !== newId).sort(byNewest);
    const newV = GN.findVersion(state, newId);
    const oldId = ui.cmp && ui.cmp.newId === newId && others.some((o) => o.id === ui.cmp.oldId)
      ? ui.cmp.oldId : (newV.copiedFrom && others.some((o) => o.id === newV.copiedFrom) ? newV.copiedFrom : others[0].id);
    ui.cmp = { newId, oldId };
    const oldV = GN.findVersion(state, oldId);
    const d = GN.compare(oldV, newV);
    const kindLabel = (i) => `<div class="k">${esc(KINDS[i.kind])}${i.star ? '・★' : ''}</div>`;
    let body = '';
    CLUBS.forEach((c) => {
      const x = d[c];
      if (!x.added.length && !x.removed.length && !x.changed.length) return;
      body += `<div class="diffclub">${esc(c)}</div>` +
        x.changed.map((p) => `<div class="diff chg">${kindLabel(p.after)}<div class="before">${esc(p.before.text)}</div><div>→ ${esc(p.after.text)}</div></div>`).join('') +
        x.added.map((i) => `<div class="diff add">${kindLabel(i)}＋ ${esc(i.text)}</div>`).join('') +
        x.removed.map((i) => `<div class="diff del">${kindLabel(i)}${esc(i.text)}</div>`).join('');
    });
    openSheet(`
      <div class="sheetbar"><h2>理論の比較</h2><button class="btn ghost" data-act="close">閉じる</button></div>
      <label class="f">比べる相手（前の理論）</label>
      <select data-act="pickCompare">${others.map((o) => `<option value="${esc(o.id)}" ${o.id === oldId ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select>
      <p class="sec" style="font-weight:400">「${esc(oldV.name)}」→「${esc(newV.name)}」で変わったところ</p>
      ${body || '<div class="empty">違いはありません。</div>'}
      <p class="sec" style="font-weight:400">緑＝追加、黄＝書き換え、赤＝なくなった項目</p>`);
  }

  // ---------- バックアップ ----------
  async function exportData() {
    const json = JSON.stringify({ app: 'swingnote', exportedAt: new Date().toISOString(), ...state }, null, 2);
    const name = `swingnote-${GN.today()}.json`;
    const file = new File([json], name, { type: 'application/json' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'スイングノートのバックアップ' });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file); a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
      setMeta({ lastBackup: Date.now() }); render(); toast('書き出しました');
    } catch (e) {
      if (e && e.name === 'AbortError') return; // 共有をやめただけ
      toast('書き出せませんでした', true);
    }
  }
  function importData(file) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const data = GN.validateImport(JSON.parse(r.result));
        const n = data.versions.reduce((s, v) => s + v.items.length, 0);
        if (!confirm(`理論 ${data.versions.length} 件・項目 ${n} 件を読み込みます。\n今のデータは置き換わります。よろしいですか？`)) return;
        state = { schema: data.schema, versions: data.versions };
        ui.noteVersionId = null; save(); render(); toast('読み込みました');
      } catch (e) {
        toast(e instanceof GN.NoteError ? e.message : 'ファイルを読めませんでした', true);
      }
    };
    r.readAsText(file);
  }

  // ---------- 描画 ----------
  const TITLES = { summary: 'サマリ', notes: 'ノート', versions: '理論の管理', settings: '設定' };
  function render() {
    $('#title').textContent = TITLES[ui.tab];
    document.querySelectorAll('.tabs button').forEach((b) => {
      if (b.dataset.tab === ui.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    const views = { summary: viewSummary, notes: viewNotes, versions: viewVersions, settings: viewSettings };
    $('#main').innerHTML = views[ui.tab]();
    // 選んでいるクラブのボタンが画面の外に隠れないようにする
    const row = $('#main .clubs');
    const on = row && row.querySelector('[aria-pressed="true"]');
    if (on) {
      const left = on.offsetLeft - row.offsetLeft;
      if (left < row.scrollLeft || left + on.offsetWidth > row.scrollLeft + row.clientWidth) {
        row.scrollLeft = left - 16;
      }
    }
  }

  function go(tab) { ui.tab = tab; render(); window.scrollTo(0, 0); }

  // ---------- 操作 ----------
  document.addEventListener('click', (ev) => {
    const tabBtn = ev.target.closest('.tabs button');
    if (tabBtn) return go(tabBtn.dataset.tab);
    if (ev.target.id === 'sheet-backdrop') return requestCloseSheet();
    const el = ev.target.closest('[data-act]');
    if (!el || el.tagName === 'SELECT') return;
    const id = el.dataset.id;
    switch (el.dataset.act) {
      case 'club': ui.club = el.dataset.club; render(); break;
      case 'goto': go(el.dataset.tab); break;
      case 'close': requestCloseSheet(); break;
      case 'guardSave': {
        const g = $('#sheet .guard'); if (g) g.remove();
        const saveBtn = $('#sheet [data-act="saveItem"], #sheet [data-act="saveBulk"], #sheet [data-act="saveVersion"]');
        if (saveBtn) saveBtn.click(); else closeSheet();
        break;
      }
      case 'guardDiscard': closeSheet(); break;
      case 'guardBack': { const g = $('#sheet .guard'); if (g) g.remove(); break; }
      case 'up': run(() => GN.moveItem(state, noteVersion().id, id, -1)); break;
      case 'down': run(() => GN.moveItem(state, noteVersion().id, id, 1)); break;
      case 'star': {
        const v = noteVersion();
        run(() => GN.toggleStar(state, v.id, id));
        break;
      }
      case 'add': itemSheet(el.dataset.kind, null); break;
      case 'edit': itemSheet(null, noteVersion().items.find((i) => i.id === id)); break;
      case 'saveItem': {
        const vid = val('vid');
        const fields = { text: val('text'), kind: val('kind'), club: val('club'), star: val('star') };
        const ok = run(() => (id ? GN.updateItem(state, vid, id, fields) : GN.addItem(state, vid, fields)), id ? '保存しました' : '追加しました');
        if (ok) { ui.club = fields.club; closeSheet(); render(); }
        break;
      }
      case 'deleteItem':
        if (confirm('この項目を削除しますか？')) { run(() => GN.deleteItem(state, noteVersion().id, id), '削除しました'); closeSheet(); }
        break;
      case 'bulk': bulkSheet(); break;
      case 'saveBulk': {
        const club = val('club');
        const added = run(() => GN.addMany(state, noteVersion().id, { club, kind: val('kind'), text: val('text') }));
        if (added) { ui.club = club; closeSheet(); render(); toast(`${added.length} 件取り込みました`); }
        break;
      }
      case 'newVersion': versionSheet(null); break;
      case 'editVersion': versionSheet(GN.findVersion(state, id)); break;
      case 'saveVersion': {
        const fields = { name: val('name'), source: val('source'), startDate: val('startDate'), memo: val('memo') };
        if (id) {
          if (run(() => GN.updateVersion(state, id, fields), '保存しました')) closeSheet();
        } else {
          const copyFrom = val('from') === 'copy' ? active().id : null;
          const makeActive = val('activate');
          const v = run(() => {
            const nv = GN.addVersion(state, fields, copyFrom);
            if (makeActive) GN.setActive(state, nv.id);
            return nv;
          }, makeActive ? '新しい理論を使用中にしました' : '新しい理論を作りました');
          if (v) closeSheet();
        }
        break;
      }
      case 'deleteVersion': {
        const v = GN.findVersion(state, id);
        if (confirm(`「${v.name}」を削除しますか？\n中の項目もすべて消え、元に戻せません。`)) {
          run(() => GN.deleteVersion(state, id), '削除しました');
          if (!state.versions.some((x) => x.id === id)) closeSheet();
        }
        break;
      }
      case 'activate': {
        const v = GN.findVersion(state, id);
        run(() => GN.setActive(state, id), `「${v.name}」を使用中にしました`);
        break;
      }
      case 'openNotes': ui.noteVersionId = id; go('notes'); break;
      case 'compare': ui.cmp = null; compareSheet(id); break;
      case 'export': exportData(); break;
      case 'import': $('#importFile').click(); break;
    }
  });

  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.dataset.act === 'pickNoteVersion') { ui.noteVersionId = el.value; render(); }
    if (el.dataset.act === 'pickCompare') { ui.cmp.oldId = el.value; compareSheet(ui.cmp.newId); }
    if (el.id === 'importFile' && el.files[0]) { importData(el.files[0]); el.value = ''; }
  });

  // データを勝手に消されにくくする（対応ブラウザのみ）
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // 圏外で使えるようにする
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  render();
  window.__swingnote = { get state() { return state; }, ui, render };
})();
