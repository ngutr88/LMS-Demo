/* ==========================================================================
   E-Learning VBS (TKV) — Mobile Prototype Application Engine
   16 màn hình & hộp thoại | 5 tab điều hướng | Hash Router | Trợ năng A11y
   ========================================================================== */

(function initVbsMobileApp() {
  const data = window.VBS_MOBILE_DATA;

  /* Bảng ánh xạ Screen ID <-> Hash Route */
  const ROUTES = {
    'screen-home': 'trang-chu',
    'course-list': 'khoa-hoc',
    'course-detail': 'chi-tiet-khoa-hoc',
    'material-viewer': 'xem-tai-lieu',
    'schedule-screen': 'lich-hoc',
    'schedule-detail': 'chi-tiet-lich',
    'assignment-detail': 'chi-tiet-bai-tap',
    'assignment-result': 'ket-qua-bai-tap',
    'exam-detail': 'chi-tiet-bai-thi',
    'exam-room': 'lam-bai-thi',
    'exam-confirm': 'xac-nhan-nop-bai',
    'exam-result': 'ket-qua-bai-thi',
    'discussion-list': 'thao-luan',
    'discussion-detail': 'chi-tiet-thao-luan',
    'discussion-create': 'tao-cau-hoi',
    'profile-screen': 'ca-nhan'
  };

  const HASH_TO_SCREEN = Object.fromEntries(
    Object.entries(ROUTES).map(([screenId, slug]) => [slug, screenId])
  );

  const TAB_ROOTS = {
    home: 'screen-home',
    courses: 'course-list',
    schedule: 'schedule-screen',
    discussions: 'discussion-list',
    profile: 'profile-screen'
  };

  /* Trạng thái ứng dụng */
  const state = {
    currentScreen: 'screen-home',
    historyStack: [],
    selectedCourseId: 'c-atld-n3',
    courseDetailTab: 'curriculum',
    courseStatusFilter: 'all',
    courseModeFilter: 'all',
    courseSearchQuery: '',
    courseSortIndex: 0, // 0: Mới nhất, 1: Tiến độ cao, 2: Tên A-Z

    viewerMode: 'slide', // 'slide' | 'video'
    viewerDocTitle: 'Tài liệu trình chiếu: Giám sát khí CH4 tự động',
    viewerExt: 'PDF',
    viewerSize: '2,5 MB',
    viewerSaved: true,
    currentPage: 8,
    totalPages: 20,
    zoomPercent: 100,
    bookmarkedPages: new Set([8]),
    videoPlaying: false,

    scheduleKeys: Object.keys(data.scheduleDays),
    scheduleDateKey: '26/06/2026',
    scheduleViewMode: 'day',
    scheduleExamOnly: false,
    selectedEventId: 'ev-1',

    assignmentAttachments: [
      { name: 'so-do-thong-gio-ct3-halam.pdf', ext: 'PDF', size: '1,1 MB' }
    ],
    assignmentDraftTime: '',

    exam: {
      currentQuestion: data.initialExamState.currentQuestion,
      remainingSeconds: data.initialExamState.remainingSeconds,
      answers: { ...data.initialExamState.answers },
      flagged: new Set(data.initialExamState.flagged),
      lastSavedTime: data.initialExamState.lastSavedTime,
      tabViolations: 0,
      showAllPalette: false,
      timerId: null,
      submittedElapsedSeconds: 17 * 60 + 42,
      reviewFilter: 'all'
    },

    discFilter: 'all',
    discCourseFilter: 'all',
    discSearchQuery: '',
    discSortNewest: true,
    selectedThreadId: 'th-1',
    newQuestionAttachments: [
      { name: 'so-do-nga-ba-gio-thai.png', ext: 'PNG', size: '324 KB' },
      { name: 'Huong-dan-treo-dau-do-CH4.pdf', ext: 'PDF', size: '1,2 MB' }
    ],

    offlineMode: false,
    qrCheckedInAt: ''
  };

  /* ========================================================================
     TIỆN ÍCH CHUNG & MINH HỌA SVG NỘI BỘ
     ======================================================================== */
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatNowTime(withSeconds = true) {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    return withSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
  }

  function formatNowDate() {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  function formatSecondsHms(totalSec) {
    const sec = Math.max(0, totalSec);
    const h = String(Math.floor(sec / 3600)).padStart(2, '0');
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  }

  let toastTimer = null;
  function showToast(message) {
    const toast = document.getElementById('appToast');
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3200);
  }

  function renderArtIconSvg(theme) {
    const icons = {
      safety: '<svg viewBox="0 0 48 48" width="42" height="42" fill="none"><path d="M10 28c0-8 6-14 14-14s14 6 14 14H10z" fill="rgba(255,255,255,.22)" stroke="#fff" stroke-width="2.2"/><path d="M21 14v-3h6v3M7 28h34v4H7z" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><circle cx="24" cy="22" r="3" fill="#fde047"/></svg>',
      analytics: '<svg viewBox="0 0 48 48" width="42" height="42" fill="none"><rect x="9" y="10" width="30" height="28" rx="5" fill="rgba(255,255,255,.65)" stroke="currentColor" stroke-width="2"/><path d="M16 31v-7M24 31V18M32 31V22" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>',
      digital: '<svg viewBox="0 0 48 48" width="42" height="42" fill="none"><circle cx="24" cy="24" r="13" fill="rgba(255,255,255,.45)" stroke="currentColor" stroke-width="2"/><path d="M18 24h12M24 18v12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
      culture: '<svg viewBox="0 0 48 48" width="42" height="42" fill="none"><rect x="10" y="11" width="28" height="26" rx="6" fill="rgba(255,255,255,.55)" stroke="currentColor" stroke-width="2"/><path d="m18 24 4 4 8-8" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      schedule: '<svg viewBox="0 0 48 48" width="42" height="42" fill="none"><circle cx="24" cy="25" r="13" fill="rgba(255,255,255,.6)" stroke="currentColor" stroke-width="2.2"/><path d="M24 18v7l5 3" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
      security: '<svg viewBox="0 0 48 48" width="42" height="42" fill="none"><path d="M24 9 37 14v10c0 8.5-5.6 14-13 16-7.4-2-13-7.5-13-16V14L24 9z" fill="rgba(255,255,255,.18)" stroke="#fff" stroke-width="2.2"/><rect x="19" y="22" width="10" height="8" rx="2" fill="#38bdf8"/></svg>',
      fire: '<svg viewBox="0 0 48 48" width="42" height="42" fill="none"><path d="M25 10c3 6 9 9 9 17a10 10 0 1 1-20 0c0-5 3-9 6-12 0 3 2 5 5 5 0-4 0-7 0-10z" fill="rgba(255,255,255,.28)" stroke="#fff" stroke-width="2"/></svg>',
      management: '<svg viewBox="0 0 48 48" width="42" height="42" fill="none"><circle cx="24" cy="24" r="12" stroke="#fde68a" stroke-width="2.2"/><circle cx="24" cy="24" r="5" fill="#fde68a"/></svg>',
      machinery: '<svg viewBox="0 0 48 48" width="42" height="42" fill="none"><rect x="12" y="15" width="24" height="18" rx="4" stroke="#38bdf8" stroke-width="2.2"/><path d="m25 19-4 6h6l-4 6" stroke="#fde047" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      env: '<svg viewBox="0 0 48 48" width="42" height="42" fill="none"><path d="M35 13C21 13 13 21 13 35c14 0 22-8 22-22z" fill="rgba(255,255,255,.28)" stroke="#fff" stroke-width="2.2"/></svg>'
    };
    return icons[theme] || icons.safety;
  }

  function getSelectedCourse() {
    return data.courses.find(c => c.id === state.selectedCourseId) || data.courses[0];
  }

  function ensureCourseChapters(course) {
    if (course.chapters && course.chapters.length) return course.chapters;
    const done1 = course.progress >= 50;
    const done2 = course.progress === 100;
    course.chapters = [
      {
        id: `${course.id}-ch1`,
        number: 1,
        title: `Chương 1: Kiến thức nền tảng — ${course.title}`,
        completedText: done1 ? 'Hoàn thành 100%' : `Hoàn thành ${course.progress}%`,
        isDone: done1,
        isOpen: true,
        locked: false,
        lessons: [
          {
            id: `${course.id}-ls1`,
            number: 1,
            title: 'Bài 1: Quy chuẩn nghiệp vụ và hướng dẫn thực hành tại đơn vị',
            materialCount: 4,
            isDone: done1,
            isOpen: true,
            materials: [
              { id: `${course.id}-m1`, type: 'video', title: 'Video bài giảng chuyên đề', meta: '15 phút', status: done1 ? 'Đã xem' : 'Mới', statusTone: done1 ? 'success' : 'info', action: 'viewer', viewerMode: 'video', size: '45,0 MB' },
              { id: `${course.id}-m2`, type: 'slide', title: 'Tài liệu trình chiếu bài học', meta: '20 trang', status: 'Xem ngay', statusTone: 'info', action: 'viewer', viewerMode: 'slide', size: '2,4 MB' },
              { id: `${course.id}-m3`, type: 'task', title: 'Bài tập thực hành cuối chương', meta: '10 điểm', status: done2 ? '8,5/10 ›' : 'Chưa nộp ›', statusTone: done2 ? 'success' : 'danger', action: done2 ? 'assignment-result' : 'assignment' },
              { id: `${course.id}-m4`, type: 'quiz', title: 'Bài thi sát hạch chuyên đề', meta: '40 câu', status: done2 ? 'Hoàn thành' : 'Làm bài ›', statusTone: done2 ? 'success' : 'info', action: done2 ? 'exam-result' : 'exam' }
            ]
          }
        ]
      },
      {
        id: `${course.id}-ch2`,
        number: 2,
        title: 'Chương 2: Ứng dụng thực tiễn sản xuất tại TKV & Tổng kết',
        completedText: done2 ? 'Hoàn thành 100%' : 'Hoàn thành 0%',
        isDone: done2,
        isOpen: false,
        locked: !done1,
        lockedNote: 'Hoàn thành Chương 1 để tiếp tục mở khóa Chương 2.'
      }
    ];
    return course.chapters;
  }

  /* ========================================================================
     ĐIỀU HƯỚNG MÀN HÌNH, HASH ROUTER & TRỢ NĂNG (ARIA)
     ======================================================================== */
  function startOrStopExamTimer(activeScreenId) {
    if (activeScreenId === 'exam-room') {
      if (!state.exam.timerId) {
        state.exam.timerId = setInterval(() => {
          if (state.exam.remainingSeconds > 0) {
            state.exam.remainingSeconds -= 1;
            updateExamTimerDom();
          } else {
            clearInterval(state.exam.timerId);
            state.exam.timerId = null;
            showToast('Đã hết thời gian làm bài! Hệ thống tự động thu bài và chấm điểm.');
            finalizeExamSubmission();
          }
        }, 1000);
      }
    } else if (state.exam.timerId && activeScreenId !== 'exam-confirm') {
      clearInterval(state.exam.timerId);
      state.exam.timerId = null;
    }
  }

  function navigateTo(targetId, options = {}) {
    const { pushHistory = true, updateHash = true } = options;
    if (!ROUTES[targetId]) return;

    const scheduleSheet = document.getElementById('schedule-detail');
    const isScheduleSheet = targetId === 'schedule-detail';
    const underlyingScreenId = isScheduleSheet ? 'schedule-screen' : targetId;

    if (pushHistory && state.currentScreen && state.currentScreen !== targetId) {
      state.historyStack.push(state.currentScreen);
      if (state.historyStack.length > 24) state.historyStack.shift();
    }

    state.currentScreen = targetId;

    /* Render dữ liệu mới nhất trước khi hiển thị */
    renderForScreen(targetId);

    /* Cập nhật trạng thái is-active và aria-hidden cho toàn bộ 15 section .screen */
    document.querySelectorAll('.screen').forEach(sec => {
      const active = sec.id === underlyingScreenId;
      sec.classList.toggle('is-active', active);
      sec.setAttribute('aria-hidden', String(!active));
    });

    /* Bật/tắt Bottom Sheet Chi tiết lịch */
    if (isScheduleSheet) {
      scheduleSheet.hidden = false;
      scheduleSheet.setAttribute('aria-hidden', 'false');
    } else {
      scheduleSheet.hidden = true;
      scheduleSheet.setAttribute('aria-hidden', 'true');
    }

    /* Cập nhật thanh Bottom Navigation 5 tab */
    const activeSection = document.getElementById(underlyingScreenId);
    const hideNav = activeSection?.dataset.hideNav === 'true';
    const bottomNav = document.getElementById('bottomNav');
    bottomNav.hidden = hideNav;
    bottomNav.setAttribute('aria-hidden', String(hideNav));

    const activeTab = activeSection?.dataset.tab || '';
    bottomNav.querySelectorAll('.nav-item').forEach(btn => {
      const isCurrent = btn.dataset.navTab === activeTab;
      btn.classList.toggle('active', isCurrent);
      if (isCurrent) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    });

    /* Cuộn lên đầu trang & khóa chặt scrollLeft = 0 trên khung #phoneShell */
    const phoneShell = document.getElementById('phoneShell');
    if (phoneShell) {
      phoneShell.scrollLeft = 0;
      phoneShell.scrollTop = 0;
    }
    if (!isScheduleSheet) {
      const scroller = activeSection?.querySelector('.screen-scroll');
      if (scroller) {
        scroller.scrollTop = 0;
        scroller.scrollLeft = 0;
      }
    }

    startOrStopExamTimer(targetId);

    /* Đồng bộ location.hash */
    if (updateHash) {
      const targetHash = `#${ROUTES[targetId]}`;
      if (location.hash !== targetHash) {
        history.replaceState(null, '', targetHash);
      }
    }
  }

  function goBack(fallbackScreenId) {
    while (state.historyStack.length > 0) {
      const prev = state.historyStack.pop();
      if (prev && prev !== state.currentScreen && ROUTES[prev]) {
        navigateTo(prev, { pushHistory: false });
        return;
      }
    }
    navigateTo(fallbackScreenId || 'screen-home', { pushHistory: false });
  }

  function renderForScreen(screenId) {
    switch (screenId) {
      case 'screen-home':
        renderHomeScreen();
        break;
      case 'course-list':
        renderCourseList();
        break;
      case 'course-detail':
        renderCourseDetail();
        break;
      case 'material-viewer':
        renderMaterialViewer();
        break;
      case 'schedule-screen':
        renderScheduleScreen();
        break;
      case 'schedule-detail':
        renderScheduleScreen();
        renderScheduleDetailSheet();
        break;
      case 'assignment-detail':
        renderAssignmentDetail();
        break;
      case 'assignment-result':
        renderAssignmentResult();
        break;
      case 'exam-detail':
        renderExamDetail();
        break;
      case 'exam-room':
        renderExamRoom();
        break;
      case 'exam-confirm':
        renderExamConfirm();
        break;
      case 'exam-result':
        renderExamResult();
        break;
      case 'discussion-list':
        renderDiscussionList();
        break;
      case 'discussion-detail':
        renderDiscussionDetail();
        break;
      case 'discussion-create':
        renderDiscussionCreate();
        break;
      case 'profile-screen':
        renderProfileScreen();
        break;
      default:
        break;
    }
  }

  /* ========================================================================
     1. RENDER TAB 1: TRANG CHỦ
     ======================================================================== */
  function renderHomeScreen() {
    const unreadCount = data.notifications.filter(n => n.unread).length;
    const badge = document.getElementById('notifCountBadge');
    badge.textContent = String(unreadCount);
    badge.hidden = unreadCount === 0;

    const learningCourses = data.courses.filter(c => c.status === 'learning').slice(0, 2);
    const continueContainer = document.getElementById('homeContinueList');
    continueContainer.innerHTML = learningCourses.map(course => `
      <article class="surface continue-card">
        <div class="course-art ${escapeHtml(course.thumbTheme)}" aria-hidden="true">${renderArtIconSvg(course.thumbTheme)}</div>
        <div class="continue-body">
          <h3>${escapeHtml(course.title)}</h3>
          <p>${escapeHtml(course.currentLesson || course.teacher)}</p>
          <div class="continue-foot">
            <span class="progress"><i style="width:${course.progress}%"></i></span>
            <b>${course.progress}%</b>
            <button class="chip-btn active" type="button" data-open-course-id="${escapeHtml(course.id)}" aria-label="Học tiếp khóa ${escapeHtml(course.title)}">Học tiếp</button>
          </div>
        </div>
      </article>
    `).join('');

    const comp = data.learner;
    document.getElementById('homeCompetencyCard').innerHTML = `
      <div class="comp-top">
        <div class="comp-ring" aria-hidden="true"><span>${comp.competencyPercent}%</span></div>
        <div>
          <h3>${escapeHtml(comp.position)}</h3>
          <p>${escapeHtml(comp.unit)} • Đạt ${comp.hoursThisYear}/${comp.targetHours} giờ năm</p>
        </div>
      </div>
      <div class="comp-rows">
        ${comp.competencyGroups.map(g => `
          <div>
            <div class="comp-row-head">
              <span>${escapeHtml(g.name)}</span>
              <b>${g.progress}% • ${escapeHtml(g.status)}</b>
            </div>
            <span class="progress ${g.tone === 'green' ? 'green' : g.tone === 'orange' ? 'orange' : ''}"><i style="width:${g.progress}%"></i></span>
          </div>
        `).join('')}
      </div>
    `;
  }

  /* ========================================================================
     2. RENDER TAB 2: DANH SÁCH KHÓA HỌC
     ======================================================================== */
  function renderCourseList() {
    const sortLabels = ['Mới nhất', 'Tiến độ cao', 'Tên A → Z'];
    document.getElementById('courseSortLabel').textContent = sortLabels[state.courseSortIndex];

    const statusNames = {
      all: 'Tất cả khóa học',
      learning: 'Khóa đang học',
      new: 'Chưa bắt đầu',
      done: 'Đã hoàn thành',
      overdue: 'Khóa học quá hạn'
    };

    const q = state.courseSearchQuery.trim().toLocaleLowerCase('vi');
    let list = data.courses.filter(course => {
      const okStatus = state.courseStatusFilter === 'all' || course.status === state.courseStatusFilter;
      const okMode = state.courseModeFilter === 'all' || course.mode === state.courseModeFilter;
      const haystack = `${course.title} ${course.teacher} ${course.code} ${course.category}`.toLocaleLowerCase('vi');
      const okQuery = !q || haystack.includes(q);
      return okStatus && okMode && okQuery;
    });

    if (state.courseSortIndex === 1) {
      list = [...list].sort((a, b) => b.progress - a.progress);
    } else if (state.courseSortIndex === 2) {
      list = [...list].sort((a, b) => a.title.localeCompare(b.title, 'vi'));
    }

    document.getElementById('courseCountHeading').innerHTML =
      `${escapeHtml(statusNames[state.courseStatusFilter])} <span class="course-count">(${list.length})</span>`;

    const container = document.getElementById('courseCardsContainer');
    const emptyBox = document.getElementById('courseEmptyState');

    if (list.length === 0) {
      container.innerHTML = '';
      emptyBox.hidden = false;
      return;
    }

    emptyBox.hidden = true;
    container.innerHTML = list.map(course => {
      const barClass = course.status === 'done' ? 'green' : course.status === 'overdue' ? 'red' : '';
      return `
        <button class="course-card" type="button" data-course-card="${escapeHtml(course.id)}" aria-label="Mở chi tiết khóa học ${escapeHtml(course.title)}">
          <span class="course-art ${escapeHtml(course.thumbTheme)}" aria-hidden="true">${renderArtIconSvg(course.thumbTheme)}</span>
          <span class="course-info">
            <span class="course-line">
              <strong>${escapeHtml(course.title)}</strong>
              <span class="badge ${escapeHtml(course.status)}">${escapeHtml(course.statusLabel)}</span>
            </span>
            <span class="meta-row">
              <span class="avatar-circle ${escapeHtml(course.avatarTone)}" aria-hidden="true">${escapeHtml(course.teacherInitials)}</span>
              <span>${escapeHtml(course.teacher)}</span>
            </span>
            <span class="meta-row">
              <svg class="svg-ic xs"><use href="#ic-calendar"/></svg>
              <span>${escapeHtml(course.startDate)} - ${escapeHtml(course.endDate)} • ${escapeHtml(course.mode)}</span>
            </span>
            <span class="progress-line">
              <span class="progress ${barClass}"><i style="width:${course.progress}%"></i></span>
              <b>${course.progress}%</b>
            </span>
          </span>
        </button>
      `;
    }).join('');
  }

  /* ========================================================================
     3. RENDER CHI TIẾT KHÓA HỌC
     ======================================================================== */
  function renderCourseDetail() {
    const course = getSelectedCourse();
    ensureCourseChapters(course);

    const bmBtn = document.getElementById('courseBookmarkBtn');
    bmBtn.classList.toggle('is-saved', Boolean(course.bookmarked));
    bmBtn.setAttribute('aria-pressed', String(Boolean(course.bookmarked)));
    bmBtn.setAttribute('aria-label', course.bookmarked ? 'Bỏ lưu khóa học' : 'Lưu khóa học');

    const barClass = course.status === 'done' ? 'green' : course.status === 'overdue' ? 'red' : '';
    const goals = course.goals || [
      'Nắm vững quy chuẩn kỹ thuật và quy trình an toàn theo khung năng lực TKV',
      'Thực hành giải quyết tình huống thực tế tại phân xưởng / công trường',
      'Hoàn thành bài kiểm tra đánh giá và tích lũy giờ đào tạo định kỳ'
    ];

    document.getElementById('courseDetailHeaderArea').innerHTML = `
      <article class="detail-hero surface">
        <div class="course-art lg-art ${escapeHtml(course.thumbTheme)}" aria-hidden="true">${renderArtIconSvg(course.thumbTheme)}</div>
        <div class="hero-copy">
          <div class="hero-title-row">
            <h2>${escapeHtml(course.title)}</h2>
            <span class="badge ${escapeHtml(course.status)}">${escapeHtml(course.statusLabel)}</span>
          </div>
          <div class="meta-row">
            <span class="avatar-circle ${escapeHtml(course.avatarTone)}" aria-hidden="true">${escapeHtml(course.teacherInitials)}</span>
            <span>${escapeHtml(course.teacher)}</span>
          </div>
          <div class="meta-row">
            <svg class="svg-ic xs"><use href="#ic-calendar"/></svg>
            <span>${escapeHtml(course.startDate)} - ${escapeHtml(course.endDate)}</span>
          </div>
          <div class="progress-line">
            <span class="progress ${barClass}"><i style="width:${course.progress}%"></i></span>
            <b>${course.progress}%</b>
          </div>
          <p class="completion-note">
            <svg class="svg-ic sm text-blue"><use href="#ic-target"/></svg>
            <span>Điều kiện hoàn thành: ${escapeHtml(course.completionRule || 'Hoàn thành 100% nội dung bắt buộc và nộp đầy đủ bài tập.')}</span>
          </p>
        </div>
      </article>

      <section class="surface goals-card">
        <span class="goal-circle" aria-hidden="true"><svg class="svg-ic sm"><use href="#ic-target"/></svg></span>
        <div>
          <h3>Mục tiêu khóa học</h3>
          <ul class="goals-list">
            ${goals.map(g => `<li><span class="check-dot" aria-hidden="true">✓</span><span>${escapeHtml(g)}</span></li>`).join('')}
          </ul>
        </div>
      </section>

      <section class="surface facts-3" aria-label="Thông tin tóm tắt khóa học">
        <div class="fact-cell">
          <span class="fact-circle" aria-hidden="true"><svg class="svg-ic sm"><use href="#ic-user"/></svg></span>
          <div class="fact-text"><small>Giảng viên</small><b>${escapeHtml(course.teacher)}</b></div>
        </div>
        <div class="fact-cell">
          <span class="fact-circle" aria-hidden="true"><svg class="svg-ic sm"><use href="#ic-calendar"/></svg></span>
          <div class="fact-text"><small>Thời gian học</small><b>${escapeHtml(course.startDate)} - ${escapeHtml(course.endDate)}</b></div>
        </div>
        <div class="fact-cell">
          <span class="fact-pie" style="background:conic-gradient(var(--blue) 0 ${course.progress}%, #dbeafe ${course.progress}%)" aria-hidden="true"></span>
          <div class="fact-text"><small>Tiến độ</small><b>${course.progress}%</b></div>
        </div>
      </section>
    `;

    document.querySelectorAll('[data-detail-tab]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.detailTab === state.courseDetailTab);
    });

    renderCourseDetailTabContent(course);
  }

  function getMatSymbol(type) {
    const map = { video: '▶', slide: '▣', pdf: 'PDF', task: '✓', file: 'ZIP', quiz: '?' };
    return map[type] || '•';
  }

  function renderCourseDetailTabContent(course) {
    const box = document.getElementById('courseDetailTabBody');

    if (state.courseDetailTab === 'assignments') {
      box.innerHTML = `
        <div class="curriculum-heading"><h3>Bài tập trong khóa học (2)</h3></div>
        <div class="stack-gap">
          <article class="surface numbered-card">
            <div class="sec-head">
              <h3>Bài tập thực hành: Tính toán lưu lượng thông gió lò chợ</h3>
              <span class="badge overdue">${escapeHtml(data.assignment.status)}</span>
            </div>
            <p class="muted-line">Hạn nộp: 18:00, 25/07/2026 • Điểm tối đa: 10 điểm</p>
            <button class="btn-primary sm-block" type="button" data-go="assignment-detail">Mở chi tiết &amp; nộp bài tập</button>
          </article>
          <article class="surface numbered-card">
            <div class="sec-head">
              <h3>Bài tập 1: Phân tích nhật ký quan trắc khí CH4</h3>
              <span class="badge done">Đã chấm: 8,5/10</span>
            </div>
            <p class="muted-line">Đã nộp ngày 24/07/2026 • Giảng viên đã gửi nhận xét chi tiết</p>
            <button class="btn-outline full" type="button" data-go="assignment-result">Xem điểm &amp; nhận xét giảng viên</button>
          </article>
        </div>
      `;
      return;
    }

    if (state.courseDetailTab === 'discussions') {
      const threads = data.discussions.slice(0, 3);
      box.innerHTML = `
        <div class="curriculum-heading">
          <h3>Thảo luận chuyên đề (${threads.length})</h3>
          <button class="link-btn" type="button" data-go="discussion-create">+ Đặt câu hỏi</button>
        </div>
        <div class="stack-gap">
          ${threads.map(th => `
            <button class="disc-card" type="button" data-open-thread="${escapeHtml(th.id)}">
              <span class="disc-type-icon ${escapeHtml(th.iconType)}" aria-hidden="true">?</span>
              <span class="disc-card-body">
                <span class="disc-card-top"><h3>${escapeHtml(th.title)}</h3></span>
                <p class="disc-sub">${escapeHtml(th.author)} • ${th.replies.length} phản hồi</p>
              </span>
            </button>
          `).join('')}
        </div>
      `;
      return;
    }

    if (state.courseDetailTab === 'results') {
      const weights = course.weights || [
        { label: 'Nội dung bài giảng', weight: '40%', score: `${course.progress}%`, status: 'Đang học' },
        { label: 'Bài tập thực hành', weight: '20%', score: '8,5 / 10', status: 'Đạt' },
        { label: 'Thi sát hạch cuối khóa', weight: '40%', score: 'Chờ dự thi', status: 'Sắp mở' }
      ];
      box.innerHTML = `
        <div class="curriculum-heading"><h3>Tỷ trọng xét hoàn thành khóa học</h3></div>
        <section class="surface numbered-card">
          <div class="hr-fields-list">
            ${weights.map(w => `
              <div class="hr-field">
                <span>${escapeHtml(w.label)} (<b>${escapeHtml(w.weight)}</b>)</span>
                <strong>${escapeHtml(w.score)} • ${escapeHtml(w.status)}</strong>
              </div>
            `).join('')}
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px">
            <button class="btn-outline" type="button" data-go="exam-detail">Vào phòng thi</button>
            <button class="btn-primary" type="button" data-go="exam-result">Xem kết quả thi</button>
          </div>
        </section>
      `;
      return;
    }

    /* Mặc định: Tab Nội dung chương & bài học */
    const chapters = course.chapters || [];
    const allOpen = chapters.every(ch => ch.isOpen);

    box.innerHTML = `
      <div class="curriculum-heading">
        <h3>Danh sách chương và bài học</h3>
        <button class="expand-all-btn" type="button" id="expandAllChaptersBtn" aria-expanded="${String(allOpen)}">
          ${allOpen ? 'Thu gọn tất cả ⌃' : 'Mở rộng tất cả ⌄'}
        </button>
      </div>
      ${chapters.map((ch, chIdx) => `
        <section class="chapter-card surface ${ch.isOpen ? 'is-open' : ''}" data-chapter-idx="${chIdx}">
          <button class="chapter-head" type="button" data-toggle-chapter="${chIdx}" aria-expanded="${String(Boolean(ch.isOpen))}">
            <span class="chapter-num">${ch.number}</span>
            <span>
              <strong>${escapeHtml(ch.title)}</strong>
              <small>${ch.lessons ? ch.lessons.length : 3} bài học &nbsp;•&nbsp; ${ch.isDone ? `<em>${escapeHtml(ch.completedText)}</em>` : escapeHtml(ch.completedText)}</small>
            </span>
            <svg class="svg-ic sm muted"><use href="#${ch.isOpen ? 'ic-chevron-up' : 'ic-chevron-down'}"/></svg>
          </button>
          <div class="chapter-body">
            ${ch.locked ? `<p class="locked-msg">${escapeHtml(ch.lockedNote)}</p>` : (ch.lessons || []).map((ls, lsIdx) => `
              <div class="lesson-item">
                <span class="lesson-dot ${ls.isDone ? 'done' : ''}" aria-hidden="true">${ls.isDone ? '✓' : ls.number}</span>
                <div class="lesson-box ${ls.isOpen ? 'is-open' : ''}">
                  <button class="lesson-toggle" type="button" data-toggle-lesson="${chIdx}:${lsIdx}" aria-expanded="${String(Boolean(ls.isOpen))}">
                    <span>
                      <strong>${escapeHtml(ls.title)}</strong>
                      <small>${ls.materialCount || (ls.materials ? ls.materials.length : 0)} học liệu</small>
                    </span>
                    ${ls.isDone ? '<span class="lesson-check" aria-hidden="true">✓</span>' : ''}
                    <svg class="svg-ic xs muted"><use href="#${ls.isOpen ? 'ic-chevron-up' : 'ic-chevron-down'}"/></svg>
                  </button>
                  <div class="materials-list">
                    ${(ls.materials || []).map(mat => `
                      <button class="material-btn" type="button"
                        data-mat-action="${escapeHtml(mat.action)}"
                        data-mat-mode="${escapeHtml(mat.viewerMode || 'slide')}"
                        data-mat-title="${escapeHtml(mat.title)}"
                        data-mat-size="${escapeHtml(mat.size || '2,5 MB')}"
                        aria-label="Mở học liệu ${escapeHtml(mat.title)}">
                        <span class="mat-badge ${escapeHtml(mat.type)}" aria-hidden="true">${getMatSymbol(mat.type)}</span>
                        <span class="mat-title">${escapeHtml(mat.title)}</span>
                        <span class="mat-meta">${escapeHtml(mat.meta || '')}</span>
                        <span class="mat-status ${escapeHtml(mat.statusTone || 'neutral')}">
                          ${mat.status === 'download' ? '<svg class="svg-ic xs"><use href="#ic-download"/></svg>' : escapeHtml(mat.status)}
                        </span>
                      </button>
                    `).join('')}
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      `).join('')}
    `;
  }

  /* ========================================================================
     4. RENDER XEM TÀI LIỆU / BÀI GIẢNG (XemTaiLieu.png)
     ======================================================================== */
  function getSlideData(pageNumber) {
    const exact = data.slides.find(s => s.page === pageNumber);
    if (exact) return exact;
    const base = data.slides[(pageNumber - 1) % data.slides.length];
    return {
      ...base,
      page: pageNumber,
      title: `${base.title} (Trang ${pageNumber})`
    };
  }

  function renderMaterialViewer() {
    document.getElementById('viewerDocName').textContent = state.viewerDocTitle;
    document.getElementById('viewerExtPill').textContent = state.viewerMode === 'video' ? 'VIDEO' : state.viewerExt;
    document.getElementById('viewerSizeText').textContent = state.viewerSize;

    const badge = document.getElementById('viewerFileBadge');
    badge.textContent = state.viewerMode === 'video' ? 'HLS' : state.viewerExt;
    badge.className = `file-badge ${state.viewerMode === 'video' ? 'video' : 'pdf'}`;

    document.querySelectorAll('[data-viewer-mode]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.viewerMode === state.viewerMode);
    });

    const isSlide = state.viewerMode !== 'video';
    document.getElementById('slideViewerBox').hidden = !isSlide;
    document.getElementById('videoViewerBox').hidden = isSlide;

    if (isSlide) {
      const slide = getSlideData(state.currentPage);
      document.getElementById('slideCounterPill').textContent = `${state.currentPage} / ${state.totalPages}`;
      document.getElementById('zoomValueLabel').textContent = `${state.zoomPercent}%`;

      const canvas = document.getElementById('slideCanvas');
      const scale = state.zoomPercent / 100;
      canvas.style.transform = scale === 1 ? 'none' : `scale(${scale})`;
      canvas.style.width = scale > 1 ? `${100 / scale}%` : '100%';

      canvas.innerHTML = `
        <h3>${escapeHtml(slide.title)}</h3>
        <p>${escapeHtml(slide.intro)}</p>
        <ul class="slide-bullets">
          ${slide.bullets.map(b => `<li>${escapeHtml(b)}</li>`).join('')}
        </ul>
        <div class="slide-visual-grid">
          <div class="code-card">
            <div class="code-dots" aria-hidden="true"><i></i><i></i><i></i></div>
            <div style="color:#93c5fd;font-weight:700;margin-bottom:4px">${escapeHtml(slide.codeTitle)}</div>
            ${slide.codeLines.map(line => `<div>${escapeHtml(line)}</div>`).join('')}
          </div>
          <div class="diagram-card" aria-hidden="true">
            <div style="display:flex;gap:4px;margin-bottom:6px">
              <span style="width:14px;height:10px;border-radius:3px;background:#3b82f6"></span>
              <span style="flex:1;height:4px;margin-top:3px;border-radius:2px;background:#cbd5e1"></span>
            </div>
            <svg viewBox="0 0 120 74" width="100%" height="66">
              <rect x="4" y="6" width="112" height="62" rx="6" fill="#dbeafe"/>
              <circle cx="84" cy="24" r="7" fill="#fff"/>
              <polygon points="8,64 42,32 68,54 88,38 114,64" fill="#3b82f6"/>
            </svg>
            <div class="slide-foot-num">${state.currentPage}</div>
          </div>
        </div>
      `;

      document.getElementById('prevPageBtn').disabled = state.currentPage <= 1;
      document.getElementById('nextPageBtn').disabled = state.currentPage >= state.totalPages;

      /* Dải trang thu nhỏ quanh trang hiện tại (ví dụ: 6, 7, 8, 9, 10) */
      const startP = Math.max(1, Math.min(state.currentPage - 2, state.totalPages - 4));
      const pages = [];
      for (let p = startP; p <= Math.min(state.totalPages, startP + 4); p += 1) {
        pages.push(p);
      }
      document.getElementById('pageThumbsStrip').innerHTML = pages.map(p => `
        <button class="page-thumb-btn ${p === state.currentPage ? 'active' : ''}" type="button" data-jump-page="${p}" aria-label="Chuyển tới trang ${p}">
          <span class="mini-lines" aria-hidden="true"></span>
          <span>${p}</span>
        </button>
      `).join('');

      /* Lưới toàn bộ 20 trang */
      document.getElementById('allPagesGrid').innerHTML = Array.from({ length: state.totalPages }, (_, idx) => {
        const p = idx + 1;
        return `<button class="chip-btn ${p === state.currentPage ? 'active' : ''}" type="button" data-jump-page="${p}" aria-label="Trang ${p}">Tr.${p}</button>`;
      }).join('');
    }

    const isPageSaved = state.bookmarkedPages.has(state.currentPage);
    document.getElementById('pageBookmarkText').textContent = isPageSaved
      ? `Đã đánh dấu trang ${state.currentPage} này`
      : `Trang ${state.currentPage} chưa được đánh dấu`;
    document.getElementById('togglePageBookmarkBtn').textContent = isPageSaved ? 'Bỏ đánh dấu' : 'Đánh dấu trang';
  }

  /* ========================================================================
     5 & 6. RENDER LỊCH HỌC & BOTTOM SHEET CHI TIẾT LỊCH
     ======================================================================== */
  function getEventIconId(type) {
    const map = {
      online: 'ic-video',
      offline: 'ic-users',
      exam: 'ic-calendar',
      assignment: 'ic-clipboard',
      deadline: 'ic-clock'
    };
    return map[type] || 'ic-calendar';
  }

  function renderScheduleScreen() {
    const dayObj = data.scheduleDays[state.scheduleDateKey] || data.scheduleDays['26/06/2026'];
    document.getElementById('scheduleDateHeading').textContent = dayObj.weekdayLabel;

    document.querySelectorAll('[data-cal-mode]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.calMode === state.scheduleViewMode);
    });

    const examBtn = document.getElementById('toggleExamOnlyBtn');
    examBtn.setAttribute('aria-pressed', String(state.scheduleExamOnly));

    /* Thanh chọn ngày nhanh khi mở chế độ Tuần hoặc Tháng */
    const picker = document.getElementById('calendarPickerStrip');
    if (state.scheduleViewMode === 'day') {
      picker.hidden = true;
    } else {
      picker.hidden = false;
      picker.innerHTML = state.scheduleKeys.map(key => {
        const d = data.scheduleDays[key];
        const count = d.events.length;
        return `
          <button class="cal-day-pill ${key === state.scheduleDateKey ? 'active' : ''}" type="button" data-pick-date="${escapeHtml(key)}" aria-label="Chọn ngày ${escapeHtml(d.weekdayLabel)}">
            <small>${escapeHtml(d.shortDay)}</small>
            <strong>${escapeHtml(d.dayNum)}/06</strong>
            <small>${count} lịch</small>
          </button>
        `;
      }).join('');
    }

    const events = state.scheduleExamOnly
      ? dayObj.events.filter(ev => ev.type === 'exam')
      : dayObj.events;

    const timelineBoard = document.getElementById('scheduleTimelineBoard');
    const dayEventsList = document.getElementById('dayEventsList');

    if (events.length === 0) {
      timelineBoard.innerHTML = `
        <div class="empty-box">
          <h3>Không có lịch học hoặc ca thi</h3>
          <p>Ngày ${escapeHtml(state.scheduleDateKey)} không có sự kiện${state.scheduleExamOnly ? ' ca thi nào' : ''} được phân công.</p>
        </div>
      `;
      dayEventsList.innerHTML = '<div style="padding:16px;text-align:center;color:var(--muted);font-size:12.5px">Chưa có sự kiện trong ngày này.</div>';
      return;
    }

    timelineBoard.innerHTML = events.map(ev => `
      <div class="tl-row">
        <span class="tl-hour">${escapeHtml(ev.startTime)}</span>
        <button class="tl-event-btn ${escapeHtml(ev.type)}" type="button" data-open-event="${escapeHtml(ev.id)}" aria-label="Xem chi tiết lịch ${escapeHtml(ev.title)}">
          <span class="tl-ev-icon" aria-hidden="true"><svg class="svg-ic"><use href="#${getEventIconId(ev.type)}"/></svg></span>
          <span class="tl-ev-copy">
            <small>${escapeHtml(ev.startTime)} – ${escapeHtml(ev.endTime)}</small>
            <strong>${escapeHtml(ev.title)}</strong>
            <small>${escapeHtml(ev.subtitle)}</small>
          </span>
        </button>
      </div>
    `).join('');

    dayEventsList.innerHTML = events.map(ev => `
      <button class="day-ev-item" type="button" data-open-event="${escapeHtml(ev.id)}" aria-label="Chi tiết sự kiện ${escapeHtml(ev.title)}">
        <span class="tl-ev-icon ${escapeHtml(ev.type)}" aria-hidden="true"><svg class="svg-ic"><use href="#${getEventIconId(ev.type)}"/></svg></span>
        <span class="ev-times">${escapeHtml(ev.startTime)}<br>${escapeHtml(ev.endTime)}</span>
        <span class="ev-bar ${escapeHtml(ev.type)}" aria-hidden="true"></span>
        <span class="ev-summary">
          <strong>${escapeHtml(ev.title)}</strong>
          <small>${escapeHtml(ev.subtitle)}</small>
        </span>
        <svg class="svg-ic sm muted"><use href="#ic-chevron-right"/></svg>
      </button>
    `).join('');
  }

  function findScheduleEvent(eventId) {
    for (const key of state.scheduleKeys) {
      const found = data.scheduleDays[key].events.find(e => e.id === eventId);
      if (found) return { event: found, dayLabel: data.scheduleDays[key].weekdayLabel };
    }
    const fallbackDay = data.scheduleDays['26/06/2026'];
    return { event: fallbackDay.events[0], dayLabel: fallbackDay.weekdayLabel };
  }

  function renderScheduleDetailSheet() {
    const { event, dayLabel } = findScheduleEvent(state.selectedEventId);
    document.getElementById('scheduleSheetBody').innerHTML = `
      <div class="sched-sheet-hero">
        <div class="sched-big-icon ${escapeHtml(event.type)}" aria-hidden="true">
          <svg class="svg-ic lg"><use href="#${getEventIconId(event.type)}"/></svg>
        </div>
        <div>
          <span class="pill-tag blue">${escapeHtml(event.badge)}</span>
          <h3>${escapeHtml(event.title)}</h3>
        </div>
      </div>

      <div class="sched-detail-rows">
        <div class="sched-row">
          <svg class="svg-ic text-blue"><use href="#ic-clock"/></svg>
          <div>
            <small>Thời gian</small>
            <strong>${escapeHtml(event.startTime)} – ${escapeHtml(event.endTime)} (${escapeHtml(event.durationText)})</strong>
            <strong>${escapeHtml(dayLabel)}</strong>
          </div>
        </div>
        <div class="sched-row">
          <svg class="svg-ic text-blue"><use href="#ic-pin-map"/></svg>
          <div>
            <small>Địa điểm / Phòng thi</small>
            <strong>${escapeHtml(event.location)}</strong>
            <span class="sched-link">${escapeHtml(event.link)}</span>
          </div>
        </div>
        <div class="sched-row">
          <svg class="svg-ic text-green"><use href="#ic-user"/></svg>
          <div>
            <small>Giảng viên / Đơn vị phụ trách</small>
            <strong>${escapeHtml(event.teacher)}</strong>
          </div>
        </div>
        <div class="sched-row">
          <svg class="svg-ic text-blue"><use href="#ic-book"/></svg>
          <div>
            <small>Khóa học</small>
            <strong>${escapeHtml(event.courseTitle)}</strong>
          </div>
        </div>
      </div>

      <div class="sheet-btn-stack">
        <button class="btn-primary full" type="button" data-sched-cta="${escapeHtml(event.ctaTarget)}">
          <svg class="svg-ic sm"><use href="#${getEventIconId(event.type)}"/></svg>
          <span>${escapeHtml(event.ctaLabel)}</span>
        </button>
        <button class="btn-outline full" type="button" id="addPhoneCalendarBtn">
          <svg class="svg-ic sm"><use href="#ic-calendar"/></svg>
          <span>Thêm vào lịch điện thoại</span>
        </button>
      </div>
    `;
  }

  /* ========================================================================
     7 & 8. RENDER BÀI TẬP & KẾT QUẢ BÀI TẬP
     ======================================================================== */
  function renderFileRows(files) {
    return files.map(f => {
      const extLow = f.ext.toLowerCase();
      return `
        <div class="file-row">
          <span class="ext-icon ${escapeHtml(extLow)}" aria-hidden="true">${escapeHtml(f.ext)}</span>
          <span class="file-name">${escapeHtml(f.name)}</span>
          <span class="file-ext">${escapeHtml(f.ext)}</span>
          <span class="file-size">${escapeHtml(f.size)}</span>
          <button class="icon-btn" type="button" data-download-file="${escapeHtml(f.name)}" data-download-size="${escapeHtml(f.size)}" aria-label="Tải tệp ${escapeHtml(f.name)}">
            <svg class="svg-ic sm"><use href="#ic-download"/></svg>
          </button>
        </div>
      `;
    }).join('');
  }

  function renderAssignmentDetail() {
    const asg = data.assignment;
    document.getElementById('asgDescText').textContent = asg.description;
    document.getElementById('asgReqList').innerHTML = asg.requirements.map(r => `<li>${escapeHtml(r)}</li>`).join('');
    document.getElementById('asgGuideFiles').innerHTML = renderFileRows(asg.guides);

    const statusBadge = document.getElementById('asgStatusBadge');
    statusBadge.textContent = asg.status;
    statusBadge.className = `badge ${asg.status === 'Đã nộp' ? 'done' : asg.status === 'Đã lưu nháp' ? 'learning' : 'overdue'}`;

    const statText = document.getElementById('asgStatText');
    statText.textContent = asg.status;
    statText.className = asg.status === 'Đã nộp' ? 'text-green' : 'text-red';
    document.getElementById('asgAttemptCount').textContent = `${asg.usedAttempts}/${asg.maxAttempts}`;

    document.getElementById('asgAttachedList').innerHTML = state.assignmentAttachments.map((f, idx) => `
      <div class="attached-item">
        <span class="ext-icon ${escapeHtml(f.ext.toLowerCase())}" aria-hidden="true">${escapeHtml(f.ext)}</span>
        <div class="attached-copy">
          <strong>${escapeHtml(f.name)}</strong>
          <small>${escapeHtml(f.size)} • Sẵn sàng nộp</small>
        </div>
        <button class="icon-btn" type="button" data-remove-asg-file="${idx}" aria-label="Xóa tệp ${escapeHtml(f.name)}">
          <svg class="svg-ic sm"><use href="#ic-close"/></svg>
        </button>
      </div>
    `).join('');

    document.getElementById('asgDraftHint').textContent = state.assignmentDraftTime
      ? `Đã lưu nháp tự động lúc ${state.assignmentDraftTime}`
      : 'Hỗ trợ lưu nháp trên thiết bị trước khi gửi bài chính thức.';
  }

  function renderAssignmentResult() {
    const res = data.assignment.gradedResult;
    document.getElementById('asgResTime').innerHTML =
      `<svg class="svg-ic xs"><use href="#ic-calendar"/></svg>Đã nộp lúc ${escapeHtml(res.submittedAt)}`;
    document.getElementById('asgSubmittedFilesList').innerHTML = renderFileRows(res.submittedFiles);
    document.getElementById('asgSubmittedNoteBox').textContent = `Thuyết minh học viên: "${res.submittedNote}"`;
    document.getElementById('asgTeacherComment').textContent = res.teacherComment;
    document.getElementById('asgFeedbackFilesList').innerHTML = renderFileRows(res.feedbackFiles);
  }

  /* ========================================================================
     9, 10, 11, 12. RENDER LUỒNG BÀI THI TRỰC TUYẾN
     ======================================================================== */
  function renderExamDetail() {
    document.getElementById('examRulesList').innerHTML =
      data.exam.rules.map(r => `<li>${escapeHtml(r)}</li>`).join('');
  }

  function updateExamTimerDom() {
    const timerText = document.getElementById('examTimerText');
    const timerPill = document.getElementById('examTimerPill');
    if (!timerText || !timerPill) return;
    timerText.textContent = formatSecondsHms(state.exam.remainingSeconds);
    timerPill.classList.toggle('urgent', state.exam.remainingSeconds < 300);
  }

  function renderExamRoom() {
    const ex = state.exam;
    const total = data.examQuestions.length;
    const qObj = data.examQuestions[ex.currentQuestion - 1];
    const answeredCount = Object.keys(ex.answers).length;

    document.getElementById('examCurrentNumLabel').textContent = String(ex.currentQuestion);
    document.getElementById('questionTitleNum').textContent = `Câu ${ex.currentQuestion}.`;
    document.getElementById('questionStemText').textContent = qObj.stem;
    document.getElementById('examLastSavedText').textContent = `Lần lưu: ${ex.lastSavedTime}`;
    document.getElementById('answeredCountMini').textContent = String(answeredCount);
    document.getElementById('examProgressFill').style.width = `${Math.round((answeredCount / total) * 100)}%`;

    const proctorBadge = document.getElementById('proctorBadge');
    proctorBadge.textContent = `• Giám sát: ${ex.tabViolations}/3 cảnh báo`;
    proctorBadge.classList.toggle('warn', ex.tabViolations > 0);

    updateExamTimerDom();

    const isFlagged = ex.flagged.has(ex.currentQuestion);
    const flagBtn = document.getElementById('toggleFlagQuestionBtn');
    flagBtn.setAttribute('aria-pressed', String(isFlagged));
    flagBtn.setAttribute('aria-label', isFlagged ? 'Bỏ đánh dấu xem lại câu hỏi này' : 'Đánh dấu câu hỏi cần xem lại');

    const letters = ['A', 'B', 'C', 'D'];
    const selectedOpt = ex.answers[ex.currentQuestion];
    document.getElementById('questionOptionsList').innerHTML = qObj.options.map((optText, idx) => {
      const isSelected = selectedOpt === idx;
      return `
        <button class="option-btn ${isSelected ? 'selected' : ''}" type="button" role="radio"
          aria-checked="${String(isSelected)}" data-pick-option="${idx}">
          <span class="option-letter">${letters[idx]}</span>
          <span class="option-text">${escapeHtml(optText)}</span>
          <span class="option-radio" aria-hidden="true"></span>
        </button>
      `;
    }).join('');

    document.getElementById('prevQuestionBtn').disabled = ex.currentQuestion <= 1;
    document.getElementById('nextQuestionBtnLabel').textContent =
      ex.currentQuestion >= total ? 'Nộp bài thi' : 'Câu tiếp theo';

    /* Bảng số thứ tự câu hỏi (hiển thị 20 câu hoặc mở rộng toàn bộ 40 câu) */
    const togglePaletteBtn = document.getElementById('toggleFullPaletteBtn');
    togglePaletteBtn.setAttribute('aria-expanded', String(ex.showAllPalette));
    togglePaletteBtn.textContent = ex.showAllPalette ? 'Thu gọn 20 câu ⌃' : 'Xem đủ 40 câu ⌄';

    let startNum = 1;
    let endNum = total;
    if (!ex.showAllPalette) {
      startNum = ex.currentQuestion <= 20 ? 1 : 21;
      endNum = ex.currentQuestion <= 20 ? 20 : 40;
    }

    const paletteHtml = [];
    for (let n = startNum; n <= endNum; n += 1) {
      const classes = ['palette-q-btn'];
      if (n === ex.currentQuestion) {
        classes.push('current');
      } else if (ex.answers[n] !== undefined) {
        classes.push('answered');
      }
      if (ex.flagged.has(n)) classes.push('flagged');

      const stateDesc = n === ex.currentQuestion
        ? 'đang làm'
        : ex.answers[n] !== undefined ? 'đã trả lời' : 'chưa trả lời';
      paletteHtml.push(`
        <button class="${classes.join(' ')}" type="button" data-jump-question="${n}"
          aria-label="Câu ${n} (${stateDesc}${ex.flagged.has(n) ? ', đánh dấu xem lại' : ''})">${n}</button>
      `);
    }
    document.getElementById('questionPaletteGrid').innerHTML = paletteHtml.join('');
  }

  function renderExamConfirm() {
    const total = data.examQuestions.length;
    const answered = Object.keys(state.exam.answers).length;
    const unanswered = total - answered;
    const flaggedCount = state.exam.flagged.size;

    document.getElementById('confirmCurrentQuestion').textContent = String(state.exam.currentQuestion);
    document.getElementById('sumTotalCount').textContent = String(total);
    document.getElementById('sumAnsweredCount').textContent = String(answered);
    document.getElementById('sumUnansweredCount').textContent = String(unanswered);
    document.getElementById('sumFlaggedCount').textContent = String(flaggedCount);

    document.getElementById('confirmWarningTitle').textContent = unanswered > 0
      ? `Bạn vẫn còn ${unanswered} câu chưa trả lời.`
      : 'Bạn đã hoàn thành toàn bộ 40/40 câu hỏi.';
  }

  function finalizeExamSubmission() {
    if (state.exam.timerId) {
      clearInterval(state.exam.timerId);
      state.exam.timerId = null;
    }
    const spent = 60 * 60 - state.exam.remainingSeconds;
    state.exam.submittedElapsedSeconds = spent > 0 ? spent : 17 * 60 + 42;
    navigateTo('exam-result');
  }

  function renderExamResult() {
    const total = data.examQuestions.length;
    let correctCount = 0;
    let wrongCount = 0;
    let blankCount = 0;

    data.examQuestions.forEach(q => {
      const picked = state.exam.answers[q.number];
      if (picked === undefined) {
        blankCount += 1;
      } else if (picked === q.correct) {
        correctCount += 1;
      } else {
        wrongCount += 1;
      }
    });

    const ratio = Math.round((correctCount / total) * 100);
    const score10 = ((correctCount / total) * 10).toFixed(1).replace('.', ',');
    const passed = correctCount / total >= 0.7;
    const rankLabel = ratio >= 90 ? 'Xuất sắc' : ratio >= 80 ? 'Giỏi' : ratio >= 70 ? 'Khá' : 'Chưa đạt';
    const mins = Math.floor(state.exam.submittedElapsedSeconds / 60);
    const secs = String(state.exam.submittedElapsedSeconds % 60).padStart(2, '0');

    document.getElementById('examResultHeroCard').innerHTML = `
      <div class="score-hero-flex">
        <div class="score-gauge" style="background:conic-gradient(${passed ? 'var(--green)' : 'var(--red)'} 0 ${ratio}%, #e5e7eb ${ratio}%)">
          <div class="score-gauge-inner">
            <strong style="color:${passed ? 'var(--green)' : 'var(--red)'}">${score10}</strong>
            <small>/ 10 điểm</small>
          </div>
        </div>
        <div>
          <span class="badge ${passed ? 'done' : 'overdue'}">${passed ? 'ĐẠT SÁT HẠCH' : 'CHƯA ĐẠT'} • Xếp loại: ${rankLabel}</span>
          <h2 style="margin:7px 0 3px;font-size:15.5px">Sát hạch An toàn VSLĐ hầm lò (Nhóm 3)</h2>
          <p class="muted-line" style="margin:0">Thời gian làm bài: <b>${mins} phút ${secs} giây</b> • Tỷ lệ đúng: <b>${ratio}%</b></p>
        </div>
      </div>
      <div class="score-stats-grid">
        <div class="score-stat-box"><strong class="text-green">${correctCount}</strong><small>Câu đúng</small></div>
        <div class="score-stat-box"><strong class="text-red">${wrongCount}</strong><small>Câu sai</small></div>
        <div class="score-stat-box"><strong>${blankCount}</strong><small>Chưa làm</small></div>
        <div class="score-stat-box"><strong class="text-blue">${state.exam.tabViolations}/3</strong><small>Cảnh báo</small></div>
      </div>
    `;

    const letters = ['A', 'B', 'C', 'D'];
    const filteredQuestions = data.examQuestions.filter(q => {
      const picked = state.exam.answers[q.number];
      const isRight = picked === q.correct;
      if (state.exam.reviewFilter === 'correct') return isRight;
      if (state.exam.reviewFilter === 'wrong') return !isRight;
      return true;
    });

    document.getElementById('examAnswerReviewList').innerHTML = filteredQuestions.slice(0, 15).map(q => {
      const picked = state.exam.answers[q.number];
      const isRight = picked === q.correct;
      const pickedLabel = picked === undefined ? 'Chưa trả lời' : `${letters[picked]}. ${q.options[picked]}`;
      const rightLabel = `${letters[q.correct]}. ${q.options[q.correct]}`;
      return `
        <article class="review-item ${isRight ? 'correct' : 'wrong'}">
          <div class="review-item-top">
            <strong>Câu ${q.number}</strong>
            <span class="badge ${isRight ? 'done' : 'overdue'}">${isRight ? 'Đúng (+0,25đ)' : 'Cần ôn lại'}</span>
          </div>
          <p><b>${escapeHtml(q.stem)}</b></p>
          <p>Bạn chọn: <b>${escapeHtml(pickedLabel)}</b></p>
          ${!isRight ? `<p class="text-green">Đáp án đúng: <b>${escapeHtml(rightLabel)}</b></p>` : ''}
          <div class="review-explain">Giải thích: ${escapeHtml(q.explanation)}</div>
        </article>
      `;
    }).join('');
  }

  /* ========================================================================
     13, 14, 15. RENDER THẢO LUẬN, CHI TIẾT & TẠO CÂU HỎI MỚI
     ======================================================================== */
  function getDiscIconSvg(iconType) {
    const map = { pin: 'ic-pin', question: 'ic-help', doc: 'ic-doc', announce: 'ic-megaphone' };
    return `<svg class="svg-ic sm"><use href="#${map[iconType] || 'ic-chat'}"/></svg>`;
  }

  function renderDiscussionList() {
    document.getElementById('discSortLabel').textContent = state.discSortNewest ? 'Mới nhất' : ' Sôi nổi nhất';
    const q = state.discSearchQuery.trim().toLocaleLowerCase('vi');

    let threads = data.discussions.filter(th => {
      const okFilter = state.discFilter === 'all'
        || (state.discFilter === 'pinned' && th.pinned)
        || (state.discFilter === 'unanswered' && th.unanswered);
      const okCourse = state.discCourseFilter === 'all' || th.courseName === state.discCourseFilter;
      const hay = `${th.title} ${th.excerpt} ${th.courseName} ${th.author} ${(th.tags || []).join(' ')}`.toLocaleLowerCase('vi');
      const okSearch = !q || hay.includes(q);
      return okFilter && okCourse && okSearch;
    });

    if (!state.discSortNewest) {
      threads = [...threads].sort((a, b) => (b.replies.length + b.likes) - (a.replies.length + a.likes));
    }

    const container = document.getElementById('discussionCardsContainer');
    const emptyBox = document.getElementById('discEmptyState');

    if (threads.length === 0) {
      container.innerHTML = '';
      emptyBox.hidden = false;
      return;
    }

    emptyBox.hidden = true;
    container.innerHTML = threads.map(th => `
      <button class="disc-card" type="button" data-open-thread="${escapeHtml(th.id)}" aria-label="Mở thảo luận ${escapeHtml(th.title)}">
        <span class="disc-type-icon ${escapeHtml(th.iconType)}" aria-hidden="true">${getDiscIconSvg(th.iconType)}</span>
        <span class="disc-card-body">
          <span class="disc-card-top">
            <h3>${escapeHtml(th.title)}</h3>
            ${th.badge ? `<span class="badge ${th.badgeTone === 'green' ? 'done' : 'learning'}">${escapeHtml(th.badge)}</span>` : ''}
          </span>
          <p class="disc-sub">${escapeHtml(th.courseName)} – ${escapeHtml(th.lessonName)}</p>
          <p class="disc-excerpt">${escapeHtml(th.excerpt)}</p>
          <span class="disc-card-foot">
            <span class="disc-author">
              <span class="avatar-circle" aria-hidden="true">${escapeHtml(th.authorInitials)}</span>
              <span>${escapeHtml(th.author)} • ${escapeHtml(th.timeAgo)}</span>
            </span>
            <span class="disc-counts">
              ${th.unanswered ? '<span class="badge new">Chưa trả lời</span>' : ''}
              <span style="display:inline-flex;align-items:center;gap:3px"><svg class="svg-ic xs"><use href="#ic-thumb-up"/></svg>${th.likes}</span>
              <span style="display:inline-flex;align-items:center;gap:4px"><svg class="svg-ic xs"><use href="#ic-chat"/></svg>${th.replies.length} phản hồi</span>
            </span>
          </span>
        </span>
      </button>
    `).join('');
  }

  function getSelectedThread() {
    return data.discussions.find(t => t.id === state.selectedThreadId) || data.discussions[0];
  }

  function renderDiscussionDetail() {
    const th = getSelectedThread();
    document.getElementById('discussionDetailContainer').innerHTML = `
      <article class="thread-main">
        <div class="thread-author-row">
          <div class="thread-author-left">
            <span class="avatar-circle md" aria-hidden="true">${escapeHtml(th.authorInitials)}</span>
            <div>
              <strong>${escapeHtml(th.author)}</strong>
              <small>${escapeHtml(th.createdAt)}</small>
            </div>
          </div>
          <span class="pill-tag blue">${escapeHtml(th.authorRole)}</span>
        </div>

        <h2>${escapeHtml(th.title)}</h2>
        <p class="thread-body-text">${escapeHtml(th.body)}</p>

        ${th.attachments && th.attachments.length ? `
          <div class="thread-attach-strip">
            ${th.attachments.map(att => `
              <div class="attach-preview-card">
                <span class="ext-icon ${att.type === 'pdf' ? 'pdf' : 'zip'}" aria-hidden="true">${att.type === 'pdf' ? 'PDF' : 'ẢNH'}</span>
                <div>
                  <strong>${escapeHtml(att.name)}</strong><br>
                  <small class="muted">${escapeHtml(att.size)}</small>
                </div>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <div class="thread-tags">
          ${(th.tags || []).map(tag => `<span class="pill-tag blue">${escapeHtml(tag)}</span>`).join('')}
        </div>

        <div class="thread-actions-bar">
          <div>
            <button class="action-stat-btn ${th.liked ? 'liked' : ''}" type="button" id="likeThreadBtn" aria-pressed="${String(Boolean(th.liked))}" aria-label="Thích câu hỏi thảo luận">
              <svg class="svg-ic sm"><use href="#ic-thumb-up"/></svg>
              <span>${th.likes}</span>
            </button>
            <button class="action-stat-btn" type="button" id="focusReplyComposerBtn" aria-label="Viết câu trả lời">
              <svg class="svg-ic sm"><use href="#ic-chat"/></svg>
              <span>${th.replies.length}</span>
            </button>
          </div>
          <button class="icon-btn bookmark-toggle ${th.bookmarked ? 'is-saved' : ''}" type="button" id="bookmarkThreadBtn"
            aria-pressed="${String(Boolean(th.bookmarked))}" aria-label="${th.bookmarked ? 'Bỏ lưu chủ đề' : 'Lưu chủ đề thảo luận'}">
            <svg class="svg-ic icon-outline"><use href="#ic-bookmark"/></svg>
            <svg class="svg-ic icon-filled"><use href="#ic-bookmark-fill"/></svg>
          </button>
        </div>
      </article>

      <div class="replies-header">
        <strong>${th.replies.length} câu trả lời</strong>
        <span class="muted" style="font-size:12px">Sắp xếp: Mới nhất</span>
      </div>

      <div id="threadRepliesList">
        ${th.replies.length === 0 ? `
          <div class="surface empty-box">
            <p style="margin:0">Chưa có phản hồi nào. Hãy là người đầu tiên trao đổi về chủ đề này!</p>
          </div>
        ` : th.replies.map((rp, idx) => `
          <article class="reply-card ${rp.isInstructor ? 'instructor' : ''}">
            <div class="thread-author-row">
              <div class="thread-author-left">
                <span class="avatar-circle ${rp.isInstructor ? 'plum' : 'navy'}" aria-hidden="true">${escapeHtml(rp.initials)}</span>
                <div>
                  <strong>${escapeHtml(rp.author)}${rp.isInstructor ? ' (Giảng viên)' : ''}</strong>
                  <small>${escapeHtml(rp.createdAt)}</small>
                </div>
              </div>
              ${rp.isInstructor ? '<span class="badge learning">Giảng viên</span>' : ''}
            </div>
            <p>${escapeHtml(rp.content)}</p>
            <div class="reply-actions">
              <button class="action-stat-btn ${rp.liked ? 'liked' : ''}" type="button" data-like-reply="${idx}" aria-pressed="${String(Boolean(rp.liked))}" aria-label="Thích phản hồi của ${escapeHtml(rp.author)}">
                <svg class="svg-ic xs"><use href="#ic-thumb-up"/></svg>
                <span>${rp.likes}</span>
              </button>
              <button class="link-btn" type="button" data-reply-to="${escapeHtml(rp.author)}">Trả lời</button>
            </div>
          </article>
        `).join('')}
      </div>
    `;
  }

  function populateCreateQuestionLessons(courseId) {
    const course = data.courses.find(c => c.id === courseId) || data.courses[0];
    ensureCourseChapters(course);
    const lessons = [];
    course.chapters.forEach(ch => {
      (ch.lessons || []).forEach(ls => lessons.push(ls.title));
    });
    if (lessons.length === 0) lessons.push('Thảo luận chung toàn khóa học');
    document.getElementById('newQLessonSelect').innerHTML =
      lessons.map(l => `<option value="${escapeHtml(l)}">${escapeHtml(l)}</option>`).join('');
  }

  function renderNewQuestionAttachments() {
    document.getElementById('newQAttachedList').innerHTML = state.newQuestionAttachments.map((att, idx) => `
      <div class="attached-item">
        <span class="ext-icon ${att.ext.toLowerCase() === 'pdf' ? 'pdf' : 'zip'}" aria-hidden="true">${escapeHtml(att.ext)}</span>
        <div class="attached-copy">
          <strong>${escapeHtml(att.name)}</strong>
          <small>${escapeHtml(att.size)} • ${escapeHtml(att.ext)}</small>
        </div>
        <button class="icon-btn" type="button" data-remove-newq-file="${idx}" aria-label="Xóa tệp đính kèm ${escapeHtml(att.name)}">
          <svg class="svg-ic sm"><use href="#ic-close"/></svg>
        </button>
      </div>
    `).join('');
  }

  function renderDiscussionCreate() {
    const courseSelect = document.getElementById('newQCourseSelect');
    if (!courseSelect.options.length) {
      courseSelect.innerHTML = data.courses.slice(0, 6).map(c =>
        `<option value="${escapeHtml(c.id)}">${escapeHtml(c.title)}</option>`
      ).join('');
      populateCreateQuestionLessons(courseSelect.value);
    }
    renderNewQuestionAttachments();
  }

  /* ========================================================================
     16. RENDER TAB 5: CÁ NHÂN (HR-TKV, CHỨNG CHỈ, QR, HỌC LIỆU NGOẠI TUYẾN)
     ======================================================================== */
  function renderProfileScreen() {
    document.getElementById('profileCertList').innerHTML = data.certificates.map(cert => `
      <article class="cert-item">
        <div>
          <span class="cert-code">${escapeHtml(cert.code)}</span>
          <h4>${escapeHtml(cert.title)}</h4>
          <small>Cấp ngày: ${escapeHtml(cert.issuedDate)} • Hiệu lực: ${escapeHtml(cert.expiryDate)}</small>
          <span class="badge ${cert.statusTone === 'green' ? 'done' : 'new'}" style="margin-top:5px">${escapeHtml(cert.validityLabel)}</span>
        </div>
        <button class="btn-outline" type="button" data-view-cert="${escapeHtml(cert.code)}" aria-label="Xem chứng chỉ ${escapeHtml(cert.code)}">Xem PDF</button>
      </article>
    `).join('');

    const savedCourses = data.courses.filter(c => c.bookmarked);
    const offlineHtml = data.offlineMaterials.map(item => `
      <article class="offline-item">
        <div>
          <h4>${escapeHtml(item.title)}</h4>
          <small>${escapeHtml(item.courseTitle)}</small>
          <small>${escapeHtml(item.type)} • ${escapeHtml(item.size)} • Đã tải ${escapeHtml(item.savedAt)}</small>
        </div>
        <button class="chip-btn active" type="button" data-open-offline="${escapeHtml(item.title)}" aria-label="Mở tài liệu ngoại tuyến ${escapeHtml(item.title)}">Mở xem</button>
      </article>
    `).join('');

    const bookmarkedHtml = savedCourses.map(c => `
      <article class="offline-item">
        <div>
          <h4>[Khóa đã lưu] ${escapeHtml(c.title)}</h4>
          <small>Giảng viên: ${escapeHtml(c.teacher)} • Tiến độ ${c.progress}%</small>
        </div>
        <button class="chip-btn" type="button" data-open-course-id="${escapeHtml(c.id)}">Học ngay</button>
      </article>
    `).join('');

    document.getElementById('profileOfflineList').innerHTML =
      (offlineHtml + bookmarkedHtml) || '<p class="muted-line">Chưa có tài liệu nào được lưu ngoại tuyến.</p>';

    const offlineBtn = document.getElementById('toggleOfflineModeBtn');
    offlineBtn.setAttribute('aria-pressed', String(state.offlineMode));
    offlineBtn.classList.toggle('active', state.offlineMode);
    offlineBtn.textContent = state.offlineMode ? 'Đang bật ngoại tuyến' : 'Bật chế độ ngoại tuyến';
  }

  /* ========================================================================
     HỘP THOẠI DÙNG CHUNG (QUÉT QR, CHỨNG CHỈ VBS, THÔNG BÁO, XEM TRƯỚC)
     ======================================================================== */
  function openGenericModal(title, bodyHtml) {
    const modal = document.getElementById('genericModal');
    document.getElementById('genericModalTitle').textContent = title;
    document.getElementById('genericModalBody').innerHTML = bodyHtml;
    modal.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeGenericModal() {
    const modal = document.getElementById('genericModal');
    modal.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
  }

  function openQrAttendanceModal() {
    openGenericModal('Quét mã QR điểm danh lớp học', `
      <div style="text-align:center">
        <div class="qr-scanner-frame" aria-hidden="true">
          <div class="qr-laser"></div>
          <svg class="svg-ic" style="width:76px;height:76px"><use href="#ic-qr"/></svg>
        </div>
        <h3 style="margin:0 0 5px;font-size:15px">Lớp: Quản trị sản xuất cấp Quản đốc phân xưởng</h3>
        <p class="muted-line">Phòng 201 - Cơ sở Hạ Long • Buổi học 10:30 – 12:00 (26/06/2026)</p>
        ${state.qrCheckedInAt ? `
          <div class="soft-info-banner" style="justify-content:center;background:var(--green-soft);border-color:#86efac;margin-bottom:12px">
            <strong class="text-green">✓ Đã điểm danh thành công lúc ${escapeHtml(state.qrCheckedInAt)} — Đồng bộ xét hoàn thành!</strong>
          </div>
        ` : ''}
        <button class="btn-primary full" type="button" id="simulateQrSuccessBtn">
          Mô phỏng quét mã QR giảng đường
        </button>
      </div>
    `);
  }

  function openNotificationsModal() {
    openGenericModal('Trung tâm thông báo', `
      <div class="stack-gap">
        ${data.notifications.map(n => `
          <button class="disc-card" type="button" data-notif-jump="${escapeHtml(n.targetScreen)}" data-notif-id="${escapeHtml(n.id)}">
            <span class="disc-type-icon ${n.unread ? 'pin' : 'doc'}" aria-hidden="true">
              <svg class="svg-ic sm"><use href="#ic-bell"/></svg>
            </span>
            <span class="disc-card-body">
              <span class="disc-card-top">
                <h3>${escapeHtml(n.title)}</h3>
                ${n.unread ? '<span class="badge learning">Mới</span>' : ''}
              </span>
              <p class="disc-excerpt" style="margin-top:4px">${escapeHtml(n.body)}</p>
              <small class="muted">${escapeHtml(n.time)}</small>
            </span>
          </button>
        `).join('')}
      </div>
    `);
  }

  function openCertificateModal(code) {
    const cert = data.certificates.find(c => c.code === code) || data.certificates[0];
    openGenericModal('Chứng chỉ điện tử VBS–TKV', `
      <div class="surface" style="padding:16px;border:2px solid #1c498c;background:linear-gradient(180deg,#f8fbff,#ffffff);text-align:center">
        <span class="pill-tag blue">TRƯỜNG QUẢN TRỊ KINH DOANH VINACOMIN (VBS)</span>
        <h3 style="margin:10px 0 4px;color:#1c498c;font-size:16px">${escapeHtml(cert.title)}</h3>
        <p class="muted-line" style="margin-bottom:10px">Cấp cho học viên: <b>Nguyễn Văn An</b> (Mã NV: 20260145)<br>Đơn vị: Công ty Than Hà Lầm - TKV</p>
        <div class="hr-fields-list" style="text-align:left;margin-bottom:12px">
          <div class="hr-field"><span>Mã định danh</span><strong>${escapeHtml(cert.code)}</strong></div>
          <div class="hr-field"><span>Số quyết định</span><strong>${escapeHtml(cert.decisionNo)}</strong></div>
          <div class="hr-field"><span>Kết quả sát hạch</span><strong>${escapeHtml(cert.score)}</strong></div>
          <div class="hr-field"><span>Thời hạn hiệu lực</span><strong>${escapeHtml(cert.issuedDate)} → ${escapeHtml(cert.expiryDate)}</strong></div>
        </div>
        <button class="btn-primary full" type="button" data-download-file="${escapeHtml(cert.code)}.pdf" data-download-size="1,4 MB">
          <svg class="svg-ic sm"><use href="#ic-download"/></svg>
          <span>Tải bản PDF có mã QR xác thực</span>
        </button>
      </div>
    `);
  }

  /* ========================================================================
     GẮN SỰ KIỆN TƯƠNG TÁC TOÀN CỤC (EVENT DELEGATION)
     ======================================================================== */
  function bindEvents() {
    /* Bottom Nav 5 phân mục */
    document.getElementById('bottomNav').addEventListener('click', e => {
      const navBtn = e.target.closest('.nav-item');
      if (!navBtn) return;
      const targetScreen = navBtn.dataset.target;
      if (targetScreen) navigateTo(targetScreen);
    });

    /* Sự kiện ủy quyền trên toàn khung .phone-shell */
    document.getElementById('phoneShell').addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) {
        /* Đóng bottom sheet khi bấm ra vùng nền mờ */
        if (e.target.id === 'schedule-detail') goBack('schedule-screen');
        if (e.target.id === 'genericModal') closeGenericModal();
        return;
      }

      /* Nút Back chuẩn trên mọi màn hình con */
      if (btn.classList.contains('nav-back')) {
        goBack(btn.dataset.fallback);
        return;
      }

      /* Điều hướng nhanh qua data-go */
      if (btn.dataset.go) {
        navigateTo(btn.dataset.go);
        return;
      }

      /* Toast nhanh */
      if (btn.dataset.toast) {
        showToast(btn.dataset.toast);
        return;
      }

      /* Mở khóa học cụ thể từ Trang chủ / Danh sách / Cá nhân */
      const openCourseId = btn.dataset.courseCard || btn.dataset.openCourseId;
      if (openCourseId) {
        state.selectedCourseId = openCourseId;
        state.courseDetailTab = 'curriculum';
        navigateTo('course-detail');
        return;
      }

      /* Tab nội dung trong Chi tiết khóa học */
      if (btn.dataset.detailTab) {
        state.courseDetailTab = btn.dataset.detailTab;
        renderCourseDetail();
        return;
      }

      /* Mở rộng / Thu gọn tất cả chương */
      if (btn.id === 'expandAllChaptersBtn') {
        const course = getSelectedCourse();
        const chapters = ensureCourseChapters(course);
        const shouldOpen = chapters.some(ch => !ch.isOpen);
        chapters.forEach(ch => { ch.isOpen = shouldOpen; });
        renderCourseDetailTabContent(course);
        return;
      }

      /* Đóng / mở từng chương */
      if (btn.dataset.toggleChapter !== undefined) {
        const idx = Number(btn.dataset.toggleChapter);
        const course = getSelectedCourse();
        course.chapters[idx].isOpen = !course.chapters[idx].isOpen;
        renderCourseDetailTabContent(course);
        return;
      }

      /* Đóng / mở bài học trong chương */
      if (btn.dataset.toggleLesson !== undefined) {
        const [cIdx, lIdx] = btn.dataset.toggleLesson.split(':').map(Number);
        const course = getSelectedCourse();
        const lesson = course.chapters[cIdx].lessons[lIdx];
        lesson.isOpen = !lesson.isOpen;
        renderCourseDetailTabContent(course);
        return;
      }

      /* Mở học liệu / bài tập / bài thi từ cây chương bài */
      if (btn.dataset.matAction) {
        const action = btn.dataset.matAction;
        if (action === 'viewer') {
          state.viewerMode = btn.dataset.matMode === 'video' ? 'video' : 'slide';
          state.viewerDocTitle = btn.dataset.matTitle || state.viewerDocTitle;
          state.viewerSize = btn.dataset.matSize || '2,5 MB';
          navigateTo('material-viewer');
        } else if (action === 'assignment') {
          navigateTo('assignment-detail');
        } else if (action === 'assignment-result') {
          navigateTo('assignment-result');
        } else if (action === 'exam') {
          navigateTo('exam-detail');
        } else if (action === 'exam-result') {
          navigateTo('exam-result');
        } else if (action === 'download') {
          saveOfflineItem(btn.dataset.matTitle, btn.dataset.matSize || '1,2 MB', 'ZIP');
        }
        return;
      }

      /* Nhảy trang trong Xem tài liệu */
      if (btn.dataset.jumpPage) {
        state.currentPage = Number(btn.dataset.jumpPage);
        renderMaterialViewer();
        return;
      }

      /* Đổi chế độ Xem tài liệu <-> Video */
      if (btn.dataset.viewerMode) {
        state.viewerMode = btn.dataset.viewerMode;
        renderMaterialViewer();
        return;
      }

      /* Lịch học: chọn chế độ Ngày / Tuần / Tháng */
      if (btn.dataset.calMode) {
        state.scheduleViewMode = btn.dataset.calMode;
        renderScheduleScreen();
        return;
      }

      /* Lịch học: chọn ngày trên thanh lịch tuần/tháng */
      if (btn.dataset.pickDate) {
        state.scheduleDateKey = btn.dataset.pickDate;
        renderScheduleScreen();
        return;
      }

      /* Lịch học: bấm sự kiện mở Chi tiết lịch */
      if (btn.dataset.openEvent) {
        state.selectedEventId = btn.dataset.openEvent;
        navigateTo('schedule-detail');
        return;
      }

      /* Hành động chính trong Chi tiết lịch */
      if (btn.dataset.schedCta) {
        const target = btn.dataset.schedCta;
        if (target === 'qr-modal') {
          navigateTo('schedule-screen', { pushHistory: false });
          openQrAttendanceModal();
        } else {
          navigateTo(target);
        }
        return;
      }

      if (btn.id === 'addPhoneCalendarBtn') {
        showToast('Đã thêm lời nhắc sự kiện vào lịch điện thoại!');
        return;
      }

      /* Tải tệp lưu ngoại tuyến */
      if (btn.dataset.downloadFile) {
        saveOfflineItem(btn.dataset.downloadFile, btn.dataset.downloadSize || '1,5 MB', 'PDF');
        return;
      }

      /* Xóa tệp đính kèm bài tập */
      if (btn.dataset.removeAsgFile !== undefined) {
        state.assignmentAttachments.splice(Number(btn.dataset.removeAsgFile), 1);
        renderAssignmentDetail();
        return;
      }

      /* Phòng thi: chọn đáp án A/B/C/D (lưu tức thời) */
      if (btn.dataset.pickOption !== undefined) {
        const optIdx = Number(btn.dataset.pickOption);
        state.exam.answers[state.exam.currentQuestion] = optIdx;
        state.exam.lastSavedTime = formatNowTime(true);
        renderExamRoom();
        return;
      }

      /* Phòng thi: nhảy tới câu bất kỳ từ bảng câu hỏi */
      if (btn.dataset.jumpQuestion) {
        state.exam.currentQuestion = Number(btn.dataset.jumpQuestion);
        renderExamRoom();
        return;
      }

      /* Kết quả thi: lọc câu xem lại */
      if (btn.dataset.reviewFilter) {
        state.exam.reviewFilter = btn.dataset.reviewFilter;
        document.querySelectorAll('[data-review-filter]').forEach(b =>
          b.classList.toggle('active', b.dataset.reviewFilter === state.exam.reviewFilter)
        );
        renderExamResult();
        return;
      }

      /* Mở chi tiết chủ đề thảo luận */
      if (btn.dataset.openThread) {
        state.selectedThreadId = btn.dataset.openThread;
        navigateTo('discussion-detail');
        return;
      }

      /* Thảo luận: bấm Thích câu hỏi chính */
      if (btn.id === 'likeThreadBtn') {
        const th = getSelectedThread();
        th.liked = !th.liked;
        th.likes += th.liked ? 1 : -1;
        renderDiscussionDetail();
        return;
      }

      if (btn.id === 'bookmarkThreadBtn') {
        const th = getSelectedThread();
        th.bookmarked = !th.bookmarked;
        showToast(th.bookmarked ? 'Đã lưu chủ đề thảo luận' : 'Đã bỏ lưu chủ đề thảo luận');
        renderDiscussionDetail();
        return;
      }

      if (btn.id === 'focusReplyComposerBtn') {
        document.getElementById('replyInput').focus();
        return;
      }

      /* Thảo luận: bấm Thích phản hồi */
      if (btn.dataset.likeReply !== undefined) {
        const th = getSelectedThread();
        const rp = th.replies[Number(btn.dataset.likeReply)];
        if (rp) {
          rp.liked = !rp.liked;
          rp.likes += rp.liked ? 1 : -1;
          renderDiscussionDetail();
        }
        return;
      }

      /* Thảo luận: bấm Trả lời gắn thẻ @Tên */
      if (btn.dataset.replyTo) {
        const input = document.getElementById('replyInput');
        input.value = `@${btn.dataset.replyTo} `;
        input.focus();
        return;
      }

      /* Tạo câu hỏi: chọn/bỏ thẻ chủ đề */
      if (btn.dataset.tag) {
        btn.classList.toggle('active');
        return;
      }

      /* Tạo câu hỏi: xóa tệp đính kèm */
      if (btn.dataset.removeNewqFile !== undefined) {
        state.newQuestionAttachments.splice(Number(btn.dataset.removeNewqFile), 1);
        renderNewQuestionAttachments();
        return;
      }

      /* Cá nhân: xem chứng chỉ PDF */
      if (btn.dataset.viewCert) {
        openCertificateModal(btn.dataset.viewCert);
        return;
      }

      /* Cá nhân: mở tài liệu ngoại tuyến */
      if (btn.dataset.openOffline) {
        state.viewerMode = 'slide';
        state.viewerDocTitle = btn.dataset.openOffline;
        navigateTo('material-viewer');
        return;
      }

      /* Thông báo: bấm chuyển màn */
      if (btn.dataset.notifJump) {
        const notif = data.notifications.find(n => n.id === btn.dataset.notifId);
        if (notif) notif.unread = false;
        closeGenericModal();
        renderHomeScreen();
        navigateTo(btn.dataset.notifJump);
        return;
      }

      /* Mô phỏng quét QR thành công */
      if (btn.id === 'simulateQrSuccessBtn') {
        state.qrCheckedInAt = `${formatNowTime(false)}, ${formatNowDate()}`;
        openQrAttendanceModal();
        showToast('Điểm danh QR thành công! Đã ghi nhận Có mặt.');
      }
    });

    /* --- Các nút điều khiển chuyên biệt --- */
    document.getElementById('homeQrBtn').addEventListener('click', openQrAttendanceModal);
    document.getElementById('quickQrTile').addEventListener('click', openQrAttendanceModal);
    document.getElementById('openQrScannerBtn').addEventListener('click', openQrAttendanceModal);
    document.getElementById('profileQrTopBtn').addEventListener('click', openQrAttendanceModal);
    document.getElementById('homeNotifBtn').addEventListener('click', openNotificationsModal);
    document.getElementById('closeGenericModalBtn').addEventListener('click', closeGenericModal);
    document.getElementById('closeScheduleSheetBtn').addEventListener('click', () => goBack('schedule-screen'));

    /* Danh sách khóa học: tìm kiếm, lọc trạng thái, lọc hình thức, sắp xếp */
    const searchPanel = document.getElementById('courseSearchPanel');
    const toggleSearchBtn = document.getElementById('toggleCourseSearchBtn');
    toggleSearchBtn.addEventListener('click', () => {
      const open = searchPanel.hidden;
      searchPanel.hidden = !open;
      toggleSearchBtn.setAttribute('aria-expanded', String(open));
      if (open) document.getElementById('courseSearchInput').focus();
    });

    const filterPanel = document.getElementById('courseFilterPanel');
    const toggleFilterBtn = document.getElementById('toggleCourseFilterBtn');
    toggleFilterBtn.addEventListener('click', () => {
      const open = filterPanel.hidden;
      filterPanel.hidden = !open;
      toggleFilterBtn.setAttribute('aria-expanded', String(open));
    });

    const courseSearchInput = document.getElementById('courseSearchInput');
    courseSearchInput.addEventListener('input', () => {
      state.courseSearchQuery = courseSearchInput.value;
      renderCourseList();
    });

    document.getElementById('clearCourseSearchBtn').addEventListener('click', () => {
      courseSearchInput.value = '';
      state.courseSearchQuery = '';
      renderCourseList();
      courseSearchInput.focus();
    });

    document.querySelectorAll('#course-list .filter-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('#course-list .filter-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        state.courseStatusFilter = tab.dataset.status;
        renderCourseList();
      });
    });

    document.querySelectorAll('#courseFilterPanel [data-mode]').forEach(chip => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('#courseFilterPanel [data-mode]').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        state.courseModeFilter = chip.dataset.mode;
        renderCourseList();
      });
    });

    document.getElementById('courseSortBtn').addEventListener('click', () => {
      state.courseSortIndex = (state.courseSortIndex + 1) % 3;
      renderCourseList();
    });

    document.getElementById('resetCourseFiltersBtn').addEventListener('click', () => {
      state.courseStatusFilter = 'all';
      state.courseModeFilter = 'all';
      state.courseSearchQuery = '';
      courseSearchInput.value = '';
      document.querySelectorAll('#course-list .filter-tab').forEach(t =>
        t.classList.toggle('active', t.dataset.status === 'all')
      );
      document.querySelectorAll('#courseFilterPanel [data-mode]').forEach(c =>
        c.classList.toggle('active', c.dataset.mode === 'all')
      );
      renderCourseList();
    });

    /* Chi tiết khóa học */
    document.getElementById('courseShareBtn').addEventListener('click', () => {
      showToast('Đã sao chép liên kết khóa học nội bộ E-Learning VBS');
    });

    document.getElementById('courseBookmarkBtn').addEventListener('click', () => {
      const course = getSelectedCourse();
      course.bookmarked = !course.bookmarked;
      renderCourseDetail();
      showToast(course.bookmarked ? 'Đã lưu dấu khóa học vào mục Cá nhân' : 'Đã bỏ lưu khóa học');
    });

    document.getElementById('courseContinueBtn').addEventListener('click', () => {
      state.viewerMode = 'slide';
      navigateTo('material-viewer');
    });

    /* Xem tài liệu */
    document.getElementById('zoomOutBtn').addEventListener('click', () => {
      state.zoomPercent = Math.max(75, state.zoomPercent - 25);
      renderMaterialViewer();
    });
    document.getElementById('zoomInBtn').addEventListener('click', () => {
      state.zoomPercent = Math.min(150, state.zoomPercent + 25);
      renderMaterialViewer();
    });
    document.getElementById('prevPageBtn').addEventListener('click', () => {
      if (state.currentPage > 1) {
        state.currentPage -= 1;
        renderMaterialViewer();
      }
    });
    document.getElementById('nextPageBtn').addEventListener('click', () => {
      if (state.currentPage < state.totalPages) {
        state.currentPage += 1;
        renderMaterialViewer();
      }
    });
    document.getElementById('toggleAllPagesBtn').addEventListener('click', e => {
      const grid = document.getElementById('allPagesGrid');
      const open = grid.hidden;
      grid.hidden = !open;
      e.currentTarget.setAttribute('aria-expanded', String(open));
    });
    document.getElementById('togglePageBookmarkBtn').addEventListener('click', () => {
      if (state.bookmarkedPages.has(state.currentPage)) {
        state.bookmarkedPages.delete(state.currentPage);
      } else {
        state.bookmarkedPages.add(state.currentPage);
      }
      renderMaterialViewer();
    });
    document.getElementById('viewerShareBtn').addEventListener('click', () => {
      showToast('Đã sao chép liên kết học liệu bài giảng');
    });
    document.getElementById('viewerDownloadBtn').addEventListener('click', () => {
      saveOfflineItem(state.viewerDocTitle, state.viewerSize, state.viewerExt);
    });
    document.getElementById('viewerBookmarkBtn').addEventListener('click', e => {
      state.viewerSaved = !state.viewerSaved;
      e.currentTarget.classList.toggle('is-saved', state.viewerSaved);
      e.currentTarget.setAttribute('aria-pressed', String(state.viewerSaved));
      e.currentTarget.setAttribute('aria-label', state.viewerSaved ? 'Bỏ lưu học liệu' : 'Lưu học liệu');
      showToast(state.viewerSaved ? 'Đã lưu học liệu' : 'Đã bỏ lưu học liệu');
    });
    document.getElementById('toggleVideoPlayBtn').addEventListener('click', () => {
      state.videoPlaying = !state.videoPlaying;
      document.getElementById('videoTimeText').textContent = state.videoPlaying ? 'Đang phát • 10:12 / 15:00' : '09:45 / 15:00';
      showToast(state.videoPlaying ? 'Đang phát luồng Video HLS (Chế độ chống tua nhanh)' : 'Đã tạm dừng video bài giảng');
    });
    document.getElementById('viewerNextLessonBtn').addEventListener('click', () => {
      if (state.viewerMode === 'slide' && state.currentPage < state.totalPages) {
        state.currentPage += 1;
        renderMaterialViewer();
        showToast(`Đã chuyển sang trang ${state.currentPage}/${state.totalPages}`);
      } else {
        navigateTo('assignment-detail');
      }
    });

    /* Lịch học & thi */
    document.getElementById('prevDayBtn').addEventListener('click', () => {
      const idx = state.scheduleKeys.indexOf(state.scheduleDateKey);
      if (idx > 0) {
        state.scheduleDateKey = state.scheduleKeys[idx - 1];
        renderScheduleScreen();
      }
    });
    document.getElementById('nextDayBtn').addEventListener('click', () => {
      const idx = state.scheduleKeys.indexOf(state.scheduleDateKey);
      if (idx < state.scheduleKeys.length - 1) {
        state.scheduleDateKey = state.scheduleKeys[idx + 1];
        renderScheduleScreen();
      }
    });
    document.getElementById('toggleExamOnlyBtn').addEventListener('click', () => {
      state.scheduleExamOnly = !state.scheduleExamOnly;
      renderScheduleScreen();
    });
    document.getElementById('scheduleAddRemindBtn').addEventListener('click', () => {
      showToast('Đã bật thông báo nhắc lịch tự động trước giờ học & thi 15 phút');
    });

    /* Bài tập thực hành */
    const asgFileInput = document.getElementById('asgFileInput');
    document.getElementById('asgDropzoneBtn').addEventListener('click', () => asgFileInput.click());
    asgFileInput.addEventListener('change', () => {
      [...asgFileInput.files].forEach(file => {
        const ext = (file.name.split('.').pop() || 'FILE').toUpperCase();
        const kb = Math.max(12, Math.round(file.size / 1024));
        state.assignmentAttachments.push({
          name: file.name,
          ext,
          size: kb > 1024 ? `${(kb / 1024).toFixed(1).replace('.', ',')} MB` : `${kb} KB`
        });
      });
      asgFileInput.value = '';
      renderAssignmentDetail();
    });

    document.getElementById('attachSampleZipBtn').addEventListener('click', () => {
      const sampleName = 'bai-lam-thong-gio-ct3.zip';
      if (!state.assignmentAttachments.some(f => f.name === sampleName)) {
        state.assignmentAttachments.push({ name: sampleName, ext: 'ZIP', size: '1,6 MB' });
        renderAssignmentDetail();
        showToast('Đã đính kèm tệp bài làm mẫu');
      } else {
        showToast('Tệp bài làm này đã có trong danh sách đính kèm');
      }
    });

    document.getElementById('asgSaveDraftBtn').addEventListener('click', () => {
      state.assignmentDraftTime = `${formatNowTime(false)}, ${formatNowDate()}`;
      data.assignment.status = 'Đã lưu nháp';
      renderAssignmentDetail();
      showToast('Đã lưu nháp bài tập thành công');
    });

    document.getElementById('asgSubmitBtn').addEventListener('click', () => {
      const note = document.getElementById('asgNoteInput').value.trim();
      if (state.assignmentAttachments.length === 0 && !note) {
        showToast('Vui lòng đính kèm ít nhất 1 tệp bài làm hoặc nhập nội dung thuyết minh.');
        return;
      }
      data.assignment.status = 'Đã nộp';
      data.assignment.usedAttempts = 1;
      data.assignment.gradedResult.submittedAt = `${formatNowTime(false)}, ${formatNowDate()}`;
      if (state.assignmentAttachments.length > 0) {
        data.assignment.gradedResult.submittedFiles = [...state.assignmentAttachments];
      }
      if (note) {
        data.assignment.gradedResult.submittedNote = note;
      }
      showToast('Đã nộp bài tập thành công!');
      navigateTo('assignment-result');
    });

    document.getElementById('viewSubmittedWorkBtn').addEventListener('click', () => {
      const res = data.assignment.gradedResult;
      openGenericModal('Chi tiết bài làm đã nộp', `
        <p style="font-size:13px;line-height:1.45;margin-top:0"><b>Thời điểm nộp:</b> ${escapeHtml(res.submittedAt)}</p>
        <p style="font-size:13px;line-height:1.45"><b>Thuyết minh:</b> ${escapeHtml(res.submittedNote)}</p>
        <div class="file-table">${renderFileRows(res.submittedFiles)}</div>
      `);
    });

    document.getElementById('resubmitAssignmentBtn').addEventListener('click', () => {
      navigateTo('assignment-detail');
      showToast('Bạn đang ở chế độ cập nhật bài nộp (còn 1 lượt nộp lại)');
    });

    /* Bài thi trực tuyến */
    document.getElementById('fillRoomCodeBtn').addEventListener('click', () => {
      document.getElementById('examRoomCodeInput').value = 'VBS2026';
      showToast('Đã điền mã phòng thi VBS2026');
    });

    document.getElementById('startExamBtn').addEventListener('click', () => {
      const codeInput = document.getElementById('examRoomCodeInput');
      if (!codeInput.value.trim()) codeInput.value = 'VBS2026';
      navigateTo('exam-room');
    });

    document.getElementById('toggleFlagQuestionBtn').addEventListener('click', () => {
      const q = state.exam.currentQuestion;
      if (state.exam.flagged.has(q)) {
        state.exam.flagged.delete(q);
      } else {
        state.exam.flagged.add(q);
      }
      renderExamRoom();
    });

    document.getElementById('prevQuestionBtn').addEventListener('click', () => {
      if (state.exam.currentQuestion > 1) {
        state.exam.currentQuestion -= 1;
        renderExamRoom();
      }
    });

    document.getElementById('nextQuestionBtn').addEventListener('click', () => {
      if (state.exam.currentQuestion < data.examQuestions.length) {
        state.exam.currentQuestion += 1;
        renderExamRoom();
      } else {
        navigateTo('exam-confirm');
      }
    });

    document.getElementById('toggleFullPaletteBtn').addEventListener('click', () => {
      state.exam.showAllPalette = !state.exam.showAllPalette;
      renderExamRoom();
    });

    document.getElementById('examLeaveBtn').addEventListener('click', () => navigateTo('exam-confirm'));
    document.getElementById('examHeaderSubmitBtn').addEventListener('click', () => navigateTo('exam-confirm'));
    document.getElementById('examBottomSubmitBtn').addEventListener('click', () => navigateTo('exam-confirm'));
    document.getElementById('backToExamRoomBtn').addEventListener('click', () => navigateTo('exam-room'));
    document.getElementById('finalSubmitExamBtn').addEventListener('click', () => {
      showToast('Đã nộp bài thi thành công! Hệ thống hoàn tất chấm điểm tự động.');
      finalizeExamSubmission();
    });

    document.getElementById('retakeExamBtn').addEventListener('click', () => {
      state.exam.remainingSeconds = 60 * 60;
      state.exam.currentQuestion = 1;
      state.exam.tabViolations = 0;
      navigateTo('exam-detail');
    });

    /* Giám sát quy chế chống chuyển tab trong khi làm bài thi (FR-EXM-04) */
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && state.currentScreen === 'exam-room') {
        state.exam.tabViolations = Math.min(3, state.exam.tabViolations + 1);
        renderExamRoom();
        showToast(`Cảnh báo quy chế (${state.exam.tabViolations}/3): Không chuyển tab khi đang làm bài thi!`);
      }
    });

    /* Thảo luận: tìm kiếm, lọc, gửi phản hồi, tạo câu hỏi mới */
    const discSearchInput = document.getElementById('discSearchInput');
    document.getElementById('focusDiscSearchBtn').addEventListener('click', () => discSearchInput.focus());
    discSearchInput.addEventListener('input', () => {
      state.discSearchQuery = discSearchInput.value;
      renderDiscussionList();
    });

    const discCourseBar = document.getElementById('discCourseFilterBar');
    document.getElementById('toggleDiscCourseFilterBtn').addEventListener('click', e => {
      const open = discCourseBar.hidden;
      discCourseBar.hidden = !open;
      e.currentTarget.setAttribute('aria-expanded', String(open));
    });

    document.getElementById('discCourseSelect').addEventListener('change', e => {
      state.discCourseFilter = e.target.value;
      renderDiscussionList();
    });

    document.querySelectorAll('[data-disc-filter]').forEach(pill => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('[data-disc-filter]').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        state.discFilter = pill.dataset.discFilter;
        renderDiscussionList();
      });
    });

    document.getElementById('discSortBtn').addEventListener('click', () => {
      state.discSortNewest = !state.discSortNewest;
      renderDiscussionList();
    });

    /* Gửi bình luận trả lời mới trong Chi tiết thảo luận */
    document.getElementById('mentionReplyBtn').addEventListener('click', () => {
      const input = document.getElementById('replyInput');
      input.value = `${input.value}@ThS. Trần Thị Hương `;
      input.focus();
    });
    document.getElementById('attachReplyBtn').addEventListener('click', () => {
      showToast('Đã đính kèm ảnh chụp sơ đồ vào phản hồi');
    });

    document.getElementById('replyComposerForm').addEventListener('submit', e => {
      e.preventDefault();
      const input = document.getElementById('replyInput');
      const content = input.value.trim();
      if (!content) {
        showToast('Vui lòng nhập nội dung phản hồi trước khi gửi.');
        input.focus();
        return;
      }
      const th = getSelectedThread();
      th.replies.unshift({
        id: `rp-${Date.now()}`,
        author: data.learner.fullName,
        role: 'Học viên',
        isInstructor: false,
        initials: data.learner.initials,
        createdAt: `${formatNowDate()} • ${formatNowTime(false)}`,
        content,
        likes: 0,
        liked: false
      });
      th.unanswered = false;
      input.value = '';
      renderDiscussionDetail();
      showToast('Đã đăng phản hồi thảo luận');
    });

    /* Tạo câu hỏi mới */
    const newQCourseSelect = document.getElementById('newQCourseSelect');
    newQCourseSelect.addEventListener('change', () => populateCreateQuestionLessons(newQCourseSelect.value));

    const newQTitleInput = document.getElementById('newQTitleInput');
    const newQBodyInput = document.getElementById('newQBodyInput');

    newQTitleInput.addEventListener('input', () => {
      document.getElementById('newQTitleCounter').textContent = `${newQTitleInput.value.length}/150`;
      if (newQTitleInput.value.trim()) document.getElementById('newQTitleError').textContent = '';
    });
    newQBodyInput.addEventListener('input', () => {
      document.getElementById('newQBodyCounter').textContent = `${newQBodyInput.value.length}/2000`;
      if (newQBodyInput.value.trim()) document.getElementById('newQBodyError').textContent = '';
    });

    const newQFileInput = document.getElementById('newQFileInput');
    document.getElementById('newQAttachBtn').addEventListener('click', () => newQFileInput.click());
    newQFileInput.addEventListener('change', () => {
      [...newQFileInput.files].forEach(f => {
        const ext = (f.name.split('.').pop() || 'TỆP').toUpperCase();
        const kb = Math.max(20, Math.round(f.size / 1024));
        state.newQuestionAttachments.push({ name: f.name, ext, size: `${kb} KB` });
      });
      newQFileInput.value = '';
      renderNewQuestionAttachments();
    });

    document.getElementById('previewQuestionBtn').addEventListener('click', () => {
      const title = newQTitleInput.value.trim() || '(Chưa nhập tiêu đề câu hỏi)';
      const body = newQBodyInput.value.trim() || '(Chưa nhập nội dung chi tiết)';
      openGenericModal('Xem trước câu hỏi thảo luận', `
        <span class="pill-tag blue">${escapeHtml(newQCourseSelect.selectedOptions[0]?.textContent || '')}</span>
        <h3 style="margin:10px 0 6px;font-size:15.5px">${escapeHtml(title)}</h3>
        <p style="font-size:13px;line-height:1.5;color:var(--ink-2)">${escapeHtml(body)}</p>
      `);
    });

    document.getElementById('submitNewQuestionBtn').addEventListener('click', () => {
      const title = newQTitleInput.value.trim();
      const body = newQBodyInput.value.trim();
      let hasError = false;

      if (!title) {
        document.getElementById('newQTitleError').textContent = 'Vui lòng nhập tiêu đề câu hỏi.';
        newQTitleInput.focus();
        hasError = true;
      }
      if (!body) {
        document.getElementById('newQBodyError').textContent = 'Vui lòng mô tả nội dung câu hỏi.';
        if (!hasError) newQBodyInput.focus();
        hasError = true;
      }
      if (hasError) return;

      const courseObj = data.courses.find(c => c.id === newQCourseSelect.value) || data.courses[0];
      const lessonName = document.getElementById('newQLessonSelect').value;
      const selectedTags = [...document.querySelectorAll('#newQTagPicker .chip-btn.active')].map(b => b.dataset.tag);

      const newThread = {
        id: `th-${Date.now()}`,
        iconType: 'question',
        pinned: false,
        badge: 'Mới',
        badgeTone: 'green',
        unanswered: true,
        title,
        courseName: courseObj.title,
        lessonName,
        excerpt: body,
        body,
        author: data.learner.fullName,
        authorRole: 'Học viên',
        authorInitials: data.learner.initials,
        timeAgo: 'Vừa xong',
        createdAt: `${formatNowDate()} • ${formatNowTime(false)}`,
        tags: selectedTags.length ? selectedTags : ['Hỏi đáp lớp học'],
        likes: 1,
        liked: true,
        bookmarked: false,
        attachments: state.newQuestionAttachments.map(a => ({
          type: a.ext.toLowerCase() === 'pdf' ? 'pdf' : 'image',
          name: a.name,
          size: a.size
        })),
        replies: []
      };

      data.discussions.unshift(newThread);
      state.selectedThreadId = newThread.id;
      state.discFilter = 'all';
      state.discSearchQuery = '';
      discSearchInput.value = '';
      newQTitleInput.value = '';
      newQBodyInput.value = '';
      document.getElementById('newQTitleCounter').textContent = '0/150';
      document.getElementById('newQBodyCounter').textContent = '0/2000';

      showToast('Đã đăng câu hỏi mới vào danh sách thảo luận lớp học!');
      navigateTo('discussion-list');
    });

    /* Cá nhân: Bật/tắt chế độ ngoại tuyến khu vực mỏ sóng yếu */
    document.getElementById('toggleOfflineModeBtn').addEventListener('click', () => {
      state.offlineMode = !state.offlineMode;
      document.getElementById('offlineBanner').hidden = !state.offlineMode;
      renderProfileScreen();
      showToast(state.offlineMode
        ? 'Đã bật chế độ học ngoại tuyến (Offline) cho vùng sóng yếu'
        : 'Đã kết nối trực tuyến đồng bộ tiến độ với máy chủ VBS');
    });

    /* Hỗ trợ phím Escape đóng hộp thoại & điều hướng Hash URL */
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (!document.getElementById('genericModal').hidden) {
          closeGenericModal();
        } else if (state.currentScreen === 'schedule-detail') {
          goBack('schedule-screen');
        }
      }
    });

    window.addEventListener('hashchange', () => {
      const slug = location.hash.replace(/^#/, '');
      const targetScreen = HASH_TO_SCREEN[slug];
      if (targetScreen && targetScreen !== state.currentScreen) {
        navigateTo(targetScreen, { pushHistory: false, updateHash: false });
      }
    });
  }

  function saveOfflineItem(title, size, type) {
    if (!data.offlineMaterials.some(m => m.title === title)) {
      data.offlineMaterials.unshift({
        id: `off-${Date.now()}`,
        title,
        courseTitle: getSelectedCourse().title,
        type,
        size,
        savedAt: formatNowDate()
      });
    }
    showToast(`Đã tải "${title}" lưu học ngoại tuyến tại mục Cá nhân`);
  }

  /* Khởi chạy ứng dụng theo location.hash hoặc mặc định Tab 1 Trang chủ */
  bindEvents();
  const initialSlug = location.hash.replace(/^#/, '');
  const initialScreen = HASH_TO_SCREEN[initialSlug] || TAB_ROOTS.home;
  navigateTo(initialScreen, { pushHistory: false, updateHash: true });
})();
