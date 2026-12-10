(() => {
  const scriptUrl = document.currentScript?.src || window.location.href;

  if (!document.querySelector('link[href*="fontawesome"]')) {
    const fontAwesome = document.createElement('link');
    fontAwesome.rel = 'stylesheet';
    fontAwesome.href = new URL('../vendor/fontawesome/css/all.min.css', scriptUrl).href;
    document.head.appendChild(fontAwesome);
  }

  const iconMap = {
    'i-home':'fa-house', 'i-book':'fa-book-open', 'i-play':'fa-circle-play', 'i-quiz':'fa-clipboard-question',
    'i-cert':'fa-certificate', 'i-users':'fa-users', 'i-shield':'fa-shield-halved', 'i-chart':'fa-chart-column',
    'i-bell':'fa-bell', 'i-search':'fa-magnifying-glass', 'i-menu':'fa-bars', 'i-cal':'fa-calendar-days',
    'i-clock':'fa-clock', 'i-check':'fa-check', 'i-doc':'fa-file-lines', 'i-flag':'fa-flag', 'i-plus':'fa-plus',
    'i-settings':'fa-gear', 'i-video':'fa-video', 'i-list':'fa-list', 'i-money':'fa-money-bill',
    'i-logout':'fa-right-from-bracket', 'i-star':'fa-star', 'i-target':'fa-bullseye', 'i-lock':'fa-lock', 'i-eye':'fa-eye'
  };
  document.querySelectorAll('svg').forEach((svg) => {
    const use = svg.querySelector('use');
    const iconId = use?.getAttribute('href')?.slice(1);
    if (!iconMap[iconId]) return;
    const icon = document.createElement('i');
    icon.className = `${svg.getAttribute('class') || ''} fa-solid ${iconMap[iconId]} fa-icon`.trim();
    [...svg.attributes].forEach((attribute) => { if (attribute.name !== 'class') icon.setAttribute(attribute.name, attribute.value); });
    icon.setAttribute('aria-hidden', 'true');
    svg.replaceWith(icon);
  });

  if (!document.querySelector('link[rel="icon"]')) {
    const favicon = document.createElement('link');
    favicon.rel = 'icon';
    favicon.type = 'image/png';
    favicon.href = new URL('../public/logo-school-round.png', scriptUrl).href;
    document.head.appendChild(favicon);
  }

  const body = document.body;
  const go = (url) => { if (url) window.location.href = url; };

  document.querySelectorAll('.side-role').forEach((nav) => nav.classList.toggle('active', nav.dataset.role === body.dataset.role));
  document.querySelectorAll('.side-role[data-role="ad"]').forEach((nav) => {
    if (nav.querySelector('[data-target="ad-report"]')) return;
    const report = document.createElement('a');
    report.className = `nav-item${body.dataset.page === 'ad-report' ? ' active' : ''}`;
    report.dataset.target = 'ad-report';
    report.dataset.href = new URL('../html/ad/bao-cao.html', scriptUrl).href;
    report.innerHTML = '<i class="ic fa-solid fa-chart-column fa-icon" aria-hidden="true"></i>Báo cáo';
    nav.appendChild(report);
  });
  document.querySelectorAll('#roleSwitch [data-role]').forEach((button) => button.classList.toggle('active', button.dataset.role === body.dataset.role));

  const syncMobileMenuAria = () => {
    const isOpen = body.classList.contains('nav-open');
    document.querySelectorAll('.hamb').forEach((btn) => btn.setAttribute('aria-expanded', String(isOpen)));
  };

  let scrim = document.querySelector('.scrim');
  const topbar = document.querySelector('.topbar');
  if (!scrim && topbar) {
    scrim = document.createElement('div');
    scrim.className = 'scrim';
    topbar.insertAdjacentElement('afterend', scrim);
  }
  if (scrim && !scrim.getAttribute('onclick')) {
    scrim.addEventListener('click', () => {
      body.classList.remove('nav-open');
      syncMobileMenuAria();
    });
  } else if (scrim) {
    scrim.addEventListener('click', syncMobileMenuAria);
  }

  document.querySelectorAll('.hamb').forEach((hamb) => {
    if (!hamb.getAttribute('type')) hamb.setAttribute('type', 'button');
    if (!hamb.getAttribute('aria-label')) hamb.setAttribute('aria-label', 'Mở menu điều hướng');
    hamb.setAttribute('aria-expanded', String(body.classList.contains('nav-open')));
    if (!hamb.getAttribute('onclick')) {
      hamb.addEventListener('click', () => {
        body.classList.toggle('nav-open');
        syncMobileMenuAria();
      });
    } else {
      hamb.addEventListener('click', () => setTimeout(syncMobileMenuAria, 0));
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && body.classList.contains('nav-open')) {
      body.classList.remove('nav-open');
      syncMobileMenuAria();
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 860 && body.classList.contains('nav-open')) {
      body.classList.remove('nav-open');
      syncMobileMenuAria();
    }
  });

  document.querySelectorAll('[data-href]').forEach((item) => {
    item.addEventListener('click', (event) => {
      event.preventDefault();
      body.classList.remove('nav-open');
      syncMobileMenuAria();
      go(item.dataset.href);
    });
  });

  const notifUrl = new URL('../html/hv/thong-bao.html', scriptUrl).href;
  const bellBtn = document.getElementById('bellBtn');
  if (bellBtn) {
    if (!bellBtn.getAttribute('type')) bellBtn.setAttribute('type', 'button');
    if (!bellBtn.getAttribute('aria-label')) bellBtn.setAttribute('aria-label', 'Trung tâm thông báo');
    bellBtn.addEventListener('click', () => go(notifUrl));
  }

  window.showLogin = () => document.getElementById('loginScreen')?.classList.add('show');
  window.hideLogin = () => document.getElementById('loginScreen')?.classList.remove('show');

  const pal = document.getElementById('qpal');
  if (pal && !pal.children.length) {
    [ ...Array(30) ].forEach((_, index) => {
      const number = index + 1, node = document.createElement('div');
      node.className = `qn${number === 19 ? ' cur' : [5, 12, 22].includes(number) ? ' mark' : number < 19 ? ' done' : ''}`;
      node.textContent = number;
      pal.appendChild(node);
    });
  }

  const rb = document.getElementById('rbacBody');
  if (rb && !rb.children.length) {
    const colors = { A:['#E7F6ED','#1F9D57'], T:['#E9EFF8','#1c498c'], O:['#FBF1DD','#B4791A'], S:['#FCE9DF','#C2410C'], '—':['#F0F2F6','#98A2B3'] };
    const rows = [['Xem & học khóa học','S','O','T','A','T'],['Đăng ký / hủy đăng ký lớp','S','—','T','A','—'],['Quản lý lớp học','—','O','T','A','—'],['Quản lý nội dung & học liệu','—','O','T','A','—'],['Tạo đề thi & tổ chức ca thi','—','O','T','A','—'],['Giám sát thi & chấm điểm','—','O','T','A','—'],['Điểm danh & nhập điểm','—','O','T','A','—'],['Cấp / thu hồi chứng chỉ','—','—','T','A','—'],['Kế hoạch & duyệt nhu cầu','—','—','T','A','T'],['Quản lý người dùng','—','—','—','A','—'],['Phân quyền (RBAC) & cấu hình','—','—','—','A','—'],['Báo cáo & dashboard','S','O','T','A','T']];
    rows.forEach(([label, ...values]) => {
      const tr = document.createElement('tr'); tr.innerHTML = `<td><b style="font-weight:500">${label}</b></td>`;
      values.forEach((value) => { const [bg, color] = colors[value]; tr.innerHTML += `<td style="text-align:center"><span style="display:inline-grid;place-items:center;width:30px;height:26px;border-radius:7px;font-weight:700;font-size:12px;background:${bg};color:${color}">${value}</span></td>`; });
      rb.appendChild(tr);
    });
  }

  const calendar = document.getElementById('cal');
  if (calendar && !calendar.children.length) {
    const events = {5:'#1c498c',9:'#D99A2B',11:'#1c498c',12:'#1F9D57',18:'#1c498c',23:'#1c498c'};
    for (let day = 1; day <= 31; day += 1) { const cell = document.createElement('div'); cell.style.cssText = `aspect-ratio:1;border:1px solid var(--border);border-radius:8px;padding:6px 8px;font-size:12px;position:relative;color:var(--text)${day === 9 ? ';background:var(--accent-050);border-color:#F0DCB4' : ''}`; cell.innerHTML = day + (events[day] ? `<span style="position:absolute;bottom:6px;left:8px;width:6px;height:6px;border-radius:50%;background:${events[day]}"></span>` : ''); calendar.appendChild(cell); }
  }
})();
