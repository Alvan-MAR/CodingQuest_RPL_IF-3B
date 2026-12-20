const fs = require('fs');
const path = require('path');

let rtdb = null;
let enabled = false;

function initFirebase() {
  const databaseURL = process.env.FIREBASE_DATABASE_URL;
  const saPath = path.resolve(__dirname, '../../..', process.env.FIREBASE_SERVICE_ACCOUNT_PATH || './serviceAccountKey.json');
  if (!databaseURL || !fs.existsSync(saPath)) {
    console.log('[Firebase] Kredensial belum diset -> sync real-time dilewati.');
    return false;
  }
  try {
    const admin = require('firebase-admin');
    const serviceAccount = JSON.parse(fs.readFileSync(saPath, 'utf8'));
    if (!admin.apps.length) {
      admin.initializeApp({ credential: admin.credential.cert(serviceAccount), databaseURL });
    }
    rtdb = admin.database();
    enabled = true;
    console.log('[Firebase] Realtime Database aktif.');
    return true;
  } catch (err) {
    console.warn('[Firebase] Init gagal:', err.message);
    return false;
  }
}

async function syncProgressToFirebase({ userId, levelId, progress, streak }) {
  if (!enabled || !rtdb) return;
  try {
    const now = new Date().toISOString();
    await Promise.all([
      rtdb.ref(`progress/${userId}/${levelId}`).set({
        status: progress.status, best_score: progress.best_score, best_stars: progress.best_stars, updated_at: now
      }),
      rtdb.ref(`streaks/${userId}`).set(streak)
    ]);
  } catch (err) {
    console.warn('[Firebase] Sync progres gagal:', err.message);
  }
}

async function syncLeaderboardToFirebase(period, rows) {
  if (!enabled || !rtdb) return;
  try {
    const payload = {};
    const now = new Date().toISOString();
    rows.forEach((r) => {
      payload[String(r.user_id)] = {
        username: r.username, full_name: r.full_name, role: r.role,
        score: r.score, stars: r.stars, rank: r.rank, updated_at: now
      };
    });
    await rtdb.ref(`leaderboard/${period}`).set(payload);
  } catch (err) {
    console.warn('[Firebase] Sync leaderboard gagal:', err.message);
  }
}

module.exports = { initFirebase, isFirebaseEnabled: () => enabled, syncProgressToFirebase, syncLeaderboardToFirebase };