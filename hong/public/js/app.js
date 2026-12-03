// Hong Diary — Main Couple Date Diary Application
class HongApp {
  constructor() {
    this.profile = {
      coupleTitle: '홍이 ❤️ 짝꿍의 데이트 일기',
      partner1Name: '홍이',
      partner1Emoji: '🐰',
      partner2Name: '자기',
      partner2Emoji: '🐻',
      startDate: '2025-12-03',
      motto: '우리의 모든 랠리가 사랑으로 가득하길 🌸🎾',
      couplePhoto: '/img/KakaoTalk_20261203_090921590_03.jpg'
    };

    this.activeRole = localStorage.getItem('hong_active_role') || 'partner1';
    this.diaries = [];
    this.wishes = [];

    this.currentCategory = '전체';
    this.currentSort = 'dateDesc';
    this.searchQuery = '';
    this.activeTab = 'diary';
    this.wishFilter = 'all';

    // Calendar state
    const now = new Date();
    this.calYear = now.getFullYear();
    this.calMonth = now.getMonth(); // 0-indexed
    this.selectedDateStr = this.formatDateYMD(now);

    // Form state
    this.selectedRating = 5;
    this.selectedCoverTheme = 'rose-blossom';
    this.uploadedPhotoData = '';
    this.pendingCouplePhoto = '';
    this.viewingDiaryId = null;

    this.categoryEmojis = {
      '테니스': '🎾',
      '카페': '☕',
      '맛집': '🍽️',
      '문화/영화': '🎬',
      '여행': '✈️',
      '산책/야경': '🌙',
      '기념일': '🎂',
      '집데이트': '🏠'
    };

    this.ratingLabels = {
      1: '1.0 살짝 아쉬웠어요',
      2: '2.0 소소한 하루',
      3: '3.0 기분 좋은 데이트',
      4: '4.0 너무 행복했어요 💕',
      5: '5.0 완벽한 하루였어요! ✨'
    };

    this.init();
  }

  async init() {
    this.applySavedTheme();
    this.bindEvents();
    await Promise.all([
      this.fetchProfile(),
      this.fetchDiaries(),
      this.fetchWishes()
    ]);
    this.chat = new window.HongChat(this);
    window.hongChat = this.chat;
  }

  // ==========================================================================
  // Utilities
  // ==========================================================================
  escapeHTML(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  formatDateYMD(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  formatPrettyDate(dateStr) {
    if (!dateStr) return '';
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3) return dateStr;
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    return `${parts[0]}.${String(parts[1]).padStart(2, '0')}.${String(parts[2]).padStart(2, '0')} (${days[d.getDay()]})`;
  }

  getActiveAuthorLabel() {
    if (this.activeRole === 'partner2') {
      return `${this.profile.partner2Emoji} ${this.profile.partner2Name}`;
    }
    return `${this.profile.partner1Emoji} ${this.profile.partner1Name}`;
  }

  showToast(message) {
    const el = document.getElementById('lovely-toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  applySavedTheme() {
    const saved = localStorage.getItem('hong_theme');
    if (saved === 'dark') {
      document.body.classList.add('dark-theme');
      const btn = document.getElementById('theme-toggle');
      if (btn) btn.textContent = '☀️';
    }
  }

  // ==========================================================================
  // Event Binding
  // ==========================================================================
  bindEvents() {
    // Desktop Dual View & Theme Toggle
    const splitBtn = document.getElementById('split-view-toggle');
    if (splitBtn) {
      splitBtn.addEventListener('click', () => {
        document.body.classList.toggle('dual-split-mode');
        splitBtn.classList.toggle('active');
      });
    }

    const themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const isDark = document.body.classList.toggle('dark-theme');
        themeBtn.textContent = isDark ? '☀️' : '🌙';
        localStorage.setItem('hong_theme', isDark ? 'dark' : 'light');
      });
    }

    // Bottom Navigation
    document.querySelectorAll('.nav-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        if (tab === 'add') {
          this.openDiaryFormModal();
        } else {
          this.switchTab(tab);
        }
      });
    });

    // Role Switcher (Partner 1 <-> Partner 2)
    const roleBtn = document.getElementById('role-switch-btn');
    if (roleBtn) {
      roleBtn.addEventListener('click', () => {
        this.activeRole = this.activeRole === 'partner1' ? 'partner2' : 'partner1';
        localStorage.setItem('hong_active_role', this.activeRole);
        this.renderProfileHeader();
        if (this.chat) this.chat.reRenderAllForRoleSwitch();
        this.showToast(`${this.getActiveAuthorLabel()} 모드로 전환했어요 💕`);
      });
    }

    // Open Couple Settings
    ['open-settings-btn', 'open-couple-settings-brand', 'dday-banner-btn'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', () => this.openCoupleSettingsModal());
    });

    // Search & Sort
    const searchInput = document.getElementById('diary-search-input');
    const clearSearch = document.getElementById('clear-search-btn');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.searchQuery = e.target.value.trim().toLowerCase();
        if (clearSearch) clearSearch.style.display = this.searchQuery ? 'flex' : 'none';
        this.renderDiaries();
      });
    }
    if (clearSearch) {
      clearSearch.addEventListener('click', () => {
        searchInput.value = '';
        this.searchQuery = '';
        clearSearch.style.display = 'none';
        this.renderDiaries();
      });
    }

    const sortSelect = document.getElementById('diary-sort-select');
    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        this.currentSort = e.target.value;
        this.renderDiaries();
      });
    }

    // Category Pills
    document.querySelectorAll('.cat-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('.cat-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        this.currentCategory = pill.getAttribute('data-category');
        this.renderDiaries();
      });
    });

    // Calendar Controls
    document.getElementById('cal-prev-month')?.addEventListener('click', () => {
      this.calMonth--;
      if (this.calMonth < 0) { this.calMonth = 11; this.calYear--; }
      this.renderCalendar();
    });
    document.getElementById('cal-next-month')?.addEventListener('click', () => {
      this.calMonth++;
      if (this.calMonth > 11) { this.calMonth = 0; this.calYear++; }
      this.renderCalendar();
    });
    document.getElementById('write-for-selected-day-btn')?.addEventListener('click', () => {
      this.openDiaryFormModal(null, { dateStr: this.selectedDateStr });
    });

    // Wish Form & Filters
    document.getElementById('add-wish-form')?.addEventListener('submit', (e) => this.handleAddWish(e));
    document.querySelectorAll('.wish-filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.wish-filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.wishFilter = btn.getAttribute('data-wish-filter');
        this.renderWishes();
      });
    });

    // Diary Form Modal Events
    document.getElementById('close-diary-form-btn')?.addEventListener('click', () => this.closeModal('diary-form-modal'));
    document.getElementById('diary-form')?.addEventListener('submit', (e) => this.handleDiarySubmit(e));

    // Photo Upload & Compression
    const photoArea = document.getElementById('photo-upload-area');
    const photoInput = document.getElementById('diary-photo-input');
    const removePhotoBtn = document.getElementById('remove-photo-btn');

    photoArea?.addEventListener('click', (e) => {
      if (e.target === removePhotoBtn) return;
      photoInput?.click();
    });

    photoInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) this.compressAndPreviewImage(file);
    });

    removePhotoBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setPhotoPreview('');
      if (photoInput) photoInput.value = '';
    });

    // Cover Theme Dots
    document.querySelectorAll('.theme-dot').forEach(dot => {
      dot.addEventListener('click', () => {
        document.querySelectorAll('.theme-dot').forEach(d => d.classList.remove('active'));
        dot.classList.add('active');
        this.selectedCoverTheme = dot.getAttribute('data-theme');
      });
    });

    // Heart Rating Buttons
    document.querySelectorAll('.heart-rate-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.setFormRating(parseInt(btn.getAttribute('data-rate'), 10));
      });
    });

    // Detail Modal Events
    document.getElementById('close-detail-modal-btn')?.addEventListener('click', () => this.closeModal('diary-detail-modal'));
    document.getElementById('detail-edit-btn')?.addEventListener('click', () => this.editCurrentDetailDiary());
    document.getElementById('detail-delete-btn')?.addEventListener('click', () => this.deleteCurrentDetailDiary());
    document.getElementById('detail-comment-form')?.addEventListener('submit', (e) => this.handleAddComment(e));

    // Auto-pick court-mint cover when tennis theme is selected (and no photo uploaded)
    document.querySelectorAll('input[name="diary-category"]').forEach(radio => {
      radio.addEventListener('change', (e) => {
        if (!this.uploadedPhotoData && e.target.value === '테니스') {
          this.setCoverTheme('court-mint');
        }
      });
    });

    // Couple Settings Modal Events
    document.getElementById('close-settings-modal-btn')?.addEventListener('click', () => this.closeModal('couple-settings-modal'));
    document.getElementById('couple-settings-form')?.addEventListener('submit', (e) => this.handleProfileSave(e));

    const couplePhotoInput = document.getElementById('setting-couple-photo-input');
    document.getElementById('pick-couple-photo-btn')?.addEventListener('click', () => couplePhotoInput?.click());
    document.getElementById('setting-couple-photo-thumb')?.addEventListener('click', () => couplePhotoInput?.click());
    couplePhotoInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) {
        this.compressImage(file, 360, 0.82, (dataUrl) => {
          this.pendingCouplePhoto = dataUrl;
          this.updateCouplePhotoSettingPreview(dataUrl);
        });
      }
    });
    document.getElementById('clear-couple-photo-btn')?.addEventListener('click', () => {
      this.pendingCouplePhoto = '';
      if (couplePhotoInput) couplePhotoInput.value = '';
      this.updateCouplePhotoSettingPreview('');
    });

    // Click outside modal sheet to close
    document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) this.closeModal(backdrop.id);
      });
    });

    // Mini Polaroid Strip -> Full-Screen Lightbox
    document.querySelectorAll('[data-lightbox-src]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const src = btn.getAttribute('data-lightbox-src');
        const cap = btn.getAttribute('data-lightbox-caption') || '';
        const img = document.getElementById('lightbox-img');
        const caption = document.getElementById('lightbox-caption');
        if (img) img.src = src;
        if (caption) caption.textContent = cap;
        this.openModal('photo-lightbox-modal');
        if (window.hearts) window.hearts.burst(e.clientX || window.innerWidth / 2, e.clientY || window.innerHeight / 3, 18);
      });
    });

    document.getElementById('close-lightbox-btn')?.addEventListener('click', () => this.closeModal('photo-lightbox-modal'));
  }

  switchTab(tab) {
    this.activeTab = tab;
    document.querySelectorAll('.tab-view-panel').forEach(p => p.classList.remove('active'));
    document.getElementById(`tab-${tab}`)?.classList.add('active');

    document.querySelectorAll('.nav-tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tab);
    });

    if (tab === 'calendar') {
      this.renderCalendar();
      this.renderLoveStats();
      this.renderMilestones();
    }
    if (this.chat) this.chat.setActiveTab(tab);

    const scrollPane = document.getElementById('main-scroll-pane');
    if (scrollPane && tab !== 'chat') scrollPane.scrollTop = 0;
  }

  openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('open');
  }

  closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
  }

  // ==========================================================================
  // Data Fetching & Realtime Sync
  // ==========================================================================
  async fetchProfile() {
    try {
      const res = await fetch('/api/profile');
      const data = await res.json();
      if (data.success && data.profile) {
        this.profile = data.profile;
      }
    } catch (err) {
      console.error('Fetch profile error:', err);
    }
    this.renderProfileHeader();
    this.renderMilestones();
  }

  async fetchDiaries() {
    try {
      const res = await fetch('/api/diaries');
      const data = await res.json();
      if (data.success && Array.isArray(data.diaries)) {
        this.diaries = data.diaries;
      }
    } catch (err) {
      console.error('Fetch diaries error:', err);
    }
    this.renderDiaries();
    this.renderProfileHeader();
    this.renderCalendar();
    this.renderLoveStats();
  }

  async fetchWishes() {
    try {
      const res = await fetch('/api/wishes');
      const data = await res.json();
      if (data.success && Array.isArray(data.wishes)) {
        this.wishes = data.wishes;
      }
    } catch (err) {
      console.error('Fetch wishes error:', err);
    }
    this.renderWishes();
  }

  onRealtimeEvent(type, payload) {
    if (type === 'PROFILE_UPDATED' && payload) {
      this.profile = payload;
      this.renderProfileHeader();
      this.renderMilestones();
    } else if (type === 'DIARY_ADDED' && payload) {
      if (!this.diaries.some(d => d.id === payload.id)) {
        this.diaries.unshift(payload);
        this.renderDiaries();
        this.renderProfileHeader();
        this.renderCalendar();
        this.renderLoveStats();
      }
    } else if (type === 'DIARY_UPDATED' && payload) {
      const idx = this.diaries.findIndex(d => d.id === payload.id);
      if (idx !== -1) this.diaries[idx] = payload;
      this.renderDiaries();
      this.renderCalendar();
      if (this.viewingDiaryId === payload.id) this.openDiaryDetailModal(payload.id);
    } else if (type === 'DIARY_LIKED' && payload) {
      const item = this.diaries.find(d => d.id === payload.id);
      if (item) {
        item.likes = payload.likes;
        this.renderDiaries();
        this.renderLoveStats();
        if (this.viewingDiaryId === payload.id) {
          const btn = document.getElementById('detail-like-count');
          if (btn) btn.textContent = item.likes;
        }
      }
    } else if (type === 'DIARY_DELETED' && payload) {
      this.diaries = this.diaries.filter(d => d.id !== payload.id);
      this.renderDiaries();
      this.renderProfileHeader();
      this.renderCalendar();
      this.renderLoveStats();
    } else if (type === 'COMMENT_ADDED' && payload) {
      const item = this.diaries.find(d => d.id === payload.diaryId);
      if (item) {
        if (!Array.isArray(item.comments)) item.comments = [];
        if (!item.comments.some(c => c.id === payload.id)) {
          item.comments.push(payload);
          this.renderDiaries();
          if (this.viewingDiaryId === payload.diaryId) this.renderDetailComments(item);
        }
      }
    } else if (type === 'COMMENT_DELETED' && payload) {
      this.diaries.forEach(d => {
        if (Array.isArray(d.comments)) {
          d.comments = d.comments.filter(c => c.id !== payload.id);
        }
      });
      this.renderDiaries();
      if (this.viewingDiaryId) {
        const cur = this.diaries.find(d => d.id === this.viewingDiaryId);
        if (cur) this.renderDetailComments(cur);
      }
    } else if (type === 'WISH_ADDED' && payload) {
      if (!this.wishes.some(w => w.id === payload.id)) {
        this.wishes.unshift(payload);
        this.renderWishes();
      }
    } else if (type === 'WISH_TOGGLED' && payload) {
      const idx = this.wishes.findIndex(w => w.id === payload.id);
      if (idx !== -1) this.wishes[idx] = payload;
      this.renderWishes();
    } else if (type === 'WISH_DELETED' && payload) {
      this.wishes = this.wishes.filter(w => w.id !== payload.id);
      this.renderWishes();
    }
  }

  // ==========================================================================
  // Couple Header & D-Day Calculation
  // ==========================================================================
  calculateDaysTogether() {
    const parts = (this.profile.startDate || '2025-12-03').split('-').map(Number);
    const start = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = Math.floor((today - start) / (1000 * 60 * 60 * 24)) + 1;
    return Math.max(1, diff);
  }

  computeMilestones() {
    const parts = (this.profile.startDate || '2025-12-03').split('-').map(Number);
    const start = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const targets = [
      { label: '100일 💐', addDays: 99 },
      { label: '200일 🌷', addDays: 199 },
      { label: '300일 🎀', addDays: 299 },
      { label: '1주년 🎂', addYears: 1 },
      { label: '400일 ✨', addDays: 399 },
      { label: '500일 💍', addDays: 499 },
      { label: '2주년 🥂', addYears: 2 },
      { label: '700일 🌸', addDays: 699 },
      { label: '1000일 👑', addDays: 999 },
      { label: '3주년 💝', addYears: 3 }
    ];

    return targets.map(t => {
      const targetDate = new Date(start.getTime());
      if (t.addYears) {
        targetDate.setFullYear(targetDate.getFullYear() + t.addYears);
      } else {
        targetDate.setDate(targetDate.getDate() + t.addDays);
      }
      const remain = Math.round((targetDate - today) / (1000 * 60 * 60 * 24));
      return {
        label: t.label,
        dateStr: this.formatDateYMD(targetDate),
        remain
      };
    }).sort((a, b) => a.dateStr.localeCompare(b.dateStr));
  }

  renderProfileHeader() {
    const titleEl = document.getElementById('couple-title-display');
    const mottoEl = document.getElementById('couple-motto-display');
    const activeUserEl = document.getElementById('active-user-label');
    const ddayEl = document.getElementById('dday-count-text');
    const nextChip = document.getElementById('next-milestone-chip');
    const totalChip = document.getElementById('total-diary-count-chip');

    if (titleEl) titleEl.textContent = this.profile.coupleTitle;
    if (mottoEl) mottoEl.textContent = this.profile.motto || '우리의 모든 랠리가 사랑으로 가득하길 🌸🎾';
    if (activeUserEl) activeUserEl.textContent = this.getActiveAuthorLabel();

    const avatarImg = document.getElementById('couple-avatar-img');
    const avatarFallback = document.getElementById('couple-avatar-fallback');
    if (avatarImg && avatarFallback) {
      if (this.isValidPhotoUrl(this.profile.couplePhoto)) {
        avatarImg.src = this.profile.couplePhoto;
        avatarImg.style.display = 'block';
        avatarImg.classList.toggle('couple-avatar-zoom-court', this.profile.couplePhoto.includes('090921590_03'));
        avatarFallback.style.display = 'none';
      } else {
        avatarImg.src = '';
        avatarImg.style.display = 'none';
        avatarImg.classList.remove('couple-avatar-zoom-court');
        avatarFallback.style.display = 'inline-block';
      }
    }

    const days = this.calculateDaysTogether();
    if (ddayEl) ddayEl.textContent = `D+${days}일`;

    const milestones = this.computeMilestones();
    const upcoming = milestones.find(m => m.remain >= 0);
    if (nextChip) {
      if (upcoming) {
        nextChip.textContent = upcoming.remain === 0
          ? `🎉 오늘은 ${upcoming.label}!`
          : `🎀 ${upcoming.label.split(' ')[0]}까지 D-${upcoming.remain}`;
      } else {
        nextChip.textContent = '💖 영원히 함께해요';
      }
    }

    if (totalChip) {
      totalChip.textContent = `📸 추억 ${this.diaries.length}개`;
    }
  }

  // ==========================================================================
  // TAB 1: Diary Cards Feed
  // ==========================================================================
  isValidPhotoUrl(url) {
    return typeof url === 'string' && (
      url.startsWith('data:image') ||
      url.startsWith('/img/') ||
      url.startsWith('http://') ||
      url.startsWith('https://')
    );
  }

  getPhotoObjectPosition(url) {
    if (!url) return 'center';
    if (url.includes('090921590_03')) return '50% 65%';
    if (url.includes('090921590_01') || url.includes('090921590_02')) return '50% 42%';
    if (url.includes('090921590_04')) return '50% 62%';
    return 'center';
  }

  getFilteredDiaries() {
    let list = [...this.diaries];

    if (this.currentCategory !== '전체') {
      list = list.filter(d => d.category === this.currentCategory);
    }

    if (this.searchQuery) {
      const q = this.searchQuery;
      list = list.filter(d =>
        (d.title || '').toLowerCase().includes(q) ||
        (d.place || '').toLowerCase().includes(q) ||
        (d.content || '').toLowerCase().includes(q) ||
        (d.tags || []).some(t => t.toLowerCase().includes(q))
      );
    }

    if (this.currentSort === 'dateAsc') {
      list.sort((a, b) => (a.dateStr || '').localeCompare(b.dateStr || ''));
    } else if (this.currentSort === 'likes') {
      list.sort((a, b) => (b.likes || 0) - (a.likes || 0));
    } else if (this.currentSort === 'rating') {
      list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    } else {
      list.sort((a, b) => (b.dateStr || '').localeCompare(a.dateStr || '') || String(b.createdAt).localeCompare(String(a.createdAt)));
    }

    return list;
  }

  renderDiaries() {
    const container = document.getElementById('diary-card-list');
    if (!container) return;

    const list = this.getFilteredDiaries();

    if (list.length === 0) {
      container.innerHTML = `
        <div class="empty-lovely-box">
          <span class="empty-emoji">💌</span>
          <h3>아직 기록된 데이트 추억이 없어요</h3>
          <p>아래의 ＋ 버튼을 눌러 우리만의 설레는 하루를 남겨보세요 🌸</p>
          <button class="mini-rose-btn" id="empty-write-btn">✍️ 첫 데이트 일기 쓰기</button>
        </div>
      `;
      document.getElementById('empty-write-btn')?.addEventListener('click', () => this.openDiaryFormModal());
      return;
    }

    container.innerHTML = list.map(d => {
      const catEmoji = this.categoryEmojis[d.category] || '🌸';
      const heartsStr = '💗'.repeat(d.rating || 5);
      const hasPhoto = this.isValidPhotoUrl(d.photoData);
      const coverClass = hasPhoto ? 'diary-cover-area has-photo' : `diary-cover-area theme-${this.escapeHTML(d.coverTheme || 'rose-blossom')}`;
      const photoPos = this.getPhotoObjectPosition(d.photoData);
      const tagsHTML = (d.tags || []).map(t => `<span class="diary-tag-chip">#${this.escapeHTML(t)}</span>`).join('');
      const comments = Array.isArray(d.comments) ? d.comments : [];
      const latestComment = comments.length > 0 ? comments[comments.length - 1] : null;

      return `
        <article class="diary-card" data-diary-id="${this.escapeHTML(d.id)}">
          <div class="${coverClass}">
            ${hasPhoto
              ? `<img class="diary-cover-img" src="${d.photoData}" style="object-position: ${photoPos};" alt="${this.escapeHTML(d.title)}"><div class="diary-cover-overlay"></div>`
              : `<div class="cover-pattern-sticker">${catEmoji}</div>`
            }
            <div class="cover-top-badges">
              <span class="diary-date-sticker">📅 ${this.escapeHTML(this.formatPrettyDate(d.dateStr))}</span>
              <span class="diary-cat-badge">${catEmoji} ${this.escapeHTML(d.category)}</span>
            </div>
            <div class="cover-bottom-meta">
              ${d.place ? `<span class="diary-place-chip">📍 ${this.escapeHTML(d.place)}</span>` : '<span></span>'}
              <span class="diary-weather-mood">${this.escapeHTML(d.weather || '')} · ${this.escapeHTML(d.mood || '')}</span>
            </div>
          </div>

          <div class="diary-card-body">
            <div class="diary-title-row">
              <h3 class="diary-card-title">${this.escapeHTML(d.title)}</h3>
              <span class="diary-hearts-rating" title="설렘 지수">${heartsStr}</span>
            </div>
            ${d.content ? `<p class="diary-card-excerpt">${this.escapeHTML(d.content)}</p>` : ''}
            ${tagsHTML ? `<div class="diary-tags-row">${tagsHTML}</div>` : ''}

            <div class="diary-card-footer">
              <span class="diary-author-pill">${this.escapeHTML(d.author || '🐰 홍이')} 기록</span>
              <div class="diary-card-actions">
                <button class="card-action-btn comment-count-btn" type="button" data-open-detail="${this.escapeHTML(d.id)}">
                  💬 ${comments.length}
                </button>
                <button class="card-action-btn like-btn" type="button" data-like-id="${this.escapeHTML(d.id)}">
                  ❤️ <span class="like-num">${d.likes || 0}</span>
                </button>
              </div>
            </div>

            ${latestComment ? `
              <div class="card-comment-preview">
                <strong>${this.escapeHTML(latestComment.author)}</strong>
                <span>${this.escapeHTML(latestComment.content)}</span>
              </div>
            ` : ''}
          </div>
        </article>
      `;
    }).join('');

    // Bind card interactions
    container.querySelectorAll('.diary-card').forEach(card => {
      card.addEventListener('click', (e) => {
        const likeBtn = e.target.closest('[data-like-id]');
        if (likeBtn) {
          e.stopPropagation();
          this.handleLikeDiary(likeBtn.getAttribute('data-like-id'), e.clientX, e.clientY);
          return;
        }
        const id = card.getAttribute('data-diary-id');
        this.openDiaryDetailModal(id);
      });
    });
  }

  async handleLikeDiary(id, x, y) {
    if (window.hearts) window.hearts.burst(x || window.innerWidth / 2, y || window.innerHeight / 2, 22);
    try {
      const res = await fetch(`/api/diaries/${encodeURIComponent(id)}/like`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        const item = this.diaries.find(d => d.id === id);
        if (item) item.likes = data.likes;
        this.renderDiaries();
        this.renderLoveStats();
        if (this.viewingDiaryId === id) {
          const el = document.getElementById('detail-like-count');
          if (el) el.textContent = data.likes;
        }
      }
    } catch (err) {
      console.error('Like error:', err);
    }
  }

  // ==========================================================================
  // MODAL 1: Write / Edit Diary Form
  // ==========================================================================
  openDiaryFormModal(diaryToEdit = null, prefill = {}) {
    const form = document.getElementById('diary-form');
    if (form) form.reset();

    const editIdInput = document.getElementById('diary-edit-id');
    const modalTitle = document.getElementById('diary-modal-title');
    const submitBtn = document.getElementById('diary-submit-btn');

    if (diaryToEdit) {
      editIdInput.value = diaryToEdit.id;
      modalTitle.textContent = '✏️ 데이트 일기 수정하기';
      submitBtn.textContent = '💗 수정 내용 저장하기';

      document.getElementById('diary-date-input').value = diaryToEdit.dateStr || this.formatDateYMD(new Date());
      document.getElementById('diary-place-input').value = diaryToEdit.place || '';
      document.getElementById('diary-title-input').value = diaryToEdit.title || '';
      document.getElementById('diary-weather-select').value = diaryToEdit.weather || '☀️ 맑음';
      document.getElementById('diary-mood-select').value = diaryToEdit.mood || '🥰 설렘';
      document.getElementById('diary-content-input').value = diaryToEdit.content || '';
      document.getElementById('diary-tags-input').value = (diaryToEdit.tags || []).join(', ');

      const radio = document.querySelector(`input[name="diary-category"][value="${diaryToEdit.category}"]`);
      if (radio) radio.checked = true;

      this.setFormRating(diaryToEdit.rating || 5);
      this.setCoverTheme(diaryToEdit.coverTheme || 'rose-blossom');
      this.setPhotoPreview(diaryToEdit.photoData || '');
    } else {
      editIdInput.value = '';
      modalTitle.textContent = '🌸 오늘의 데이트 기록하기';
      submitBtn.textContent = '💌 소중한 추억 저장하기';

      document.getElementById('diary-date-input').value = prefill.dateStr || this.formatDateYMD(new Date());
      if (prefill.title) document.getElementById('diary-title-input').value = prefill.title;
      if (prefill.category) {
        const radio = document.querySelector(`input[name="diary-category"][value="${prefill.category}"]`);
        if (radio) radio.checked = true;
      }
      this.setFormRating(5);
      this.setCoverTheme('rose-blossom');
      this.setPhotoPreview('');
    }

    this.openModal('diary-form-modal');
  }

  setFormRating(rate) {
    this.selectedRating = Math.min(5, Math.max(1, rate));
    document.querySelectorAll('.heart-rate-btn').forEach(btn => {
      const r = parseInt(btn.getAttribute('data-rate'), 10);
      btn.classList.toggle('active', r <= this.selectedRating);
    });
    const label = document.getElementById('rating-label-text');
    if (label) label.textContent = this.ratingLabels[this.selectedRating] || '5.0 완벽해요!';
  }

  setCoverTheme(theme) {
    this.selectedCoverTheme = theme;
    document.querySelectorAll('.theme-dot').forEach(d => {
      d.classList.toggle('active', d.getAttribute('data-theme') === theme);
    });
  }

  setPhotoPreview(dataUrl) {
    this.uploadedPhotoData = dataUrl || '';
    const placeholder = document.getElementById('photo-placeholder');
    const previewWrap = document.getElementById('photo-preview-wrap');
    const img = document.getElementById('diary-photo-preview');
    const picker = document.getElementById('cover-theme-picker');

    if (this.uploadedPhotoData) {
      if (img) img.src = this.uploadedPhotoData;
      if (placeholder) placeholder.style.display = 'none';
      if (previewWrap) previewWrap.style.display = 'block';
      if (picker) picker.style.display = 'none';
    } else {
      if (img) img.src = '';
      if (placeholder) placeholder.style.display = 'flex';
      if (previewWrap) previewWrap.style.display = 'none';
      if (picker) picker.style.display = 'flex';
    }
  }

  compressImage(file, maxDim, quality, callback) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        callback(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  compressAndPreviewImage(file) {
    this.compressImage(file, 960, 0.78, (compressed) => this.setPhotoPreview(compressed));
  }

  async handleDiarySubmit(e) {
    e.preventDefault();
    const editId = document.getElementById('diary-edit-id').value;
    const title = document.getElementById('diary-title-input').value.trim();
    if (!title) return;

    const category = document.querySelector('input[name="diary-category"]:checked')?.value || '카페';
    const rawTags = document.getElementById('diary-tags-input').value;
    const tags = rawTags
      .split(/[,\s]+/)
      .map(t => t.replace(/^#/, '').trim())
      .filter(Boolean)
      .slice(0, 6);

    const payload = {
      title,
      dateStr: document.getElementById('diary-date-input').value,
      place: document.getElementById('diary-place-input').value.trim(),
      category,
      weather: document.getElementById('diary-weather-select').value,
      mood: document.getElementById('diary-mood-select').value,
      rating: this.selectedRating,
      content: document.getElementById('diary-content-input').value.trim(),
      photoData: this.uploadedPhotoData,
      coverTheme: this.selectedCoverTheme,
      tags,
      author: this.getActiveAuthorLabel()
    };

    try {
      const url = editId ? `/api/diaries/${encodeURIComponent(editId)}` : '/api/diaries';
      const method = editId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success && data.diary) {
        if (editId) {
          const idx = this.diaries.findIndex(d => d.id === editId);
          if (idx !== -1) this.diaries[idx] = data.diary;
          this.showToast('일기를 예쁘게 수정했어요 ✏️');
        } else {
          if (!this.diaries.some(d => d.id === data.diary.id)) {
            this.diaries.unshift(data.diary);
          }
          this.showToast('소중한 데이트 추억을 저장했어요 💌');
        }
        this.closeModal('diary-form-modal');
        this.renderDiaries();
        this.renderProfileHeader();
        this.renderCalendar();
        this.renderLoveStats();
        if (window.hearts) window.hearts.burst(window.innerWidth / 2, window.innerHeight * 0.45, 45);
      } else {
        this.showToast(data.message || '저장에 실패했어요 😢');
      }
    } catch (err) {
      console.error('Save diary error:', err);
      this.showToast('네트워크 오류가 발생했어요 😢');
    }
  }

  // ==========================================================================
  // MODAL 2: Full Diary Detail & Partner Comments
  // ==========================================================================
  openDiaryDetailModal(id) {
    const diary = this.diaries.find(d => d.id === id);
    if (!diary) return;
    this.viewingDiaryId = id;

    document.getElementById('detail-date-pill').textContent = `📅 ${this.formatPrettyDate(diary.dateStr)}`;

    const catEmoji = this.categoryEmojis[diary.category] || '🌸';
    const hasPhoto = this.isValidPhotoUrl(diary.photoData);
    const photoPos = this.getPhotoObjectPosition(diary.photoData);
    const tagsHTML = (diary.tags || []).map(t => `<span class="diary-tag-chip">#${this.escapeHTML(t)}</span>`).join('');

    const bodyEl = document.getElementById('detail-body-content');
    bodyEl.innerHTML = `
      ${hasPhoto
        ? `<img class="detail-hero-photo" src="${diary.photoData}" style="object-position: ${photoPos};" alt="${this.escapeHTML(diary.title)}">`
        : `<div class="detail-hero-cover theme-${this.escapeHTML(diary.coverTheme || 'rose-blossom')}">${catEmoji}</div>`
      }
      <h2 class="detail-title">${this.escapeHTML(diary.title)}</h2>
      <div class="detail-meta-chips">
        <span class="detail-meta-chip">${catEmoji} ${this.escapeHTML(diary.category)}</span>
        ${diary.place ? `<span class="detail-meta-chip">📍 ${this.escapeHTML(diary.place)}</span>` : ''}
        <span class="detail-meta-chip">${this.escapeHTML(diary.weather || '')}</span>
        <span class="detail-meta-chip">${this.escapeHTML(diary.mood || '')}</span>
        <span class="detail-meta-chip">${'💗'.repeat(diary.rating || 5)}</span>
      </div>
      <div class="detail-story-paper">${this.escapeHTML(diary.content || '기록된 내용이 없어요.')}</div>
      ${tagsHTML ? `<div class="diary-tags-row">${tagsHTML}</div>` : ''}
      <div class="detail-like-row">
        <span class="diary-author-pill">✍️ ${this.escapeHTML(diary.author || '🐰 홍이')} 작성</span>
        <button class="detail-like-btn" id="detail-like-trigger" type="button">
          ❤️ 하트 보내기 (<span id="detail-like-count">${diary.likes || 0}</span>)
        </button>
      </div>
    `;

    document.getElementById('detail-like-trigger')?.addEventListener('click', (e) => {
      this.handleLikeDiary(diary.id, e.clientX, e.clientY);
    });

    this.renderDetailComments(diary);
    this.openModal('diary-detail-modal');
  }

  renderDetailComments(diary) {
    const listEl = document.getElementById('detail-comments-list');
    if (!listEl) return;
    const comments = Array.isArray(diary.comments) ? diary.comments : [];

    if (comments.length === 0) {
      listEl.innerHTML = '<p class="selected-day-empty">아직 답글이 없어요. 첫 달달한 한마디를 남겨보세요 💕</p>';
      return;
    }

    listEl.innerHTML = comments.map(c => `
      <div class="comment-bubble-item">
        <div>
          <strong>${this.escapeHTML(c.author)}</strong>
          <p>${this.escapeHTML(c.content)}</p>
        </div>
        <button class="comment-del-btn" data-del-cmt="${this.escapeHTML(c.id)}" title="삭제">✕</button>
      </div>
    `).join('');

    listEl.querySelectorAll('[data-del-cmt]').forEach(btn => {
      btn.addEventListener('click', () => this.handleDeleteComment(btn.getAttribute('data-del-cmt')));
    });
  }

  async handleAddComment(e) {
    e.preventDefault();
    if (!this.viewingDiaryId) return;
    const input = document.getElementById('detail-comment-input');
    const content = input?.value.trim();
    if (!content) return;

    try {
      const res = await fetch(`/api/diaries/${encodeURIComponent(this.viewingDiaryId)}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ author: this.getActiveAuthorLabel(), content })
      });
      const data = await res.json();
      if (data.success && data.comment) {
        input.value = '';
        const diary = this.diaries.find(d => d.id === this.viewingDiaryId);
        if (diary) {
          if (!Array.isArray(diary.comments)) diary.comments = [];
          if (!diary.comments.some(c => c.id === data.comment.id)) {
            diary.comments.push(data.comment);
          }
          this.renderDetailComments(diary);
          this.renderDiaries();
        }
        if (window.hearts) window.hearts.burst(window.innerWidth / 2, window.innerHeight * 0.72, 18);
      }
    } catch (err) {
      console.error('Add comment error:', err);
    }
  }

  async handleDeleteComment(commentId) {
    try {
      const res = await fetch(`/api/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        const diary = this.diaries.find(d => d.id === this.viewingDiaryId);
        if (diary && Array.isArray(diary.comments)) {
          diary.comments = diary.comments.filter(c => c.id !== commentId);
          this.renderDetailComments(diary);
          this.renderDiaries();
        }
      }
    } catch (err) {
      console.error('Delete comment error:', err);
    }
  }

  editCurrentDetailDiary() {
    const diary = this.diaries.find(d => d.id === this.viewingDiaryId);
    if (!diary) return;
    this.closeModal('diary-detail-modal');
    this.openDiaryFormModal(diary);
  }

  async deleteCurrentDetailDiary() {
    if (!this.viewingDiaryId) return;
    if (!confirm('이 소중한 데이트 일기를 삭제할까요?')) return;

    try {
      const res = await fetch(`/api/diaries/${encodeURIComponent(this.viewingDiaryId)}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        this.diaries = this.diaries.filter(d => d.id !== this.viewingDiaryId);
        this.closeModal('diary-detail-modal');
        this.renderDiaries();
        this.renderProfileHeader();
        this.renderCalendar();
        this.renderLoveStats();
        this.showToast('일기를 삭제했어요.');
      }
    } catch (err) {
      console.error('Delete diary error:', err);
    }
  }

  // ==========================================================================
  // TAB 2: Interactive Calendar, Love Stats & Milestones
  // ==========================================================================
  renderCalendar() {
    const titleEl = document.getElementById('cal-month-title');
    const gridEl = document.getElementById('calendar-days-grid');
    if (!titleEl || !gridEl) return;

    titleEl.textContent = `${this.calYear}년 ${this.calMonth + 1}월`;

    const firstDay = new Date(this.calYear, this.calMonth, 1).getDay();
    const lastDate = new Date(this.calYear, this.calMonth + 1, 0).getDate();
    const todayStr = this.formatDateYMD(new Date());

    const diaryDateMap = new Map();
    const tennisDateSet = new Set();
    this.diaries.forEach(d => {
      if (!d.dateStr) return;
      diaryDateMap.set(d.dateStr, (diaryDateMap.get(d.dateStr) || 0) + 1);
      if (d.category === '테니스') tennisDateSet.add(d.dateStr);
    });

    let html = '';
    for (let i = 0; i < firstDay; i++) {
      html += '<div class="cal-day-cell empty"></div>';
    }

    for (let day = 1; day <= lastDate; day++) {
      const ymd = `${this.calYear}-${String(this.calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const count = diaryDateMap.get(ymd) || 0;
      const isTennisDay = tennisDateSet.has(ymd);
      const classes = ['cal-day-cell'];
      if (ymd === todayStr) classes.push('today');
      if (count > 0) classes.push('has-diary');
      if (ymd === this.selectedDateStr) classes.push('selected');

      html += `
        <button type="button" class="${classes.join(' ')}" data-cal-date="${ymd}">
          <span>${day}</span>
          ${count > 0 ? `<span class="cal-heart-dot">${isTennisDay ? '🎾' : '💗'}</span>` : ''}
        </button>
      `;
    }

    gridEl.innerHTML = html;

    gridEl.querySelectorAll('[data-cal-date]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.selectedDateStr = btn.getAttribute('data-cal-date');
        this.renderCalendar();
      });
    });

    this.renderSelectedDayEntries();
  }

  renderSelectedDayEntries() {
    const labelEl = document.getElementById('selected-day-label');
    const listEl = document.getElementById('selected-day-list');
    if (!labelEl || !listEl) return;

    labelEl.textContent = `📅 ${this.formatPrettyDate(this.selectedDateStr)}`;
    const matched = this.diaries.filter(d => d.dateStr === this.selectedDateStr);

    if (matched.length === 0) {
      listEl.innerHTML = '<div class="selected-day-empty">이 날엔 아직 기록이 없어요. 추억을 남겨볼까요? 🌸</div>';
      return;
    }

    listEl.innerHTML = matched.map(d => `
      <div class="selected-day-mini-card" data-mini-diary="${this.escapeHTML(d.id)}">
        <div>
          <strong>${this.categoryEmojis[d.category] || '🌸'} ${this.escapeHTML(d.title)}</strong>
          <div style="font-size:0.74rem;color:var(--text-muted);margin-top:2px;">📍 ${this.escapeHTML(d.place || '우리의 추억 장소')}</div>
        </div>
        <span style="font-size:0.78rem;color:var(--rose-600);font-weight:700;">보기 ›</span>
      </div>
    `).join('');

    listEl.querySelectorAll('[data-mini-diary]').forEach(card => {
      card.addEventListener('click', () => this.openDiaryDetailModal(card.getAttribute('data-mini-diary')));
    });
  }

  renderLoveStats() {
    const totalDatesEl = document.getElementById('stat-total-dates');
    const totalHeartsEl = document.getElementById('stat-total-hearts');
    const favCatEl = document.getElementById('stat-fav-category');
    const avgRateEl = document.getElementById('stat-avg-rating');

    const total = this.diaries.length;
    const totalHearts = this.diaries.reduce((sum, d) => sum + (d.likes || 0), 0);
    const avgRate = total > 0
      ? (this.diaries.reduce((sum, d) => sum + (d.rating || 5), 0) / total).toFixed(1)
      : '5.0';

    const catCount = {};
    this.diaries.forEach(d => {
      catCount[d.category] = (catCount[d.category] || 0) + 1;
    });
    const topCat = Object.entries(catCount).sort((a, b) => b[1] - a[1])[0]?.[0] || '-';

    if (totalDatesEl) totalDatesEl.textContent = `${total}회`;
    if (totalHeartsEl) totalHeartsEl.textContent = `${totalHearts}개`;
    if (favCatEl) favCatEl.textContent = topCat !== '-' ? `${this.categoryEmojis[topCat] || ''} ${topCat}` : '-';
    if (avgRateEl) avgRateEl.textContent = `${avgRate} 💗`;
  }

  renderMilestones() {
    const listEl = document.getElementById('milestones-list');
    if (!listEl) return;

    const milestones = this.computeMilestones();
    listEl.innerHTML = milestones.map(m => {
      let badgeText = '';
      let badgeClass = 'milestone-dday-pill';
      let rowClass = 'milestone-row';

      if (m.remain === 0) {
        badgeText = '오늘이에요! 🎉';
        badgeClass += ' today-special';
        rowClass += ' upcoming';
      } else if (m.remain > 0) {
        badgeText = `D-${m.remain}`;
        rowClass += ' upcoming';
      } else {
        badgeText = `${Math.abs(m.remain)}일 지남`;
        badgeClass += ' past';
      }

      return `
        <div class="${rowClass}">
          <div class="milestone-info">
            <strong>${this.escapeHTML(m.label)}</strong>
            <span>${this.escapeHTML(this.formatPrettyDate(m.dateStr))}</span>
          </div>
          <span class="${badgeClass}">${badgeText}</span>
        </div>
      `;
    }).join('');
  }

  // ==========================================================================
  // TAB 3: Couple Wishlist (Date Bucket List)
  // ==========================================================================
  renderWishes() {
    const container = document.getElementById('wish-list-container');
    const badge = document.getElementById('wish-progress-badge');
    const fill = document.getElementById('wish-progress-fill');
    if (!container) return;

    const total = this.wishes.length;
    const doneCount = this.wishes.filter(w => w.completed).length;
    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

    if (badge) badge.textContent = `${pct}% (${doneCount}/${total})`;
    if (fill) fill.style.width = `${pct}%`;

    let filtered = [...this.wishes];
    if (this.wishFilter === 'todo') filtered = filtered.filter(w => !w.completed);
    if (this.wishFilter === 'done') filtered = filtered.filter(w => w.completed);

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-lovely-box">
          <span class="empty-emoji">🎀</span>
          <h3>위시리스트가 비어 있어요</h3>
          <p>함께 떠나고 싶은 여행이나 해보고 싶은 데이트를 적어보세요!</p>
        </div>
      `;
      return;
    }

    container.innerHTML = filtered.map(w => `
      <div class="wish-item-card ${w.completed ? 'completed' : ''}">
        <button class="wish-check-btn" type="button" data-toggle-wish="${this.escapeHTML(w.id)}" aria-label="완료 체크">
          ${w.completed ? '✓' : ''}
        </button>
        <div class="wish-item-body">
          <div class="wish-item-title">${this.escapeHTML(w.title)}</div>
          ${w.memo ? `<div class="wish-item-memo">${this.escapeHTML(w.memo)}</div>` : ''}
          <div class="wish-item-meta">
            <span class="wish-cat-tag">${this.categoryEmojis[w.category] || '🌸'} ${this.escapeHTML(w.category)}</span>
            <span style="font-size:0.7rem;color:var(--text-muted);">${this.escapeHTML(w.author || '')}</span>
            ${w.completed ? `<button class="wish-to-diary-btn" type="button" data-wish-to-diary="${this.escapeHTML(w.id)}">✍️ 일기로 남기기</button>` : ''}
          </div>
        </div>
        <button class="wish-delete-btn" type="button" data-del-wish="${this.escapeHTML(w.id)}" title="삭제">✕</button>
      </div>
    `).join('');

    container.querySelectorAll('[data-toggle-wish]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        this.handleToggleWish(btn.getAttribute('data-toggle-wish'), e.clientX, e.clientY);
      });
    });

    container.querySelectorAll('[data-del-wish]').forEach(btn => {
      btn.addEventListener('click', () => this.handleDeleteWish(btn.getAttribute('data-del-wish')));
    });

    container.querySelectorAll('[data-wish-to-diary]').forEach(btn => {
      btn.addEventListener('click', () => {
        const w = this.wishes.find(item => item.id === btn.getAttribute('data-wish-to-diary'));
        if (w) {
          this.openDiaryFormModal(null, { title: w.title, category: w.category });
        }
      });
    });
  }

  async handleAddWish(e) {
    e.preventDefault();
    const titleInput = document.getElementById('wish-title-input');
    const memoInput = document.getElementById('wish-memo-input');
    const catSelect = document.getElementById('wish-category-select');

    const title = titleInput?.value.trim();
    if (!title) return;

    try {
      const res = await fetch('/api/wishes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          category: catSelect?.value || '여행',
          memo: memoInput?.value.trim() || '',
          author: this.getActiveAuthorLabel()
        })
      });
      const data = await res.json();
      if (data.success && data.wish) {
        if (!this.wishes.some(w => w.id === data.wish.id)) {
          this.wishes.unshift(data.wish);
        }
        titleInput.value = '';
        if (memoInput) memoInput.value = '';
        this.renderWishes();
        this.showToast('버킷리스트에 추가했어요 🎀');
      }
    } catch (err) {
      console.error('Add wish error:', err);
    }
  }

  async handleToggleWish(id, x, y) {
    try {
      const res = await fetch(`/api/wishes/${encodeURIComponent(id)}/toggle`, { method: 'PATCH' });
      const data = await res.json();
      if (data.success && data.wish) {
        const idx = this.wishes.findIndex(w => w.id === id);
        if (idx !== -1) this.wishes[idx] = data.wish;
        this.renderWishes();
        if (data.wish.completed) {
          if (window.hearts) window.hearts.burst(x || window.innerWidth / 2, y || window.innerHeight / 2, 40);
          this.showToast('버킷리스트 하나 달성! 너무 축하해요 🎉');
        }
      }
    } catch (err) {
      console.error('Toggle wish error:', err);
    }
  }

  async handleDeleteWish(id) {
    try {
      const res = await fetch(`/api/wishes/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        this.wishes = this.wishes.filter(w => w.id !== id);
        this.renderWishes();
      }
    } catch (err) {
      console.error('Delete wish error:', err);
    }
  }

  // ==========================================================================
  // MODAL 3: Couple Profile Settings
  // ==========================================================================
  updateCouplePhotoSettingPreview(dataUrl) {
    const img = document.getElementById('setting-couple-photo-img');
    const empty = document.getElementById('setting-couple-photo-empty');
    if (!img || !empty) return;
    if (dataUrl) {
      img.src = dataUrl;
      img.style.display = 'block';
      empty.style.display = 'none';
    } else {
      img.src = '';
      img.style.display = 'none';
      empty.style.display = 'inline';
    }
  }

  openCoupleSettingsModal() {
    document.getElementById('setting-couple-title').value = this.profile.coupleTitle || '';
    document.getElementById('setting-start-date').value = this.profile.startDate || '2025-12-03';
    document.getElementById('setting-p1-emoji').value = this.profile.partner1Emoji || '🐰';
    document.getElementById('setting-p1-name').value = this.profile.partner1Name || '홍이';
    document.getElementById('setting-p2-emoji').value = this.profile.partner2Emoji || '🐻';
    document.getElementById('setting-p2-name').value = this.profile.partner2Name || '자기';
    document.getElementById('setting-motto').value = this.profile.motto || '';
    this.pendingCouplePhoto = this.profile.couplePhoto || '';
    this.updateCouplePhotoSettingPreview(this.pendingCouplePhoto);
    this.openModal('couple-settings-modal');
  }

  async handleProfileSave(e) {
    e.preventDefault();
    const payload = {
      coupleTitle: document.getElementById('setting-couple-title').value.trim(),
      startDate: document.getElementById('setting-start-date').value,
      partner1Emoji: document.getElementById('setting-p1-emoji').value.trim() || '🐰',
      partner1Name: document.getElementById('setting-p1-name').value.trim() || '홍이',
      partner2Emoji: document.getElementById('setting-p2-emoji').value.trim() || '🐻',
      partner2Name: document.getElementById('setting-p2-name').value.trim() || '자기',
      motto: document.getElementById('setting-motto').value.trim(),
      couplePhoto: this.pendingCouplePhoto
    };

    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success && data.profile) {
        this.profile = data.profile;
        this.renderProfileHeader();
        this.renderMilestones();
        if (this.chat) this.chat.syncSenderUI();
        this.closeModal('couple-settings-modal');
        if (window.hearts) window.hearts.burst(window.innerWidth / 2, 140, 35);
        this.showToast('커플 프로필이 예쁘게 저장됐어요 💖');
      }
    } catch (err) {
      console.error('Save profile error:', err);
      this.showToast('설정 저장에 실패했어요 😢');
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.hongApp = new HongApp();
});
