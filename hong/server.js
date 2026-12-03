require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const os = require('os');
const { WebSocketServer, WebSocket } = require('ws');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3001;

// Initialize DB on first request (Vercel cold start safe)
let dbInitialized = false;
app.use(async (req, res, next) => {
  if (!dbInitialized) {
    try {
      await db.initDB();
      dbInitialized = true;
    } catch (err) {
      console.error('Database init on request error:', err);
    }
  }
  next();
});

// Middleware (allow base64 compressed diary photos up to 6MB)
app.use(express.json({ limit: '6mb' }));
app.use('/img', express.static(path.join(__dirname, 'img')));
app.use(express.static(path.join(__dirname, 'public')));

// Event broadcaster callback for WebSockets
let broadcastCallback = null;
function broadcast(type, payload) {
  if (broadcastCallback) {
    broadcastCallback(type, payload);
  }
}

// ============================================================================
// REST APIs
// ============================================================================

// 1. Couple Profile
app.get('/api/profile', async (req, res) => {
  try {
    const profile = await db.getProfile();
    res.json({ success: true, profile, storage: db.getStorageMode() });
  } catch (err) {
    console.error('API getProfile error:', err);
    res.status(500).json({ success: false, message: '커플 프로필을 불러오지 못했어요.' });
  }
});

app.put('/api/profile', async (req, res) => {
  try {
    const profile = await db.updateProfile(req.body || {});
    broadcast('PROFILE_UPDATED', profile);
    res.json({ success: true, profile });
  } catch (err) {
    console.error('API updateProfile error:', err);
    res.status(500).json({ success: false, message: '커플 설정 저장에 실패했어요.' });
  }
});

// 2. Date Diaries
app.get('/api/diaries', async (req, res) => {
  try {
    const { category, search, sort } = req.query;
    const diaries = await db.getDiaries({ category, search, sort });
    res.json({ success: true, count: diaries.length, diaries });
  } catch (err) {
    console.error('API getDiaries error:', err);
    res.status(500).json({ success: false, message: '데이트 일기를 불러오는 중 오류가 발생했어요.' });
  }
});

app.post('/api/diaries', async (req, res) => {
  try {
    const { title } = req.body || {};
    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: '데이트 제목을 입력해주세요 💕' });
    }
    const diary = await db.addDiary(req.body);
    broadcast('DIARY_ADDED', diary);
    res.status(201).json({ success: true, diary });
  } catch (err) {
    console.error('API addDiary error:', err);
    res.status(500).json({ success: false, message: '일기 저장에 실패했어요.' });
  }
});

app.put('/api/diaries/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updated = await db.updateDiary(id, req.body || {});
    if (!updated) {
      return res.status(404).json({ success: false, message: '수정할 일기를 찾지 못했어요.' });
    }
    broadcast('DIARY_UPDATED', updated);
    res.json({ success: true, diary: updated });
  } catch (err) {
    console.error('API updateDiary error:', err);
    res.status(500).json({ success: false, message: '일기 수정에 실패했어요.' });
  }
});

app.post('/api/diaries/:id/like', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.likeDiary(id);
    if (!result) {
      return res.status(404).json({ success: false, message: '해당 일기를 찾지 못했어요.' });
    }
    broadcast('DIARY_LIKED', result);
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('API likeDiary error:', err);
    res.status(500).json({ success: false, message: '하트 보내기에 실패했어요.' });
  }
});

app.delete('/api/diaries/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const ok = await db.deleteDiary(id);
    if (!ok) {
      return res.status(404).json({ success: false, message: '삭제할 일기가 없어요.' });
    }
    broadcast('DIARY_DELETED', { id });
    res.json({ success: true });
  } catch (err) {
    console.error('API deleteDiary error:', err);
    res.status(500).json({ success: false, message: '일기 삭제에 실패했어요.' });
  }
});

// 3. Diary Partner Comments
app.post('/api/diaries/:id/comments', async (req, res) => {
  try {
    const { id } = req.params;
    const { author, content } = req.body || {};
    if (!content || !content.trim()) {
      return res.status(400).json({ success: false, message: '한마디를 입력해주세요 💌' });
    }
    const comment = await db.addComment(id, { author, content });
    if (!comment) {
      return res.status(404).json({ success: false, message: '해당 일기를 찾지 못했어요.' });
    }
    broadcast('COMMENT_ADDED', comment);
    res.status(201).json({ success: true, comment });
  } catch (err) {
    console.error('API addComment error:', err);
    res.status(500).json({ success: false, message: '답글 저장에 실패했어요.' });
  }
});

app.delete('/api/comments/:id', async (req, res) => {
  try {
    const ok = await db.deleteComment(req.params.id);
    if (!ok) {
      return res.status(404).json({ success: false, message: '삭제할 답글이 없어요.' });
    }
    broadcast('COMMENT_DELETED', { id: req.params.id });
    res.json({ success: true });
  } catch (err) {
    console.error('API deleteComment error:', err);
    res.status(500).json({ success: false, message: '답글 삭제에 실패했어요.' });
  }
});

// 4. Date Bucket List (Wishes)
app.get('/api/wishes', async (req, res) => {
  try {
    const wishes = await db.getWishes();
    res.json({ success: true, wishes });
  } catch (err) {
    console.error('API getWishes error:', err);
    res.status(500).json({ success: false, message: '위시리스트를 불러오지 못했어요.' });
  }
});

app.post('/api/wishes', async (req, res) => {
  try {
    const { title, category, memo, author } = req.body || {};
    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: '같이 하고 싶은 데이트를 입력해주세요 🎀' });
    }
    const wish = await db.addWish({ title, category, memo, author });
    broadcast('WISH_ADDED', wish);
    res.status(201).json({ success: true, wish });
  } catch (err) {
    console.error('API addWish error:', err);
    res.status(500).json({ success: false, message: '위시 추가에 실패했어요.' });
  }
});

app.patch('/api/wishes/:id/toggle', async (req, res) => {
  try {
    const wish = await db.toggleWish(req.params.id);
    if (!wish) {
      return res.status(404).json({ success: false, message: '해당 위시를 찾지 못했어요.' });
    }
    broadcast('WISH_TOGGLED', wish);
    res.json({ success: true, wish });
  } catch (err) {
    console.error('API toggleWish error:', err);
    res.status(500).json({ success: false, message: '상태 변경에 실패했어요.' });
  }
});

app.delete('/api/wishes/:id', async (req, res) => {
  try {
    const ok = await db.deleteWish(req.params.id);
    if (!ok) {
      return res.status(404).json({ success: false, message: '삭제할 위시가 없어요.' });
    }
    broadcast('WISH_DELETED', { id: req.params.id });
    res.json({ success: true });
  } catch (err) {
    console.error('API deleteWish error:', err);
    res.status(500).json({ success: false, message: '위시 삭제에 실패했어요.' });
  }
});

// 5. Couple Secret Chat
app.get('/api/chats', async (req, res) => {
  try {
    const chats = await db.getChats(100);
    res.json({ success: true, chats });
  } catch (err) {
    console.error('API getChats error:', err);
    res.status(500).json({ success: false, message: '우리톡 대화를 불러오지 못했어요.' });
  }
});

app.post('/api/chats', async (req, res) => {
  try {
    const { sender, message, avatarColor } = req.body || {};
    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: '메시지를 입력해주세요 💌' });
    }
    const chat = await db.addChat({ sender, message, avatarColor });
    broadcast('NEW_CHAT', chat);
    res.status(201).json({ success: true, chat });
  } catch (err) {
    console.error('API addChat error:', err);
    res.status(500).json({ success: false, message: '메시지 전송에 실패했어요.' });
  }
});

// 6. Health Check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'hong-date-diary', storage: db.getStorageMode(), time: new Date().toISOString() });
});

// SPA Fallback
app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ success: false, message: 'API not found' });
  }
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ============================================================================
// Local Server & WebSocket Initialization
// ============================================================================
function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

if (!process.env.VERCEL) {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });

  let onlineUsers = 0;

  broadcastCallback = (type, payload) => {
    const msg = JSON.stringify({ type, payload, timestamp: Date.now() });
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(msg);
      }
    });
  };

  wss.on('connection', (ws) => {
    onlineUsers++;
    broadcast('USER_COUNT', { count: onlineUsers });

    ws.on('message', async (raw) => {
      try {
        const data = JSON.parse(raw.toString());
        if (data.type === 'CHAT_MESSAGE') {
          const { sender, message, avatarColor } = data.payload || {};
          if (!message || !message.trim()) return;
          const newChat = await db.addChat({ sender, message, avatarColor });
          broadcast('NEW_CHAT', newChat);
        }
      } catch (err) {
        console.error('WS Message error:', err);
      }
    });

    ws.on('close', () => {
      onlineUsers = Math.max(0, onlineUsers - 1);
      broadcast('USER_COUNT', { count: onlineUsers });
    });
  });

  server.listen(PORT, async () => {
    try {
      await db.initDB();
      dbInitialized = true;
    } catch (e) {
      console.error('DB startup init failed:', e);
    }
    const localIp = getLocalIP();
    console.log('='.repeat(60));
    console.log(`💖 [Hong Diary - 우리 커플 데이트 일기] 서버 실행 완료!`);
    console.log(`💾 저장소 모드:   ${db.getStorageMode() === 'postgresql' ? 'Neon PostgreSQL' : 'Local JSON (data/db.json)'}`);
    console.log(`📱 로컬 접속:    http://localhost:${PORT}`);
    console.log(`📱 모바일 접속:  http://${localIp}:${PORT}`);
    console.log('='.repeat(60));
  });
}

module.exports = app;
