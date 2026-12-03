// Real-time Couple Secret Chat Module (WebSocket + HTTP/Polling Fallback)
class HongChat {
  constructor(app) {
    this.app = app;
    this.ws = null;
    this.wsConnected = false;
    this.renderedIds = new Set();
    this.unreadCount = 0;
    this.activeTab = 'diary';
    this.pollTimer = null;

    this.initDOM();
    this.loadHistory();
    this.connectWebSocket();
  }

  initDOM() {
    this.chatList = document.getElementById('chat-messages-list');
    this.splitChatList = document.getElementById('split-chat-messages-list');

    this.chatInput = document.getElementById('chat-input');
    this.splitChatInput = document.getElementById('split-chat-input');

    this.chatSendBtn = document.getElementById('chat-send-btn');
    this.splitChatSendBtn = document.getElementById('split-chat-send-btn');

    this.nickDisplay = document.getElementById('chat-user-nickname');
    this.splitNickDisplay = document.getElementById('split-chat-user-nickname');

    this.onlineBadge = document.getElementById('online-users-count');
    this.splitOnlineBadge = document.getElementById('split-online-users-count');
    this.unreadBadge = document.getElementById('chat-nav-badge');

    this.syncSenderUI();

    if (this.chatSendBtn) {
      this.chatSendBtn.addEventListener('click', () => this.sendFromInput(this.chatInput));
    }
    if (this.splitChatSendBtn) {
      this.splitChatSendBtn.addEventListener('click', () => this.sendFromInput(this.splitChatInput));
    }

    if (this.chatInput) {
      this.chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          this.sendFromInput(this.chatInput);
        }
      });
    }

    if (this.splitChatInput) {
      this.splitChatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          this.sendFromInput(this.splitChatInput);
        }
      });
    }

    document.querySelectorAll('.quick-emoji-btn, .quick-emoji-btn-split').forEach(btn => {
      btn.addEventListener('click', () => {
        const emoji = btn.getAttribute('data-emoji');
        if (emoji) this.sendMessage(emoji);
      });
    });

    document.querySelectorAll('.quick-phrase-btn, .quick-phrase-btn-split').forEach(btn => {
      btn.addEventListener('click', () => {
        const phrase = btn.getAttribute('data-phrase');
        if (phrase) this.sendMessage(phrase);
      });
    });
  }

  getCurrentSender() {
    return this.app ? this.app.getActiveAuthorLabel() : '🐰 홍이';
  }

  getCurrentColor() {
    return this.app && this.app.activeRole === 'partner2' ? '#FF9A8B' : '#FF6B93';
  }

  syncSenderUI() {
    const label = this.getCurrentSender();
    if (this.nickDisplay) this.nickDisplay.textContent = label;
    if (this.splitNickDisplay) this.splitNickDisplay.textContent = label;
  }

  setActiveTab(tab) {
    this.activeTab = tab;
    if (tab === 'chat') {
      this.unreadCount = 0;
      this.updateUnreadBadge();
      this.scrollToBottom();
    }
  }

  updateUnreadBadge() {
    if (!this.unreadBadge) return;
    if (this.unreadCount > 0) {
      this.unreadBadge.textContent = this.unreadCount > 99 ? '99+' : String(this.unreadCount);
      this.unreadBadge.classList.add('visible');
    } else {
      this.unreadBadge.classList.remove('visible');
    }
  }

  async loadHistory() {
    try {
      const res = await fetch('/api/chats');
      const data = await res.json();
      if (data.success && Array.isArray(data.chats)) {
        data.chats.forEach(c => this.renderMessage(c, false));
        this.scrollToBottom();
      }
    } catch (err) {
      console.error('Failed to load chats:', err);
    }
  }

  connectWebSocket() {
    try {
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${location.host}`;
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.wsConnected = true;
        if (this.pollTimer) {
          clearInterval(this.pollTimer);
          this.pollTimer = null;
        }
      };

      this.ws.onmessage = (event) => {
        try {
          const { type, payload } = JSON.parse(event.data);
          this.handleRealtimeEvent(type, payload);
        } catch (e) {
          console.error('WS parse error:', e);
        }
      };

      this.ws.onclose = () => {
        this.wsConnected = false;
        this.startPollingFallback();
      };

      this.ws.onerror = () => {
        this.wsConnected = false;
        this.startPollingFallback();
      };
    } catch (err) {
      this.startPollingFallback();
    }
  }

  startPollingFallback() {
    if (this.pollTimer) return;
    this.pollTimer = setInterval(() => this.loadHistory(), 6000);
  }

  handleRealtimeEvent(type, payload) {
    if (type === 'NEW_CHAT') {
      this.renderMessage(payload, true);
    } else if (type === 'USER_COUNT') {
      const count = payload?.count || 1;
      const text = count >= 2 ? '💕 우리 둘 접속중' : '💌 연결됨 (1명)';
      if (this.onlineBadge) this.onlineBadge.textContent = text;
      if (this.splitOnlineBadge) this.splitOnlineBadge.textContent = text;
    } else if (this.app && typeof this.app.onRealtimeEvent === 'function') {
      this.app.onRealtimeEvent(type, payload);
    }
  }

  sendFromInput(inputEl) {
    if (!inputEl) return;
    const text = inputEl.value.trim();
    if (!text) return;
    this.sendMessage(text);
    inputEl.value = '';
    inputEl.focus();
  }

  async sendMessage(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return;

    const payload = {
      sender: this.getCurrentSender(),
      message: trimmed,
      avatarColor: this.getCurrentColor()
    };

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'CHAT_MESSAGE', payload }));
      return;
    }

    try {
      const res = await fetch('/api/chats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success && data.chat) {
        this.renderMessage(data.chat, true);
      }
    } catch (err) {
      console.error('Send chat HTTP error:', err);
    }
  }

  renderMessage(chat, isNew = false) {
    if (!chat || !chat.id || this.renderedIds.has(chat.id)) return;
    this.renderedIds.add(chat.id);

    const mine = chat.sender === this.getCurrentSender();

    [this.chatList, this.splitChatList].forEach(container => {
      if (!container) return;
      if (chat.isSystem) {
        const sys = document.createElement('div');
        sys.className = 'chat-system-msg';
        sys.textContent = chat.message;
        container.appendChild(sys);
        return;
      }

      const row = document.createElement('div');
      row.className = `chat-bubble-row ${mine ? 'mine' : 'theirs'}`;

      const senderEl = document.createElement('div');
      senderEl.className = 'chat-sender-name';
      senderEl.textContent = chat.sender;

      const wrap = document.createElement('div');
      wrap.className = 'chat-bubble-wrap';

      const bubble = document.createElement('div');
      bubble.className = 'chat-bubble';
      bubble.textContent = chat.message;

      const time = document.createElement('span');
      time.className = 'chat-time';
      time.textContent = chat.time || '';

      wrap.appendChild(bubble);
      wrap.appendChild(time);

      row.appendChild(senderEl);
      row.appendChild(wrap);
      container.appendChild(row);
    });

    if (isNew) {
      this.scrollToBottom();
      const isDesktopSplit = window.innerWidth >= 960 && document.body.classList.contains('dual-split-mode');
      if (!mine && !chat.isSystem && this.activeTab !== 'chat' && !isDesktopSplit) {
        this.unreadCount++;
        this.updateUnreadBadge();
      }
    }
  }

  reRenderAllForRoleSwitch() {
    this.syncSenderUI();
    this.renderedIds.clear();
    if (this.chatList) this.chatList.innerHTML = '';
    if (this.splitChatList) this.splitChatList.innerHTML = '';
    this.loadHistory();
  }

  scrollToBottom() {
    [this.chatList, this.splitChatList].forEach(el => {
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}

window.HongChat = HongChat;
