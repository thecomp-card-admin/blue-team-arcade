// Local Supabase stand-in for tests: real Postgres 16 running supabase/slate.sql as a non-superuser
// owner, with Supabase's roles, auth.uid() and default grants; plus a small Auth/REST gateway with
// Supabase's apikey check, CORS and JSON shapes (email OTP, refresh-token rotation, password grant,
// PostgREST-style GET on slate_records, rpc/push_slate).
// v0.8: also Realtime Broadcast on private channels (the 1.0.0 message shape), with the join and send checks
// made in Postgres against supabase/live.sql, the way Supabase's server does it.
// Needs: a local Postgres superuser (PGHOST/PGPORT/PGUSER; default /tmp socket, port 54329, postgres).
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Client, Pool } = require('pg');
const { WebSocketServer } = require('ws');

const KEY = 'sb_publishable_TESTONLY';
const DB = 'slate_test';

async function setupDb(admin) {
  const a = new Client(admin); await a.connect();
  await a.query('drop database if exists ' + DB + ' with (force)');
  await a.query('create database ' + DB);
  for (const r of ['anon', 'authenticated', 'supa_owner']) {
    await a.query("do $$ begin if not exists (select 1 from pg_roles where rolname='" + r + "') then create role " + r + ' nologin; end if; end $$');
  }
  await a.end();
  const c = new Client(Object.assign({}, admin, { database: DB })); await c.connect();
  await c.query(`
    create schema auth;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated, supa_owner;
    grant execute on function auth.uid() to anon, authenticated, supa_owner;
    grant references, select on auth.users to supa_owner;
    grant all on schema public to supa_owner;
    alter default privileges for role supa_owner in schema public grant all on tables to anon, authenticated;
    alter default privileges for role supa_owner in schema public grant all on sequences to anon, authenticated;
    alter default privileges for role supa_owner in schema public grant execute on functions to anon, authenticated;
    grant anon, authenticated to supa_owner;
  `);
  await c.query(`
    create schema realtime;
    create table realtime.messages (id uuid not null default gen_random_uuid(), topic text not null, extension text not null, payload jsonb, event text, private boolean default false, inserted_at timestamp not null default now());
    create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '')::text $$;
    alter table realtime.messages enable row level security;
    grant usage on schema realtime to anon, authenticated, supa_owner;
    grant select, insert, update on realtime.messages to anon, authenticated;
    alter table realtime.messages owner to supa_owner;
  `);
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'slate.sql'), 'utf8');
  const live = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'live.sql'), 'utf8');
  await c.query('set role supa_owner');
  await c.query(sql);
  await c.query(sql);           // safe to re-run
  if (!process.env.NO_LIVE_SQL) { await c.query(live); await c.query(live); }
  await c.query('reset role');
  await c.end();
  return new Pool(Object.assign({}, admin, { database: DB, max: 8 }));
}

async function start(opts) {
  opts = opts || {};
  // PGHOST/PGPORT/PGUSER (defaults: the /tmp socket on port 54329, user postgres).
  const admin = { host: process.env.PGHOST || '/tmp', port: Number(process.env.PGPORT || 54329), user: process.env.PGUSER || 'postgres', database: 'postgres' };
  const db = await setupDb(admin);
  const users = {};          // email -> { id, password }
  const codes = {};          // email -> code
  const access = {};         // token -> { uid, email, exp }
  const refresh = {};        // token -> { uid, email, used: 0, child }
  const log = [];
  let accessTtl = opts.accessTtl || 3600;

  async function addUser(email, password) {
    const r = await db.query('insert into auth.users (email) values ($1) returning id', [email]);
    users[email] = { id: r.rows[0].id, password: password || null };
    return users[email].id;
  }
  function issue(uid, email) {
    const exp = Math.floor(Date.now() / 1000) + accessTtl, b64 = function (o) { return Buffer.from(JSON.stringify(o)).toString('base64url'); };
    const at = b64({ alg: 'none' }) + '.' + b64({ sub: uid, role: 'authenticated', exp: exp }) + '.' + crypto.randomBytes(16).toString('hex'), rt = crypto.randomBytes(16).toString('hex');
    access[at] = { uid: uid, email: email, exp: exp };
    refresh[rt] = { uid: uid, email: email, used: 0, child: null };
    return { access_token: at, refresh_token: rt, token_type: 'bearer', expires_in: accessTtl, expires_at: exp, user: { id: uid, email: email } };
  }
  async function asUser(uid, fn, role) {
    const c = await db.connect();
    try {
      await c.query('begin');
      await c.query('set local role ' + (role || 'authenticated'));
      await c.query("select set_config('request.jwt.claim.sub', $1, true)", [uid || '']);
      const r = await fn(c);
      await c.query('commit');
      return r;
    } catch (e) { await c.query('rollback').catch(function () {}); throw e; }
    finally { c.release(); }
  }
  function send(res, status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(body === undefined ? '' : JSON.stringify(body));
  }

  // PostgREST subset for GET slate_records.
  function restGet(q, uid) {
    const cols = (q.get('select') || '*').split(',').map(function (c) { return c.trim(); });
    const ok = ['user_id', 'app', 'store', 'id', 'data', 'deleted', 'u', 'device', 'app_ver', 'seq', 'synced_at'];
    if (cols[0] !== '*' && cols.some(function (c) { return ok.indexOf(c) < 0; })) throw new Error('bad select');
    const where = [], args = [];
    q.forEach(function (v, k) {
      if (['select', 'order', 'limit'].indexOf(k) >= 0) return;
      if (ok.indexOf(k) < 0) throw new Error('bad filter ' + k);
      const m = /^(eq|gt|gte|lt|lte)\.(.*)$/.exec(v); if (!m) throw new Error('bad op');
      args.push(m[2]);
      where.push('"' + k + '" ' + { eq: '=', gt: '>', gte: '>=', lt: '<', lte: '<=' }[m[1]] + ' $' + args.length);
    });
    let sql = 'select ' + (cols[0] === '*' ? '*' : cols.map(function (c) { return '"' + c + '"'; }).join(',')) + ' from public.slate_records';
    if (where.length) sql += ' where ' + where.join(' and ');
    const ord = /^([a-z_]+)\.(asc|desc)$/.exec(q.get('order') || '');
    if (ord && ok.indexOf(ord[1]) >= 0) sql += ' order by "' + ord[1] + '" ' + ord[2];
    const lim = Number(q.get('limit')); if (lim > 0) sql += ' limit ' + Math.min(lim, 1000);
    return asUser(uid, function (c) { return c.query(sql, args); }).then(function (r) {
      return r.rows.map(function (row) {
        if (row.seq != null) row.seq = Number(row.seq);
        if (row.u != null) row.u = Number(row.u);
        if (row.synced_at instanceof Date) row.synced_at = row.synced_at.toISOString();
        return row;
      });
    });
  }

  const srv = http.createServer(function (req, res) {
    if (req.method === 'OPTIONS') {
      res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS' });
      return res.end();
    }
    let body = '';
    req.on('data', function (d) { body += d; });
    req.on('end', async function () {
      const u = new URL(req.url, 'http://x');
      log.push(req.method + ' ' + u.pathname + u.search);
      if (opts.down) return send(res, 503, { message: 'down' });
      if (req.headers.apikey !== KEY) return send(res, 401, { message: 'Invalid API key' });
      let j = {}; try { j = body ? JSON.parse(body) : {}; } catch (e) { return send(res, 400, { message: 'bad json' }); }
      const bearer = (req.headers.authorization || '').replace(/^Bearer /, '');
      try {
        if (u.pathname === '/auth/v1/otp') {
          if (!users[j.email]) return send(res, 422, { code: 'otp_disabled', msg: 'Signups not allowed for otp' });
          codes[j.email] = String(100000 + crypto.randomInt(900000));
          return send(res, 200, {});
        }
        if (u.pathname === '/auth/v1/verify') {
          if (!codes[j.email] || codes[j.email] !== j.token) return send(res, 403, { code: 'otp_expired', msg: 'Token has expired or is invalid' });
          delete codes[j.email];
          return send(res, 200, issue(users[j.email].id, j.email));
        }
        if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'password') {
          const us = users[j.email];
          if (!us || !us.password || us.password !== j.password) return send(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials' });
          return send(res, 200, issue(us.id, j.email));
        }
        if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'refresh_token') {
          const r = refresh[j.refresh_token];
          if (!r) return send(res, 400, { code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' });
          if (r.used) {
            if (Date.now() - r.used < 10000 && r.child) return send(res, 200, r.child);   // Supabase reuse interval
            return send(res, 400, { code: 'refresh_token_already_used', msg: 'Invalid Refresh Token: Already Used' });
          }
          r.used = Date.now(); r.child = issue(r.uid, r.email);
          return send(res, 200, r.child);
        }
        if (u.pathname === '/auth/v1/logout') { if (access[bearer]) delete access[bearer]; return send(res, 204); }
        if (u.pathname.startsWith('/rest/v1/')) {
          const a = access[bearer];
          if (!a) return send(res, 401, { code: 'PGRST301', message: 'JWT invalid' });
          if (a.exp * 1000 < Date.now()) return send(res, 401, { code: 'PGRST301', message: 'JWT expired' });
          if (u.pathname === '/rest/v1/rpc/push_slate' && req.method === 'POST') {
            if (opts.refuseIds && (j.p_rows || []).some(function (r) { return opts.refuseIds.indexOf(r.id) >= 0; })) return send(res, 400, { code: '23514', message: 'check violation' });
            const r = await asUser(a.uid, function (c) { return c.query('select public.push_slate($1, $2::jsonb) as r', [j.p_app, JSON.stringify(j.p_rows)]); });
            const out = r.rows[0].r; (out.refused || []).forEach(function (x) { x.u = Number(x.u); });
            return send(res, 200, out);
          }
          if (u.pathname === '/rest/v1/slate_records' && req.method === 'GET') return send(res, 200, await restGet(u.searchParams, a.uid));
          return send(res, 404, { message: 'not found' });
        }
        return send(res, 404, { message: 'not found' });
      } catch (e) {
        const code = e.code || '';
        return send(res, code === '42501' ? 403 : 400, { code: code, message: String(e.message) });
      }
    });
  });
  // ---- Realtime: one entry per joined channel. mute = the network died (nothing in or out, no close).
  const wss = new WebSocketServer({ noServer: true }), chans = new Set(), rt = { mute: false, refuse: false, sent: [] };
  async function mayRead(uid, topic, role) {
    const c = await db.connect();
    try {
      await c.query('begin');
      const id = (await c.query("insert into realtime.messages (topic, extension) values ($1, 'broadcast') returning id", [topic])).rows[0].id;
      await c.query("select set_config('role', $1, true), set_config('realtime.topic', $2, true), set_config('request.jwt.claim.sub', $3, true)", [role || 'authenticated', topic, uid || '']);
      return (await c.query('select 1 from realtime.messages where id = $1', [id])).rowCount === 1;
    } finally { await c.query('rollback').catch(function () {}); c.release(); }
  }
  async function maySend(uid, topic, role, ext) {
    const c = await db.connect();
    try {
      await c.query('begin');
      await c.query("select set_config('role', $1, true), set_config('realtime.topic', $2, true), set_config('request.jwt.claim.sub', $3, true)", [role || 'authenticated', topic, uid || '']);
      await c.query('insert into realtime.messages (topic, extension) values ($1, $2)', [topic, ext || 'broadcast']);
      return true;
    } catch (e) { if (e.code === '42501') return false; throw e; }
    finally { await c.query('rollback').catch(function () {}); c.release(); }
  }
  srv.on('upgrade', function (req, sock, head) {
    const u = new URL(req.url, 'http://x');
    if (u.pathname !== '/realtime/v1/websocket' || u.searchParams.get('apikey') !== KEY || rt.refuse || opts.down) { sock.destroy(); return; }
    wss.handleUpgrade(req, sock, head, function (ws) {
      let ch = null, chain = Promise.resolve();
      const out = function (topic, event, payload, ref) { if (!rt.mute && ws.readyState === 1) ws.send(JSON.stringify({ topic: topic, event: event, payload: payload, ref: ref == null ? null : ref })); };
      const end = function (msg) { out(ch.full, 'system', { status: 'error', extension: 'system', message: msg, channel: ch.topic }); out(ch.full, 'phx_close', {}); clearTimeout(ch.exp); chans.delete(ch); ch = null; };
      const arm = function (a) { clearTimeout(ch.exp); ch.exp = setTimeout(function () { if (ch) end('Token has expired'); }, Math.max(0, a.exp * 1000 - Date.now())); };
      const handle = async function (d) {
        const m = JSON.parse(String(d)); if (rt.mute) return;
        if (m.topic === 'phoenix') return out('phoenix', 'phx_reply', { status: 'ok', response: {} }, m.ref);
        const sub = m.topic.replace(/^realtime:/, ''), p = m.payload || {};
        if (m.event === 'phx_join') {
          const a = access[p.access_token], no = function (r) { out(m.topic, 'phx_reply', { status: 'error', response: { reason: r } }, m.ref); };
          if (!p.config || !p.config.private) return no('PrivateOnly: This project only allows private channels');
          if (!a || a.exp * 1000 < Date.now()) return no('InvalidJWTToken: Token has expired');
          if (!(await mayRead(a.uid, sub))) return no('Unauthorized: You do not have permissions to read from this Channel topic: ' + sub);
          ch = { full: m.topic, topic: sub, uid: a.uid, out: out, ws: ws }; chans.add(ch); arm(a);
          return out(m.topic, 'phx_reply', { status: 'ok', response: { postgres_changes: [] } }, m.ref);
        }
        if (!ch) return;
        if (m.event === 'access_token') { const a = access[p.access_token]; rt.renewed = (rt.renewed || 0) + 1; if (!a) return end('bad token'); arm(a); return; }
        if (m.event === 'phx_leave') { clearTimeout(ch.exp); chans.delete(ch); ch = null; return; }
        if (m.event === 'broadcast') {
          if (!(await maySend(ch.uid, ch.topic))) return;
          rt.sent.push({ topic: ch.topic, event: p.event, payload: p.payload });
          chans.forEach(function (o) { if (o !== ch && o.topic === ch.topic) o.out(o.full, 'broadcast', { type: 'broadcast', event: p.event, payload: p.payload }); });
        }
      };
      ws.on('message', function (d) { chain = chain.then(function () { return handle(d); }).catch(function (e) { console.error('standin', e); }); });
      ws.on('close', function () { if (ch) { clearTimeout(ch.exp); chans.delete(ch); } });
    });
  });
  await new Promise(function (r) { srv.listen(0, '127.0.0.1', r); });
  const url = 'http://127.0.0.1:' + srv.address().port;
  return {
    rt: rt, chans: chans, mayRead: mayRead, maySend: maySend, issue: issue,
    dropAll: function () { wss.clients.forEach(function (w) { w.terminate(); }); },
    url: url, key: KEY, db: db, log: log, addUser: addUser, asUser: asUser,
    code: function (email) { return codes[email]; },
    expireAll: function () { Object.keys(access).forEach(function (t) { access[t].exp = 0; }); },
    setTtl: function (s) { accessTtl = s; },
    revokeRefresh: function () { Object.keys(refresh).forEach(function (t) { delete refresh[t]; }); },
    setDown: function (v) { opts.down = v; },
    setRefuse: function (ids) { opts.refuseIds = ids; },
    rows: async function (where) { const r = await db.query('select * from public.slate_records ' + (where || '') + ' order by seq'); return r.rows; },
    stop: async function () { wss.clients.forEach(function (w) { w.terminate(); }); srv.close(); await db.end(); }
  };
}
module.exports = { start: start, KEY: KEY };
