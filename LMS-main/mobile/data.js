/* ==========================================================================
   Dữ liệu mô phỏng chuẩn nghiệp vụ E-Learning VBS (TKV) — Phân hệ Mobile HV
   Định dạng ngày: DD/MM/YYYY | Giờ: HH:mm | Số chuẩn VN (1.240 | 8,5)
   ========================================================================== */

window.VBS_MOBILE_DATA = {
  learner: {
    code: '20260145',
    fullName: 'Nguyễn Văn An',
    initials: 'NA',
    position: 'Kỹ sư khai thác hầm lò',
    competencyLevel: 'Bậc 3/5',
    unit: 'Công ty Than Hà Lầm - TKV',
    department: 'Công trường Khai thác 3',
    authSource: 'AD-Domain SSO • Đồng bộ HR-TKV',
    email: 'an.nv@halaco.tkv.vn',
    phone: '0912 345 678',
    xp: '1.240',
    rank: 'Hạng 8 / 152 học viên đơn vị',
    hoursThisYear: '30,5',
    targetHours: '36',
    avgProgress: '68,5%',
    competencyPercent: 67,
    competencyGroups: [
      { id: 'cg-1', name: 'An toàn & Kỹ thuật mỏ bắt buộc', progress: 100, status: 'Đạt chuẩn', tone: 'green' },
      { id: 'cg-2', name: 'Chuyên môn vận hành & Phân tích dữ liệu', progress: 65, status: 'Đang học', tone: 'blue' },
      { id: 'cg-3', name: 'Quản trị sản xuất cấp Công trường', progress: 35, status: 'Đang học', tone: 'orange' }
    ]
  },

  notifications: [
    {
      id: 'nt-1',
      title: 'Nhắc lịch ca thi sát hạch bắt buộc',
      body: 'Ca thi cuối khóa "An toàn vệ sinh lao động hầm lò (Nhóm 3)" diễn ra lúc 15:30 ngày 26/06/2026 tại Phòng thi trực tuyến Ca A.',
      time: '15 phút trước',
      unread: true,
      targetScreen: 'exam-detail'
    },
    {
      id: 'nt-2',
      title: 'Giảng viên đã chấm bài tập thực hành',
      body: 'ThS. Nguyễn Văn Minh đã chấm 8,5/10 điểm và gửi tệp nhận xét cho bài tập tính toán thông gió lò chợ.',
      time: '2 giờ trước',
      unread: true,
      targetScreen: 'assignment-result'
    },
    {
      id: 'nt-3',
      title: 'Phản hồi mới trong chủ đề thảo luận',
      body: 'Giảng viên Trần Thị Hương đã giải đáp câu hỏi về ngưỡng cảnh báo khí CH4 tại gương lò.',
      time: 'Hôm qua',
      unread: false,
      targetScreen: 'discussion-detail'
    }
  ],

  courses: [
    {
      id: 'c-atld-n3',
      code: 'VBS-ATL-03',
      title: 'An toàn vệ sinh lao động hầm lò (Nhóm 3)',
      category: 'An toàn & Kỹ thuật mỏ',
      mode: 'Kết hợp',
      status: 'learning',
      statusLabel: 'Đang học',
      teacher: 'ThS. Nguyễn Văn Minh',
      teacherInitials: 'NM',
      avatarTone: 'navy',
      thumbTheme: 'safety',
      startDate: '01/05/2026',
      endDate: '30/06/2026',
      progress: 65,
      bookmarked: true,
      currentLesson: 'Chương 1 • Bài 1: Kỹ thuật thông gió & kiểm soát khí mỏ',
      completionRule: 'Hoàn thành 100% nội dung bắt buộc, nộp đầy đủ bài tập và đạt tối thiểu 7,0 điểm ca thi cuối khóa.',
      goals: [
        'Nắm vững quy chuẩn an toàn QCVN 01:2011/BCT trong khai thác than hầm lò',
        'Vận hành đúng quy trình kiểm soát thông gió, đo khí CH4 và CO trước ca',
        'Xử lý tình huống sự cố cháy nổ, bục nước và thoát hiểm khẩn cấp dưới lò'
      ],
      weights: [
        { label: 'Nội dung bài giảng', weight: '30%', score: '100% Chương 1', status: 'Đang học' },
        { label: 'Điểm danh trực tiếp (QR)', weight: '10%', score: '2/2 buổi', status: 'Đạt' },
        { label: 'Bài tập thực hành', weight: '20%', score: 'Chờ nộp bài 2', status: 'Đang làm' },
        { label: 'Thi sát hạch cuối khóa', weight: '40%', score: '26/06/2026', status: 'Sắp mở' }
      ],
      chapters: [
        {
          id: 'ch-1',
          number: 1,
          title: 'Chương 1: Kỹ thuật thông gió & Kiểm soát khí mỏ',
          summary: '3 bài học • Hoàn thành 100%',
          completedText: 'Hoàn thành 100%',
          isDone: true,
          isOpen: true,
          locked: false,
          lessons: [
            {
              id: 'ls-1-1',
              number: 1,
              title: 'Bài 1: Mạng thông gió và quy chuẩn khí hầm lò',
              materialCount: 6,
              isDone: true,
              isOpen: true,
              materials: [
                { id: 'm-video-1', type: 'video', title: 'Video bài giảng chuyên đề', meta: '15 phút', status: 'Đã xem', statusTone: 'success', action: 'viewer', viewerMode: 'video', size: '48,5 MB' },
                { id: 'm-slide-1', type: 'slide', title: 'Tài liệu trình chiếu bài giảng', meta: '20 trang', status: 'Mới', statusTone: 'info', action: 'viewer', viewerMode: 'slide', size: '2,5 MB' },
                { id: 'm-pdf-1', type: 'pdf', title: 'Giao-trinh-thong-gio-ham-lo.pdf', meta: '2,5 MB', status: 'download', statusTone: 'neutral', action: 'viewer', viewerMode: 'pdf', size: '2,5 MB' },
                { id: 'm-task-1', type: 'task', title: 'Bài tập thực hành tính lưu lượng gió', meta: 'Hạn 25/07', status: 'Chưa nộp ›', statusTone: 'danger', action: 'assignment', assignmentId: 'asg-1' },
                { id: 'm-zip-1', type: 'file', title: 'Bieu-mau-do-khi-ca-kip.zip', meta: '1,2 MB', status: 'download', statusTone: 'neutral', action: 'download', size: '1,2 MB' },
                { id: 'm-quiz-1', type: 'quiz', title: 'Kiểm tra sát hạch giữa khóa', meta: '40 câu', status: 'Làm bài ›', statusTone: 'info', action: 'exam' }
              ]
            },
            {
              id: 'ls-1-2',
              number: 2,
              title: 'Bài 2: Thiết bị đo khí tự động & cảnh báo sớm CH4',
              materialCount: 5,
              isDone: true,
              isOpen: false,
              materials: [
                { id: 'm-video-2', type: 'video', title: 'Video vận hành đầu đo mê-tan cố định', meta: '18 phút', status: 'Đã xem', statusTone: 'success', action: 'viewer', viewerMode: 'video', size: '54,0 MB' },
                { id: 'm-slide-2', type: 'slide', title: 'Sơ đồ bố trí cảm biến tại lò chợ', meta: '16 trang', status: 'Đã xem', statusTone: 'success', action: 'viewer', viewerMode: 'slide', size: '1,9 MB' },
                { id: 'm-task-2', type: 'task', title: 'Bài tập phân tích nhật ký quan trắc khí', meta: 'Đã chấm', status: '8,5/10 ›', statusTone: 'success', action: 'assignment-result' }
              ]
            },
            {
              id: 'ls-1-3',
              number: 3,
              title: 'Bài 3: Quy trình cắt điện liên động khi vượt ngưỡng khí',
              materialCount: 4,
              isDone: true,
              isOpen: false,
              materials: [
                { id: 'm-pdf-3', type: 'pdf', title: 'Quy-trinh-lien-dong-dien-mo.pdf', meta: '1,8 MB', status: 'Đã xem', statusTone: 'success', action: 'viewer', viewerMode: 'pdf', size: '1,8 MB' },
                { id: 'm-quiz-3', type: 'quiz', title: 'Kiểm tra nhanh cuối Chương 1', meta: '40 câu', status: 'Hoàn thành', statusTone: 'success', action: 'exam-result' }
              ]
            }
          ]
        },
        {
          id: 'ch-2',
          number: 2,
          title: 'Chương 2: Phòng chống cháy nổ & Bục nước mỏ',
          summary: '4 bài học • Hoàn thành 50%',
          completedText: 'Hoàn thành 50%',
          isDone: false,
          isOpen: false,
          locked: false,
          lessons: [
            {
              id: 'ls-2-1',
              number: 1,
              title: 'Bài 1: Nhận diện nguy cơ tự cháy của vỉa than',
              materialCount: 4,
              isDone: true,
              isOpen: false,
              materials: [
                { id: 'm-2-1', type: 'slide', title: 'Tài liệu nhận diện vỉa than tự cháy', meta: '20 trang', status: 'Đã xem', statusTone: 'success', action: 'viewer', viewerMode: 'slide', size: '2,1 MB' }
              ]
            },
            {
              id: 'ls-2-2',
              number: 2,
              title: 'Bài 2: Khoan thăm dò phòng ngừa bục nước gương lò',
              materialCount: 5,
              isDone: false,
              isOpen: false,
              materials: [
                { id: 'm-2-2', type: 'video', title: 'Video quy trình khoan thăm dò trước gương', meta: '22 phút', status: 'Mới', statusTone: 'info', action: 'viewer', viewerMode: 'video', size: '62,4 MB' },
                { id: 'm-2-3', type: 'task', title: 'Bài tập lập phương án phòng ngừa bục nước', meta: 'Chưa nộp', status: 'Chưa nộp ›', statusTone: 'danger', action: 'assignment' }
              ]
            }
          ]
        },
        {
          id: 'ch-3',
          number: 3,
          title: 'Chương 3: Cứu hộ mỏ & Sát hạch tổng hợp',
          summary: '3 bài học • Hoàn thành 0%',
          completedText: 'Hoàn thành 0%',
          isDone: false,
          isOpen: false,
          locked: true,
          lockedNote: 'Hoàn thành 100% Chương 2 để mở khóa học liệu Chương 3 và bài thi cuối khóa.'
        }
      ]
    },
    {
      id: 'c-excel',
      code: 'VBS-DAT-02',
      title: 'Phân tích dữ liệu sản xuất với Excel',
      category: 'Chuyển đổi số & CNTT',
      mode: 'Trực tuyến',
      status: 'learning',
      statusLabel: 'Đang học',
      teacher: 'ThS. Trần Thị Hương',
      teacherInitials: 'TH',
      avatarTone: 'plum',
      thumbTheme: 'analytics',
      startDate: '10/06/2026',
      endDate: '15/07/2026',
      progress: 30,
      bookmarked: false,
      currentLesson: 'Chương 1 • Bài 2: PivotTable tổng hợp sản lượng ca kíp',
      completionRule: 'Hoàn thành 100% video bài giảng và nộp bài tập bảng tổng hợp định mức vật tư.',
      goals: [
        'Chuẩn hóa bảng biểu báo cáo sản lượng than nguyên khai theo ca/ngày',
        'Sử dụng thành thạo PivotTable, Power Query và hàm thống kê điều kiện',
        'Thiết kế biểu đồ theo dõi định mức điện năng và vật tư phân xưởng'
      ]
    },
    {
      id: 'c-cds',
      code: 'VBS-DIG-01',
      title: 'Chuyển đổi số trong doanh nghiệp khai khoáng',
      category: 'Chuyển đổi số & CNTT',
      mode: 'Trực tuyến',
      status: 'new',
      statusLabel: 'Chưa bắt đầu',
      teacher: 'TS. Lê Minh Quân',
      teacherInitials: 'LQ',
      avatarTone: 'teal',
      thumbTheme: 'digital',
      startDate: '15/07/2026',
      endDate: '15/08/2026',
      progress: 0,
      bookmarked: false,
      currentLesson: 'Chương 1 • Bài 1: Tổng quan lộ trình số hóa TKV 2026–2030',
      completionRule: 'Hoàn thành đầy đủ 4 chuyên đề và đạt từ 70% điểm bài kiểm tra trắc nghiệm.',
      goals: [
        'Hiểu kiến trúc hệ sinh thái số hóa điều hành sản xuất tại TKV',
        'Ứng dụng phần mềm nhật ký lệnh sản xuất và nghiệm thu điện tử',
        'Tuân thủ quy định an toàn dữ liệu trên thiết bị di động nội bộ'
      ]
    },
    {
      id: 'c-vhdn',
      code: 'VBS-CUL-01',
      title: 'Văn hóa doanh nghiệp: Kỷ luật & Đồng tâm',
      category: 'Quản trị & Điều hành',
      mode: 'Trực tuyến',
      status: 'done',
      statusLabel: 'Đã hoàn thành',
      teacher: 'ThS. Phạm Thị Dung',
      teacherInitials: 'PD',
      avatarTone: 'rose',
      thumbTheme: 'culture',
      startDate: '20/03/2026',
      endDate: '20/05/2026',
      progress: 100,
      bookmarked: true,
      currentLesson: 'Đã hoàn thành toàn bộ khóa học',
      completionRule: 'Hoàn thành 100% chuyên đề và khảo sát thu hoạch cuối khóa.',
      goals: [
        'Thấm nhuần truyền thống "Kỷ luật và Đồng tâm" của thợ mỏ TKV',
        'Thực hành chuẩn mực giao tiếp, phối hợp liên phòng ban – công trường',
        'Xây dựng tác phong công nghiệp và văn hóa an toàn chủ động'
      ]
    },
    {
      id: 'c-time',
      code: 'VBS-MGT-04',
      title: 'Quản lý thời gian & Tổ chức giao ca hiệu quả',
      category: 'Quản trị & Điều hành',
      mode: 'Trực tuyến',
      status: 'overdue',
      statusLabel: 'Quá hạn',
      teacher: 'ThS. Hoàng Văn Đức',
      teacherInitials: 'HĐ',
      avatarTone: 'slate',
      thumbTheme: 'schedule',
      startDate: '01/04/2026',
      endDate: '31/05/2026',
      progress: 85,
      bookmarked: false,
      currentLesson: 'Cần hoàn tất bài thi cuối khóa (Quá hạn)',
      completionRule: 'Hoàn thành bài kiểm tra cuối khóa và xin gia hạn từ CBQL đơn vị.',
      goals: [
        'Tối ưu thời gian họp giao ca đầu giờ tại nhà giao ca công trường',
        'Phân bổ nhân lực theo ma trận ưu tiên an toàn – tiến độ – chất lượng',
        'Giảm thời gian chờ chuyển tiếp thiết bị giữa các ca sản xuất'
      ]
    },
    {
      id: 'c-attt',
      code: 'VBS-SEC-02',
      title: 'An toàn thông tin Cấp độ 2 trong mạng nội bộ',
      category: 'Chuyển đổi số & CNTT',
      mode: 'Trực tuyến',
      status: 'new',
      statusLabel: 'Chưa bắt đầu',
      teacher: 'KS. Trần Văn Phúc',
      teacherInitials: 'TP',
      avatarTone: 'steel',
      thumbTheme: 'security',
      startDate: '01/08/2026',
      endDate: '31/08/2026',
      progress: 0,
      bookmarked: false,
      currentLesson: 'Chương 1 • Bài 1: Bảo mật tài khoản AD-Domain và xác thực MFA',
      completionRule: 'Hoàn thành 100% bài học và đạt 8,0/10 điểm bài sát hạch nhận thức ATTT.',
      goals: [
        'Nhận diện email giả mạo (phishing) và mã độc tống tiền trong doanh nghiệp',
        'Quản lý mật khẩu AD-Domain, thiết bị MFA và phân loại mật tài liệu',
        'Thực hiện đúng quy trình báo cáo sự cố ATTT cho bộ phận CNTT đơn vị'
      ]
    },
    {
      id: 'c-pccc',
      code: 'VBS-ATL-05',
      title: 'Phòng chống cháy nổ & Cứu nạn cứu hộ mỏ',
      category: 'An toàn & Kỹ thuật mỏ',
      mode: 'Trực tiếp',
      status: 'done',
      statusLabel: 'Đã hoàn thành',
      teacher: 'ThS. Vũ Quốc Bảo',
      teacherInitials: 'VB',
      avatarTone: 'navy',
      thumbTheme: 'fire',
      startDate: '05/02/2026',
      endDate: '05/03/2026',
      progress: 100,
      bookmarked: false
    },
    {
      id: 'c-qtsx',
      code: 'VBS-MGT-01',
      title: 'Quản trị sản xuất cấp Quản đốc phân xưởng',
      category: 'Quản trị & Điều hành',
      mode: 'Kết hợp',
      status: 'learning',
      statusLabel: 'Đang học',
      teacher: 'PGS.TS. Đặng Quốc Việt',
      teacherInitials: 'ĐV',
      avatarTone: 'teal',
      thumbTheme: 'management',
      startDate: '01/06/2026',
      endDate: '30/07/2026',
      progress: 50,
      bookmarked: true
    },
    {
      id: 'c-codien',
      code: 'VBS-TEC-07',
      title: 'Vận hành thiết bị cơ điện phòng nổ hầm lò',
      category: 'An toàn & Kỹ thuật mỏ',
      mode: 'Kết hợp',
      status: 'learning',
      statusLabel: 'Đang học',
      teacher: 'KS. Ngô Quang Hải',
      teacherInitials: 'NH',
      avatarTone: 'steel',
      thumbTheme: 'machinery',
      startDate: '12/06/2026',
      endDate: '25/07/2026',
      progress: 45,
      bookmarked: false
    },
    {
      id: 'c-moitruong',
      code: 'VBS-ENV-03',
      title: 'Bảo vệ môi trường & Xử lý nước thải mỏ',
      category: 'An toàn & Kỹ thuật mỏ',
      mode: 'Trực tuyến',
      status: 'done',
      statusLabel: 'Đã hoàn thành',
      teacher: 'TS. Bùi Thu Trang',
      teacherInitials: 'BT',
      avatarTone: 'plum',
      thumbTheme: 'env',
      startDate: '10/01/2026',
      endDate: '15/02/2026',
      progress: 100,
      bookmarked: false
    },
    {
      id: 'c-chiphi',
      code: 'VBS-FIN-02',
      title: 'Quản lý định mức vật tư & Khoản mục chi phí',
      category: 'Quản trị & Điều hành',
      mode: 'Trực tuyến',
      status: 'new',
      statusLabel: 'Chưa bắt đầu',
      teacher: 'ThS. Đỗ Lan Anh',
      teacherInitials: 'LA',
      avatarTone: 'rose',
      thumbTheme: 'analytics',
      startDate: '05/08/2026',
      endDate: '05/09/2026',
      progress: 0,
      bookmarked: false
    },
    {
      id: 'c-lanhdao',
      code: 'VBS-MGT-08',
      title: 'Kỹ năng huấn luyện kèm cặp công nhân mới',
      category: 'Quản trị & Điều hành',
      mode: 'Trực tiếp',
      status: 'done',
      statusLabel: 'Đã hoàn thành',
      teacher: 'ThS. Lương Minh Tuấn',
      teacherInitials: 'LT',
      avatarTone: 'slate',
      thumbTheme: 'culture',
      startDate: '01/03/2026',
      endDate: '31/03/2026',
      progress: 100,
      bookmarked: false
    }
  ],

  slides: [
    {
      page: 1,
      title: 'Tổng quan quy chuẩn thông gió hầm lò',
      intro: 'Mục tiêu cốt lõi của hệ thống thông gió mỏ hầm lò theo QCVN 01:2011/BCT:',
      bullets: [
        'Đảm bảo hàm lượng Oxy (O2) trong không khí luồng gió sạch luôn đạt từ 20% thể tích trở lên.',
        'Pha loãng và đẩy toàn bộ khí cháy nổ (CH4), khí độc (CO, NO2, H2S) ra khỏi gương lò.',
        'Duy trì nhiệt độ, độ ẩm và tốc độ gió phù hợp điều kiện lao động nặng nhọc dưới lò.',
        'Thiết lập luồng gió thoát nạn ổn định khi xảy ra sự cố cháy hoặc bục khí.'
      ],
      codeTitle: 'THÔNG SỐ GIỚI HẠN KHÍ MỎ',
      codeLines: [
        'O2 tối thiểu (gương lò): >= 20,0%',
        'CH4 luồng gió thải lò chợ: <= 1,0%',
        'CH4 cắt điện tự động:     >= 1,5%',
        'CO tối đa cho phép:       <= 0,0026%',
        'Nhiệt độ tối đa gương lò: <= 30 °C'
      ]
    },
    {
      page: 6,
      title: 'Phân loại sơ đồ mạng thông gió mỏ',
      intro: 'Các phương pháp thông gió chính đang áp dụng tại các mỏ hầm lò TKV:',
      bullets: [
        'Thông gió trung tâm: Trạm quạt chính đặt gần sân ga giếng chính, đường gió ngắn.',
        'Thông gió đối xứng (sườn): Phù hợp mỏ có cánh vỉa trải rộng như Hà Lầm, Mạo Khê.',
        'Thông gió hút: Áp suất âm giúp hạn chế khí CH4 bốc đột ngột từ khu vực đã khai thác.',
        'Quạt cục bộ kết hợp ống gió mềm cho các gương lò độc đạo đào chuẩn bị.'
      ],
      codeTitle: 'CÔNG THỨC KIỂM TRA LƯU LƯỢNG',
      codeLines: [
        'Q_mỏ >= 1,15 * (Q_chợ + Q_độc_đạo + Q_hầm_trạm)',
        'Q_người = 6 m3/phút * N_người_ca_đông_nhất',
        'v_gió_lò_chợ: 0,25 m/s -> 4,0 m/s'
      ]
    },
    {
      page: 7,
      title: 'Quy định vận hành quạt gió cục bộ',
      intro: 'Nguyên tắc bắt buộc khi lắp đặt quạt cục bộ thông gió gương lò độc đạo:',
      bullets: [
        'Quạt phải đặt ở luồng gió sạch cách ngã ba lò tối thiểu 10 m để tránh gió quẩn.',
        'Lưu lượng quạt hút vào không vượt quá 70% lưu lượng gió sạch đi qua vị trí đặt quạt.',
        'Miệng ống gió dẫn tới gương lò không được cách gương quá 8 m khi đào lò than.',
        'Trang bị khóa liên động điện giữa quạt cục bộ và thiết bị điện trong gương lò.'
      ],
      codeTitle: 'QUY TẮC KIỂM TRA ĐẦU CA',
      codeLines: [
        '1. Kiểm tra tình trạng ống gió & treo thẳng',
        '2. Đo nồng độ CH4 tại gương & ngã ba gió thải',
        '3. Đối chiếu chỉ số đầu đo tự động truyền về trạm',
        '4. Ký xác nhận sổ giao ca an toàn thông gió'
      ]
    },
    {
      page: 8,
      title: 'Cấu trúc hệ thống giám sát khí CH4 tự động',
      intro: 'Hệ thống quan trắc khí mỏ tập trung gồm 4 thành phần kỹ thuật bắt buộc:',
      bullets: [
        'Đầu đo mê-tan (CH4) & CO: Treo sát nóc lò cách trần ≤ 20 cm, cách gương lò ≤ 5 m.',
        'Tủ truyền tin phòng nổ dưới lò: Thu thập tín hiệu liên tục và cấp nguồn an toàn tia lửa.',
        'Rơ-le cắt điện liên động: Ngắt toàn bộ điện khu vực ngay khi CH4 chạm ngưỡng 1,0% – 1,5%.',
        'Máy chủ trực ban trung tâm: Cảnh báo âm thanh và lưu trữ dữ liệu tối thiểu 12 tháng.'
      ],
      codeTitle: 'CẤU HÌNH NGƯỠNG CẢNH BÁO TỰ ĐỘNG',
      codeLines: [
        '[CẢNH BÁO MỨC 1] CH4 >= 0,8% -> Đèn nháy tại lò chợ',
        '[CẮT ĐIỆN KHU VỰC] CH4 >= 1,0% -> Ngắt máy khấu/máng cào',
        '[RÚT QUÂN KHẨN CẤP] CH4 >= 1,5% -> Ngừng toàn bộ gương lò',
        '[MỞ ĐIỆN LẠI] Chỉ khi CH4 < 0,8% & Quản đốc phê duyệt'
      ]
    },
    {
      page: 9,
      title: 'Quy trình đo khí thủ công bằng máy cầm tay',
      intro: 'Tần suất và vị trí đo kiểm tra chéo của cán bộ an toàn và trưởng ca:',
      bullets: [
        'Đo ít nhất 3 lần trong một ca sản xuất (đầu ca, giữa ca và trước khi nổ mìn).',
        'Thực hiện quy chế "1 nổ mìn - 3 lần đo khí" nghiêm ngặt tại mọi gương lò than.',
        'Kiểm định hiệu chuẩn máy đo cầm tay định kỳ 6 tháng/lần tại Trung tâm An toàn mỏ.',
        'Ghi chép trung thực số liệu lên bảng thông báo khí mỏ ngay tại cửa lò chợ.'
      ],
      codeTitle: 'QUY CHẾ 1 NỔ MÌN - 3 ĐO KHÍ',
      codeLines: [
        'Lần 1: Trước khi nạp thuốc nổ vào lỗ khoan',
        'Lần 2: Ngay trước khi đấu dây khởi nổ',
        'Lần 3: Sau khi nổ mìn 15 phút & thông gió sạch'
      ]
    },
    {
      page: 10,
      title: 'Xử lý sự cố mất gió cục bộ dưới hầm lò',
      intro: 'Các bước hành động tức thời của công nhân và trưởng ca khi quạt cục bộ dừng:',
      bullets: [
        'Lập tức ngừng mọi công việc, cắt nguồn điện thiết bị cơ giới trong gương lò độc đạo.',
        'Rút toàn bộ công nhân ra luồng gió sạch chính và rào chắn cảnh báo trước cửa lò.',
        'Báo cáo ngay về Phòng Điều khiển sản xuất (ĐKSX) để xin phương án xả khí an toàn.',
        'Tuyệt đối không đóng điện quạt thổi dồn khí tích tụ khi CH4 vượt quá 2,0%.'
      ],
      codeTitle: 'TRÌNH TỰ XẢ KHÍ TÍCH TỤ AN TOÀN',
      codeLines: [
        'Bước 1: Đảm bảo luồng gió thải không có người',
        'Bước 2: Điều tiết cửa chia gió xả từ từ (< 1,5% CH4)',
        'Bước 3: Đo kiểm tra liên tục dọc đường gió thải',
        'Bước 4: Lập biên bản xác nhận trước khi khôi phục ca'
      ]
    }
  ],

  scheduleDays: {
    '25/06/2026': {
      weekdayLabel: 'Thứ Tư, 25/06/2026',
      shortDay: 'T4',
      dayNum: '25',
      events: [
        {
          id: 'ev-25-1',
          type: 'online',
          badge: 'Học trực tuyến',
          startTime: '08:30',
          endTime: '10:00',
          durationText: '1 giờ 30 phút',
          title: 'Phân tích dữ liệu sản xuất với Excel',
          subtitle: 'Trực tuyến • ThS. Trần Thị Hương',
          location: 'Phòng học trực tuyến VBS Meet',
          link: 'https://meet.vbs.edu.vn/excel-san-xuat-k12',
          teacher: 'ThS. Trần Thị Hương',
          courseTitle: 'Phân tích dữ liệu sản xuất với Excel',
          ctaLabel: 'Tham gia lớp trực tuyến',
          ctaTarget: 'material-viewer'
        },
        {
          id: 'ev-25-2',
          type: 'offline',
          badge: 'Học trực tiếp',
          startTime: '14:00',
          endTime: '16:30',
          durationText: '2 giờ 30 phút',
          title: 'Thực hành vận hành thiết bị cơ điện phòng nổ',
          subtitle: 'Trực tiếp • Xưởng thực hành VBS Hạ Long',
          location: 'Xưởng thực hành Cơ điện mỏ - Cơ sở Hạ Long',
          link: 'Điểm danh bằng mã QR tại cửa lớp học',
          teacher: 'KS. Ngô Quang Hải',
          courseTitle: 'Vận hành thiết bị cơ điện phòng nổ hầm lò',
          ctaLabel: 'Quét QR điểm danh lớp học',
          ctaTarget: 'qr-modal'
        }
      ]
    },
    '26/06/2026': {
      weekdayLabel: 'Thứ Năm, 26/06/2026',
      shortDay: 'T5',
      dayNum: '26',
      events: [
        {
          id: 'ev-1',
          type: 'online',
          badge: 'Học trực tuyến',
          startTime: '08:30',
          endTime: '10:00',
          durationText: '1 giờ 30 phút',
          title: 'Kỹ thuật thông gió & Kiểm soát khí hầm lò',
          subtitle: 'Trực tuyến • ThS. Nguyễn Văn Minh',
          location: 'Phòng học trực tuyến VBS Meet',
          link: 'https://meet.vbs.edu.vn/atld-nhom3-ca1',
          teacher: 'ThS. Nguyễn Văn Minh',
          courseTitle: 'An toàn vệ sinh lao động hầm lò (Nhóm 3)',
          ctaLabel: 'Tham gia lớp trực tuyến',
          ctaTarget: 'material-viewer'
        },
        {
          id: 'ev-2',
          type: 'offline',
          badge: 'Học trực tiếp',
          startTime: '10:30',
          endTime: '12:00',
          durationText: '1 giờ 30 phút',
          title: 'Quản trị sản xuất cấp Quản đốc phân xưởng',
          subtitle: 'Trực tiếp • Phòng 201 - VBS',
          location: 'Phòng 201 - Tòa nhà B, Trường QTKD Vinacomin',
          link: 'Hỗ trợ điểm danh mã QR tại giảng đường',
          teacher: 'PGS.TS. Đặng Quốc Việt',
          courseTitle: 'Quản trị sản xuất cấp Quản đốc phân xưởng',
          ctaLabel: 'Quét QR điểm danh lớp học',
          ctaTarget: 'qr-modal'
        },
        {
          id: 'ev-3',
          type: 'assignment',
          badge: 'Hạn nộp bài',
          startTime: '13:30',
          endTime: '15:00',
          durationText: 'Hạn cuối 15:00',
          title: 'Hạn nộp bài: Tính toán lưu lượng thông gió lò chợ',
          subtitle: 'An toàn VSLĐ hầm lò (Nhóm 3)',
          location: 'Nộp trực tuyến trên hệ thống E-Learning VBS',
          link: 'Định dạng hỗ trợ: PDF, DOCX, XLSX, ZIP (tối đa 20 MB)',
          teacher: 'ThS. Nguyễn Văn Minh',
          courseTitle: 'An toàn vệ sinh lao động hầm lò (Nhóm 3)',
          ctaLabel: 'Mở trang nộp bài tập',
          ctaTarget: 'assignment-detail'
        },
        {
          id: 'ev-4',
          type: 'exam',
          badge: 'Lịch thi',
          startTime: '15:30',
          endTime: '17:00',
          durationText: '60 phút làm bài',
          title: 'Thi sát hạch: An toàn VSLĐ hầm lò (Nhóm 3)',
          subtitle: 'Phòng thi Ca A • 60 phút',
          location: 'Phòng thi trực tuyến Ca A (Có giám sát chống chuyển tab)',
          link: 'Mã phòng thi: VBS2026 • Yêu cầu hoàn thành 100% Chương 1',
          teacher: 'Hội đồng Khảo thí VBS',
          courseTitle: 'An toàn vệ sinh lao động hầm lò (Nhóm 3)',
          ctaLabel: 'Vào phòng chờ thi',
          ctaTarget: 'exam-detail'
        },
        {
          id: 'ev-5',
          type: 'deadline',
          badge: 'Thời hạn khóa học',
          startTime: '17:00',
          endTime: '18:00',
          durationText: 'Mốc chốt tiến độ',
          title: 'Hạn cuối khóa học: An toàn VSLĐ hầm lò (Nhóm 3)',
          subtitle: 'Đợt sát hạch Quý II/2026',
          location: 'Phòng Đào tạo VBS & Công ty Than Hà Lầm',
          link: 'Hệ thống tự động khóa sổ xét hoàn thành lúc 18:00',
          teacher: 'CBQL Đào tạo VBS',
          courseTitle: 'An toàn vệ sinh lao động hầm lò (Nhóm 3)',
          ctaLabel: 'Xem tiến độ khóa học',
          ctaTarget: 'course-detail'
        }
      ]
    },
    '27/06/2026': {
      weekdayLabel: 'Thứ Sáu, 27/06/2026',
      shortDay: 'T6',
      dayNum: '27',
      events: [
        {
          id: 'ev-27-1',
          type: 'exam',
          badge: 'Lịch thi',
          startTime: '09:00',
          endTime: '10:00',
          durationText: '60 phút làm bài',
          title: 'Kiểm tra định kỳ: Phân tích dữ liệu Excel sản xuất',
          subtitle: 'Phòng thi Ca B • 40 câu',
          location: 'Phòng thi trực tuyến Ca B — E-Learning VBS',
          link: 'Mã phòng thi: VBS2026',
          teacher: 'ThS. Trần Thị Hương',
          courseTitle: 'Phân tích dữ liệu sản xuất với Excel',
          ctaLabel: 'Vào phòng chờ thi',
          ctaTarget: 'exam-detail'
        }
      ]
    },
    '28/06/2026': {
      weekdayLabel: 'Thứ Bảy, 28/06/2026',
      shortDay: 'T7',
      dayNum: '28',
      events: []
    }
  },

  assignment: {
    id: 'asg-1',
    title: 'Bài tập thực hành: Tính toán lưu lượng thông gió lò chợ',
    courseTitle: 'An toàn vệ sinh lao động hầm lò (Nhóm 3)',
    assignedDate: '20/07/2026',
    dueDate: '25/07/2026',
    dueTime: '18:00, 25/07/2026',
    maxScore: '10 điểm',
    maxAttempts: 2,
    usedAttempts: 0,
    status: 'Chưa nộp',
    description: 'Dựa trên số liệu quan trắc khí CH4 và số lượng công nhân ca đông nhất của Công trường Khai thác 3, học viên tính toán lưu lượng gió yêu cầu và lập phương án đặt quạt cục bộ:',
    requirements: [
      'Xác định lưu lượng gió cần thiết theo lượng khí CH4 thoát ra tuyệt đối tại lò chợ.',
      'Kiểm tra lưu lượng gió theo số người làm việc đồng thời lớn nhất trong ca (N = 65 người).',
      'Kiểm tra tốc độ gió thực tế qua tiết diện lò chợ chống giá thủy lực (S = 8,4 m²).',
      'Vẽ hoặc mô tả vị trí treo đầu đo khí CH4 tự động và ngưỡng cắt điện liên động.',
      'Trình bày rõ công thức, đơn vị đo chuẩn và đính kèm tệp thuyết minh (.pdf, .docx hoặc .zip).'
    ],
    guides: [
      { name: 'Huong-dan-tinh-thong-gio-mo.pdf', ext: 'PDF', size: '1,8 MB' },
      { name: 'Bieu-mau-thuyet-minh-bai-lam.zip', ext: 'ZIP', size: '850 KB' },
      { name: 'Trich-luc-QCVN-01-2011-BCT.pdf', ext: 'PDF', size: '2,5 MB' }
    ],
    gradedResult: {
      score: '8,5',
      maxScore: '10',
      submittedAt: '17:35, 24/07/2026',
      attemptText: '1/2',
      remainingAttempts: 1,
      status: 'Đạt',
      submittedFiles: [
        { name: 'bai-lam-thong-gio-ct3-halam.zip', ext: 'ZIP', size: '1,6 MB' },
        { name: 'bang-tinh-luu-luong-gio.xlsx', ext: 'XLSX', size: '120 KB' }
      ],
      submittedNote: 'Em gửi bảng tính lưu lượng gió lò chợ mức -300 Công ty Than Hà Lầm kèm sơ đồ bố trí 03 đầu đo CH4 liên động cắt điện máy khấu.',
      teacherName: 'ThS. Nguyễn Văn Minh',
      teacherComment: 'Bài làm có cấu trúc tính toán rất rõ ràng, áp dụng đúng hệ số dự trữ gió k = 1,45 và kiểm tra đầy đủ điều kiện vận tốc gió tối đa tại lò chợ. Để hoàn thiện đạt điểm tuyệt đối, anh/chị cần bổ sung thêm vị trí đầu đo khí CO tại trạm biến áp phân xưởng và quy định khoảng cách đặt quạt cục bộ tối thiểu 10 m tính từ ngã ba luồng gió sạch.',
      feedbackFiles: [
        { name: 'nhan-xet-chi-tiet-gv-minh.pdf', ext: 'PDF', size: '650 KB' },
        { name: 'so-do-chuan-dau-do-ch4.zip', ext: 'ZIP', size: '980 KB' }
      ]
    }
  },

  exam: {
    id: 'ex-atld-01',
    title: 'Chuyên đề An toàn VSLĐ hầm lò – Sát hạch cuối khóa',
    shortTitle: 'Sát hạch An toàn VSLĐ hầm lò – Cuối khóa',
    topic: 'Thông gió hầm lò & Phòng chống cháy nổ',
    statusLabel: 'Sắp bắt đầu',
    startTime: '15:30, 26/06/2026',
    durationMinutes: 60,
    totalQuestions: 40,
    attemptsText: '1/1',
    roomCode: 'VBS2026',
    rules: [
      'Không thoát ứng dụng hoặc chuyển tab trình duyệt khi đang làm bài (tối đa 3 lần cảnh báo).',
      'Không làm mới màn hình hoặc sử dụng phím điều hướng ngoài quy định phòng thi.',
      'Đáp án được lưu tức thời trên thiết bị; bài thi sẽ tự động nộp ngay khi hết thời gian.',
      'Cần hoàn thành bài thi trong thời lượng 60 phút của ca sát hạch.',
      'Có thể bị hệ thống lập biên bản vi phạm và đình chỉ nếu rời khỏi màn hình quá lâu.',
      'Mọi thao tác trong ca thi được ghi nhận vào Nhật ký hệ thống (Audit Log) của VBS–TKV.'
    ]
  },

  discussions: [
    {
      id: 'th-1',
      iconType: 'pin',
      pinned: true,
      badge: 'Ghim',
      badgeTone: 'blue',
      unanswered: false,
      title: 'Quy định vị trí treo đầu đo CH4 tự động tại ngã ba gió thải lò chợ',
      courseName: 'An toàn vệ sinh lao động hầm lò (Nhóm 3)',
      lessonName: 'Bài 2: Thiết bị đo khí tự động & cảnh báo sớm CH4',
      excerpt: 'Thầy cho em hỏi tại ngã ba luồng gió thải lò chợ hợp lưu với lò thông gió khu vực thì đầu đo CH4 phải treo cách nóc lò và cách ngã ba bao nhiêu mét ạ?',
      body: 'Thầy cô cho em hỏi, khi lắp đặt đầu đo mê-tan (CH4) tự động tại luồng gió thải lò chợ trước khi hòa vào luồng gió thải chung của khu vực, khoảng cách quy định cách ngã ba lò là bao nhiêu mét để không bị nhiễu bởi luồng gió sạch? Ngoài ra khi di chuyển giá thủy lực thì quy trình dời đầu đo cần lưu ý gì ạ?',
      author: 'Nguyễn Văn An',
      authorRole: 'Học viên',
      authorInitials: 'NA',
      timeAgo: '5 phút trước',
      createdAt: '26/06/2026 • 10:30',
      tags: ['Thông gió hầm lò', 'Đầu đo CH4', 'QCVN 01:2011'],
      likes: 6,
      liked: false,
      bookmarked: true,
      attachments: [
        { type: 'image', name: 'so-do-nga-ba-gio-thai.png', size: '324 KB' },
        { type: 'pdf', name: 'Huong-dan-treo-dau-do-CH4.pdf', size: '1,2 MB' }
      ],
      replies: [
        {
          id: 'rp-1',
          author: 'ThS. Trần Thị Hương',
          role: 'Giảng viên',
          isInstructor: true,
          initials: 'TH',
          createdAt: '26/06/2026 • 11:15',
          content: 'Chào anh An, theo QCVN 01:2011/BCT: Đầu đo CH4 tại luồng gió thải lò chợ phải đặt cách ngã ba hợp lưu từ 10 m đến 15 m về phía lò chợ, treo thẳng đứng sát nóc lò (cách vì chống nóc không quá 20 cm) tại nơi không bị vật cản che khuất. Khi khấu tiến gương hoặc rút giá, thợ trực điện - khí mỏ phải di dời đầu đo đồng bộ và tuyệt đối không bọc kín cảm biến chống bụi.',
          likes: 12,
          liked: true
        },
        {
          id: 'rp-2',
          author: 'Lê Minh Quân',
          role: 'Học viên',
          isInstructor: false,
          initials: 'LQ',
          createdAt: '26/06/2026 • 11:40',
          content: 'Cảm ơn cô Hương, ở Công trường Khai thác 5 bên em cũng đang áp dụng mốc 12 m trước ngã ba và kiểm tra hiệu chuẩn bằng khí mẫu mỗi tuần 1 lần rất ổn định ạ.',
          likes: 3,
          liked: false
        },
        {
          id: 'rp-3',
          author: 'Phạm Thị Dung',
          role: 'Học viên',
          isInstructor: false,
          initials: 'PD',
          createdAt: '26/06/2026 • 12:05',
          content: 'Giải đáp rất chi tiết và sát thực tế sản xuất, em đã lưu lại để ôn thi sát hạch chiều nay. Cảm ơn cô và anh An!',
          likes: 1,
          liked: false
        }
      ]
    },
    {
      id: 'th-2',
      iconType: 'question',
      pinned: false,
      badge: '',
      badgeTone: '',
      unanswered: true,
      title: 'Cách chọn hệ số dự trữ thông gió k khi lò chợ có nhiều thiết bị cơ giới',
      courseName: 'An toàn vệ sinh lao động hầm lò (Nhóm 3)',
      lessonName: 'Bài 1: Mạng thông gió và quy chuẩn khí hầm lò',
      excerpt: 'Khi tính lưu lượng gió cho lò chợ cơ giới hóa đồng bộ công suất lớn thì hệ số dự trữ k lấy bằng 1,45 hay 1,50 theo biểu mẫu bài tập thực hành ạ?',
      body: 'Trong biểu mẫu bài tập tuần này, công trường em sử dụng giàn chống tự hành kết hợp máy khấu hai tang thì hệ số rò gió và dự trữ thông gió k nên chọn giá trị nào để đúng chuẩn chấm bài của Trường VBS ạ?',
      author: 'Trần Thùy Linh',
      authorRole: 'Học viên',
      authorInitials: 'TL',
      timeAgo: 'Hôm nay',
      createdAt: '26/06/2026 • 09:15',
      tags: ['Bài tập thông gió', 'Lò chợ cơ giới hóa'],
      likes: 4,
      liked: false,
      bookmarked: false,
      attachments: [],
      replies: [
        {
          id: 'rp-201',
          author: 'Ngô Quang Hải',
          role: 'Học viên',
          isInstructor: false,
          initials: 'NH',
          createdAt: '26/06/2026 • 09:42',
          content: 'Theo tài liệu hướng dẫn mục 2.3 trang 14 thì lò chợ cơ giới hóa đồng bộ lấy k = 1,45 nhé bạn, mình đang chờ thầy Minh xác nhận thêm.',
          likes: 2,
          liked: false
        }
      ]
    },
    {
      id: 'th-3',
      iconType: 'doc',
      pinned: false,
      badge: 'Mới',
      badgeTone: 'green',
      unanswered: false,
      title: 'Bài tập Excel tổng hợp sản lượng ca kíp nộp định dạng .xlsx hay nén .zip?',
      courseName: 'Phân tích dữ liệu sản xuất với Excel',
      lessonName: 'Bài 2: PivotTable tổng hợp sản lượng ca kíp',
      excerpt: 'Thầy/cô cho em hỏi bài tập thực hành tổng hợp báo cáo ca kíp nộp thẳng file Excel lên hệ thống E-Learning VBS hay cần nén kèm file PDF thuyết minh ạ?',
      body: 'Em đã hoàn thành bảng PivotTable và biểu đồ định mức điện năng phân xưởng trên Excel. Khi nộp trên ứng dụng di động em gửi file .xlsx trực tiếp hay nén chung vào gói .zip ạ?',
      author: 'Lê Quang Huy',
      authorRole: 'Học viên',
      authorInitials: 'LH',
      timeAgo: 'Hôm qua',
      createdAt: '25/06/2026 • 16:20',
      tags: ['Excel sản xuất', 'Nộp bài tập'],
      likes: 5,
      liked: false,
      bookmarked: false,
      attachments: [],
      replies: [
        {
          id: 'rp-301',
          author: 'ThS. Trần Thị Hương',
          role: 'Giảng viên',
          isInstructor: true,
          initials: 'TH',
          createdAt: '25/06/2026 • 17:05',
          content: 'Hệ thống E-Learning VBS hỗ trợ nộp trực tiếp cả .xlsx, .pdf hoặc gói .zip tối đa 20 MB. Nếu có thêm thuyết minh nhận xét biến động định mức thì anh/chị nên nén chung 1 file .zip theo mã nhân viên để dễ đối chiếu nhé.',
          likes: 7,
          liked: false
        }
      ]
    },
    {
      id: 'th-4',
      iconType: 'announce',
      pinned: true,
      badge: 'Ghim',
      badgeTone: 'blue',
      unanswered: false,
      title: 'Thông báo: Hướng dẫn kiểm tra thiết bị trước Ca thi sát hạch Quý II/2026',
      courseName: 'An toàn vệ sinh lao động hầm lò (Nhóm 3)',
      lessonName: 'Thông báo chung từ Hội đồng Khảo thí VBS',
      excerpt: 'Các học viên tham dự ca thi chiều 26/06/2026 lưu ý đăng nhập trước 15 phút, kiểm tra pin điện thoại và không chuyển ứng dụng trong suốt thời gian làm bài.',
      body: 'Phòng Đào tạo & Khảo thí VBS thông báo: Ca thi sát hạch An toàn VSLĐ Nhóm 3 mở lúc 15:30 ngày 26/06/2026 với Mã phòng thi VBS2026. Học viên lưu ý tắt các thông báo nổi dễ gây bấm nhầm rời màn hình thi.',
      author: 'Giảng viên: ThS. Nguyễn Văn Minh',
      authorRole: 'Giảng viên',
      authorInitials: 'NM',
      timeAgo: 'Hôm qua',
      createdAt: '25/06/2026 • 14:00',
      tags: ['Thông báo ca thi', 'Quy chế khảo thí'],
      likes: 19,
      liked: true,
      bookmarked: false,
      attachments: [],
      replies: []
    },
    {
      id: 'th-5',
      iconType: 'question',
      pinned: false,
      badge: '',
      badgeTone: '',
      unanswered: true,
      title: 'Xin tài liệu tham khảo về khoan thăm dò phòng ngừa bục nước gương lò',
      courseName: 'An toàn vệ sinh lao động hầm lò (Nhóm 3)',
      lessonName: 'Bài 2: Khoan thăm dò phòng ngừa bục nước gương lò',
      excerpt: 'Ngoài giáo trình PDF của Chương 2, thầy/cô có thể chia sẻ thêm sơ đồ bố trí chùm lỗ khoan thăm dò khi đào lò gần khu vực phay phá kiến tạo không ạ?',
      body: 'Đơn vị em chuẩn bị đào lò xuyên vỉa qua đới đứt gãy có áp lực nước vỉa cao. Kính mong các thầy cô VBS chia sẻ thêm tài liệu chuyên sâu về chiều dài tiến gương an toàn sau mỗi chu kỳ khoan thăm dò ạ.',
      author: 'Phạm Bảo Ngọc',
      authorRole: 'Học viên',
      authorInitials: 'PN',
      timeAgo: '2 ngày trước',
      createdAt: '24/06/2026 • 20:15',
      tags: ['Phòng chống bục nước', 'Tài liệu Chương 2'],
      likes: 6,
      liked: false,
      bookmarked: false,
      attachments: [],
      replies: []
    }
  ],

  certificates: [
    {
      code: 'VBS-2026-0148',
      title: 'Chứng chỉ Huấn luyện An toàn vệ sinh lao động (Nhóm 3)',
      issuedDate: '15/03/2026',
      expiryDate: '15/03/2028',
      validityLabel: 'Còn hiệu lực (24 tháng)',
      statusTone: 'green',
      decisionNo: 'QĐ-148/QĐ-VBS',
      score: '9,0 / 10 (Xuất sắc)'
    },
    {
      code: 'VBS-2025-0892',
      title: 'Chứng nhận Bồi dưỡng Văn hóa doanh nghiệp TKV',
      issuedDate: '20/11/2025',
      expiryDate: 'Không thời hạn',
      validityLabel: 'Còn hiệu lực',
      statusTone: 'green',
      decisionNo: 'QĐ-892/QĐ-VBS',
      score: '8,8 / 10 (Giỏi)'
    },
    {
      code: 'VBS-2024-0519',
      title: 'Chứng nhận Nghiệp vụ PCCC & Cứu nạn cứu hộ hầm lò',
      issuedDate: '10/07/2024',
      expiryDate: '10/07/2026',
      validityLabel: 'Sắp đến hạn tái sát hạch',
      statusTone: 'orange',
      decisionNo: 'QĐ-519/QĐ-VBS',
      score: '8,2 / 10 (Khá)'
    }
  ],

  offlineMaterials: [
    {
      id: 'off-1',
      title: 'Giao-trinh-thong-gio-ham-lo.pdf',
      courseTitle: 'An toàn vệ sinh lao động hầm lò (Nhóm 3)',
      type: 'PDF',
      size: '2,5 MB',
      savedAt: '25/06/2026'
    },
    {
      id: 'off-2',
      title: 'Tài liệu trình chiếu: Giám sát khí CH4 tự động',
      courseTitle: 'An toàn vệ sinh lao động hầm lò (Nhóm 3)',
      type: 'Bài giảng',
      size: '2,1 MB',
      savedAt: '24/06/2026'
    },
    {
      id: 'off-3',
      title: 'Trich-luc-QCVN-01-2011-BCT.pdf',
      courseTitle: 'An toàn vệ sinh lao động hầm lò (Nhóm 3)',
      type: 'PDF',
      size: '2,5 MB',
      savedAt: '22/06/2026'
    }
  ]
};

/* Tạo bộ 40 câu hỏi sát hạch tiếng Việt chuẩn nghiệp vụ VBS–TKV */
(function buildExamQuestions() {
  const coreQuestions = [
    {
      stem: 'Theo quy chuẩn QCVN 01:2011/BCT, hàm lượng khí Oxy (O2) tối thiểu trong không khí tại nơi có người làm việc dưới hầm lò phải đạt bao nhiêu?',
      options: ['17,0% thể tích', '18,5% thể tích', '20,0% thể tích', '21,5% thể tích'],
      correct: 2,
      explanation: 'Không khí tại các gương lò có người làm việc bắt buộc duy trì hàm lượng Oxy tối thiểu đạt 20,0% theo thể tích.'
    },
    {
      stem: 'Khi phát hiện nồng độ khí mê-tan (CH4) tại gương lò chợ chạm ngưỡng 1,5%, biện pháp bắt buộc đầu tiên cần thực hiện là gì?',
      options: [
        'Tăng tốc độ máy khấu để hoàn tất luồng khấu',
        'Ngừng làm việc, cắt ngay nguồn điện khu vực và rút người ra luồng gió sạch',
        'Tháo đầu đo CH4 xuống thấp để giảm chỉ số báo động',
        'Chờ kết thúc ca sản xuất mới báo cáo trực ban'
      ],
      correct: 1,
      explanation: 'Khi CH4 đạt 1,5% phải lập tức ngừng công việc, cắt điện thiết bị, rút toàn bộ công nhân ra luồng gió sạch và báo cáo ĐKSX.'
    },
    {
      stem: 'Đầu đo khí mê-tan (CH4) tự động trong lò chợ phải được treo ở vị trí nào để phát hiện chính xác sự tích tụ khí cháy?',
      options: [
        'Đặt sát nền lò nơi khô ráo, cách gương lò 20 m',
        'Treo thẳng đứng sát nóc lò (cách nóc không quá 20 cm) ở luồng gió thải',
        'Đặt bên trong hốc tời trục để tránh va đập',
        'Treo ngay trước miệng ống gió sạch thổi vào'
      ],
      correct: 1,
      explanation: 'Khí CH4 nhẹ hơn không khí (tỷ trọng 0,554) nên luôn bay lên tích tụ sát nóc lò; đầu đo phải treo cách nóc ≤ 20 cm.'
    },
    {
      stem: 'Quy chế "1 nổ mìn - 3 lần đo khí" trong hầm lò than quy định 3 thời điểm đo khí CH4 nào sau đây?',
      options: [
        'Đầu ca, giữa ca và cuối ca sản xuất',
        'Trước khi khoan lỗ, khi đang khoan và sau khi dọn gương',
        'Trước khi nạp thuốc, trước khi khởi nổ và sau khi nổ mìn thông gió 15 phút',
        'Tại sân ga giếng, ngã ba lò thượng và trạm biến áp'
      ],
      correct: 2,
      explanation: 'Quy chế "1 nổ mìn - 3 lần đo khí" bắt buộc đo CH4 trước khi nạp thuốc, ngay trước khi khởi nổ và sau khi nổ mìn 15 phút.'
    },
    {
      stem: 'Khi lắp đặt quạt gió cục bộ phục vụ đào lò độc đạo, quạt phải đặt ở đâu để tránh hiện tượng gió quẩn tuần hoàn?',
      options: [
        'Đặt trong đường lò độc đạo cách gương 15 m',
        'Đặt ở luồng gió sạch chính, cách ngã ba lò độc đạo tối thiểu 10 m về phía gió vào',
        'Đặt ở luồng gió thải phía sau ngã ba 5 m',
        'Đặt sát cửa chắn gió khu vực'
      ],
      correct: 1,
      explanation: 'Quạt cục bộ phải đặt ở luồng gió sạch trước ngã ba tối thiểu 10 m và hút không quá 70% lưu lượng gió đi qua.'
    },
    {
      stem: 'Trang bị bảo hộ cá nhân nào sau đây mọi cán bộ, công nhân bắt buộc phải mang theo người trong suốt thời gian xuống hầm lò?',
      options: [
        'Chỉ cần mũ cứng và ủng cao su',
        'Mũ bảo hộ, đèn lò phòng nổ và bình tự cứu cá nhân còn hạn sử dụng',
        'Đèn pin dân dụng và điện thoại di động cá nhân',
        'Bình chữa cháy bột 8 kg đeo vai'
      ],
      correct: 1,
      explanation: 'Mọi người xuống hầm lò bắt buộc mang mũ mỏ, đèn lò an toàn phòng nổ và bình tự cứu cá nhân đã được huấn luyện sử dụng.'
    },
    {
      stem: 'Trong công tác phân tích dữ liệu sản xuất trên Excel, công cụ nào giúp tổng hợp nhanh sản lượng than theo từng Công trường và Ca kíp?',
      options: ['Goal Seek', 'PivotTable', 'Data Validation', 'Conditional Formatting'],
      correct: 1,
      explanation: 'PivotTable cho phép nhóm, cộng gộp và đối chiếu sản lượng theo đa chiều (Công trường, Ca kíp, Tháng/Quý) tức thời.'
    },
    {
      stem: 'Theo tiêu chuẩn An toàn thông tin Cấp độ 2 của hệ thống E-Learning VBS, tài khoản cục bộ đăng nhập từ ngoài miền AD-Domain bắt buộc phải thực hiện bước nào?',
      options: [
        'Chỉ cần nhập mã nhân viên không cần mật khẩu',
        'Xác thực 2 lớp (MFA / mã OTP) sau khi nhập mật khẩu',
        'Chia sẻ mật khẩu qua nhóm chat để CBQL mở khóa',
        'Tắt tường lửa trên thiết bị trước khi vào thi'
      ],
      correct: 1,
      explanation: 'Theo FR-ADM-01, tài khoản cục bộ ngoài miền AD-Domain bắt buộc xác thực đa yếu tố (MFA/OTP) để đảm bảo ATTT Cấp độ 2.'
    },
    {
      stem: 'Khi xảy ra sự cố cháy trong đường lò, hướng thoát nạn an toàn cho công nhân đang ở phía sau đám cháy (theo chiều gió) là gì?',
      options: [
        'Chạy xuôi theo luồng khói mà không cần đeo bình tự cứu',
        'Đeo ngay bình tự cứu cách ly và di chuyển theo tuyến thoát nạn sang luồng gió sạch',
        'Đứng nguyên tại gương lò chờ hết ca',
        'Mở toàn bộ cửa gió để khói lan sang các lò chợ khác'
      ],
      correct: 1,
      explanation: 'Khi gặp khói khí độc CO từ đám cháy, người lao động phải đeo ngay bình tự cứu trong 30 giây đầu và thoát ra luồng gió sạch.'
    },
    {
      stem: 'Dấu hiệu nào cảnh báo nguy cơ bục nước trước gương lò đang đào trong vùng gần lò cũ ngập nước?',
      options: [
        'Vỉa than khô giòn và nhiệt độ gương lò tăng cao',
        'Thành lò đổ mồ hôi, nước rỉ thành tia có mùi tanh, áp lực vì chống tăng đột ngột',
        'Tốc độ luồng gió sạch giảm nhẹ vào cuối ca',
        'Đèn chiếu sáng tại sân ga nhấp nháy'
      ],
      correct: 1,
      explanation: 'Hiện tượng than/đá đổ mồ hôi, nước rỉ có màu đục hoặc mùi H2S kèm tiếng kêu lắc rắc của vì chống là dấu hiệu điển hình trước khi bục nước.'
    },
    {
      stem: 'Tốc độ gió tối đa cho phép trong lò chợ khai thác than theo quy chuẩn an toàn Việt Nam là bao nhiêu?',
      options: ['2,0 m/s', '4,0 m/s', '8,0 m/s', '12,0 m/s'],
      correct: 1,
      explanation: 'Tốc độ gió trong lò chợ và lò chuẩn bị đào trong than không được vượt quá 4,0 m/s để tránh cuốn bụi than gây nguy hiểm.'
    },
    {
      stem: 'Trong hệ thống giám sát phòng thi trực tuyến E-Learning VBS, hành vi nào sau đây sẽ bị ghi nhận cảnh báo vi phạm quy chế tự động?',
      options: [
        'Đánh dấu câu hỏi khó để quay lại xem sau',
        'Chuyển sang tab khác hoặc rời khỏi cửa sổ làm bài thi trong ca thi',
        'Chuyển từ câu 12 về câu 5 để kiểm tra lại đáp án',
        'Bấm nút Lưu và xem bảng danh sách 40 câu hỏi'
      ],
      correct: 1,
      explanation: 'Hệ thống Proctoring tự động bắt sự kiện chuyển tab / rời cửa sổ làm bài và cảnh báo tối đa 3 lần trước khi đình chỉ.'
    }
  ];

  const questions = [];
  for (let i = 0; i < 40; i += 1) {
    const template = coreQuestions[i % coreQuestions.length];
    const suffix = i >= coreQuestions.length ? ` (Tình huống sát hạch mã #${i + 1})` : '';
    questions.push({
      number: i + 1,
      stem: template.stem + suffix,
      options: template.options,
      correct: template.correct,
      explanation: template.explanation
    });
  }

  /* Khởi tạo trạng thái bài thi khớp trực quan với mockup Câu 12/40 (đã trả lời 32 câu, đánh dấu 3 câu) */
  const initialAnswers = {};
  for (let q = 1; q <= 40; q += 1) {
    if (![4, 9, 13, 15, 18, 24, 31, 39].includes(q)) {
      initialAnswers[q] = q === 12 ? 1 : questions[q - 1].correct;
    }
  }
  /* Đặt vài câu chọn sai để màn Kết quả bài thi hiển thị thống kê Đúng / Sai sinh động */
  initialAnswers[3] = 0;
  initialAnswers[7] = 2;

  window.VBS_MOBILE_DATA.examQuestions = questions;
  window.VBS_MOBILE_DATA.initialExamState = {
    currentQuestion: 12,
    remainingSeconds: 42 * 60 + 18, // 00:42:18 khớp ảnh mockup
    answers: initialAnswers,
    flagged: [4, 8, 14],
    lastSavedTime: '09:40:32',
    tabViolations: 0
  };
})();
