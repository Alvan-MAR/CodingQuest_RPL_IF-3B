const bcrypt = require('bcryptjs');
const ROUNDS = Math.max(10, Number(process.env.BCRYPT_ROUNDS || 10));
const daysAgoISO = (d) => new Date(Date.now() - d * 86400000).toISOString();
const dateAgo = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(Date.now() - d * 86400000));

module.exports = {
  nextUserId: 6,
  nextLevelId: 5,
  nextProgressId: 4,
  nextHistoryId: 4,
  users: [
    { id: 1, full_name: 'Admin CodingQuest', username: 'admin', email: 'admin@codingquest.id', password_hash: bcrypt.hashSync('Admin123!', ROUNDS), role: 'admin', facilitator_id: null, total_score: 0, current_streak: 0, longest_streak: 0, last_active_date: null, created_at: daysAgoISO(14) },
    { id: 2, full_name: 'Budi Santoso, S.Kom.', username: 'gurubudi', email: 'guru.budi@codingquest.id', password_hash: bcrypt.hashSync('Guru123!', ROUNDS), role: 'fasilitator', facilitator_id: null, total_score: 0, current_streak: 0, longest_streak: 0, last_active_date: null, created_at: daysAgoISO(14) },
    { id: 3, full_name: 'Dina Putri', username: 'dina_sd', email: 'dina.sd@codingquest.id', password_hash: bcrypt.hashSync('Siswa123!', ROUNDS), role: 'siswa_sd', facilitator_id: 2, total_score: 450, current_streak: 3, longest_streak: 4, last_active_date: dateAgo(0), created_at: daysAgoISO(12) },
    { id: 4, full_name: 'Raka Pratama', username: 'raka_smp', email: 'raka.smp@codingquest.id', password_hash: bcrypt.hashSync('Siswa123!', ROUNDS), role: 'siswa_smp', facilitator_id: 2, total_score: 250, current_streak: 2, longest_streak: 2, last_active_date: dateAgo(1), created_at: daysAgoISO(12) },
    { id: 5, full_name: 'Sari Wulandari', username: 'sari_smp', email: 'sari.smp@codingquest.id', password_hash: bcrypt.hashSync('Siswa123!', ROUNDS), role: 'siswa_smp', facilitator_id: 2, total_score: 0, current_streak: 0, longest_streak: 0, last_active_date: null, created_at: daysAgoISO(5) }
  ],
  levels: [
    {
      id: 1, level_number: 1, slug: 'level-1-logika-dasar', title: 'Level 1: Logika Dasar', topic: 'Urutan', target_audience: 'sd',
      description: 'Susun blok gerak berurutan agar karakter mencapai bintang di kanan.',
      hint_text: 'Klik Maju 3 kali, lalu tekan Jalankan!',
      allowed_categories: ['Motion', 'Looks', 'Events'],
      available_blocks: ['move_forward', 'turn_left', 'turn_right', 'jump'],
      config_json: { gridSize: { rows: 5, cols: 5 }, start: { x: 0, y: 2, dir: 'E' }, goal: { x: 3, y: 2 }, obstacles: [[1, 1], [2, 3]] },
      max_score: 250, optimal_blocks: 3, prerequisite_level_id: null, is_active: true, created_by: 1, created_at: daysAgoISO(14), updated_at: daysAgoISO(14)
    },
    {
      id: 2, level_number: 2, slug: 'level-2-perulangan', title: 'Level 2: Perulangan', topic: 'Perulangan', target_audience: 'sd',
      description: 'Tempuh jalur lurus 4 petak secara hemat memakai blok Ulangi (Loop).',
      hint_text: 'Gunakan blok Ulangi Maju 4x untuk mendapat 3 bintang (maks 250 poin)!',
      allowed_categories: ['Motion', 'Looks', 'Events', 'Control'],
      available_blocks: ['move_forward', 'repeat_2', 'repeat_4', 'jump'],
      config_json: { gridSize: { rows: 6, cols: 6 }, start: { x: 0, y: 5, dir: 'E' }, goal: { x: 4, y: 5 }, obstacles: [[2, 4], [3, 4]] },
      max_score: 250, optimal_blocks: 3, prerequisite_level_id: 1, is_active: true, created_by: 1, created_at: daysAgoISO(14), updated_at: daysAgoISO(14)
    },
    {
      id: 3, level_number: 3, slug: 'level-3-percabangan', title: 'Level 3: Percabangan', topic: 'Percabangan', target_audience: 'smp',
      description: 'Hindari atau lompati rintangan merah untuk menuju bintang di (4,3).',
      hint_text: 'Coba: Maju -> Lompat -> Maju -> Belok Kanan -> Ulangi Maju 2x -> Maju (atau pakai Jika Terhalang).',
      allowed_categories: ['Motion', 'Looks', 'Events', 'Control', 'Operators'],
      available_blocks: ['move_forward', 'turn_left', 'turn_right', 'jump', 'repeat_2', 'if_blocked_turn_right'],
      config_json: { gridSize: { rows: 6, cols: 6 }, start: { x: 0, y: 0, dir: 'E' }, goal: { x: 4, y: 3 }, obstacles: [[2, 0], [2, 1], [3, 2]] },
      max_score: 250, optimal_blocks: 5, prerequisite_level_id: 2, is_active: true, created_by: 1, created_at: daysAgoISO(14), updated_at: daysAgoISO(14)
    },
    {
      id: 4, level_number: 4, slug: 'level-4-fungsi', title: 'Level 4: Fungsi', topic: 'Fungsi', target_audience: 'smp',
      description: 'Gunakan blok fungsi jalanTepi (Maju 3 petak) untuk menyusuri tepi grid ke bintang.',
      hint_text: 'Panggil Fungsi jalanTepi 2x -> Belok Kiri -> Panggil jalanTepi 2x (5 blok = 3 bintang!).',
      allowed_categories: ['Motion', 'Looks', 'Events', 'Control', 'Operators', 'Variables'],
      available_blocks: ['move_forward', 'turn_left', 'turn_right', 'call_fn', 'repeat_2'],
      config_json: { gridSize: { rows: 7, cols: 7 }, start: { x: 0, y: 6, dir: 'E' }, goal: { x: 6, y: 0 }, obstacles: [[1, 5], [2, 4], [3, 3], [4, 2], [5, 1]] },
      max_score: 250, optimal_blocks: 6, prerequisite_level_id: 3, is_active: true, created_by: 1, created_at: daysAgoISO(14), updated_at: daysAgoISO(14)
    }
  ],
  userProgress: [
    { id: 1, user_id: 3, level_id: 1, status: 'selesai', best_score: 250, best_stars: 3, blocks_used: 3, attempts: 1, completed_at: daysAgoISO(2), updated_at: daysAgoISO(2) },
    { id: 2, user_id: 3, level_id: 2, status: 'selesai', best_score: 200, best_stars: 2, blocks_used: 4, attempts: 2, completed_at: daysAgoISO(1), updated_at: daysAgoISO(1) },
    { id: 3, user_id: 4, level_id: 1, status: 'selesai', best_score: 250, best_stars: 3, blocks_used: 3, attempts: 1, completed_at: daysAgoISO(10), updated_at: daysAgoISO(10) }
  ],
  scoreHistory: [
    { id: 1, user_id: 3, level_id: 1, score_earned: 250, stars_earned: 3, blocks_used: 3, recorded_at: daysAgoISO(2) },
    { id: 2, user_id: 3, level_id: 2, score_earned: 200, stars_earned: 2, blocks_used: 4, recorded_at: daysAgoISO(1) },
    { id: 3, user_id: 4, level_id: 1, score_earned: 250, stars_earned: 3, blocks_used: 3, recorded_at: daysAgoISO(10) }
  ],
  badges: [
    { id: 1, code: 'first_quest', name: 'Langkah Pertama', description: 'Menyelesaikan 1 level misi CodingQuest.', criteria_type: 'levels_completed', criteria_value: 1 },
    { id: 2, code: 'star_collector', name: 'Pemburu Bintang', description: 'Mengumpulkan minimal 6 bintang.', criteria_type: 'total_stars', criteria_value: 6 },
    { id: 3, code: 'streak_3', name: 'Konsisten 3 Hari', description: 'Mempertahankan daily streak 3 hari berturut-turut.', criteria_type: 'streak', criteria_value: 3 },
    { id: 4, code: 'master_coder', name: 'Master Blockly', description: 'Menyelesaikan 4 level inti CodingQuest.', criteria_type: 'levels_completed', criteria_value: 4 }
  ],
  userBadges: [
    { user_id: 3, badge_id: 1, earned_at: daysAgoISO(2) },
    { user_id: 3, badge_id: 3, earned_at: daysAgoISO(1) },
    { user_id: 4, badge_id: 1, earned_at: daysAgoISO(10) }
  ]
};