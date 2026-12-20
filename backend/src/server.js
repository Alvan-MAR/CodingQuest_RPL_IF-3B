const fs = require('fs');
const path = require('path');
const repoRoot = path.resolve(__dirname, '../..');
require('dotenv').config({ path: path.join(repoRoot, '.env') });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');

const { initDatabase, getPool, getStorageMode } = require('./config/db');
const { initFirebase, isFirebaseEnabled, syncProgressToFirebase, syncLeaderboardToFirebase } = require('./config/firebase');
const { signToken, requireAuth, requireRole } = require('./middleware/auth');
const { calculateStarsAndScore, updateDailyStreak, getEligibleBadgeCodes } = require('./utils/gamification');
const mem = require('./store/memoryStore');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const BCRYPT_ROUNDS = Math.max(10, Number(process.env.BCRYPT_ROUNDS || 10));

// CSP dimatikan agar Tailwind CDN & Google Fonts di index.html Rendra tidak diblokir
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '1mb' }));

// Hanya folder frontend/ yang diekspos statis (.env & backend/ tetap aman)
app.use('/frontend', express.static(path.join(repoRoot, 'frontend')));

const sanitizeUser = (u) => ({
  id: u.id, full_name: u.full_name, username: u.username, email: u.email,
  role: u.role, facilitator_id: u.facilitator_id, total_score: u.total_score,
  current_streak: u.current_streak, longest_streak: u.longest_streak,
  last_active_date: u.last_active_date, created_at: u.created_at
});

const makeSlug = (num, title) =>
  `level-${num}-${String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 45) || 'misi'}`;

// Root '/': kirim index.html Rendra + sisip tombol melayang ke /integrasi tanpa mengedit file Git Rendra
app.get('/', (_req, res) => {
  const rendraIndex = path.join(repoRoot, 'frontend', 'src', 'index.html');
  const bridgePage = path.join(repoRoot, 'frontend/integrasi.html');
  if (!fs.existsSync(rendraIndex)) {
    return fs.existsSync(bridgePage)
      ? res.sendFile(bridgePage)
      : res.send('<h1>CodingQuest API Aktif</h1><p>Merge branch feat/ui-pages dulu agar index.html muncul di sini.</p>');
  }
  const html = fs.readFileSync(rendraIndex, 'utf8');
  const floatingBtn = `
<a href="/integrasi" style="position:fixed;bottom:18px;right:18px;z-index:99999;background:#4F46E5;color:#fff;font-family:'Plus Jakarta Sans',sans-serif;font-weight:700;font-size:13px;padding:10px 16px;border-radius:9999px;text-decoration:none;box-shadow:0 8px 24px rgba(79,70,229,0.4);display:inline-flex;align-items:center;gap:8px;border:2px solid #fff;">
  <span>Mode Integrasi Live (API &amp; Blockly)</span>
  <span>&rarr;</span>
</a>
</body>`;
  const patched = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, floatingBtn) : html + floatingBtn;
  return res.type('html').send(patched);
});

app.get('/integrasi', (_req, res) => {
  const bridgePage = path.join(repoRoot, 'frontend/integrasi.html');
  if (!fs.existsSync(bridgePage)) {
    return res.status(404).send('frontend/integrasi.html belum ditemukan.');
  }
  return res.sendFile(bridgePage);
});

// Endpoint integrasi langsung ke file Kawan (feat/blockly-quest)
app.get('/api/quests-file', (_req, res) => {
  const p = path.join(repoRoot, 'frontend/src/quests/levels.json');
  if (!fs.existsSync(p)) {
    return res.status(404).json({ success: false, message: 'frontend/src/quests/levels.json belum ada (pastikan branch feat/blockly-quest sudah di-merge ke dev).' });
  }
  try {
    return res.json({ success: true, source: 'frontend/src/quests/levels.json', data: JSON.parse(fs.readFileSync(p, 'utf8')) });
  } catch (err) {
    return res.status(500).json({ success: false, message: `Format levels.json tidak valid: ${err.message}` });
  }
});

app.get('/api/kurikulum-file', (_req, res) => {
  const p = path.join(repoRoot, 'frontend/src/quests/testing_dan_kurikulum.md');
  if (!fs.existsSync(p)) {
    return res.status(404).json({ success: false, message: 'testing_dan_kurikulum.md belum ditemukan.' });
  }
  return res.json({ success: true, source: 'frontend/src/quests/testing_dan_kurikulum.md', content: fs.readFileSync(p, 'utf8') });
});

async function computeLeaderboard(period = 'all') {
  const norm = ['weekly', 'monthly', 'all'].includes(period) ? period : 'all';
  if (getStorageMode() === 'postgres') {
    const pool = getPool();
    if (norm === 'all') {
      const r = await pool.query(`
        SELECT u.id AS user_id, u.username, u.full_name, u.role, u.total_score AS score,
               COALESCE(SUM(up.best_stars), 0)::int AS stars, u.current_streak
        FROM users u LEFT JOIN user_progress up ON up.user_id = u.id
        WHERE u.role IN ('siswa_sd','siswa_smp')
        GROUP BY u.id ORDER BY u.total_score DESC, stars DESC, u.username ASC`);
      return r.rows.map((row, i) => ({ rank: i + 1, ...row }));
    }
    const interval = norm === 'weekly' ? '7 days' : '30 days';
    const r = await pool.query(`
      SELECT u.id AS user_id, u.username, u.full_name, u.role,
             COALESCE(SUM(sh.score_earned), 0)::int AS score,
             COALESCE(SUM(sh.stars_earned), 0)::int AS stars, u.current_streak
      FROM users u LEFT JOIN score_history sh ON sh.user_id = u.id AND sh.recorded_at >= NOW() - $1::interval
      WHERE u.role IN ('siswa_sd','siswa_smp')
      GROUP BY u.id ORDER BY score DESC, stars DESC, u.username ASC`, [interval]);
    return r.rows.map((row, i) => ({ rank: i + 1, ...row }));
  }

  const cutoff = norm === 'weekly' ? Date.now() - 7 * 86400000 : norm === 'monthly' ? Date.now() - 30 * 86400000 : null;
  const rows = mem.users.filter((u) => u.role === 'siswa_sd' || u.role === 'siswa_smp').map((u) => {
    if (norm === 'all') {
      const stars = mem.userProgress.filter((p) => p.user_id === u.id).reduce((a, p) => a + p.best_stars, 0);
      return { user_id: u.id, username: u.username, full_name: u.full_name, role: u.role, score: u.total_score, stars, current_streak: u.current_streak };
    }
    const hist = mem.scoreHistory.filter((h) => h.user_id === u.id && new Date(h.recorded_at).getTime() >= cutoff);
    return { user_id: u.id, username: u.username, full_name: u.full_name, role: u.role, score: hist.reduce((a, h) => a + h.score_earned, 0), stars: hist.reduce((a, h) => a + h.stars_earned, 0), current_streak: u.current_streak };
  });
  rows.sort((a, b) => b.score - a.score || b.stars - a.stars || a.username.localeCompare(b.username));
  return rows.map((row, i) => ({ rank: i + 1, ...row }));
}

app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    service: 'CodingQuest REST API & Integrator',
    storage_mode: getStorageMode(),
    firebase_realtime: isFirebaseEnabled(),
    rendra_ui_found: fs.existsSync(path.join(repoRoot, 'frontend', 'src', 'index.html')),
    kawan_levels_found: fs.existsSync(path.join(repoRoot, 'frontend/src/quests/levels.json')),
    kawan_blockly_found: fs.existsSync(path.join(repoRoot, 'frontend/src/blockly/BlocklySandbox.jsx')),
    timestamp: new Date().toISOString()
  });
});

// Auth FR-01
app.post('/api/auth/register', async (req, res, next) => {
  try {
    const { full_name, username, email, password, role } = req.body || {};
    if (!full_name || !username || !email || !password || !role) {
      return res.status(400).json({ success: false, message: 'Semua kolom wajib diisi.' });
    }
    if (!['siswa_sd', 'siswa_smp', 'fasilitator'].includes(role)) {
      return res.status(403).json({ success: false, message: 'Peran registrasi publik tidak diizinkan.' });
    }
    if (String(password).length < 6) return res.status(400).json({ success: false, message: 'Password minimal 6 karakter.' });
    const cu = String(username).trim().toLowerCase();
    const ce = String(email).trim().toLowerCase();
    const hash = await bcrypt.hash(String(password), BCRYPT_ROUNDS);
    const facId = role === 'fasilitator' ? null : 2;

    if (getStorageMode() === 'postgres') {
      const pool = getPool();
      const dup = await pool.query('SELECT id FROM users WHERE LOWER(email)=$1 OR LOWER(username)=$2', [ce, cu]);
      if (dup.rowCount > 0) return res.status(409).json({ success: false, message: 'Email atau username sudah dipakai.' });
      const r = await pool.query(
        'INSERT INTO users (full_name,username,email,password_hash,role,facilitator_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
        [String(full_name).trim(), cu, ce, hash, role, facId]
      );
      const user = sanitizeUser(r.rows[0]);
      return res.status(201).json({ success: true, token: signToken(user), user });
    }
    if (mem.users.some((u) => u.email.toLowerCase() === ce || u.username.toLowerCase() === cu)) {
      return res.status(409).json({ success: false, message: 'Email atau username sudah dipakai.' });
    }
    const newUser = { id: mem.nextUserId++, full_name: String(full_name).trim(), username: cu, email: ce, password_hash: hash, role, facilitator_id: facId, total_score: 0, current_streak: 0, longest_streak: 0, last_active_date: null, created_at: new Date().toISOString() };
    mem.users.push(newUser);
    const user = sanitizeUser(newUser);
    return res.status(201).json({ success: true, token: signToken(user), user });
  } catch (err) { return next(err); }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const idf = String(req.body?.identifier || req.body?.email || req.body?.username || '').trim().toLowerCase();
    const pw = String(req.body?.password || '');
    if (!idf || !pw) return res.status(400).json({ success: false, message: 'Email/username dan password wajib diisi.' });
    let found = null;
    if (getStorageMode() === 'postgres') {
      const r = await getPool().query('SELECT * FROM users WHERE LOWER(email)=$1 OR LOWER(username)=$1 LIMIT 1', [idf]);
      found = r.rows[0] || null;
    } else {
      found = mem.users.find((u) => u.email.toLowerCase() === idf || u.username.toLowerCase() === idf) || null;
    }
    if (!found || !(await bcrypt.compare(pw, found.password_hash))) {
      return res.status(401).json({ success: false, message: 'Email/username atau password salah.' });
    }
    const user = sanitizeUser(found);
    return res.json({ success: true, token: signToken(user), user });
  } catch (err) { return next(err); }
});

app.get('/api/auth/me', requireAuth, async (req, res, next) => {
  try {
    let found = getStorageMode() === 'postgres'
      ? (await getPool().query('SELECT * FROM users WHERE id=$1', [req.user.id])).rows[0]
      : mem.users.find((u) => u.id === req.user.id);
    if (!found) return res.status(404).json({ success: false, message: 'User tidak ditemukan.' });
    return res.json({ success: true, user: sanitizeUser(found) });
  } catch (err) { return next(err); }
});

// Levels FR-02, FR-05
app.get('/api/levels', requireAuth, async (req, res, next) => {
  try {
    let levels, progressList;
    if (getStorageMode() === 'postgres') {
      const [lr, pr] = await Promise.all([
        getPool().query('SELECT * FROM levels WHERE is_active=TRUE ORDER BY level_number ASC'),
        getPool().query('SELECT * FROM user_progress WHERE user_id=$1', [req.user.id])
      ]);
      levels = lr.rows; progressList = pr.rows;
    } else {
      levels = mem.levels.filter((l) => l.is_active).sort((a, b) => a.level_number - b.level_number);
      progressList = mem.userProgress.filter((p) => p.user_id === req.user.id);
    }
    const pMap = new Map(progressList.map((p) => [p.level_id, p]));
    const priv = req.user.role === 'admin' || req.user.role === 'fasilitator';
    const data = levels.map((l) => {
      const prog = pMap.get(l.id);
      const unlocked = priv || !l.prerequisite_level_id || pMap.get(l.prerequisite_level_id)?.status === 'selesai';
      return {
        ...l, is_unlocked: unlocked, status: prog?.status || 'belum_mengerjakan',
        best_score: prog?.best_score || 0, best_stars: prog?.best_stars || 0, attempts: prog?.attempts || 0
      };
    });
    return res.json({ success: true, data });
  } catch (err) { return next(err); }
});

app.get('/api/levels/:id/hint', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const l = getStorageMode() === 'postgres'
      ? (await getPool().query('SELECT id, title, hint_text FROM levels WHERE id=$1', [id])).rows[0]
      : mem.levels.find((x) => x.id === id);
    if (!l) return res.status(404).json({ success: false, message: 'Level tidak ditemukan.' });
    return res.json({ success: true, data: { level_id: l.id, title: l.title, hint: l.hint_text } });
  } catch (err) { return next(err); }
});

// Progress & Dashboard FR-06, FR-07
app.post('/api/progress/submit', requireAuth, async (req, res, next) => {
  try {
    const levelId = Number(req.body?.level_id);
    const completed = Boolean(req.body?.completed);
    const blocksUsed = Number(req.body?.blocks_used || 0);
    if (!Number.isInteger(levelId) || levelId <= 0) return res.status(400).json({ success: false, message: 'level_id wajib valid.' });

    if (getStorageMode() === 'postgres') {
      const client = await getPool().connect();
      try {
        await client.query('BEGIN');
        const level = (await client.query('SELECT * FROM levels WHERE id=$1 AND is_active=TRUE', [levelId])).rows[0];
        if (!level) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, message: 'Level tidak ditemukan.' }); }
        const user = (await client.query('SELECT * FROM users WHERE id=$1 FOR UPDATE', [req.user.id])).rows[0];
        const { stars, score } = calculateStarsAndScore({ completed, blocksUsed, optimalBlocks: level.optimal_blocks, maxScore: level.max_score });
        const ex = (await client.query('SELECT * FROM user_progress WHERE user_id=$1 AND level_id=$2', [req.user.id, levelId])).rows[0];
        const delta = Math.max(0, score - (ex?.best_score || 0));
        const nextStatus = completed || ex?.status === 'selesai' ? 'selesai' : 'sedang_dikerjakan';
        const saved = !ex
          ? (await client.query('INSERT INTO user_progress (user_id,level_id,status,best_score,best_stars,blocks_used,attempts,completed_at) VALUES ($1,$2,$3,$4,$5,$6,1,$7) RETURNING *',
            [req.user.id, levelId, nextStatus, score, stars, blocksUsed || null, completed ? new Date() : null])).rows[0]
          : (await client.query('UPDATE user_progress SET status=$1,best_score=GREATEST(best_score,$2),best_stars=GREATEST(best_stars,$3),attempts=attempts+1,completed_at=COALESCE(completed_at,$4),updated_at=NOW() WHERE user_id=$5 AND level_id=$6 RETURNING *',
            [nextStatus, score, stars, completed ? new Date() : null, req.user.id, levelId])).rows[0];
        let streak = { current_streak: user.current_streak, longest_streak: user.longest_streak, last_active_date: user.last_active_date };
        if (completed) {
          streak = updateDailyStreak(user.current_streak, user.longest_streak, user.last_active_date);
          await client.query('UPDATE users SET total_score=total_score+$1,current_streak=$2,longest_streak=$3,last_active_date=$4 WHERE id=$5',
            [delta, streak.current_streak, streak.longest_streak, streak.last_active_date, req.user.id]);
          if (delta > 0) await client.query('INSERT INTO score_history (user_id,level_id,score_earned,stars_earned,blocks_used) VALUES ($1,$2,$3,$4,$5)', [req.user.id, levelId, delta, Math.max(0, stars - (ex?.best_stars || 0)), blocksUsed || null]);
        }
        const st = (await client.query("SELECT COUNT(*) FILTER (WHERE status='selesai')::int AS c, COALESCE(SUM(best_stars),0)::int AS s FROM user_progress WHERE user_id=$1", [req.user.id])).rows[0];
        const newly = [];
        for (const code of getEligibleBadgeCodes({ levelsCompleted: st.c, totalStars: st.s, currentStreak: streak.current_streak })) {
          const b = (await client.query('SELECT * FROM badges WHERE code=$1', [code])).rows[0];
          if (b) {
            const ins = await client.query('INSERT INTO user_badges (user_id,badge_id) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING badge_id', [req.user.id, b.id]);
            if (ins.rowCount > 0) newly.push(b);
          }
        }
        const totalScore = (await client.query('SELECT total_score FROM users WHERE id=$1', [req.user.id])).rows[0].total_score;
        await client.query('COMMIT');
        syncProgressToFirebase({ userId: req.user.id, levelId, progress: saved, streak });
        ['weekly', 'monthly', 'all'].forEach((p) => computeLeaderboard(p).then((rows) => syncLeaderboardToFirebase(p, rows)));
        return res.json({ success: true, message: completed ? 'Level Selesai!' : 'Percobaan tersimpan.', data: { level_id: levelId, completed, score_this_attempt: score, score_added: delta, stars_this_attempt: stars, best_score: saved.best_score, best_stars: saved.best_stars, total_score: totalScore, streak, newly_earned_badges: newly } });
      } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
    }

    const level = mem.levels.find((l) => l.id === levelId && l.is_active);
    if (!level) return res.status(404).json({ success: false, message: 'Level tidak ditemukan.' });
    const user = mem.users.find((u) => u.id === req.user.id);
    const { stars, score } = calculateStarsAndScore({ completed, blocksUsed, optimalBlocks: level.optimal_blocks, maxScore: level.max_score });
    let prog = mem.userProgress.find((p) => p.user_id === req.user.id && p.level_id === levelId);
    const prevScore = prog?.best_score || 0;
    const prevStars = prog?.best_stars || 0;
    const delta = Math.max(0, score - prevScore);
    const now = new Date().toISOString();
    if (!prog) {
      prog = { id: mem.nextProgressId++, user_id: req.user.id, level_id: levelId, status: completed ? 'selesai' : 'sedang_dikerjakan', best_score: score, best_stars: stars, blocks_used: blocksUsed || null, attempts: 1, completed_at: completed ? now : null, updated_at: now };
      mem.userProgress.push(prog);
    } else {
      prog.attempts += 1;
      prog.status = completed || prog.status === 'selesai' ? 'selesai' : 'sedang_dikerjakan';
      prog.best_score = Math.max(prog.best_score, score);
      prog.best_stars = Math.max(prog.best_stars, stars);
      if (completed && !prog.completed_at) prog.completed_at = now;
      prog.updated_at = now;
    }
    let streak = { current_streak: user.current_streak, longest_streak: user.longest_streak, last_active_date: user.last_active_date };
    if (completed) {
      streak = updateDailyStreak(user.current_streak, user.longest_streak, user.last_active_date);
      user.total_score += delta;
      user.current_streak = streak.current_streak;
      user.longest_streak = streak.longest_streak;
      user.last_active_date = streak.last_active_date;
      if (delta > 0) mem.scoreHistory.push({ id: mem.nextHistoryId++, user_id: req.user.id, level_id: levelId, score_earned: delta, stars_earned: Math.max(0, stars - prevStars), blocks_used: blocksUsed || null, recorded_at: now });
    }
    const uProg = mem.userProgress.filter((p) => p.user_id === req.user.id);
    const newly = [];
    for (const code of getEligibleBadgeCodes({ levelsCompleted: uProg.filter((p) => p.status === 'selesai').length, totalStars: uProg.reduce((a, p) => a + p.best_stars, 0), currentStreak: streak.current_streak })) {
      const b = mem.badges.find((x) => x.code === code);
      if (b && !mem.userBadges.some((ub) => ub.user_id === req.user.id && ub.badge_id === b.id)) {
        mem.userBadges.push({ user_id: req.user.id, badge_id: b.id, earned_at: now });
        newly.push(b);
      }
    }
    return res.json({ success: true, message: completed ? 'Level Selesai!' : 'Percobaan tersimpan.', data: { level_id: levelId, completed, score_this_attempt: score, score_added: delta, stars_this_attempt: stars, best_score: prog.best_score, best_stars: prog.best_stars, total_score: user.total_score, streak, newly_earned_badges: newly } });
  } catch (err) { return next(err); }
});

app.get('/api/dashboard/student', requireAuth, async (req, res, next) => {
  try {
    let user, levels, prog, badges;
    if (getStorageMode() === 'postgres') {
      const [u, l, p, b] = await Promise.all([
        getPool().query('SELECT * FROM users WHERE id=$1', [req.user.id]),
        getPool().query('SELECT id FROM levels WHERE is_active=TRUE'),
        getPool().query('SELECT * FROM user_progress WHERE user_id=$1', [req.user.id]),
        getPool().query('SELECT b.*, ub.earned_at FROM user_badges ub JOIN badges b ON b.id=ub.badge_id WHERE ub.user_id=$1', [req.user.id])
      ]);
      user = u.rows[0]; levels = l.rows; prog = p.rows; badges = b.rows;
    } else {
      user = mem.users.find((u) => u.id === req.user.id);
      levels = mem.levels.filter((l) => l.is_active);
      prog = mem.userProgress.filter((p) => p.user_id === req.user.id);
      badges = mem.userBadges.filter((ub) => ub.user_id === req.user.id).map((ub) => ({ ...mem.badges.find((b) => b.id === ub.badge_id), earned_at: ub.earned_at }));
    }
    const doneSet = new Set(prog.filter((p) => p.status === 'selesai').map((p) => p.level_id));
    const completed = levels.filter((l) => doneSet.has(l.id)).length;
    return res.json({
      success: true,
      data: {
        user: sanitizeUser(user),
        summary: {
          progress_percent: levels.length ? Math.round((completed / levels.length) * 100) : 0,
          levels_completed: completed,
          total_levels: levels.length,
          total_score: user.total_score,
          total_stars: prog.reduce((a, p) => a + p.best_stars, 0),
          current_streak: user.current_streak,
          longest_streak: user.longest_streak
        },
        badges
      }
    });
  } catch (err) { return next(err); }
});

// Leaderboard FR-08
app.get('/api/leaderboard', requireAuth, async (req, res, next) => {
  try {
    const period = String(req.query.period || 'all').toLowerCase();
    const data = await computeLeaderboard(period);
    return res.json({ success: true, period, my_rank: data.find((r) => r.user_id === req.user.id) || null, data });
  } catch (err) { return next(err); }
});

// Fasilitator FR-09
app.get('/api/facilitator/students', requireAuth, requireRole('fasilitator', 'admin'), async (req, res, next) => {
  try {
    let students, levels, allProg;
    if (getStorageMode() === 'postgres') {
      const sq = req.user.role === 'admin'
        ? getPool().query("SELECT * FROM users WHERE role IN ('siswa_sd','siswa_smp') ORDER BY full_name ASC")
        : getPool().query("SELECT * FROM users WHERE role IN ('siswa_sd','siswa_smp') AND facilitator_id=$1 ORDER BY full_name ASC", [req.user.id]);
      const [s, l, p] = await Promise.all([sq, getPool().query('SELECT id, level_number, topic FROM levels WHERE is_active=TRUE ORDER BY level_number ASC'), getPool().query('SELECT * FROM user_progress')]);
      students = s.rows; levels = l.rows; allProg = p.rows;
    } else {
      students = mem.users.filter((u) => (u.role === 'siswa_sd' || u.role === 'siswa_smp') && (req.user.role === 'admin' || u.facilitator_id === req.user.id));
      levels = mem.levels.filter((l) => l.is_active).sort((a, b) => a.level_number - b.level_number);
      allProg = mem.userProgress;
    }
    const data = students.map((s) => {
      const map = new Map(allProg.filter((p) => p.user_id === s.id).map((p) => [p.level_id, p]));
      const detail = levels.map((l) => ({ level_id: l.id, level_number: l.level_number, topic: l.topic, status: map.get(l.id)?.status || 'belum_mengerjakan', best_stars: map.get(l.id)?.best_stars || 0 }));
      const done = detail.filter((d) => d.status === 'selesai').length;
      return { id: s.id, full_name: s.full_name, username: s.username, role: s.role, progress_percent: levels.length ? Math.round((done / levels.length) * 100) : 0, status_label: done === 0 ? 'Belum Mengerjakan' : `${done}/${levels.length} Selesai`, total_score: s.total_score, total_stars: detail.reduce((a, d) => a + d.best_stars, 0), current_streak: s.current_streak, levels: detail };
    });
    return res.json({ success: true, data });
  } catch (err) { return next(err); }
});

app.get('/api/facilitator/students/:studentId', requireAuth, requireRole('fasilitator', 'admin'), async (req, res, next) => {
  try {
    const sid = Number(req.params.studentId);
    let student, levels, prog;
    if (getStorageMode() === 'postgres') {
      const [s, l, p] = await Promise.all([
        getPool().query("SELECT * FROM users WHERE id=$1 AND role IN ('siswa_sd','siswa_smp')", [sid]),
        getPool().query('SELECT * FROM levels WHERE is_active=TRUE ORDER BY level_number ASC'),
        getPool().query('SELECT * FROM user_progress WHERE user_id=$1', [sid])
      ]);
      student = s.rows[0]; levels = l.rows; prog = p.rows;
    } else {
      student = mem.users.find((u) => u.id === sid && (u.role === 'siswa_sd' || u.role === 'siswa_smp'));
      levels = mem.levels.filter((l) => l.is_active).sort((a, b) => a.level_number - b.level_number);
      prog = mem.userProgress.filter((p) => p.user_id === sid);
    }
    if (!student) return res.status(404).json({ success: false, message: 'Siswa tidak ditemukan.' });
    if (req.user.role === 'fasilitator' && student.facilitator_id !== req.user.id) return res.status(403).json({ success: false, message: 'Bukan siswa binaan Anda.' });
    const map = new Map(prog.map((p) => [p.level_id, p]));
    const topic_analysis = levels.map((l) => {
      const p = map.get(l.id);
      const mastery = p?.status === 'selesai' ? (p.best_stars >= 2 ? 'Dikuasai' : 'Perlu Latihan Efisiensi') : (p?.status === 'sedang_dikerjakan' ? 'Perlu Pendampingan' : 'Belum Mengerjakan');
      return { level_number: l.level_number, title: l.title, topic: l.topic, status: p?.status || 'belum_mengerjakan', best_score: p?.best_score || 0, best_stars: p?.best_stars || 0, attempts: p?.attempts || 0, mastery };
    });
    return res.json({ success: true, data: { student: sanitizeUser(student), topic_analysis } });
  } catch (err) { return next(err); }
});

// Admin CRUD FR-10
app.get('/api/admin/levels', requireAuth, requireRole('admin'), async (_req, res, next) => {
  try {
    const data = getStorageMode() === 'postgres'
      ? (await getPool().query('SELECT * FROM levels ORDER BY level_number ASC')).rows
      : [...mem.levels].sort((a, b) => a.level_number - b.level_number);
    return res.json({ success: true, data });
  } catch (err) { return next(err); }
});

app.post('/api/admin/levels', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { level_number, title, topic, target_audience = 'all', description, hint_text, max_score = 250, optimal_blocks = 5, prerequisite_level_id = null } = req.body || {};
    if (!level_number || !title || !topic || !description || !hint_text) {
      return res.status(400).json({ success: false, message: 'Kolom wajib belum lengkap.' });
    }
    const lvlNum = Number(level_number);
    const slug = makeSlug(lvlNum, title);
    const defaultCfg = { gridSize: { rows: 5, cols: 5 }, start: { x: 0, y: 2, dir: 'E' }, goal: { x: 4, y: 2 }, obstacles: [[2, 1]] };
    if (getStorageMode() === 'postgres') {
      const r = await getPool().query(
        'INSERT INTO levels (level_number,slug,title,topic,target_audience,description,hint_text,config_json,max_score,optimal_blocks,prerequisite_level_id,is_active,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,TRUE,$12) RETURNING *',
        [lvlNum, slug, title.trim(), topic.trim(), target_audience, description.trim(), hint_text.trim(), JSON.stringify(defaultCfg), Number(max_score), Number(optimal_blocks), prerequisite_level_id ? Number(prerequisite_level_id) : null, req.user.id]
      );
      return res.status(201).json({ success: true, data: r.rows[0] });
    }
    if (mem.levels.some((l) => l.level_number === lvlNum)) return res.status(409).json({ success: false, message: `Level ${lvlNum} sudah ada.` });
    const now = new Date().toISOString();
    const nl = { id: mem.nextLevelId++, level_number: lvlNum, slug, title: title.trim(), topic: topic.trim(), target_audience, description: description.trim(), hint_text: hint_text.trim(), allowed_categories: ['Motion', 'Control', 'Variables'], available_blocks: ['move_forward', 'turn_left', 'turn_right', 'jump', 'repeat_2'], config_json: defaultCfg, max_score: Number(max_score), optimal_blocks: Number(optimal_blocks), prerequisite_level_id: prerequisite_level_id ? Number(prerequisite_level_id) : null, is_active: true, created_by: req.user.id, created_at: now, updated_at: now };
    mem.levels.push(nl);
    return res.status(201).json({ success: true, data: nl });
  } catch (err) { return next(err); }
});

app.patch('/api/admin/levels/:id/status', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (typeof req.body?.is_active !== 'boolean') return res.status(400).json({ success: false, message: 'is_active harus boolean.' });
    if (getStorageMode() === 'postgres') {
      const r = await getPool().query('UPDATE levels SET is_active=$1,updated_at=NOW() WHERE id=$2 RETURNING *', [req.body.is_active, id]);
      return r.rowCount ? res.json({ success: true, data: r.rows[0] }) : res.status(404).json({ success: false, message: 'Level tidak ditemukan.' });
    }
    const l = mem.levels.find((x) => x.id === id);
    if (!l) return res.status(404).json({ success: false, message: 'Level tidak ditemukan.' });
    l.is_active = req.body.is_active; l.updated_at = new Date().toISOString();
    return res.json({ success: true, data: l });
  } catch (err) { return next(err); }
});

app.delete('/api/admin/levels/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (getStorageMode() === 'postgres') {
      const r = await getPool().query('DELETE FROM levels WHERE id=$1 RETURNING id', [id]);
      return r.rowCount ? res.json({ success: true }) : res.status(404).json({ success: false, message: 'Level tidak ditemukan.' });
    }
    const i = mem.levels.findIndex((x) => x.id === id);
    if (i === -1) return res.status(404).json({ success: false, message: 'Level tidak ditemukan.' });
    mem.levels.splice(i, 1);
    return res.json({ success: true });
  } catch (err) { return next(err); }
});

app.use((err, _req, res, _next) => {
  console.error('[Error]', err);
  res.status(500).json({ success: false, message: 'Kesalahan internal server.' });
});

async function start() {
  await initDatabase();
  initFirebase();
  app.listen(PORT, () => console.log(`[CodingQuest] http://localhost:${PORT} | Integrasi: http://localhost:${PORT}/integrasi | Mode: ${getStorageMode()}`));
}
start().catch((e) => { console.error(e); process.exit(1); });