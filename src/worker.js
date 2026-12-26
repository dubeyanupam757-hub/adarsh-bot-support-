import { FILES, SCHEMA } from './pages.js';
let ready = null;
async function init(env) {
  if (!ready) ready = (async () => {
    await env.DB.batch(SCHEMA.concat([TASKS_SQL]).map(s => env.DB.prepare(s)));
    for (const [c, t] of [['seen', 'INTEGER DEFAULT 0'], ['edited', 'INTEGER DEFAULT 0'], ['rx_u', "TEXT DEFAULT ''"], ['rx_o', "TEXT DEFAULT ''"], ['reply_to', 'INTEGER DEFAULT 0']]) { try { await env.DB.prepare(`ALTER TABLE sp_msgs ADD COLUMN ${c} ${t}`).run(); } catch (e) {} }
    for (const c of ['display_name', 'display_username']) { try { await env.DB.prepare(`ALTER TABLE sp_users ADD COLUMN ${c} TEXT`).run(); } catch (e) {} }
    try { await env.DB.prepare('ALTER TABLE sp_bots ADD COLUMN msgs_on INTEGER DEFAULT 1').run(); } catch (e) {}
  })().catch(e => { ready = null; throw e; });
  await ready;
}
// Help / support mini app for Telegram bots. Cloudflare Worker + D1. Multi-bot: every bot has its own owner and data.
const enc = new TextEncoder();
const escH = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const TASKS_SQL = 'CREATE TABLE IF NOT EXISTS sp_tasks(id INTEGER PRIMARY KEY AUTOINCREMENT, bot_id TEXT, name TEXT, amount REAL, link TEXT, ts INTEGER)';
const J = (o, s = 200, extra = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', ...extra } });
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const b64 = b => {
  let s = '';
  for (const x of new Uint8Array(b)) s += String.fromCharCode(x);
  return btoa(s);
};
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}

const cookieValue = req => {
  const cookie = req.headers.get('cookie') || '';
  const part = cookie.split(';').map(v => v.trim()).find(v => v.startsWith('sp_admin_session='));
  return part ? part.slice(part.indexOf('=') + 1) : '';
};

async function sessionCookie(env) {
  const row = await env.DB.prepare('SELECT password_hash FROM sp_admin WHERE id=1').first();
  if (!row) return '';
  const nonce = crypto.randomUUID();
  const data = `${Date.now()}.${nonce}`;
  const sig = hex(await hmac(row.password_hash, data));
  return `sp_admin_session=${encodeURIComponent(`${data}.${sig}`)}; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=604800`;
}

async function isAdmin(req, env) {
  if (env.ADMIN_KEY && req.headers.get('x-admin-key') === env.ADMIN_KEY) return true;
  const row = await env.DB.prepare('SELECT password_hash FROM sp_admin WHERE id=1').first();
  if (!row) return false;
  let decoded = '';
  try { decoded = decodeURIComponent(cookieValue(req)); } catch (e) { return false; }
  const parts = decoded.split('.');
  if (parts.length !== 3) return false;
  const [ts, nonce, sig] = parts;
  if (!/^\d+$/.test(ts) || !nonce) return false;
  if (Date.now() - Number(ts) > 7 * 24 * 60 * 60 * 1000) return false;
  const expected = hex(await hmac(row.password_hash, `${ts}.${nonce}`));
  return sig === expected;
}
const tg = (token, method, body) => fetch(`https://api.telegram.org/bot${token}/${method}`,
  { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
const openBtn = (origin, bot) => ({ inline_keyboard: [[{ text: '🆘 Open Help / support', web_app: { url: `${origin}/?bot=${bot.id}` } }]] });

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), p = url.pathname;
    try {
      if (p.startsWith('/admin/') || p.startsWith('/api/') || p.startsWith('/dl/')) await init(env);
      if (p.startsWith('/dl/')) return await download(env, p);
      if (p.startsWith('/admin/')) return await admin(req, env, url);
      if (p.startsWith('/api/')) return await api(req, env, ctx, url);
    } catch (e) { return J({ error: 'Server error' }, 500); }
    const f = FILES[p === '/index.html' ? '/' : p];
    if (f) return new Response(f[1], { headers: { 'content-type': f[0], 'cache-control': 'no-cache' } });
    return new Response('Not found', { status: 404 });
  }
};

const imgSig = async (env, id) => hex(await hmac(env.ADMIN_KEY, 'img:' + id)).slice(0, 32);
async function download(env, p) {
  const [, , id, sig] = p.split('/');
  if (!env.ADMIN_KEY || !sig || sig !== await imgSig(env, id)) return new Response('Not found', { status: 404 });
  const r = await env.DB.prepare('SELECT data FROM sp_imgs WHERE id=?').bind(id).first();
  const m = r && /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(r.data);
  if (!m) return new Response('Not found', { status: 404 });
  const bin = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0));
  return new Response(bin, { headers: { 'content-type': m[1], 'content-disposition': `attachment; filename="screenshot-${id}.${m[1].split('/')[1].replace('jpeg', 'jpg')}"`, 'cache-control': 'private, max-age=3600' } });
}

async function admin(req, env, url) {
  const path = url.pathname;
  if (path === '/admin/status' && req.method === 'GET') {
    const row = await env.DB.prepare('SELECT id FROM sp_admin LIMIT 1').first();
    return J({ setup_required: !row });
  }
  if (path === '/admin/setup' && req.method === 'POST') {
    const existing = await env.DB.prepare('SELECT id FROM sp_admin LIMIT 1').first();
    if (existing) return J({ error: 'Password is already set.' }, 400);
    const b = await req.json().catch(() => ({}));
    const password = String(b.password || '');
    if (password.length < 8) return J({ error: 'Password must be at least 8 characters.' }, 400);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, base, 256);
    await env.DB.prepare('INSERT INTO sp_admin(id,password_hash,salt) VALUES(1,?,?)').bind(hex(new Uint8Array(bits)), b64(salt)).run();
    const cookie = await sessionCookie(env);
    return J({ ok: true }, 200, cookie ? { 'set-cookie': cookie } : {});
  }
  if (path === '/admin/login' && req.method === 'POST') {
    const row = await env.DB.prepare('SELECT password_hash,salt FROM sp_admin WHERE id=1').first();
    if (!row) return J({ error: 'Set up your password first.' }, 400);
    const b = await req.json().catch(() => ({}));
    const password = String(b.password || '');
    const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const salt = b64u(row.salt);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, base, 256);
    if (hex(new Uint8Array(bits)) !== row.password_hash) return J({ error: 'Wrong password.' }, 401);
    const cookie = await sessionCookie(env);
    return J({ ok: true }, 200, cookie ? { 'set-cookie': cookie } : {});
  }
  if (path === '/admin/logout' && req.method === 'POST') {
    return J({ ok: true }, 200, { 'set-cookie': 'sp_admin_session=; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=0' });
  }
  if (!(await isAdmin(req, env))) return J({ error: 'Please log in.' }, 401);
  if (req.method === 'GET' && path === '/admin/bots') {
    const r = await env.DB.prepare('SELECT id,owner_id,channel,msgs_on FROM sp_bots ORDER BY id').all();
    return J({ bots: r.results });
  }
  if (path === '/admin/bots/delete' && req.method === 'POST') {
    const b = await req.json().catch(() => ({}));
    const id = String(b.id || '').trim();
    if (!id) return J({ error: 'Bot ID is required.' }, 400);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sp_msgs WHERE bot_id=?').bind(id),
      env.DB.prepare('DELETE FROM sp_imgs WHERE bot_id=?').bind(id),
      env.DB.prepare('DELETE FROM sp_tasks WHERE bot_id=?').bind(id),
      env.DB.prepare('DELETE FROM sp_users WHERE bot_id=?').bind(id),
      env.DB.prepare('DELETE FROM sp_bots WHERE id=?').bind(id)
    ]);
    return J({ ok: true });
  }
  if (path !== '/admin/bots') return J({ error: 'Not found' }, 404);
  if (req.method !== 'POST') return J({ error: 'Method not allowed.' }, 405);
  const b = await req.json().catch(() => ({}));
  if (!b.token || !b.owner_id) return J({ error: 'Token and owner ID are required' }, 400);
  const id = String(b.token).split(':')[0];
  await env.DB.prepare(`INSERT INTO sp_bots(id,token,owner_id,channel) VALUES(?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET token=excluded.token, owner_id=excluded.owner_id, channel=CASE WHEN excluded.channel<>'' THEN excluded.channel ELSE sp_bots.channel END`)
    .bind(id, b.token, String(b.owner_id), b.channel || '').run();
  const link = `${url.origin}/?bot=${id}`;
  return J({ bot_id: id, webapp_url: link, keyboard_button: { text: '🆘 Help / support', web_app: { url: link } } });
}

async function auth(req, env) {
  const bot = await env.DB.prepare('SELECT * FROM sp_bots WHERE id=?').bind(req.headers.get('x-bot') || '').first();
  if (!bot) return { err: J({ error: 'This bot is not registered for support.' }, 404) };
  let uid = '', name = '', un = '';
  // 1) Normal Telegram login data (menu button / inline button launches)
  const p = new URLSearchParams(req.headers.get('x-init-data') || '');
  const hash = p.get('hash'); p.delete('hash');
  if (hash) {
    const str = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
    const calc = hex(await hmac(await hmac('WebAppData', bot.token), str));
    if (hash === calc && Date.now() / 1000 - Number(p.get('auth_date')) <= 86400) {
      const u = JSON.parse(p.get('user') || '{}');
      uid = String(u.id); un = u.username || '';
      name = [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || 'User';
    }
  }
  // 2) Keyboard-button launch: the bot adds a signed uid to the link
  if (!uid) {
    const kuid = req.headers.get('x-uid') || '', ksig = req.headers.get('x-sig') || '';
    if (env.KB_SECRET && /^\d{3,15}$/.test(kuid) && ksig && ksig === hex(await hmac(env.KB_SECRET, `${bot.id}:${kuid}`))) uid = kuid;
  }
  if (!uid) return { err: J({ error: 'Please open this from the bot in Telegram.' }, 401) };
  let row = await env.DB.prepare('SELECT * FROM sp_users WHERE bot_id=? AND user_id=?').bind(bot.id, uid).first();
  if (!name && (!row || String(row.name).startsWith('User '))) {
    try {
      const r = await (await fetch(`https://api.telegram.org/bot${bot.token}/getChat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: uid }) })).json();
      if (r.ok) { un = r.result.username || ''; name = [r.result.first_name, r.result.last_name].filter(Boolean).join(' ') || un || 'User'; }
    } catch (e) {}
  }
  if (!name) { name = row ? row.name : 'User'; un = row ? row.username || '' : ''; }
  if (!row) {
    row = { name, username: un, joined: Date.now(), banned: 0 };
    await env.DB.prepare('INSERT INTO sp_users(bot_id,user_id,name,username,joined) VALUES(?,?,?,?,?)').bind(bot.id, uid, name, un, row.joined).run();
  } else if (row.name !== name || row.username !== un || row.joined == null) {
    if (row.joined == null) row.joined = Date.now();
    await env.DB.prepare('UPDATE sp_users SET name=?,username=?,joined=? WHERE bot_id=? AND user_id=?').bind(name, un, row.joined, bot.id, uid).run();
  }
  return {
    bot, uid, name: row.display_name == null ? name : row.display_name,
    username: row.display_username == null ? un : row.display_username,
    joined: row.joined, banned: !!row.banned, owner: uid === bot.owner_id
  };
}

async function api(req, env, ctx, url) {
  const a = await auth(req, env);
  if (a.err) return a.err;
  const { bot, uid } = a, DB = env.DB, m = req.method;
  const seg = url.pathname.split('/').slice(2);
  const body = m === 'POST' ? await req.json().catch(() => ({})) : {};
  const msgsOf = async (u) => (await DB.prepare(`SELECT m.id,m.from_owner,m.text,m.img,m.ts,m.read_owner,m.seen,m.edited,m.rx_u,m.rx_o,m.reply_to,
    p.text AS reply_text,p.img AS reply_img,p.from_owner AS reply_from_owner
    FROM sp_msgs m LEFT JOIN sp_msgs p ON p.id=m.reply_to AND p.bot_id=m.bot_id AND p.user_id=m.user_id
    WHERE m.bot_id=? AND m.user_id=? ORDER BY m.id`).bind(bot.id, u).all()).results;

  // Save one message (text and/or screenshot) into a conversation.
  async function save(convUid, fromOwner) {
    const text = String(body.text || '').trim().slice(0, 2000);
    const replyTo = Number(body.reply_to) || 0;
    if (replyTo && !(await DB.prepare('SELECT id FROM sp_msgs WHERE id=? AND bot_id=? AND user_id=?').bind(replyTo, bot.id, convUid).first())) return J({ error: 'The message you are replying to no longer exists.' }, 400);
    let imgId = 0;
    if (body.img) {
      if (typeof body.img !== 'string' || body.img.length > 450000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(body.img)) return J({ error: 'Screenshot is invalid or too large.' }, 400);
      imgId = (await DB.prepare('INSERT INTO sp_imgs(bot_id,user_id,data) VALUES(?,?,?)').bind(bot.id, convUid, body.img).run()).meta.last_row_id;
    }
    if (!text && !imgId) return J({ error: 'Empty message' }, 400);
    await DB.prepare('INSERT INTO sp_msgs(bot_id,user_id,from_owner,text,img,ts,read_owner,reply_to) VALUES(?,?,?,?,?,?,?,?)').bind(bot.id, convUid, fromOwner, text, imgId, Date.now(), fromOwner, replyTo).run();
    ctx.waitUntil(tg(bot.token, 'sendMessage', fromOwner
      ? { chat_id: convUid, text: '<b>New Messages Received From Owner Check Now ✓</b>', parse_mode: 'HTML' }
      : { chat_id: bot.owner_id, text: `<b>New Messages Received From <a href="tg://user?id=${uid}">${escH(a.name)}</a> Check Now ✓</b>`, parse_mode: 'HTML' }));
    return J({ ok: true });
  }

  if (seg[0] === 'me') return J({ role: a.owner ? 'owner' : 'user', name: a.name, username: a.username, id: uid, owner_id: bot.owner_id, joined: a.joined, banned: a.banned, channel: bot.channel, msgs_on: bot.msgs_on !== 0 });

  if (seg[0] === 'profile' && m === 'POST') {
    if (a.owner) return J({ error: 'The owner profile cannot be edited here.' }, 403);
    const name = String(body.name || '').trim();
    const username = String(body.username || '').trim().replace(/^@/, '');
    if (!name || name.length > 64) return J({ error: 'Name must be between 1 and 64 characters.' }, 400);
    if (username.length > 32 || !/^[A-Za-z0-9_]*$/.test(username)) return J({ error: 'Username can contain only letters, numbers, and underscores (up to 32 characters).' }, 400);
    await DB.prepare('UPDATE sp_users SET display_name=?,display_username=? WHERE bot_id=? AND user_id=?').bind(name, username, bot.id, uid).run();
    return J({ name, username });
  }

  if (seg[0] === 'messages') {
    if (m === 'GET') {
      await DB.prepare('UPDATE sp_msgs SET seen=1 WHERE bot_id=? AND user_id=? AND from_owner=1 AND seen=0').bind(bot.id, uid).run();
      return J({ messages: await msgsOf(uid), on: bot.msgs_on !== 0 });
    }
    if (a.banned) return J({ error: 'You have been blocked from support.' }, 403);
    if (bot.msgs_on === 0) return J({ error: 'Messages is not Allowed 🚫' }, 403);
    if (a.owner) return J({ error: 'Owner cannot send here' }, 400);
    return save(uid, 0);
  }
  if (seg[0] === 'img') {
    const r = await DB.prepare('SELECT user_id,data FROM sp_imgs WHERE id=? AND bot_id=?').bind(seg[1], bot.id).first();
    if (!r || (!a.owner && r.user_id !== uid)) return J({ error: 'Not found' }, 404);
    return J({ data: r.data, url: `${url.origin}/dl/${seg[1]}/${await imgSig(env, seg[1])}` });
  }
  if (seg[0] === 'avatar' && m === 'GET') {
    const target = String(seg[1] || '');
    if (!/^\d{3,15}$/.test(target)) return J({ error: 'Profile not found.' }, 404);
    if (!a.owner && target !== uid && target !== bot.owner_id) return J({ error: 'Not allowed.' }, 403);
    if (a.owner && target !== bot.owner_id && !(await DB.prepare('SELECT user_id FROM sp_users WHERE bot_id=? AND user_id=?').bind(bot.id, target).first())) return J({ error: 'Profile not found.' }, 404);
    try {
      const photosRes = await fetch(`https://api.telegram.org/bot${bot.token}/getUserProfilePhotos?user_id=${target}&limit=1`);
      const photos = await photosRes.json();
      const sizes = photos.ok && photos.result.photos && photos.result.photos[0];
      if (!sizes || !sizes.length) return J({ data: '' });
      const photo = sizes.reduce((best, item) => item.width * item.height > best.width * best.height ? item : best);
      const fileRes = await fetch(`https://api.telegram.org/bot${bot.token}/getFile?file_id=${encodeURIComponent(photo.file_id)}`, { method: 'POST' });
      const file = await fileRes.json();
      if (!file.ok || !file.result.file_path) return J({ data: '' });
      const imageRes = await fetch(`https://api.telegram.org/file/bot${bot.token}/${file.result.file_path}`);
      if (!imageRes.ok) return J({ data: '' });
      const bytes = new Uint8Array(await imageRes.arrayBuffer());
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return J({ data: `data:image/jpeg;base64,${btoa(binary)}` });
    } catch (e) { return J({ data: '' }); }
  }

  if (seg[0] === 'tasks' && m === 'GET') return J({ tasks: (await DB.prepare('SELECT id,name,amount,link FROM sp_tasks WHERE bot_id=? ORDER BY id DESC').bind(bot.id).all()).results });

  if (seg[0] === 'msg' && m === 'POST') {
    const row = await DB.prepare('SELECT * FROM sp_msgs WHERE id=? AND bot_id=?').bind(seg[1], bot.id).first();
    if (!row) return J({ error: 'Message not found.' }, 404);
    if (seg[2] === 'react') {
      if (!a.owner && (row.user_id !== uid || a.banned)) return J({ error: 'Not allowed.' }, 403);
      const e = String(body.emoji || ''), col = a.owner ? 'rx_o' : 'rx_u';
      if (!['👍', '❤️', '😂', '😮', '😢', '🙏'].includes(e)) return J({ error: 'Invalid reaction.' }, 400);
      await DB.prepare(`UPDATE sp_msgs SET ${col}=? WHERE id=?`).bind(row[col] === e ? '' : e, row.id).run();
      return J({ ok: true });
    }
    if (seg[2] === 'edit') {
      const t = String(body.text || '').trim().slice(0, 2000);
      if (!t && !row.img) return J({ error: 'Message cannot be empty.' }, 400);
      const ok = a.owner ? row.from_owner === 1 : (row.user_id === uid && row.from_owner === 0 && !row.read_owner && !a.banned);
      if (!ok) return J({ error: a.owner ? 'You can only edit your own messages.' : 'The admin has already seen this message, so it cannot be edited.' }, 403);
      await DB.prepare('UPDATE sp_msgs SET text=?,edited=1 WHERE id=?').bind(t, row.id).run();
      return J({ ok: true });
    }
    if (seg[2] === 'delete') {
      if (!a.owner) return J({ error: 'Owner only' }, 403);
      await DB.prepare('DELETE FROM sp_msgs WHERE id=?').bind(row.id).run();
      if (row.img) await DB.prepare('DELETE FROM sp_imgs WHERE id=?').bind(row.img).run();
      return J({ ok: true });
    }
  }

  if (!a.owner) return J({ error: 'Owner only' }, 403);

  if (seg[0] === 'tasks' && m === 'POST' && !seg[1]) {
    const name = String(body.name || '').trim().slice(0, 60), amount = Math.round(Number(body.amount) * 100) / 100, link = String(body.link || '').trim();
    if (!name) return J({ error: 'Enter the task name.' }, 400);
    if (!(amount > 0 && amount <= 10000000)) return J({ error: 'Enter a valid reward amount.' }, 400);
    if (!/^https:\/\/\S+$/.test(link) || link.length > 500) return J({ error: 'Link must start with https://' }, 400);
    await DB.prepare('INSERT INTO sp_tasks(bot_id,name,amount,link,ts) VALUES(?,?,?,?,?)').bind(bot.id, name, amount, link, Date.now()).run();
    return J({ ok: true });
  }
  if (seg[0] === 'tasks' && seg[2] === 'delete') {
    await DB.prepare('DELETE FROM sp_tasks WHERE id=? AND bot_id=?').bind(seg[1], bot.id).run();
    return J({ ok: true });
  }

  if (seg[0] === 'toggle') {
    await DB.prepare('UPDATE sp_bots SET msgs_on=? WHERE id=?').bind(body.on ? 1 : 0, bot.id).run();
    return J({ ok: true });
  }

  if (seg[0] === 'broadcast') {
    const text = String(body.text || '').trim().slice(0, 2000);
    if (!text) return J({ error: 'Write a message first.' }, 400);
    const cond = 'bot_id=? AND banned=0 AND user_id<>?';
    const total = (await DB.prepare(`SELECT COUNT(*) c FROM sp_users WHERE ${cond}`).bind(bot.id, bot.owner_id).first()).c;
    if (body.first) await DB.prepare(`INSERT INTO sp_msgs(bot_id,user_id,from_owner,text,img,ts,read_owner,seen) SELECT bot_id,user_id,1,?,0,?,1,0 FROM sp_users WHERE ${cond}`).bind(text, Date.now(), bot.id, bot.owner_id).run();
    const off = Math.max(0, Number(body.offset) || 0);
    const rows = (await DB.prepare(`SELECT user_id FROM sp_users WHERE ${cond} ORDER BY user_id LIMIT 30 OFFSET ?`).bind(bot.id, bot.owner_id, off).all()).results;
    await Promise.all(rows.map(r => tg(bot.token, 'sendMessage', { chat_id: r.user_id, text: '<b>New Messages Received From Owner Check Now ✓</b>', parse_mode: 'HTML' })));
    return J({ total, next: off + rows.length });
  }

  if (seg[0] === 'threads' && !seg[1]) {
    const r = await DB.prepare(`SELECT u.user_id, COALESCE(u.display_name,u.name) AS name,
      COALESCE(u.display_username,u.username) AS username, u.banned,
      (SELECT text FROM sp_msgs x WHERE x.bot_id=u.bot_id AND x.user_id=u.user_id ORDER BY id DESC LIMIT 1) AS last,
      (SELECT img FROM sp_msgs x WHERE x.bot_id=u.bot_id AND x.user_id=u.user_id ORDER BY id DESC LIMIT 1) AS last_img,
      (SELECT ts FROM sp_msgs x WHERE x.bot_id=u.bot_id AND x.user_id=u.user_id ORDER BY id DESC LIMIT 1) AS last_ts,
      (SELECT from_owner FROM sp_msgs x WHERE x.bot_id=u.bot_id AND x.user_id=u.user_id ORDER BY id DESC LIMIT 1) AS last_from_owner,
      (SELECT COUNT(*) FROM sp_msgs x WHERE x.bot_id=u.bot_id AND x.user_id=u.user_id AND x.from_owner=0 AND x.read_owner=0) AS unread,
      (SELECT MAX(id) FROM sp_msgs x WHERE x.bot_id=u.bot_id AND x.user_id=u.user_id) AS lastid
      FROM sp_users u WHERE u.bot_id=? AND u.user_id<>? ORDER BY lastid DESC, u.joined DESC`).bind(bot.id, bot.owner_id).all();
    return J({ threads: r.results });
  }
  if (seg[0] === 'threads' && seg[1] && !seg[2]) {
    await DB.prepare('UPDATE sp_msgs SET read_owner=1 WHERE bot_id=? AND user_id=? AND from_owner=0 AND read_owner=0').bind(bot.id, seg[1]).run();
    const u = await DB.prepare('SELECT user_id,COALESCE(display_name,name) AS name,COALESCE(display_username,username) AS username,joined,banned FROM sp_users WHERE bot_id=? AND user_id=?').bind(bot.id, seg[1]).first();
    return J({ user: u || { user_id: seg[1], name: 'User', username: '', joined: null, banned: 0 }, messages: await msgsOf(seg[1]) });
  }
  if (seg[0] === 'threads' && seg[2] === 'reply') return save(seg[1], 1);

  if (seg[0] === 'bans' && m === 'GET') {
    const r = await DB.prepare('SELECT user_id,COALESCE(display_name,name) AS name,COALESCE(display_username,username) AS username FROM sp_users WHERE bot_id=? AND banned=1 ORDER BY COALESCE(display_name,name)').bind(bot.id).all();
    const total = (await DB.prepare('SELECT COUNT(*) c FROM sp_users WHERE bot_id=? AND banned=0 AND user_id<>?').bind(bot.id, bot.owner_id).first()).c;
    return J({ bans: r.results, total });
  }
  if (seg[0] === 'ban') {
    const id = String(body.id || '').trim();
    if (!/^\d{5,15}$/.test(id)) return J({ error: 'Enter a valid numeric user ID.' }, 400);
    if (id === bot.owner_id) return J({ error: 'You cannot ban the owner.' }, 400);
    await DB.prepare(`INSERT INTO sp_users(bot_id,user_id,name,username,joined,banned) VALUES(?,?,?,?,?,1)
      ON CONFLICT(bot_id,user_id) DO UPDATE SET banned=1`).bind(bot.id, id, 'User ' + id, '', Date.now()).run();
    return J({ ok: true });
  }
  if (seg[0] === 'unban') {
    await DB.prepare('UPDATE sp_users SET banned=0 WHERE bot_id=? AND user_id=?').bind(bot.id, String(body.id || '')).run();
    return J({ ok: true });
  }
  if (seg[0] === 'settings') {
    const ch = String(body.channel || '').trim();
    if (ch && !/^https:\/\//.test(ch)) return J({ error: 'Link must start with https://' }, 400);
    await DB.prepare('UPDATE sp_bots SET channel=? WHERE id=?').bind(ch, bot.id).run();
    return J({ ok: true });
  }
  return J({ error: 'Not found' }, 404);
}

// END OF FILE
            
