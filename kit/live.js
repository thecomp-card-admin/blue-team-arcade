// Comp Kit live link (v0.6): a small live connection between two of your own devices.
// Supabase Realtime Broadcast over a plain WebSocket (no SDK, no CDN), on a PRIVATE channel.
//
// - Topic = '<name>:<your user id>'. The policy in supabase/live.sql lets a signed-in user join and
//   send on their own topic only, so no other account can listen in or send.
// - Nothing is stored: a message reaches whoever is connected right now, or nobody.
// - Heartbeat every 20 s; no answer in 6 s = the link is down. Reconnects by itself (0.5 s to 15 s apart),
//   and right away when the page comes back to the front (phone unlocked) or back online.
// - The access token is renewed on the open connection before it runs out.
//
// const link = createLive({ acct, url, key, name, onMessage(event, payload), onState(state, why) });
// state: 'connecting' | 'on' | 'off' | 'signed-out' | 'refused'
// link.send(event, payload) -> true if handed to an open link, false if not (never queued: a late tap is a wrong tap).

const BEAT_MS = 20000, BEAT_WAIT_MS = 6000, JOIN_WAIT_MS = 10000, MAX_BACKOFF = 15000;

export function createLive(o) {
  const url = String(o.url || '').replace(/\/+$/, '').replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(o.key) + '&vsn=1.0.0';
  let ws = null, ref = 0, joinRef = '', state = '', closed = false, tries = 0, gen = 0;
  let beat = null, wait = null, retry = null, renew = null, waitRef = '', topic = '', uid = '';

  function set(s, why) { if (s === state && !why) return; state = s; if (o.onState) try { o.onState(s, why || ''); } catch (e) { console.error(e); } }
  function raw(event, payload, t) {
    if (!ws || ws.readyState !== 1) return '';
    const r = String(++ref);
    ws.send(JSON.stringify({ topic: t || topic, event: event, payload: payload || {}, ref: r, join_ref: t ? null : joinRef }));
    return r;
  }
  function clear() { clearInterval(beat); clearTimeout(wait); clearTimeout(retry); clearTimeout(renew); beat = wait = retry = renew = null; waitRef = ''; }
  function drop(why) {                                   // this socket is finished: forget it and try again
    gen++; clear();
    const old = ws; ws = null;
    if (old) { old.onopen = old.onmessage = old.onclose = old.onerror = null; try { old.close(); } catch (e) {} }
    if (closed) return;
    set('off', why);
    const ms = Math.min(MAX_BACKOFF, 500 * Math.pow(2, tries++)) * (0.8 + Math.random() * 0.4);
    retry = setTimeout(open, ms);
  }
  function ping() {                                      // is the other end still there?
    if (!ws || ws.readyState !== 1) return;
    if (waitRef) return;
    waitRef = raw('heartbeat', {}, 'phoenix');
    clearTimeout(wait); wait = setTimeout(function () { drop('no answer'); }, BEAT_WAIT_MS);
  }
  async function renewLater() {
    clearTimeout(renew);
    let left = 0; try { left = Number(JSON.parse(atob(tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp) * 1000 - Date.now(); } catch (e) {}
    if (!(left > 0)) left = (o.ttlMs || 3600000);
    renew = setTimeout(async function () {
      const g = gen;
      try { const t = await o.acct.token(); if (g !== gen) return; if (t !== tok) { tok = t; raw('access_token', { access_token: t }); } renewLater(); }
      catch (e) { if (g === gen) { if (e.kind === 'signed-out') gone(); else renew = setTimeout(renewLater, 10000); } }
    }, Math.max(5000, left - 50000));                    // acct.token() hands out a fresh one inside the last minute
  }
  let tok = '';
  function gone() { gen++; clear(); if (ws) { const w = ws; ws = null; w.onclose = w.onmessage = w.onerror = null; try { w.close(); } catch (e) {} } set('signed-out'); }

  async function open() {
    if (closed) return;
    clear(); const g = ++gen;
    if (ws) { const old = ws; ws = null; old.onopen = old.onmessage = old.onclose = null; try { old.close(); } catch (e) {} }
    const st = o.acct.state();
    if (!st.signedIn) { gone(); return; }
    uid = st.userId; topic = 'realtime:' + o.name + ':' + uid;
    set('connecting');
    try { tok = await o.acct.token(); }
    catch (e) { if (g !== gen) return; if (e.kind === 'signed-out') gone(); else drop('no token: ' + e.message); return; }
    if (g !== gen || closed) return;
    let w; try { w = new WebSocket(url); } catch (e) { drop('no WebSocket'); return; }
    ws = w;
    wait = setTimeout(function () { drop('no answer'); }, JOIN_WAIT_MS);
    w.onopen = function () {
      joinRef = String(ref + 1);
      raw('phx_join', { config: { private: true, broadcast: { ack: false, self: false }, presence: { enabled: false } }, access_token: tok });
    };
    w.onclose = function (e) { if (w === ws) drop('closed ' + (e.code || '')); };
    w.onerror = function () {};
    w.onmessage = function (e) {
      if (w !== ws) return;
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      const p = m.payload || {};
      if (m.topic === 'phoenix') { if (m.event === 'phx_reply' && m.ref === waitRef) { waitRef = ''; clearTimeout(wait); } return; }
      if (m.topic !== topic) return;
      if (m.event === 'phx_reply' && m.ref === joinRef && state !== 'on') {
        clearTimeout(wait);
        if (p.status === 'ok') { tries = 0; set('on'); beat = setInterval(ping, BEAT_MS); renewLater(); return; }
        const why = String(p.response && p.response.reason || 'refused');
        if (/unauthorized|permission/i.test(why)) { drop(why); clearTimeout(retry); retry = setTimeout(open, 30000); set('refused', why); return; }
        drop(why);
      } else if (m.event === 'broadcast') { if (o.onMessage) o.onMessage(String(p.event || ''), p.payload || {}); }
      else if (m.event === 'phx_error' || m.event === 'phx_close') drop('channel closed');
      else if (m.event === 'system' && p.status === 'error') drop(String(p.message || 'server error'));
    };
  }
  // Back in front or back online: a socket that slept can look open and be dead, so ask it now.
  function wake() {
    if (closed || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return;
    if (state === 'on' && ws && ws.readyState === 1) {
      waitRef = ''; ping(); clearTimeout(wait); wait = setTimeout(function () { tries = 0; drop('slept'); }, 2500);
    } else { tries = 0; open(); }
  }
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', wake);
  window.addEventListener('pageshow', function (e) { if (e.persisted) wake(); });
  window.addEventListener('offline', function () { if (!closed && ws) drop('offline'); });
  const offAcct = o.acct.on(function (ev) {
    if (closed) return;
    if (ev.type === 'signed-out' || ev.type === 'lost') gone();
    else if (ev.type === 'signed-in' || (ev.type === 'session' && state === 'signed-out') || (o.acct.state().userId !== uid)) { tries = 0; open(); }
  });

  open();
  return {
    state: function () { return state; },
    send: function (event, payload) { return state === 'on' && !!raw('broadcast', { type: 'broadcast', event: event, payload: payload || {} }); },
    wake: wake,
    close: function () {
      closed = true; gen++; offAcct();
      document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake);
      if (state === 'on') raw('phx_leave', {});
      clear(); if (ws) { const w = ws; ws = null; w.onclose = w.onmessage = null; try { w.close(); } catch (e) {} } state = 'closed';
    }
  };
}
