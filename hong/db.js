const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', 'lunch', '.env') });

const { Pool } = require('pg');

const DEFAULT_DATABASE_URL = 'postgresql://neondb_owner:npg_sx2qrplvo9DH@ep-rapid-forest-aua4560n-pooler.c-10.us-east-1.aws.neon.tech/neondb?sslmode=require';
const connectionString = process.env.DATABASE_URL || DEFAULT_DATABASE_URL;

const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 4500
});

const SEED_PATH = path.join(__dirname, 'data', 'seed.json');
const LOCAL_DB_PATH = path.join(__dirname, 'data', 'db.json');

let useLocalFallback = false;
let localState = null;

function loadSeedData() {
  if (fs.existsSync(SEED_PATH)) {
    return JSON.parse(fs.readFileSync(SEED_PATH, 'utf-8'));
  }
  return {
    profile: {
      coupleTitle: '홍이 ❤️ 짝꿍의 데이트 일기',
      partner1Name: '홍이',
      partner1Emoji: '🐰',
      partner2Name: '자기',
      partner2Emoji: '🐻',
      startDate: '2025-12-03',
      motto: '우리의 모든 계절이 사랑으로 가득하길 🌸'
    },
    diaries: [],
    wishes: [],
    chats: []
  };
}

function ensureLocalState() {
  if (localState) return localState;
  if (fs.existsSync(LOCAL_DB_PATH)) {
    try {
      localState = JSON.parse(fs.readFileSync(LOCAL_DB_PATH, 'utf-8'));
      return localState;
    } catch (e) {
      console.warn('⚠️ Failed reading local db.json, resetting from seed:', e.message);
    }
  }
  localState = loadSeedData();
  saveLocalState();
  return localState;
}

function saveLocalState() {
  try {
    const dir = path.dirname(LOCAL_DB_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(localState, null, 2), 'utf-8');
  } catch (e) {
    console.warn('⚠️ Could not persist local db.json:', e.message);
  }
}

async function initDB() {
  try {
    const client = await pool.connect();
    try {
      console.log('💖 Initializing Hong Diary PostgreSQL tables...');

      await client.query(`
        CREATE TABLE IF NOT EXISTS hong_profile (
          id INTEGER PRIMARY KEY DEFAULT 1,
          couple_title VARCHAR(100) NOT NULL DEFAULT '홍이 ❤️ 짝꿍의 데이트 일기',
          partner1_name VARCHAR(30) NOT NULL DEFAULT '홍이',
          partner1_emoji VARCHAR(10) NOT NULL DEFAULT '🐰',
          partner2_name VARCHAR(30) NOT NULL DEFAULT '자기',
          partner2_emoji VARCHAR(10) NOT NULL DEFAULT '🐻',
          start_date VARCHAR(20) NOT NULL DEFAULT '2025-12-03',
          motto VARCHAR(200) NOT NULL DEFAULT '우리의 모든 랠리가 사랑으로 가득하길 🌸🎾',
          couple_photo TEXT DEFAULT '',
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      await client.query(`ALTER TABLE hong_profile ADD COLUMN IF NOT EXISTS couple_photo TEXT DEFAULT '';`);

      await client.query(`
        CREATE TABLE IF NOT EXISTS hong_diaries (
          id VARCHAR(60) PRIMARY KEY,
          title VARCHAR(120) NOT NULL,
          date_str VARCHAR(20) NOT NULL,
          place VARCHAR(120) DEFAULT '',
          category VARCHAR(40) NOT NULL DEFAULT '카페',
          weather VARCHAR(30) DEFAULT '☀️ 맑음',
          mood VARCHAR(30) DEFAULT '🥰 설렘',
          rating INTEGER DEFAULT 5,
          content TEXT DEFAULT '',
          photo_data TEXT DEFAULT '',
          cover_theme VARCHAR(40) DEFAULT 'rose-blossom',
          tags TEXT[] DEFAULT '{}',
          author VARCHAR(40) DEFAULT '🐰 홍이',
          likes INTEGER DEFAULT 0,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);

      await client.query(`
        CREATE TABLE IF NOT EXISTS hong_comments (
          id VARCHAR(60) PRIMARY KEY,
          diary_id VARCHAR(60) NOT NULL REFERENCES hong_diaries(id) ON DELETE CASCADE,
          author VARCHAR(40) NOT NULL,
          content TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);

      await client.query(`
        CREATE TABLE IF NOT EXISTS hong_wishes (
          id VARCHAR(60) PRIMARY KEY,
          title VARCHAR(150) NOT NULL,
          category VARCHAR(40) DEFAULT '여행',
          memo VARCHAR(240) DEFAULT '',
          completed BOOLEAN DEFAULT FALSE,
          completed_at TIMESTAMPTZ,
          author VARCHAR(40) DEFAULT '🐰 홍이',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);

      await client.query(`
        CREATE TABLE IF NOT EXISTS hong_chats (
          id VARCHAR(60) PRIMARY KEY,
          sender VARCHAR(50) NOT NULL,
          message TEXT NOT NULL,
          time VARCHAR(20) DEFAULT '',
          avatar_color VARCHAR(20) DEFAULT '#FF7597',
          is_system BOOLEAN DEFAULT FALSE,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);

      const seedData = loadSeedData();

      // Seed profile if missing
      const profRes = await client.query('SELECT COUNT(*) FROM hong_profile');
      if (parseInt(profRes.rows[0].count, 10) === 0) {
        const p = seedData.profile;
        await client.query(`
          INSERT INTO hong_profile (id, couple_title, partner1_name, partner1_emoji, partner2_name, partner2_emoji, start_date, motto, couple_photo)
          VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8)
          ON CONFLICT (id) DO NOTHING;
        `, [p.coupleTitle, p.partner1Name, p.partner1Emoji, p.partner2Name, p.partner2Emoji, p.startDate, p.motto, p.couplePhoto || '']);
      }

      // Seed diaries & comments if empty
      const diaryRes = await client.query('SELECT COUNT(*) FROM hong_diaries');
      const diaryCount = parseInt(diaryRes.rows[0].count, 10);
      if (diaryCount === 0 && Array.isArray(seedData.diaries)) {
        console.log('🌸 Seeding initial couple diaries into PostgreSQL...');
        for (const d of seedData.diaries) {
          await client.query(`
            INSERT INTO hong_diaries (id, title, date_str, place, category, weather, mood, rating, content, photo_data, cover_theme, tags, author, likes, created_at)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
            ON CONFLICT (id) DO NOTHING;
          `, [
            d.id, d.title, d.dateStr, d.place || '', d.category || '카페',
            d.weather || '☀️ 맑음', d.mood || '🥰 설렘', d.rating || 5,
            d.content || '', d.photoData || '', d.coverTheme || 'rose-blossom',
            d.tags || [], d.author || '🐰 홍이', d.likes || 0,
            d.createdAt ? new Date(d.createdAt) : new Date()
          ]);

          for (const c of (d.comments || [])) {
            await client.query(`
              INSERT INTO hong_comments (id, diary_id, author, content, created_at)
              VALUES ($1, $2, $3, $4, $5)
              ON CONFLICT (id) DO NOTHING;
            `, [c.id, d.id, c.author, c.content, c.createdAt ? new Date(c.createdAt) : new Date()]);
          }
        }
      }

      // Seed wishes if empty
      const wishRes = await client.query('SELECT COUNT(*) FROM hong_wishes');
      if (parseInt(wishRes.rows[0].count, 10) === 0 && Array.isArray(seedData.wishes)) {
        for (const w of seedData.wishes) {
          await client.query(`
            INSERT INTO hong_wishes (id, title, category, memo, completed, completed_at, author, created_at)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
            ON CONFLICT (id) DO NOTHING;
          `, [
            w.id, w.title, w.category || '여행', w.memo || '',
            Boolean(w.completed), w.completedAt ? new Date(w.completedAt) : null,
            w.author || '🐰 홍이', w.createdAt ? new Date(w.createdAt) : new Date()
          ]);
        }
      }

      // Seed chats if empty
      const chatRes = await client.query('SELECT COUNT(*) FROM hong_chats');
      if (parseInt(chatRes.rows[0].count, 10) === 0 && Array.isArray(seedData.chats)) {
        for (const ch of seedData.chats) {
          await client.query(`
            INSERT INTO hong_chats (id, sender, message, time, avatar_color, is_system, created_at)
            VALUES ($1,$2,$3,$4,$5,$6,NOW())
            ON CONFLICT (id) DO NOTHING;
          `, [
            ch.id, ch.sender, ch.message, ch.time || '09:00',
            ch.avatarColor || '#FF7597', Boolean(ch.isSystem)
          ]);
        }
      }

      useLocalFallback = false;
      console.log(`✅ Hong Diary PostgreSQL ready! (Diaries: ${diaryCount || seedData.diaries.length})`);
    } finally {
      client.release();
    }
  } catch (err) {
    console.warn('⚠️ PostgreSQL unavailable, switching to local JSON fallback (data/db.json):', err.message);
    useLocalFallback = true;
    ensureLocalState();
  }
}

function getStorageMode() {
  return useLocalFallback ? 'local-json' : 'postgresql';
}

// ============================================================================
// Profile Operations
// ============================================================================
async function getProfile() {
  if (useLocalFallback) {
    return ensureLocalState().profile;
  }
  const res = await pool.query('SELECT * FROM hong_profile WHERE id = 1');
  if (res.rows.length === 0) return loadSeedData().profile;
  const r = res.rows[0];
  return {
    coupleTitle: r.couple_title,
    partner1Name: r.partner1_name,
    partner1Emoji: r.partner1_emoji,
    partner2Name: r.partner2_name,
    partner2Emoji: r.partner2_emoji,
    startDate: r.start_date,
    motto: r.motto,
    couplePhoto: r.couple_photo || ''
  };
}

async function updateProfile({ coupleTitle, partner1Name, partner1Emoji, partner2Name, partner2Emoji, startDate, motto, couplePhoto }) {
  const current = await getProfile();
  const next = {
    coupleTitle: (coupleTitle || current.coupleTitle).trim().slice(0, 80),
    partner1Name: (partner1Name || current.partner1Name).trim().slice(0, 20),
    partner1Emoji: (partner1Emoji || current.partner1Emoji).trim().slice(0, 8),
    partner2Name: (partner2Name || current.partner2Name).trim().slice(0, 20),
    partner2Emoji: (partner2Emoji || current.partner2Emoji).trim().slice(0, 8),
    startDate: (startDate || current.startDate).trim().slice(0, 15),
    motto: (motto !== undefined ? motto : current.motto).trim().slice(0, 150),
    couplePhoto: couplePhoto !== undefined ? String(couplePhoto || '') : (current.couplePhoto || '')
  };

  if (useLocalFallback) {
    ensureLocalState().profile = next;
    saveLocalState();
    return next;
  }

  await pool.query(`
    INSERT INTO hong_profile (id, couple_title, partner1_name, partner1_emoji, partner2_name, partner2_emoji, start_date, motto, couple_photo, updated_at)
    VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, NOW())
    ON CONFLICT (id) DO UPDATE SET
      couple_title = EXCLUDED.couple_title,
      partner1_name = EXCLUDED.partner1_name,
      partner1_emoji = EXCLUDED.partner1_emoji,
      partner2_name = EXCLUDED.partner2_name,
      partner2_emoji = EXCLUDED.partner2_emoji,
      start_date = EXCLUDED.start_date,
      motto = EXCLUDED.motto,
      couple_photo = EXCLUDED.couple_photo,
      updated_at = NOW();
  `, [next.coupleTitle, next.partner1Name, next.partner1Emoji, next.partner2Name, next.partner2Emoji, next.startDate, next.motto, next.couplePhoto]);

  return next;
}

// ============================================================================
// Diary Operations
// ============================================================================
const VALID_CATEGORIES = ['테니스', '카페', '맛집', '문화/영화', '여행', '산책/야경', '기념일', '집데이트'];
const COVER_THEMES = ['rose-blossom', 'sunset-peach', 'lavender-dream', 'cotton-candy', 'berry-milk', 'court-mint'];

async function getDiaries({ category, search, sort } = {}) {
  if (useLocalFallback) {
    let list = [...(ensureLocalState().diaries || [])];
    if (category && category !== '전체') {
      list = list.filter(d => d.category === category);
    }
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(d =>
        (d.title || '').toLowerCase().includes(q) ||
        (d.place || '').toLowerCase().includes(q) ||
        (d.content || '').toLowerCase().includes(q) ||
        (d.tags || []).some(t => t.toLowerCase().includes(q))
      );
    }
    if (sort === 'dateAsc') {
      list.sort((a, b) => (a.dateStr || '').localeCompare(b.dateStr || ''));
    } else if (sort === 'likes') {
      list.sort((a, b) => (b.likes || 0) - (a.likes || 0));
    } else if (sort === 'rating') {
      list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    } else {
      list.sort((a, b) => (b.dateStr || '').localeCompare(a.dateStr || '') || String(b.createdAt).localeCompare(String(a.createdAt)));
    }
    return list;
  }

  let query = 'SELECT * FROM hong_diaries WHERE 1=1';
  const params = [];

  if (category && category !== '전체') {
    params.push(category);
    query += ` AND category = $${params.length}`;
  }

  if (search && search.trim()) {
    params.push(`%${search.trim().toLowerCase()}%`);
    const idx = params.length;
    query += ` AND (
      LOWER(title) LIKE $${idx} OR
      LOWER(place) LIKE $${idx} OR
      LOWER(content) LIKE $${idx} OR
      array_to_string(tags, ' ') ILIKE $${idx}
    )`;
  }

  if (sort === 'dateAsc') {
    query += ' ORDER BY date_str ASC, created_at ASC';
  } else if (sort === 'likes') {
    query += ' ORDER BY likes DESC, date_str DESC';
  } else if (sort === 'rating') {
    query += ' ORDER BY rating DESC, date_str DESC';
  } else {
    query += ' ORDER BY date_str DESC, created_at DESC';
  }

  const res = await pool.query(query, params);
  const commentsRes = await pool.query('SELECT * FROM hong_comments ORDER BY created_at ASC');
  const commentMap = new Map();
  for (const c of commentsRes.rows) {
    if (!commentMap.has(c.diary_id)) commentMap.set(c.diary_id, []);
    commentMap.get(c.diary_id).push({
      id: c.id,
      diaryId: c.diary_id,
      author: c.author,
      content: c.content,
      createdAt: c.created_at
    });
  }

  return res.rows.map(r => ({
    id: r.id,
    title: r.title,
    dateStr: r.date_str,
    place: r.place,
    category: r.category,
    weather: r.weather,
    mood: r.mood,
    rating: r.rating,
    content: r.content,
    photoData: r.photo_data || '',
    coverTheme: r.cover_theme || 'rose-blossom',
    tags: r.tags || [],
    author: r.author,
    likes: r.likes,
    createdAt: r.created_at,
    comments: commentMap.get(r.id) || []
  }));
}

async function addDiary(payload) {
  const id = 'diary-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
  const today = new Date().toISOString().slice(0, 10);
  const category = VALID_CATEGORIES.includes(payload.category) ? payload.category : '카페';
  const rating = Math.min(5, Math.max(1, parseInt(payload.rating, 10) || 5));
  const tags = Array.isArray(payload.tags)
    ? payload.tags.map(t => String(t).replace(/^#/, '').trim()).filter(Boolean).slice(0, 6)
    : [];
  const coverTheme = COVER_THEMES.includes(payload.coverTheme)
    ? payload.coverTheme
    : COVER_THEMES[Math.floor(Math.random() * COVER_THEMES.length)];

  const record = {
    id,
    title: String(payload.title || '').trim().slice(0, 100),
    dateStr: (payload.dateStr || today).trim().slice(0, 15),
    place: String(payload.place || '').trim().slice(0, 100),
    category,
    weather: String(payload.weather || '☀️ 맑음').trim().slice(0, 25),
    mood: String(payload.mood || '🥰 설렘').trim().slice(0, 25),
    rating,
    content: String(payload.content || '').trim().slice(0, 2000),
    photoData: typeof payload.photoData === 'string' ? payload.photoData : '',
    coverTheme,
    tags,
    author: String(payload.author || '🐰 홍이').trim().slice(0, 35),
    likes: 0,
    createdAt: new Date().toISOString(),
    comments: []
  };

  if (useLocalFallback) {
    ensureLocalState().diaries.unshift(record);
    saveLocalState();
    return record;
  }

  const res = await pool.query(`
    INSERT INTO hong_diaries (id, title, date_str, place, category, weather, mood, rating, content, photo_data, cover_theme, tags, author, likes, created_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,0,NOW())
    RETURNING *;
  `, [
    record.id, record.title, record.dateStr, record.place, record.category,
    record.weather, record.mood, record.rating, record.content, record.photoData,
    record.coverTheme, record.tags, record.author
  ]);

  const r = res.rows[0];
  return {
    id: r.id,
    title: r.title,
    dateStr: r.date_str,
    place: r.place,
    category: r.category,
    weather: r.weather,
    mood: r.mood,
    rating: r.rating,
    content: r.content,
    photoData: r.photo_data || '',
    coverTheme: r.cover_theme,
    tags: r.tags || [],
    author: r.author,
    likes: r.likes,
    createdAt: r.created_at,
    comments: []
  };
}

async function updateDiary(id, payload) {
  const category = VALID_CATEGORIES.includes(payload.category) ? payload.category : '카페';
  const rating = Math.min(5, Math.max(1, parseInt(payload.rating, 10) || 5));
  const tags = Array.isArray(payload.tags)
    ? payload.tags.map(t => String(t).replace(/^#/, '').trim()).filter(Boolean).slice(0, 6)
    : [];

  if (useLocalFallback) {
    const list = ensureLocalState().diaries;
    const idx = list.findIndex(d => d.id === id);
    if (idx === -1) return null;
    const prev = list[idx];
    const updated = {
      ...prev,
      title: String(payload.title || prev.title).trim().slice(0, 100),
      dateStr: (payload.dateStr || prev.dateStr).trim().slice(0, 15),
      place: String(payload.place !== undefined ? payload.place : prev.place).trim().slice(0, 100),
      category,
      weather: String(payload.weather || prev.weather).trim().slice(0, 25),
      mood: String(payload.mood || prev.mood).trim().slice(0, 25),
      rating,
      content: String(payload.content !== undefined ? payload.content : prev.content).trim().slice(0, 2000),
      photoData: payload.photoData !== undefined ? payload.photoData : prev.photoData,
      coverTheme: payload.coverTheme || prev.coverTheme,
      tags
    };
    list[idx] = updated;
    saveLocalState();
    return updated;
  }

  const res = await pool.query(`
    UPDATE hong_diaries
    SET title = $2, date_str = $3, place = $4, category = $5,
        weather = $6, mood = $7, rating = $8, content = $9,
        photo_data = $10, cover_theme = $11, tags = $12
    WHERE id = $1
    RETURNING *;
  `, [
    id,
    String(payload.title || '').trim().slice(0, 100),
    String(payload.dateStr || '').trim().slice(0, 15),
    String(payload.place || '').trim().slice(0, 100),
    category,
    String(payload.weather || '☀️ 맑음').trim().slice(0, 25),
    String(payload.mood || '🥰 설렘').trim().slice(0, 25),
    rating,
    String(payload.content || '').trim().slice(0, 2000),
    typeof payload.photoData === 'string' ? payload.photoData : '',
    payload.coverTheme || 'rose-blossom',
    tags
  ]);

  if (res.rows.length === 0) return null;
  const r = res.rows[0];
  const cRes = await pool.query('SELECT * FROM hong_comments WHERE diary_id = $1 ORDER BY created_at ASC', [id]);
  return {
    id: r.id,
    title: r.title,
    dateStr: r.date_str,
    place: r.place,
    category: r.category,
    weather: r.weather,
    mood: r.mood,
    rating: r.rating,
    content: r.content,
    photoData: r.photo_data || '',
    coverTheme: r.cover_theme,
    tags: r.tags || [],
    author: r.author,
    likes: r.likes,
    createdAt: r.created_at,
    comments: cRes.rows.map(c => ({
      id: c.id,
      diaryId: c.diary_id,
      author: c.author,
      content: c.content,
      createdAt: c.created_at
    }))
  };
}

async function likeDiary(id) {
  if (useLocalFallback) {
    const item = ensureLocalState().diaries.find(d => d.id === id);
    if (!item) return null;
    item.likes = (item.likes || 0) + 1;
    saveLocalState();
    return { id: item.id, likes: item.likes };
  }
  const res = await pool.query('UPDATE hong_diaries SET likes = likes + 1 WHERE id = $1 RETURNING id, likes;', [id]);
  if (res.rows.length === 0) return null;
  return res.rows[0];
}

async function deleteDiary(id) {
  if (useLocalFallback) {
    const list = ensureLocalState().diaries;
    const before = list.length;
    ensureLocalState().diaries = list.filter(d => d.id !== id);
    saveLocalState();
    return ensureLocalState().diaries.length < before;
  }
  const res = await pool.query('DELETE FROM hong_diaries WHERE id = $1 RETURNING id;', [id]);
  return res.rows.length > 0;
}

// ============================================================================
// Comment Operations (Partner Sweet Notes on Diary)
// ============================================================================
async function addComment(diaryId, { author, content }) {
  const comment = {
    id: 'cmt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
    diaryId,
    author: String(author || '🐻 자기').trim().slice(0, 35),
    content: String(content || '').trim().slice(0, 300),
    createdAt: new Date().toISOString()
  };

  if (useLocalFallback) {
    const diary = ensureLocalState().diaries.find(d => d.id === diaryId);
    if (!diary) return null;
    if (!Array.isArray(diary.comments)) diary.comments = [];
    diary.comments.push(comment);
    saveLocalState();
    return comment;
  }

  const res = await pool.query(`
    INSERT INTO hong_comments (id, diary_id, author, content, created_at)
    VALUES ($1, $2, $3, $4, NOW())
    RETURNING *;
  `, [comment.id, diaryId, comment.author, comment.content]);

  const r = res.rows[0];
  return {
    id: r.id,
    diaryId: r.diary_id,
    author: r.author,
    content: r.content,
    createdAt: r.created_at
  };
}

async function deleteComment(commentId) {
  if (useLocalFallback) {
    let removed = false;
    for (const d of ensureLocalState().diaries) {
      if (Array.isArray(d.comments)) {
        const before = d.comments.length;
        d.comments = d.comments.filter(c => c.id !== commentId);
        if (d.comments.length < before) removed = true;
      }
    }
    if (removed) saveLocalState();
    return removed;
  }
  const res = await pool.query('DELETE FROM hong_comments WHERE id = $1 RETURNING id;', [commentId]);
  return res.rows.length > 0;
}

// ============================================================================
// Wishlist (Date Bucket List) Operations
// ============================================================================
async function getWishes() {
  if (useLocalFallback) {
    return [...(ensureLocalState().wishes || [])].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      return String(b.createdAt).localeCompare(String(a.createdAt));
    });
  }
  const res = await pool.query('SELECT * FROM hong_wishes ORDER BY completed ASC, created_at DESC;');
  return res.rows.map(r => ({
    id: r.id,
    title: r.title,
    category: r.category,
    memo: r.memo,
    completed: r.completed,
    completedAt: r.completed_at,
    author: r.author,
    createdAt: r.created_at
  }));
}

async function addWish({ title, category, memo, author }) {
  const wish = {
    id: 'wish-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
    title: String(title || '').trim().slice(0, 120),
    category: VALID_CATEGORIES.includes(category) ? category : '여행',
    memo: String(memo || '').trim().slice(0, 200),
    completed: false,
    completedAt: null,
    author: String(author || '🐰 홍이').trim().slice(0, 35),
    createdAt: new Date().toISOString()
  };

  if (useLocalFallback) {
    ensureLocalState().wishes.unshift(wish);
    saveLocalState();
    return wish;
  }

  const res = await pool.query(`
    INSERT INTO hong_wishes (id, title, category, memo, completed, author, created_at)
    VALUES ($1, $2, $3, $4, FALSE, $5, NOW())
    RETURNING *;
  `, [wish.id, wish.title, wish.category, wish.memo, wish.author]);

  const r = res.rows[0];
  return {
    id: r.id,
    title: r.title,
    category: r.category,
    memo: r.memo,
    completed: r.completed,
    completedAt: r.completed_at,
    author: r.author,
    createdAt: r.created_at
  };
}

async function toggleWish(id) {
  if (useLocalFallback) {
    const w = ensureLocalState().wishes.find(item => item.id === id);
    if (!w) return null;
    w.completed = !w.completed;
    w.completedAt = w.completed ? new Date().toISOString() : null;
    saveLocalState();
    return w;
  }
  const res = await pool.query(`
    UPDATE hong_wishes
    SET completed = NOT completed,
        completed_at = CASE WHEN NOT completed THEN NOW() ELSE NULL END
    WHERE id = $1
    RETURNING *;
  `, [id]);
  if (res.rows.length === 0) return null;
  const r = res.rows[0];
  return {
    id: r.id,
    title: r.title,
    category: r.category,
    memo: r.memo,
    completed: r.completed,
    completedAt: r.completed_at,
    author: r.author,
    createdAt: r.created_at
  };
}

async function deleteWish(id) {
  if (useLocalFallback) {
    const list = ensureLocalState().wishes;
    const before = list.length;
    ensureLocalState().wishes = list.filter(w => w.id !== id);
    saveLocalState();
    return ensureLocalState().wishes.length < before;
  }
  const res = await pool.query('DELETE FROM hong_wishes WHERE id = $1 RETURNING id;', [id]);
  return res.rows.length > 0;
}

// ============================================================================
// Couple Secret Chat Operations
// ============================================================================
async function getChats(limit = 100) {
  if (useLocalFallback) {
    const list = ensureLocalState().chats || [];
    return list.slice(-limit);
  }
  const res = await pool.query(`
    SELECT * FROM (
      SELECT * FROM hong_chats
      ORDER BY created_at DESC
      LIMIT $1
    ) sub
    ORDER BY created_at ASC;
  `, [limit]);

  return res.rows.map(r => ({
    id: r.id,
    sender: r.sender,
    message: r.message,
    time: r.time,
    avatarColor: r.avatar_color,
    isSystem: r.is_system,
    createdAt: r.created_at
  }));
}

async function addChat({ sender, message, time, avatarColor, isSystem = false }) {
  const id = 'chat-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5);
  const now = new Date();
  const timeStr = time || `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const item = {
    id,
    sender: String(sender || '🐰 홍이').trim().slice(0, 35),
    message: String(message || '').trim().slice(0, 350),
    time: timeStr,
    avatarColor: avatarColor || '#FF7597',
    isSystem: Boolean(isSystem),
    createdAt: now.toISOString()
  };

  if (useLocalFallback) {
    ensureLocalState().chats.push(item);
    saveLocalState();
    return item;
  }

  const res = await pool.query(`
    INSERT INTO hong_chats (id, sender, message, time, avatar_color, is_system, created_at)
    VALUES ($1, $2, $3, $4, $5, $6, NOW())
    RETURNING *;
  `, [item.id, item.sender, item.message, item.time, item.avatarColor, item.isSystem]);

  const r = res.rows[0];
  return {
    id: r.id,
    sender: r.sender,
    message: r.message,
    time: r.time,
    avatarColor: r.avatar_color,
    isSystem: r.is_system,
    createdAt: r.created_at
  };
}

module.exports = {
  pool,
  initDB,
  getStorageMode,
  getProfile,
  updateProfile,
  getDiaries,
  addDiary,
  updateDiary,
  likeDiary,
  deleteDiary,
  addComment,
  deleteComment,
  getWishes,
  addWish,
  toggleWish,
  deleteWish,
  getChats,
  addChat
};
