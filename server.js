// ShowTime backend: Express + JSON file storage + HS256 JWT (no other dependencies).
const express = require('express'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const PORT = process.env.PORT || 3000, SECRET = process.env.JWT_SECRET || 'change-me-in-production';
const DB_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
if (process.env.NODE_ENV === 'production' && SECRET === 'change-me-in-production') { console.error('Set JWT_SECRET before running in production.'); process.exit(1); }
const db = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : { users: {}, bookings: [], reviews: [] };
const save = () => fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 1));
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const sign = u => { const h = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: u, exp: Date.now() + 7 * 864e5 });
  return h + '.' + crypto.createHmac('sha256', SECRET).update(h).digest('base64url'); };
const verify = t => { const [h, p, s] = (t || '').split('.');
  if (!s || crypto.createHmac('sha256', SECRET).update(h + '.' + p).digest('base64url') !== s) return null;
  const d = JSON.parse(Buffer.from(p, 'base64url')); return d.exp > Date.now() ? d.sub : null; };
const norm = v => { v = String(v || '').trim(); return v.includes('@') ? v.toLowerCase() : v.replace(/\D/g, '').slice(-10); };
const okId = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || /^[6-9]\d{9}$/.test(v);
const hash = (pw, salt) => crypto.pbkdf2Sync(pw, salt, 100000, 32, 'sha256').toString('hex');
const EVENTS = [
 ['s1','Pushpa 2: The Rule (IMAX 2D)','movie','Alaka Talkies, Pune',240,320,20],['s2','Diljit Dosanjh: Dil-Luminati Live','concert','MCA Stadium Arena, Pune',1800,3200,120],
 ['s3','Karan Aujla: It Was All A Dream','concert','Mahalunge Arena, Pune',1500,2600,100],['s4','Arijit Singh: Live in Concert','concert','Balewadi Sports Complex, Pune',2000,3500,130],
 ['s5','AP Dhillon: Live Tour','concert','Mahalunge Arena, Pune',1600,2800,110],['s6','Stree 2: Sarkate Ka Aatank','movie','Alaka Talkies, Pune',200,280,20],
 ['s7','Kalki 2898 AD (3D)','movie','City Pride Kothrud, Pune',260,340,20],['s8','Zakir Khan: Live Standup','theater','Bal Gandharva Rang Mandir, Pune',900,1400,60]
].map(([id, title, cat, venue, std, vip, fee]) => ({ id, title, cat, venue, std, vip, fee }));
const hits = new Map(), otps = new Map();
const limited = k => { const n = (hits.get(k) || 0) + 1; hits.set(k, n); setTimeout(() => hits.delete(k), 6e4); return n > 8; };
const app = express(); app.use(express.json({ limit: '50kb' }));
const auth = (req, res, next) => { const u = verify((req.headers.authorization || '').slice(7));
  if (!u || !db.users[u]) return res.status(401).json({ error: 'Please sign in again' }); req.uid = u; next(); };
const out = (id, u) => ({ token: sign(id), user: { name: u.name } });
app.get('/api/health', (_, res) => res.json({ app: 'showtime', ok: true }));
app.post('/api/signup', (req, res) => { const { name, identifier, password } = req.body, id = norm(identifier);
  if (!name || name.trim().length < 2 || !okId(id) || String(password || '').length < 6) return res.status(400).json({ error: 'Check your name, email or mobile and password (6+ characters)' });
  if (db.users[id]) return res.status(409).json({ error: 'That email or number already has an account. Try signing in.' });
  const salt = crypto.randomBytes(16).toString('hex'); db.users[id] = { name: name.trim().slice(0, 60), salt, hash: hash(password, salt) }; save(); res.json(out(id, db.users[id])); });
app.post('/api/login', (req, res) => { const id = norm(req.body.identifier);
  if (limited('l' + req.ip + id)) return res.status(429).json({ error: 'Too many attempts. Try again in a minute.' });
  const u = db.users[id]; if (!u || hash(String(req.body.password || ''), u.salt) !== u.hash) return res.status(401).json({ error: 'Incorrect email, number or password' }); res.json(out(id, u)); });
app.post('/api/otp/send', (req, res) => { const id = norm(req.body.identifier); if (!okId(id)) return res.status(400).json({ error: 'Enter a valid email or mobile number' });
  const code = String(crypto.randomInt(1000, 10000)); otps.set(id, { code, exp: Date.now() + 3e5 });
  res.json({ sent: true, devCode: process.env.NODE_ENV === 'production' ? undefined : code }); }); // plug an SMS/email provider in here
app.post('/api/otp/verify', (req, res) => { const id = norm(req.body.identifier), o = otps.get(id), u = db.users[id];
  if (!o || o.exp < Date.now() || o.code !== String(req.body.code) || !u) return res.status(401).json({ error: 'That code is not right' }); otps.delete(id); res.json(out(id, u)); });
app.get('/api/events', (_, res) => res.json(EVENTS));
app.get('/api/events/:id/seats', (req, res) => res.json({ sold: db.bookings.filter(b => b.showId === req.params.id).flatMap(b => b.seats) }));
app.post('/api/bookings', auth, (req, res) => { const { ticketId, showId, seats, paid, name, mode } = req.body;
  if (!EVENTS.some(e => e.id === showId) || !Array.isArray(seats) || !seats.length || seats.length > 10 || !seats.every(s => /^[A-E][1-8]$/.test(s))) return res.status(400).json({ error: 'Invalid booking' });
  const taken = new Set(db.bookings.filter(b => b.showId === showId).flatMap(b => b.seats));
  if (seats.some(s => taken.has(s))) return res.status(409).json({ error: 'One of those seats was just booked by someone else' }); // atomic: Node runs this block without interruption
  const b = { id: String(ticketId).slice(0, 30), user: req.uid, showId, seats, paid: +paid || 0, name: String(name || '').slice(0, 60), mode: String(mode || '').slice(0, 200), at: Date.now() };
  db.bookings.push(b); save(); res.status(201).json(b); });
app.get('/api/tickets', auth, (req, res) => res.json(db.bookings.filter(b => b.user === req.uid)));
app.post('/api/reviews', auth, (req, res) => { const t = db.bookings.find(b => b.id === req.body.ticketId && b.user === req.uid);
  if (!t) return res.status(403).json({ error: 'Review needs a ticket you own' });
  const r = { ticketId: t.id, showId: t.showId, rate: Math.min(5, Math.max(1, +req.body.rate || 5)), text: String(req.body.text || '').slice(0, 800), spoiler: !!req.body.spoiler }; db.reviews.push(r); save(); res.status(201).json(r); });
app.get('/api/reviews', (_, res) => res.json(db.reviews));
app.use(express.static(path.join(__dirname, 'public')));
app.listen(PORT, () => console.log('ShowTime running on http://localhost:' + PORT));
