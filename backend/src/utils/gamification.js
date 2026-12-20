function getTodayWIB() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

function normalizeDateOnly(value) {
  if (!value) return null;
  if (value instanceof Date) return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(value);
  return String(value).slice(0, 10);
}

function daysBetween(a, b) {
  return Math.round((new Date(`${b}T00:00:00Z`) - new Date(`${a}T00:00:00Z`)) / 86400000);
}

function calculateStarsAndScore({ completed, blocksUsed, optimalBlocks, maxScore = 250 }) {
  if (!completed) return { stars: 0, score: 0 };
  const used = Number.isFinite(Number(blocksUsed)) && Number(blocksUsed) > 0
    ? Math.floor(Number(blocksUsed)) : optimalBlocks + 3;
  if (used <= optimalBlocks) return { stars: 3, score: maxScore };
  if (used <= optimalBlocks + 2) return { stars: 2, score: Math.round(maxScore * 0.8) };
  return { stars: 1, score: Math.round(maxScore * 0.6) };
}

function updateDailyStreak(cur = 0, longest = 0, lastActiveDate = null) {
  const today = getTodayWIB();
  const last = normalizeDateOnly(lastActiveDate);
  if (!last) return { current_streak: 1, longest_streak: Math.max(longest, 1), last_active_date: today };
  const diff = daysBetween(last, today);
  if (diff <= 0) return { current_streak: cur || 1, longest_streak: Math.max(longest, cur || 1), last_active_date: today };
  if (diff === 1) return { current_streak: cur + 1, longest_streak: Math.max(longest, cur + 1), last_active_date: today };
  return { current_streak: 1, longest_streak: Math.max(longest, 1), last_active_date: today };
}

function getEligibleBadgeCodes({ levelsCompleted, totalStars, currentStreak }) {
  const out = [];
  if (levelsCompleted >= 1) out.push('first_quest');
  if (totalStars >= 6) out.push('star_collector');
  if (currentStreak >= 3) out.push('streak_3');
  if (levelsCompleted >= 4) out.push('master_coder');
  return out;
}

module.exports = { getTodayWIB, normalizeDateOnly, calculateStarsAndScore, updateDailyStreak, getEligibleBadgeCodes };