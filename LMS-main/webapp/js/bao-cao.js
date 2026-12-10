(() => {
  const data = {
    learner: ['1.256', '856', '378', '22'],
    unit: ['156', '98', '48', '10', '75'],
    overview: ['2.486', '1.784', '568', '134', '1.256']
  };
  const labels = ['Tổng số học viên', 'Đã hoàn thành khóa học', 'Đang học', 'Chưa bắt đầu', 'Chứng chỉ đã cấp'];
  const icons = ['fa-users', 'fa-graduation-cap', 'fa-book-open', 'fa-clock', 'fa-certificate'];
  const colors = ['#1c498c', '#1F9D57', '#7C3AED', '#E07A1F', '#D99A2B'];
  const bgs = ['#E9EFF8', '#E7F6ED', '#F3ECFF', '#FEF2E8', '#FBF3E3'];
  const courses = [
    'Kỹ năng giao tiếp hiệu quả',
    'An toàn lao động trong sản xuất',
    'Tin học văn phòng cơ bản',
    'Quản lý thời gian hiệu quả',
    'Kỹ năng làm việc nhóm'
  ];
  const learners = [
    { name: 'Nguyễn Văn A', unit: 'Phòng Kinh doanh' },
    { name: 'Trần Thị Bích', unit: 'Công ty Than Hà Lầm' },
    { name: 'Lê Văn Cường', unit: 'Công ty Than Núi Béo' },
    { name: 'Phạm Thị Dung', unit: 'Phòng Kinh doanh' },
    { name: 'Hoàng Văn E', unit: 'Công ty Than Hà Lầm' }
  ];
  let view = 'learner';
  let charts = [];
  const el = (id) => document.getElementById(id);

  function draw() {
    if (typeof Chart === 'undefined') return;
    charts.forEach((chart) => chart.destroy());
    charts = [];
    charts.push(new Chart(el('scoreChart'), {
      type: 'bar',
      data: {
        labels: ['Xuất sắc', 'Giỏi', 'Khá', 'Trung bình', 'Yếu'],
        datasets: [{
          data: view === 'unit' ? [18, 35, 55, 32, 16] : [156, 342, 456, 234, 68],
          backgroundColor: ['#35be7d', '#4c8bf5', '#f7bd3c', '#ff8a29', '#ef4444'],
          borderRadius: 7
        }]
      },
      options: {
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true }, x: { grid: { display: false } } }
      }
    }));
    charts.push(new Chart(el('progressChart'), {
      type: 'doughnut',
      data: {
        labels: ['Hoàn thành', 'Đang học', 'Chưa bắt đầu'],
        datasets: [{
          data: view === 'unit' ? [63, 31, 6] : view === 'overview' ? [72, 23, 5] : [68, 30, 2],
          backgroundColor: ['#35be7d', '#6da5f7', '#ff902d'],
          borderWidth: 0,
          cutout: '70%'
        }]
      },
      options: { plugins: { legend: { display: false } }, maintainAspectRatio: false }
    }));
    charts.push(new Chart(el('activityChart'), {
      type: 'line',
      data: {
        labels: ['20/05', '21/05', '22/05', '23/05', '24/05', '25/05', '26/05', '27/05'],
        datasets: [
          { label: 'Hoàn thành', data: [25, 34, 39, 46, 60, 52, 46, 36], borderColor: '#35be7d', tension: 0.35 },
          { label: 'Đang học', data: [16, 23, 27, 27, 32, 31, 23, 23], borderColor: '#3d83ef', tension: 0.35 }
        ]
      },
      options: {
        plugins: { legend: { position: 'bottom' } },
        scales: { y: { beginAtZero: true }, x: { grid: { display: false } } }
      }
    }));
  }

  function applyFilter() {
    const term = (el('searchInput')?.value || '').trim().toLocaleLowerCase('vi');
    const unitVal = el('unitFilter')?.value || 'all';
    const trs = [...document.querySelectorAll('#tableBody tr[data-row]')];
    let visible = 0;
    trs.forEach((row) => {
      const matchText = row.textContent.toLocaleLowerCase('vi').includes(term);
      const matchUnit = unitVal === 'all' || view === 'unit' || row.dataset.unit === unitVal;
      const show = matchText && matchUnit;
      row.hidden = !show;
      if (show) visible += 1;
    });
    const emptyRow = el('emptyReportRow');
    if (emptyRow) emptyRow.hidden = visible > 0;
    const footer = el('tableFooter');
    if (footer) {
      footer.textContent = visible > 0
        ? `Hiển thị 1 - ${visible} trong tổng số 12 kết quả`
        : 'Không có dữ liệu phù hợp với bộ lọc hiện tại';
    }
  }

  function render() {
    el('kpis').classList.toggle('is-four', data[view].length === 4);
    el('kpis').innerHTML = data[view].map((value, i) => (
      `<article class="kpi"><i class="fa-solid ${icons[i]}" style="color:${colors[i]};background:${bgs[i]}" aria-hidden="true"></i><div><span>${labels[i]}</span><b>${value}</b><small>So với kỳ trước</small></div></article>`
    )).join('');
    el('doughnutLabel').innerHTML = `<b>${view === 'unit' ? '62,82%' : view === 'overview' ? '71,82%' : '68,15%'}</b><small>Tỷ lệ hoàn thành</small>`;
    el('tableTitle').textContent = view === 'unit'
      ? 'Chi tiết học tập theo khóa học'
      : view === 'overview'
        ? 'Tình hình học tập theo đơn vị'
        : 'Lộ trình học tập của học viên';
    el('topCourses').innerHTML = courses.map((name, i) => (
      `<li><b>${i + 1}</b><span>${name}</span><a>${[856, 742, 635, 512, 478][i]} học viên</a></li>`
    )).join('');
    const bodyHtml = courses.map((courseName, i) => {
      const item = learners[i];
      const title = view === 'unit' ? courseName : view === 'overview' ? item.unit : item.name;
      const sub = view === 'unit' ? 'Chương trình chuẩn VBS' : view === 'overview' ? 'Đơn vị thành viên TKV' : item.unit;
      return `<tr data-row="1" data-unit="${item.unit}"><td>${i + 1}</td><td>${title}<small>${sub}</small></td><td>${60 - i * 5}</td><td>${45 - i * 3}</td><td>${12 - i}</td><td><div class="progress"><i style="width:${75 - i * 3}%"></i></div></td></tr>`;
    }).join('') + '<tr id="emptyReportRow" hidden><td colspan="6" class="empty-cell">Không tìm thấy kết quả phù hợp.</td></tr>';
    el('tableBody').innerHTML = bodyHtml;
    applyFilter();
    draw();
  }

  document.querySelectorAll('[data-view]').forEach((button) => {
    button.addEventListener('click', () => {
      view = button.dataset.view;
      document.querySelectorAll('[data-view]').forEach((tab) => tab.classList.toggle('active', tab === button));
      render();
    });
  });

  el('searchInput')?.addEventListener('input', applyFilter);
  el('unitFilter')?.addEventListener('change', applyFilter);
  el('exportBtn')?.addEventListener('click', () => {
    el('toast').textContent = 'Đã tạo báo cáo, sẵn sàng tải xuống.';
    el('toast').classList.add('show');
    setTimeout(() => el('toast').classList.remove('show'), 2500);
  });
  el('showAll')?.addEventListener('click', () => el('tableTitle').scrollIntoView({ behavior: 'smooth' }));
  render();
})();
