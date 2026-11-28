// Apex College ERP Client-Side Application Logic with Authentication, RBAC, Daily Roll-Call & Smart Bunk Calculator

let state = {
  token: localStorage.getItem('erp_token') || null,
  currentUser: null,
  currentRole: 'admin',
  activeStudentId: 1,
  currentModalStudentId: 1,
  stats: {},
  students: [],
  courses: [],
  notices: [],
  leaves: [],
  studentDashboardData: null,
  parentDashboardData: null,
  calculatorData: null,
  charts: {}
};

let rollcallState = {
  courseId: 1,
  students: []
};

// --- INITIALIZATION ---
document.addEventListener('DOMContentLoaded', async () => {
  setupEventListeners();
  await checkAuthState();
});

function setupEventListeners() {
  const roleSel = document.getElementById('roleSelector');
  if (roleSel) {
    roleSel.addEventListener('change', (e) => {
      handleRoleSwitch(e.target.value);
    });
  }

  const searchInput = document.getElementById('studentSearchInput');
  const riskFilter = document.getElementById('studentRiskFilter');
  const defaulterOnly = document.getElementById('studentDefaulterOnly');

  if (searchInput) searchInput.addEventListener('input', () => filterStudents());
  if (riskFilter) riskFilter.addEventListener('change', () => filterStudents());
  if (defaulterOnly) defaulterOnly.addEventListener('change', () => filterStudents());

  setupDropzone('dropzoneAttendance', 'fileInputAttendance', 'fileNameAttendance', 'btnUploadAttendance');
  setupDropzone('dropzoneMarks', 'fileInputMarks', 'fileNameMarks', 'btnUploadMarks');
}

// --- AUTHENTICATION LIFECYCLE ---
async function checkAuthState() {
  const token = localStorage.getItem('erp_token');
  if (!token) {
    showLoginScreen();
    return;
  }

  try {
    const res = await fetch('/api/auth/me', {
      headers: { 'Authorization': `Bearer ${token}` }
    });

    if (!res.ok) {
      throw new Error("Session invalid");
    }

    const data = await res.json();
    state.token = token;
    state.currentUser = data.user;
    state.currentRole = data.user.role;
    showAppScreen(data.user);
    await refreshAllData();

  } catch (err) {
    console.warn("Session check failed, showing login:", err);
    localStorage.removeItem('erp_token');
    localStorage.removeItem('erp_user');
    showLoginScreen();
  }
}

function showLoginScreen() {
  document.getElementById('loginScreen').classList.remove('hidden');
  document.getElementById('appScreen').classList.add('hidden');
  document.getElementById('appScreen').classList.remove('flex');
  document.getElementById('loginErrorAlert').classList.add('hidden');
}

function showAppScreen(user) {
  document.getElementById('loginScreen').classList.add('hidden');
  document.getElementById('appScreen').classList.remove('hidden');
  document.getElementById('appScreen').classList.add('flex');

  document.getElementById('userNameText').textContent = user.full_name;
  document.getElementById('userRoleBadge').textContent = user.role.toUpperCase() + (user.roll_no ? ` • ${user.roll_no}` : '');
  if (user.avatar_url) {
    document.getElementById('userAvatarImg').src = user.avatar_url;
  }

  applyRolePermissions(user.role);
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const u = document.getElementById('loginUsername').value.trim();
  const p = document.getElementById('loginPassword').value.trim();
  await performLogin(u, p);
}

async function quickLogin(username, password) {
  document.getElementById('loginUsername').value = username;
  document.getElementById('loginPassword').value = password;
  await performLogin(username, password);
}

async function performLogin(username, password) {
  const errAlert = document.getElementById('loginErrorAlert');
  const errMsg = document.getElementById('loginErrorMessage');
  const submitBtn = document.getElementById('loginSubmitBtn');
  
  errAlert.classList.add('hidden');
  submitBtn.disabled = true;
  submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Authenticating...</span>`;

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || "Authentication failed");
    }

    state.token = data.token;
    state.currentUser = data.user;
    state.currentRole = data.user.role;

    localStorage.setItem('erp_token', data.token);
    localStorage.setItem('erp_user', JSON.stringify(data.user));

    showAppScreen(data.user);
    await refreshAllData();

  } catch (err) {
    errMsg.textContent = err.message;
    errAlert.classList.remove('hidden');
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = `<i class="fa-solid fa-right-to-bracket"></i> <span>Sign In</span>`;
  }
}

async function handleLogout() {
  if (state.token) {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${state.token}` }
      });
    } catch (e) {
      console.warn("Logout request failed:", e);
    }
  }

  state.token = null;
  state.currentUser = null;
  localStorage.removeItem('erp_token');
  localStorage.removeItem('erp_user');
  showLoginScreen();
}

function togglePasswordVisibility() {
  const pwd = document.getElementById('loginPassword');
  const icon = document.getElementById('passwordToggleIcon');
  if (pwd.type === 'password') {
    pwd.type = 'text';
    icon.classList.remove('fa-eye');
    icon.classList.add('fa-eye-slash');
  } else {
    pwd.type = 'password';
    icon.classList.remove('fa-eye-slash');
    icon.classList.add('fa-eye');
  }
}

// --- ROLE-BASED ACCESS CONTROL (RBAC) ---
function applyRolePermissions(role) {
  const studentPortalTab = document.getElementById('nav-tab-student-portal');
  const parentPortalTab = document.getElementById('nav-tab-parent-portal');
  const dailyAttendanceTab = document.getElementById('nav-tab-daily-attendance');
  const overviewTab = document.getElementById('nav-tab-overview');
  const studentsTab = document.getElementById('nav-tab-students');
  const coursesTab = document.getElementById('nav-tab-courses');
  const uploadTab = document.getElementById('nav-tab-upload');
  const mlTab = document.getElementById('nav-tab-ml');
  const settingsTab = document.getElementById('nav-tab-settings');
  const parentVerifTab = document.getElementById('nav-tab-parent-verification');
  const verifiedContactsTab = document.getElementById('nav-tab-verified-contacts');

  if (role === 'student') {
    studentPortalTab.classList.remove('hidden');
    parentPortalTab.classList.add('hidden');
    dailyAttendanceTab.classList.add('hidden');
    overviewTab.classList.add('hidden');
    studentsTab.classList.add('hidden');
    coursesTab.classList.add('hidden');
    uploadTab.classList.add('hidden');
    mlTab.classList.add('hidden');
    settingsTab.classList.add('hidden');
    if (parentVerifTab) parentVerifTab.classList.add('hidden');
    if (verifiedContactsTab) verifiedContactsTab.classList.add('hidden');

    switchTab('tab-student-portal');
    loadStudentPersonalDashboard();

  } else if (role === 'parent') {
    parentPortalTab.classList.remove('hidden');
    studentPortalTab.classList.add('hidden');
    dailyAttendanceTab.classList.add('hidden');
    overviewTab.classList.add('hidden');
    studentsTab.classList.add('hidden');
    coursesTab.classList.add('hidden');
    uploadTab.classList.add('hidden');
    mlTab.classList.add('hidden');
    settingsTab.classList.add('hidden');
    if (parentVerifTab) parentVerifTab.classList.add('hidden');
    if (verifiedContactsTab) verifiedContactsTab.classList.add('hidden');

    switchTab('tab-parent-portal');
    loadParentPersonalDashboard();

  } else if (role === 'faculty') {
    studentPortalTab.classList.add('hidden');
    parentPortalTab.classList.add('hidden');
    dailyAttendanceTab.classList.remove('hidden');
    overviewTab.classList.remove('hidden');
    studentsTab.classList.remove('hidden');
    coursesTab.classList.remove('hidden');
    uploadTab.classList.remove('hidden');
    mlTab.classList.remove('hidden');
    settingsTab.classList.add('hidden');
    if (parentVerifTab) parentVerifTab.classList.add('hidden');
    if (verifiedContactsTab) verifiedContactsTab.classList.remove('hidden');

    switchTab('tab-overview');

  } else {
    // Admin View
    studentPortalTab.classList.add('hidden');
    parentPortalTab.classList.add('hidden');
    dailyAttendanceTab.classList.remove('hidden');
    overviewTab.classList.remove('hidden');
    studentsTab.classList.remove('hidden');
    coursesTab.classList.remove('hidden');
    uploadTab.classList.remove('hidden');
    mlTab.classList.remove('hidden');
    settingsTab.classList.remove('hidden');
    if (parentVerifTab) parentVerifTab.classList.remove('hidden');
    if (verifiedContactsTab) verifiedContactsTab.classList.remove('hidden');

    switchTab('tab-overview');
  }
}

async function handleRoleSwitch(roleTarget) {
  if (roleTarget === 'admin') {
    await performLogin('admin', 'admin123');
  } else if (roleTarget === 'faculty') {
    await performLogin('faculty1', 'faculty123');
  } else if (roleTarget === 'student_safe') {
    await performLogin('student1', 'student123');
  } else if (roleTarget === 'student_risk') {
    await performLogin('student2', 'student123');
  } else if (roleTarget === 'parent_safe') {
    await performLogin('parent1', 'parent123');
  } else if (roleTarget === 'parent_risk') {
    await performLogin('parent2', 'parent123');
  }
}

// --- STUDENT PERSONAL DASHBOARD & SMART CALCULATOR ---
async function loadStudentPersonalDashboard(studentId) {
  const targetId = studentId || state.activeStudentId || (state.currentUser && state.currentUser.student_id) || 1;
  state.activeStudentId = parseInt(targetId);

  // Synchronize all student dropdown switchers across header & tabs
  ['allStudentSelect', 'portalStudentDropdown', 'parentWardDropdown'].forEach(id => {
    const el = document.getElementById(id);
    if (el && String(el.value) !== String(targetId)) el.value = targetId;
  });

  loadStudentVerifiedGuardians(targetId);

  try {
    const headers = {};
    if (state.token) headers['Authorization'] = `Bearer ${state.token}`;

    const res = await fetch(`/api/student/me/dashboard?student_id=${targetId}`, { headers });
    if (!res.ok) return;

    const data = await res.json();
    state.studentDashboardData = data;
    const s = data.student;
    const ml = data.ml_prediction;

    document.getElementById('spName').textContent = s.full_name;
    document.getElementById('spMeta').textContent = `Roll: ${s.roll_no} • Reg: ${s.register_no} • Semester ${s.semester} - Section ${s.section}`;
    document.getElementById('spDept').textContent = `Department of ${s.department}`;
    document.getElementById('spDownloadPdfBtn').href = `/api/reports/student/${s.id}/pdf`;
    const spHtBtn = document.getElementById('spDownloadHallTicketBtn');
    const spHtLabel = document.getElementById('spHallTicketBtnLabel');
    if (spHtBtn) {
      spHtBtn.href = `/api/reports/student/${s.id}/hall-ticket`;
    }

    let totalHeld = 0;
    let totalAtt = 0;
    let minAtt = 100;
    let minSub = "None";

    data.attendance.forEach(a => {
      totalHeld += a.total_classes;
      totalAtt += a.attended_classes;
      if (a.percentage < minAtt) {
        minAtt = a.percentage;
        minSub = `${a.course_code} - ${a.course_name}`;
      }
    });

    const overallAttPct = totalHeld > 0 ? round1((totalAtt / totalHeld) * 100) : 0;
    document.getElementById('spOverallAtt').textContent = `${overallAttPct}%`;
    document.getElementById('spMinAtt').textContent = `${round1(minAtt)}%`;
    document.getElementById('spMinSubjectName').textContent = minSub;

    const statusBadge = document.getElementById('spStatusBadge');
    const attCutoff = document.getElementById('spAttCutoffAlert');
    if (minAtt < 75.0 || overallAttPct < 75.0) {
      statusBadge.className = "px-2.5 py-0.5 rounded text-[11px] font-bold badge-danger pulse-danger";
      statusBadge.textContent = "ATTENDANCE DEFAULTER (FLAGGED)";
      attCutoff.className = "text-[11px] text-rose-400 mt-1 flex items-center space-x-1";
      attCutoff.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> <span>Below mandatory 75% cutoff</span>`;
      if (spHtBtn) {
        spHtBtn.className = "px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white text-xs font-bold transition flex items-center space-x-2 shadow-lg shadow-rose-600/30";
        if (spHtLabel) spHtLabel.textContent = "Download Official Debarment Order (PDF)";
      }
    } else {
      statusBadge.className = "px-2.5 py-0.5 rounded text-[11px] font-bold badge-success";
      statusBadge.textContent = "COMPLIANT";
      attCutoff.className = "text-[11px] text-emerald-300 mt-1 flex items-center space-x-1";
      attCutoff.innerHTML = `<i class="fa-solid fa-circle-check"></i> <span>Satisfies 75% university rule</span>`;
      if (spHtBtn) {
        spHtBtn.className = "px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold transition flex items-center space-x-2 shadow-lg shadow-emerald-600/30";
        if (spHtLabel) spHtLabel.textContent = "Exam Admit Card / QR (PDF)";
      }
    }

    let marksSum = 0;
    data.marks.forEach(m => marksSum += m.percentage);
    const avgMarks = data.marks.length > 0 ? round1(marksSum / data.marks.length) : 0;
    document.getElementById('spAvgMarks').textContent = `${avgMarks}%`;

    const riskCard = document.getElementById('spRiskCard');
    const riskLevelEl = document.getElementById('spRiskLevel');
    const riskProbEl = document.getElementById('spRiskProb');
    const riskAlert = document.getElementById('spRiskDetailAlert');
    const alertIcon = document.getElementById('spRiskAlertIcon');
    const alertTitle = document.getElementById('spRiskAlertTitle');
    const alertReason = document.getElementById('spRiskAlertReason');
    const alertAction = document.getElementById('spRiskAlertAction');

    if (ml && ml.risk_level === 'High Risk') {
      riskCard.className = "glass-panel p-5 rounded-2xl border-rose-500/40 bg-rose-500/5";
      riskLevelEl.className = "text-2xl font-extrabold text-rose-400 mt-2";
      riskLevelEl.textContent = "High Risk";
      riskProbEl.textContent = `Risk Probability: ${ml.risk_score}%`;

      riskAlert.className = "p-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 flex items-start space-x-3";
      alertIcon.innerHTML = `<i class="fa-solid fa-triangle-exclamation text-rose-400 text-xl"></i>`;
      alertTitle.className = "font-bold text-sm text-rose-400";
      alertTitle.textContent = "ACADEMIC INTERVENTION REQUIRED";
      alertReason.textContent = `Diagnosis: ${ml.primary_reason} (${ml.contributing_factors})`;
      alertAction.className = "mt-1.5 font-semibold text-rose-300";
      alertAction.textContent = `Required Action: ${ml.recommended_action}`;
    } else {
      riskCard.className = "glass-panel p-5 rounded-2xl border-emerald-500/30";
      riskLevelEl.className = "text-2xl font-extrabold text-emerald-400 mt-2";
      riskLevelEl.textContent = ml ? ml.risk_level : "Safe / On Track";
      riskProbEl.textContent = `Risk Probability: ${ml ? ml.risk_score : 10}%`;

      riskAlert.className = "p-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 flex items-start space-x-3";
      alertIcon.innerHTML = `<i class="fa-solid fa-circle-check text-emerald-400 text-xl"></i>`;
      alertTitle.className = "font-bold text-sm text-emerald-400";
      alertTitle.textContent = "ACADEMIC STATUS IS SATISFACTORY";
      alertReason.textContent = "You are currently meeting all mandatory university attendance and exam requirements.";
      alertAction.className = "mt-1.5 font-semibold text-emerald-300";
      alertAction.textContent = "Recommendation: Keep up the excellent work!";
    }

    // Load Smart Attendance Recovery & Bunk Calculator for this student
    await loadStudentCalculator(s.id);

    // Attendance Table
    const attBody = document.getElementById('spAttendanceTableBody');
    attBody.innerHTML = data.attendance.map(a => {
      const isDefaulter = a.percentage < 75.0;
      return `
        <tr class="hover:bg-slate-800/40 transition">
          <td class="px-5 py-3">
            <div class="font-bold text-white">${a.course_code}</div>
            <div class="text-[10px] text-slate-500">${a.course_name} (${a.credits} Credits)</div>
          </td>
          <td class="px-4 py-3 text-slate-300 text-xs">${a.faculty_name || 'Prof. Faculty'}</td>
          <td class="px-4 py-3 text-center text-slate-300 font-medium">${a.total_classes}</td>
          <td class="px-4 py-3 text-center text-slate-300 font-medium">${a.attended_classes}</td>
          <td class="px-4 py-3 text-center font-bold ${isDefaulter ? 'text-rose-400' : 'text-emerald-400'}">
            ${a.percentage}%
          </td>
          <td class="px-4 py-3 text-center">
            <span class="px-2 py-0.5 rounded text-[10px] font-bold ${isDefaulter ? 'badge-danger pulse-danger' : 'badge-success'}">
              ${isDefaulter ? 'DEFAULTER (FLAGGED)' : 'ELIGIBLE'}
            </span>
          </td>
        </tr>
      `;
    }).join('');

    // Marks Table
    const marksBody = document.getElementById('spMarksTableBody');
    marksBody.innerHTML = data.marks.map(m => {
      const isFail = m.percentage < 40.0;
      return `
        <tr class="hover:bg-slate-800/40 transition">
          <td class="px-5 py-3 font-bold text-white">${m.course_code}</td>
          <td class="px-4 py-3 text-slate-300">${m.assessment_type}</td>
          <td class="px-4 py-3 text-center font-mono font-medium text-slate-200">${m.marks_obtained}</td>
          <td class="px-4 py-3 text-center font-mono text-slate-500">${m.max_marks}</td>
          <td class="px-4 py-3 text-center font-bold ${isFail ? 'text-rose-400' : 'text-slate-200'}">
            ${round1(m.percentage)}%
          </td>
          <td class="px-4 py-3 text-center">
            <span class="px-2 py-0.5 rounded text-[10px] font-bold ${isFail ? 'badge-danger' : 'badge-success'}">
              ${isFail ? 'REMEDIAL NEEDED' : 'PASSED'}
            </span>
          </td>
        </tr>
      `;
    }).join('');

    // Load AI Copilot Intelligence Snapshot
    loadStudentCopilotSnapshot(s.id);

  } catch (err) {
    console.error("Error loading personal dashboard:", err);
  }
}

async function loadStudentCalculator(studentId) {
  try {
    const res = await fetch(`/api/students/${studentId}/attendance-calculator`);
    const data = await res.json();
    state.calculatorData = data;
    renderStudentCalculator(data);
  } catch (err) {
    console.error("Error loading calculator:", err);
  }
}

function renderStudentCalculator(data) {
  const o = data.overall;
  const alertBox = document.getElementById('spCalcAlertBox');
  const alertIcon = document.getElementById('spCalcAlertIcon');
  const alertTitle = document.getElementById('spCalcAlertTitle');
  const alertMsg = document.getElementById('spCalcAlertMsg');
  const honorsMsg = document.getElementById('spCalcHonorsMsg');

  if (o.is_defaulter) {
    alertBox.className = "p-4 rounded-xl border border-rose-500/50 bg-rose-500/15 flex items-start space-x-3.5";
    alertIcon.innerHTML = `<i class="fa-solid fa-triangle-exclamation text-rose-400"></i>`;
    alertTitle.className = "font-bold text-sm text-rose-400";
    alertTitle.textContent = `ATTENDANCE SHORTAGE DETECTED: DEBARMENT WARNING (${o.current_percentage}%)`;
    alertMsg.innerHTML = `You are currently <b>below the mandatory 75% cutoff</b>. You must attend the next <span class="px-2 py-0.5 rounded bg-rose-500/30 text-rose-200 font-mono font-bold text-xs">${o.classes_needed_to_reach_75} consecutive class(es)</span> without missing any to restore exam eligibility!`;
    honorsMsg.textContent = o.classes_needed_to_reach_85 > 0 ? `To achieve 85% Distinction tier: ${o.classes_needed_to_reach_85} consecutive lectures needed.` : '';
  } else {
    alertBox.className = "p-4 rounded-xl border border-emerald-500/50 bg-emerald-500/15 flex items-start space-x-3.5";
    alertIcon.innerHTML = `<i class="fa-solid fa-circle-check text-emerald-400"></i>`;
    alertTitle.className = "font-bold text-sm text-emerald-400";
    alertTitle.textContent = `EXAM ELIGIBILITY COMPLIANT (${o.current_percentage}%)`;
    alertMsg.innerHTML = `You are maintaining safe attendance. You can safely miss / leave up to <span class="px-2 py-0.5 rounded bg-emerald-500/30 text-emerald-200 font-mono font-bold text-xs">${o.bunks_available_above_75} class(es)</span> and still remain at or above the 75% threshold!`;
    honorsMsg.textContent = o.bunks_available_above_85 > 0 ? `You can miss up to ${o.bunks_available_above_85} lectures while maintaining 85% Distinction tier.` : `Classes needed to reach 85% Distinction: ${o.classes_needed_to_reach_85}`;
  }

  const tbody = document.getElementById('spCalcSubjectsTableBody');
  tbody.innerHTML = data.courses.map(c => {
    return `
      <tr class="hover:bg-slate-900/50">
        <td class="px-4 py-2.5">
          <div class="font-bold text-white">${c.course_code}</div>
          <div class="text-[10px] text-slate-500 truncate max-w-xs">${c.course_name}</div>
        </td>
        <td class="px-3 py-2.5 text-center font-mono">${c.attended_classes} / ${c.total_classes}</td>
        <td class="px-3 py-2.5 text-center font-bold ${c.is_defaulter ? 'text-rose-400' : 'text-emerald-400'}">${c.current_percentage}%</td>
        <td class="px-4 py-2.5 text-center font-mono font-bold text-rose-400">
          ${c.classes_needed_to_reach_75 > 0 ? `<span class="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300">${c.classes_needed_to_reach_75} Classes</span>` : '<span class="text-slate-600">-</span>'}
        </td>
        <td class="px-4 py-2.5 text-center font-mono font-bold text-emerald-400">
          ${c.bunks_available_above_75 > 0 ? `<span class="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">${c.bunks_available_above_75} Can Bunk</span>` : '<span class="text-rose-400/80 font-normal text-[11px]">0 (Shortage)</span>'}
        </td>
        <td class="px-4 py-2.5 text-[11px] ${c.is_defaulter ? 'text-rose-300' : 'text-slate-300'}">
          ${c.status_message}
        </td>
      </tr>
    `;
  }).join('');
}

async function updateStudentSimulation() {
  const sId = state.activeStudentId || (state.currentUser && state.currentUser.student_id) || 1;
  const att = parseInt(document.getElementById('simSliderAttended').value) || 0;
  const miss = parseInt(document.getElementById('simSliderMissed').value) || 0;

  document.getElementById('sliderAttendedVal').textContent = `${att} Classes`;
  document.getElementById('sliderMissedVal').textContent = `${miss} Classes`;

  try {
    const res = await fetch(`/api/students/${sId}/attendance-calculator?simulated_future_attended=${att}&simulated_future_missed=${miss}`);
    const data = await res.json();
    const simPct = data.overall.simulated_percentage;
    const badge = document.getElementById('spSimulatedResultBadge');

    if (simPct < 75.0) {
      badge.className = "px-2.5 py-1 rounded text-xs font-bold badge-danger pulse-danger";
      badge.textContent = `Projected: ${simPct}% (DEFAULTER RISK)`;
    } else {
      badge.className = "px-2.5 py-1 rounded text-xs font-bold badge-success";
      badge.textContent = `Projected: ${simPct}% (ELIGIBLE)`;
    }
  } catch (e) {
    console.error("Simulation error:", e);
  }
}

// --- PARENT PERSONAL DASHBOARD ---
async function loadParentPersonalDashboard(studentId) {
  const targetId = studentId || state.activeStudentId || (state.currentUser && state.currentUser.student_id) || 1;
  state.activeStudentId = parseInt(targetId);

  // Synchronize dropdowns
  ['allStudentSelect', 'portalStudentDropdown', 'parentWardDropdown'].forEach(id => {
    const el = document.getElementById(id);
    if (el && String(el.value) !== String(targetId)) el.value = targetId;
  });

  try {
    const headers = {};
    if (state.token) headers['Authorization'] = `Bearer ${state.token}`;

    const res = await fetch(`/api/parent/me/dashboard?student_id=${targetId}`, { headers });
    if (!res.ok) return;

    const data = await res.json();
    state.parentDashboardData = data;
    const s = data.student;
    const p = data.parent_profile;
    const r = data.recovery_metrics.overall;

    document.getElementById('ppWardName').textContent = `Ward: ${s.full_name}`;
    document.getElementById('ppWardMeta').textContent = `Roll: ${s.roll_no} • Reg: ${s.register_no} • ${s.department} • Semester ${s.semester} - Sec ${s.section}`;
    document.getElementById('ppParentGreeting').textContent = `Logged in as: ${p.full_name} (${p.email || 'Verified Parent'})`;
    renderParentLinkedChildrenAndGuardians(data);
    document.getElementById('ppDownloadPdfBtn').href = `/api/reports/student/${s.id}/pdf`;
    const ppHtBtn = document.getElementById('ppDownloadHallTicketBtn');
    const ppHtLabel = document.getElementById('ppHallTicketBtnLabel');
    if (ppHtBtn) {
      ppHtBtn.href = `/api/reports/student/${s.id}/hall-ticket`;
      if (r.is_defaulter) {
        ppHtBtn.className = "px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white text-xs font-bold transition flex items-center space-x-2 shadow-lg shadow-rose-600/30";
        if (ppHtLabel) ppHtLabel.textContent = "Download Debarment Order (PDF)";
      } else {
        ppHtBtn.className = "px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold transition flex items-center space-x-2 shadow-lg shadow-emerald-600/30";
        if (ppHtLabel) ppHtLabel.textContent = "Exam Admit Card / QR (PDF)";
      }
    }

    const statusBadge = document.getElementById('ppStatusBadge');
    const debarmentAlert = document.getElementById('ppDebarmentAlert');
    const debarmentMsg = document.getElementById('ppDebarmentMsg');
    const recoveryAdvice = document.getElementById('ppRecoveryAdvice');

    if (r.is_defaulter) {
      statusBadge.className = "px-2.5 py-0.5 rounded text-[11px] font-bold badge-danger pulse-danger";
      statusBadge.textContent = "ATTENDANCE SHORTAGE (DEBARRED)";
      debarmentAlert.classList.remove('hidden');
      debarmentMsg.textContent = `Notice to Guardian: Your ward's current cumulative attendance has fallen to ${r.current_percentage}%, which is strictly below the university's 75% cutoff rule. Under academic clause 4.2, students with attendance shortage cannot appear for semester examinations.`;
      recoveryAdvice.textContent = `Prescribed Action: Your ward must attend the next ${r.classes_needed_to_reach_75} consecutive lectures without absence. Please ensure strict daily attendance compliance.`;
    } else {
      statusBadge.className = "px-2.5 py-0.5 rounded text-[11px] font-bold badge-success";
      statusBadge.textContent = "COMPLIANT / SATISFACTORY";
      debarmentAlert.classList.add('hidden');
    }

    document.getElementById('ppOverallAtt').textContent = `${r.current_percentage}%`;
    document.getElementById('ppOverallStatusText').textContent = r.is_defaulter ? "Below mandatory 75% cutoff" : "Satisfies university cutoff";
    document.getElementById('ppClassesNeeded').textContent = r.classes_needed_to_reach_75;
    document.getElementById('ppBunksAllowed').textContent = r.bunks_available_above_75;

    const ml = data.ml_prediction;
    document.getElementById('ppRiskTier').textContent = ml ? ml.risk_level : "Safe";
    document.getElementById('ppRiskScore').textContent = `Risk Probability: ${ml ? ml.risk_score : 12}%`;

    const attBody = document.getElementById('ppAttendanceTableBody');
    attBody.innerHTML = data.recovery_metrics.courses.map(c => `
      <tr class="hover:bg-slate-800/40 transition">
        <td class="px-5 py-3">
          <div class="font-bold text-white">${c.course_code}</div>
          <div class="text-[10px] text-slate-500">${c.course_name}</div>
        </td>
        <td class="px-4 py-3 text-center font-mono">${c.attended_classes} / ${c.total_classes}</td>
        <td class="px-4 py-3 text-center font-bold ${c.is_defaulter ? 'text-rose-400' : 'text-emerald-400'}">${c.current_percentage}%</td>
        <td class="px-4 py-3 text-center font-mono font-bold text-rose-400">${c.classes_needed_to_reach_75 > 0 ? c.classes_needed_to_reach_75 + ' Classes' : '-'}</td>
        <td class="px-4 py-3 text-center font-mono font-bold text-emerald-400">${c.bunks_available_above_75 > 0 ? c.bunks_available_above_75 + ' Bunks' : '0'}</td>
        <td class="px-4 py-3 text-center">
          <span class="px-2 py-0.5 rounded text-[10px] font-bold ${c.is_defaulter ? 'badge-danger' : 'badge-success'}">
            ${c.is_defaulter ? 'DEFAULTER' : 'ELIGIBLE'}
          </span>
        </td>
      </tr>
    `).join('');

    const marksBody = document.getElementById('ppMarksTableBody');
    marksBody.innerHTML = data.marks.map(m => `
      <tr class="hover:bg-slate-800/40 transition">
        <td class="px-5 py-3 font-bold text-white">${m.course_code}</td>
        <td class="px-4 py-3 text-slate-300">${m.assessment_type}</td>
        <td class="px-4 py-3 text-center font-mono">${m.marks_obtained}</td>
        <td class="px-4 py-3 text-center font-mono text-slate-500">${m.max_marks}</td>
        <td class="px-4 py-3 text-center font-bold ${m.percentage < 40 ? 'text-rose-400' : 'text-slate-200'}">${round1(m.percentage)}%</td>
        <td class="px-4 py-3 text-center">
          <span class="px-2 py-0.5 rounded text-[10px] font-bold ${m.percentage < 40 ? 'badge-danger' : 'badge-success'}">
            ${m.percentage < 40 ? 'FAIL / REMEDIAL' : 'PASS'}
          </span>
        </td>
      </tr>
    `).join('');

  } catch (err) {
    console.error("Error loading parent dashboard:", err);
  }
}

async function submitParentInquiry(event) {
  event.preventDefault();
  if (!state.parentDashboardData) return;
  const sId = state.parentDashboardData.student.id;
  const pName = state.currentUser.full_name;
  const type = document.getElementById('ppInquiryType').value;
  const msg = document.getElementById('ppInquiryMessage').value.trim();

  try {
    const res = await fetch('/api/parent/inquiry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: sId,
        parent_name: pName,
        inquiry_type: type,
        message: msg
      })
    });
    const data = await res.json();
    alert("Inquiry successfully delivered to the Faculty Mentor / HOD office!");
    document.getElementById('ppInquiryMessage').value = '';
  } catch (e) {
    alert("Error sending inquiry: " + e.message);
  }
}

// --- FACULTY DAILY ROLL-CALL MARKER ---
async function loadDailyAttendanceRoster() {
  const courseSel = document.getElementById('rollcallCourseSelect');
  if (!courseSel) return;
  
  if (state.courses.length > 0 && courseSel.children.length === 0) {
    courseSel.innerHTML = state.courses.map(c => `<option value="${c.id}">${c.code} - ${c.name}</option>`).join('');
  }

  const courseId = parseInt(courseSel.value) || (state.courses[0] ? state.courses[0].id : 1);
  rollcallState.courseId = courseId;

  const dateInput = document.getElementById('rollcallDate');
  if (!dateInput.value) {
    dateInput.value = new Date().toISOString().split('T')[0];
  }

  try {
    const res = await fetch(`/api/courses/${courseId}/analytics`);
    const data = await res.json();

    rollcallState.students = data.roster.map(r => ({
      id: r.student_id,
      roll_no: r.roll_no,
      full_name: r.full_name,
      section: r.section,
      current_att: r.attendance_pct,
      status: 'Present'
    }));

    renderRollCallRoster();
    await loadDailySessionsHistory();
  } catch (e) {
    console.error("Error loading rollcall roster:", e);
  }
}

function renderRollCallRoster() {
  const tbody = document.getElementById('rollcallRosterTableBody');
  if (!tbody) return;

  let pres = 0;
  let abs = 0;

  tbody.innerHTML = rollcallState.students.map(s => {
    if (s.status === 'Present') pres++;
    else if (s.status === 'Absent') abs++;

    return `
      <tr class="hover:bg-slate-800/40 transition">
        <td class="px-5 py-3 font-mono font-medium text-slate-300">${s.roll_no}</td>
        <td class="px-5 py-3 font-semibold text-white">${s.full_name}</td>
        <td class="px-4 py-3 text-slate-500">Sec ${s.section}</td>
        <td class="px-4 py-3 text-center font-bold ${s.current_att < 75 ? 'text-rose-400' : 'text-emerald-400'}">
          ${s.current_att}%
        </td>
        <td class="px-5 py-3 text-center">
          <div class="inline-flex rounded-lg bg-slate-900 border border-slate-700/80 p-0.5 space-x-1">
            <button type="button" onclick="setStudentRollStatus(${s.id}, 'Present')"
                    class="px-3 py-1 rounded text-xs font-bold transition ${s.status === 'Present' ? 'bg-emerald-600 text-white shadow' : 'text-slate-500 hover:text-white'}">
              Present
            </button>
            <button type="button" onclick="setStudentRollStatus(${s.id}, 'Absent')"
                    class="px-3 py-1 rounded text-xs font-bold transition ${s.status === 'Absent' ? 'bg-rose-600 text-white shadow' : 'text-slate-500 hover:text-white'}">
              Absent
            </button>
            <button type="button" onclick="setStudentRollStatus(${s.id}, 'Late')"
                    class="px-3 py-1 rounded text-xs font-bold transition ${s.status === 'Late' ? 'bg-amber-600 text-white shadow' : 'text-slate-500 hover:text-white'}">
              Late
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  document.getElementById('rollcallPresentCount').textContent = pres;
  document.getElementById('rollcallAbsentCount').textContent = abs;
}

function setStudentRollStatus(studentId, status) {
  const s = rollcallState.students.find(st => st.id === studentId);
  if (s) {
    s.status = status;
    renderRollCallRoster();
  }
}

function markAllStudents(status) {
  rollcallState.students.forEach(s => s.status = status);
  renderRollCallRoster();
}

async function submitDailyAttendance() {
  const btn = document.getElementById('btnSubmitRollCall');
  const courseId = rollcallState.courseId;
  const sDate = document.getElementById('rollcallDate').value;
  const period = document.getElementById('rollcallPeriod').value;
  const topic = document.getElementById('rollcallTopic').value.trim() || 'Classroom Lecture';

  if (!sDate) {
    alert("Please select a session date.");
    return;
  }

  btn.disabled = true;
  btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Saving Attendance...</span>`;

  try {
    const payload = {
      course_id: courseId,
      session_date: sDate,
      period_slot: period,
      topic_covered: topic,
      records: rollcallState.students.map(s => ({
        student_id: s.id,
        status: s.status
      }))
    };

    const res = await fetch('/api/attendance/daily/mark', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    alert(`Classroom Roll-Call successfully saved! ${data.records_marked} student records logged to database.`);

    const notice = document.getElementById('rollcallSuccessNotice');
    notice.classList.remove('hidden');
    notice.textContent = `✔ Session saved! ${data.records_marked} students marked (${data.defaulters_flagged} defaulters flagged).`;

    await refreshAllData();
    await loadDailySessionsHistory();

  } catch (e) {
    alert("Error submitting rollcall: " + e.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<i class="fa-solid fa-floppy-disk"></i> <span>Save & Record Attendance</span>`;
  }
}

async function loadDailySessionsHistory() {
  const tbody = document.getElementById('dailySessionsHistoryBody');
  if (!tbody) return;

  try {
    const res = await fetch('/api/attendance/daily/sessions');
    const sessions = await res.json();

    if (sessions.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-slate-500">No classroom sessions logged yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = sessions.slice(0, 10).map(sess => {
      const tot = (sess.present_count || 0) + (sess.absent_count || 0);
      const pct = tot > 0 ? round1((sess.present_count / tot) * 100) : 0;
      return `
        <tr class="hover:bg-slate-800/40 transition">
          <td class="px-5 py-3">
            <div class="font-bold text-white">${sess.course_code}</div>
            <div class="text-[10px] text-slate-500">${sess.course_name}</div>
          </td>
          <td class="px-4 py-3 text-slate-300">
            <div>${sess.session_date}</div>
            <div class="text-[10px] text-teal-400 font-medium">${sess.period_slot}</div>
          </td>
          <td class="px-5 py-3 text-slate-200">${sess.topic_covered}</td>
          <td class="px-4 py-3 text-center text-emerald-400 font-mono font-bold">${sess.present_count}</td>
          <td class="px-4 py-3 text-center text-rose-400 font-mono font-bold">${sess.absent_count}</td>
          <td class="px-4 py-3 text-center font-bold ${pct >= 75 ? 'text-emerald-400' : 'text-rose-400'}">${pct}%</td>
        </tr>
      `;
    }).join('');

  } catch (e) {
    console.error("Error loading session history:", e);
  }
}

// --- DATA FETCHING & REFRESH ---
async function refreshAllData() {
  if (!state.token) return;

  try {
    await Promise.all([
      loadStats(),
      loadStudents(),
      loadCourses(),
      loadNotices(),
      loadLeaves(),
      loadConfig()
    ]);
    renderOverviewWatchlist();

    if (state.currentRole === 'student') {
      loadStudentPersonalDashboard();
    } else if (state.currentRole === 'parent') {
      loadParentPersonalDashboard();
    } else if (state.currentRole === 'faculty') {
      loadDailyAttendanceRoster();
    }
  } catch (err) {
    console.error("Error refreshing data:", err);
  }
}

async function loadStats() {
  const res = await fetch('/api/stats/overview');
  const data = await res.json();
  state.stats = data;

  document.getElementById('kpiTotalStudents').textContent = data.total_students;
  document.getElementById('kpiDefaulters').textContent = data.defaulter_students;
  document.getElementById('kpiHighRisk').textContent = data.high_risk_students;
  document.getElementById('kpiAvgAtt').textContent = `${data.avg_attendance}%`;
  document.getElementById('kpiAvgMarks').textContent = `${data.avg_marks}%`;

  document.getElementById('legendHighRisk').textContent = data.high_risk_students;
  document.getElementById('legendModerateRisk').textContent = data.moderate_risk_students;
  document.getElementById('legendSafeRisk').textContent = data.safe_students;

  renderRiskDoughnut(data.high_risk_students, data.moderate_risk_students, data.safe_students);
}

async function loadStudents() {
  const res = await fetch('/api/students');
  const data = await res.json();
  state.students = data;
  renderStudentsTable(data);
  renderMLRiskTable(data);
  populateStudentSwitchers(data);
}

function populateStudentSwitchers(students) {
  if (!students || students.length === 0) return;
  
  const darkOptionsHtml = students.map(s => {
    const isDef = s.min_attendance < 75.0;
    const tag = isDef ? '⚠️ Defaulter' : '✓ Safe';
    return `<option value="${s.id}" class="bg-slate-900 text-slate-100" style="background-color: #0f172a; color: #f8fafc;">${s.roll_no} - ${s.full_name} (${s.section ? 'Sec ' + s.section : ''} • ${s.min_attendance}% • ${tag})</option>`;
  }).join('');

  const lightOptionsHtml = students.map(s => {
    const isDef = s.min_attendance < 75.0;
    const tag = isDef ? '⚠️ Defaulter' : '✓ Safe';
    return `<option value="${s.id}" class="bg-white text-slate-900" style="background-color: #ffffff; color: #0f172a;">${s.roll_no} - ${s.full_name} (${s.section ? 'Sec ' + s.section : ''} • ${s.min_attendance}% • ${tag})</option>`;
  }).join('');

  const darkSel = document.getElementById('allStudentSelect');
  if (darkSel) {
    darkSel.innerHTML = darkOptionsHtml;
    darkSel.value = String(state.activeStudentId || 1);
  }

  ['portalStudentDropdown', 'parentWardDropdown'].forEach(id => {
    const sel = document.getElementById(id);
    if (sel) {
      sel.innerHTML = lightOptionsHtml;
      sel.value = String(state.activeStudentId || 1);
    }
  });
}

function onStudentSwitcherChange(studentId) {
  const sid = parseInt(studentId) || 1;
  state.activeStudentId = sid;

  // Synchronize all dropdowns
  ['allStudentSelect', 'portalStudentDropdown', 'parentWardDropdown'].forEach(id => {
    const sel = document.getElementById(id);
    if (sel && String(sel.value) !== String(sid)) sel.value = String(sid);
  });

  const activeTab = document.querySelector('.tab-pane:not(.hidden)');
  const activeTabId = activeTab ? activeTab.id : '';

  if (activeTabId === 'tab-parent-portal') {
    loadParentPersonalDashboard(sid);
  } else if (activeTabId === 'tab-student-portal') {
    loadStudentPersonalDashboard(sid);
  } else {
    // If switched from header on any other tab, jump straight to Student Portal for full transparency
    switchTab('tab-student-portal');
    loadStudentPersonalDashboard(sid);
  }

  // Reload AI Copilot snapshot for this student
  loadStudentCopilotSnapshot(sid);
}

function viewStudentPortalFromModal() {
  const sid = state.currentModalStudentId || 1;
  closeStudentModal();
  switchTab('tab-student-portal');
  onStudentSwitcherChange(sid);
}

async function loadCourses() {
  const res = await fetch('/api/courses');
  const data = await res.json();
  state.courses = data;

  const dropdown = document.getElementById('courseSelectDropdown');
  if (dropdown) {
    dropdown.innerHTML = data.map(c => `<option value="${c.id}">${c.code} - ${c.name}</option>`).join('');
    if (data.length > 0) {
      loadCourseDetails(data[0].id);
    }
  }

  const rollcallSel = document.getElementById('rollcallCourseSelect');
  if (rollcallSel && rollcallSel.children.length === 0) {
    rollcallSel.innerHTML = data.map(c => `<option value="${c.id}">${c.code} - ${c.name}</option>`).join('');
  }

  renderCourseAttendanceBarChart(data);
}

async function loadNotices() {
  const res = await fetch('/api/notices');
  const data = await res.json();
  state.notices = data;
  renderNotices(data);
}

async function loadLeaves() {
  const res = await fetch('/api/leaves');
  const data = await res.json();
  state.leaves = data;
  renderLeavesTable(data);
}

async function loadConfig() {
  const res = await fetch('/api/config');
  const data = await res.json();
  const map = {};
  data.forEach(c => map[c.key] = c.value);

  if (map.college_name) {
    document.getElementById('collegeNameTitle').textContent = map.college_name;
    document.getElementById('cfgCollegeName').value = map.college_name;
  }
  if (map.attendance_threshold) {
    document.getElementById('cfgAttThreshold').value = map.attendance_threshold;
  }
  if (map.pass_marks_threshold) {
    document.getElementById('cfgPassThreshold').value = map.pass_marks_threshold;
  }
}

// --- TAB SWITCHING ---
function switchTab(tabId, options = {}) {
  document.querySelectorAll('.tab-pane').forEach(el => el.classList.add('hidden'));
  document.querySelectorAll('.nav-tab').forEach(el => el.classList.remove('active'));

  const activePane = document.getElementById(tabId);
  if (activePane) activePane.classList.remove('hidden');

  const activeNav = document.getElementById(`nav-${tabId}`);
  if (activeNav) activeNav.classList.add('active');

  if (tabId === 'tab-students' && options.defaulters) {
    const cb = document.getElementById('studentDefaulterOnly');
    if (cb) {
      cb.checked = true;
      filterStudents();
    }
  }

  if (tabId === 'tab-daily-attendance') {
    loadDailyAttendanceRoster();
  }
  if (tabId === 'tab-alerts') {
    loadAlertsHub();
  }
  if (tabId === 'tab-exam-center') {
    loadExamCenter();
  }
  if (tabId === 'tab-ml') {
    loadMLBenchmark();
  }
  if (tabId === 'tab-settings') {
    loadFacultySettingsList();
  }
  if (tabId === 'tab-syllabus') {
    loadSyllabusOverview();
  }
  if (tabId === 'tab-parent-verification') {
    loadAdminParentVerification();
  }
  if (tabId === 'tab-verified-contacts') {
    loadTeacherVerifiedContacts();
  }
}

// --- FACULTY & TEACHER MANAGEMENT ---
async function loadFacultySettingsList() {
  const tbody = document.getElementById('facultySettingsTableBody');
  if (!tbody) return;

  try {
    const res = await fetch('/api/faculty');
    const data = await res.json();
    state.facultyList = data;

    if (data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-slate-500">No faculty records found.</td></tr>`;
      return;
    }

    tbody.innerHTML = data.map(f => {
      const isDean = f.role === 'admin';
      const roleBadge = isDean 
        ? `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">Dean / Administrator</span>`
        : `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-500/20 text-teal-300 border border-teal-500/30">Faculty / Professor</span>`;

      return `
        <tr class="hover:bg-slate-800/40 transition">
          <td class="px-5 py-3 font-semibold text-white flex items-center space-x-2">
            <span class="w-7 h-7 rounded-lg bg-teal-600/20 text-teal-400 flex items-center justify-center text-xs font-bold">
              <i class="fa-solid fa-user-tie"></i>
            </span>
            <span>${f.full_name}</span>
          </td>
          <td class="px-4 py-3">${roleBadge}</td>
          <td class="px-4 py-3 text-slate-300">${f.department || 'General'}</td>
          <td class="px-4 py-3 font-mono text-[11px] text-slate-500">${f.email}</td>
          <td class="px-5 py-3 text-slate-300 text-xs">${f.assigned_courses || 'Department Administration'}</td>
          <td class="px-4 py-3 text-right">
            <button onclick="openEditFacultyModal(${f.id})" class="px-3 py-1 rounded-lg bg-teal-600/20 text-teal-300 hover:bg-teal-600/30 font-medium text-xs flex items-center space-x-1 ml-auto">
              <i class="fa-solid fa-pen-to-square"></i>
              <span>Edit</span>
            </button>
          </td>
        </tr>
      `;
    }).join('');
  } catch (e) {
    console.error("Error loading faculty list:", e);
  }
}

function openEditFacultyModal(facultyId) {
  const f = (state.facultyList || []).find(m => m.id === facultyId);
  if (!f) return;

  document.getElementById('editFacultyId').value = f.id;
  document.getElementById('editFacultyFullName').value = f.full_name;
  document.getElementById('editFacultyDept').value = f.department || '';
  document.getElementById('editFacultyEmail').value = f.email;

  document.getElementById('editFacultyModal').classList.remove('hidden');
}

function closeEditFacultyModal() {
  document.getElementById('editFacultyModal').classList.add('hidden');
}

async function saveFacultyProfile() {
  const fid = document.getElementById('editFacultyId').value;
  if (!fid) return;

  const payload = {
    full_name: document.getElementById('editFacultyFullName').value.trim(),
    department: document.getElementById('editFacultyDept').value.trim(),
    email: document.getElementById('editFacultyEmail').value.trim()
  };

  try {
    const res = await fetch(`/api/faculty/${fid}/update`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const err = await res.json();
      alert("Error updating faculty: " + (err.detail || "Unknown error"));
      return;
    }

    alert(`Faculty profile updated to "${payload.full_name}"! Associated courses updated.`);
    closeEditFacultyModal();
    await loadFacultySettingsList();
    await loadCourses();
  } catch (e) {
    alert("Error saving faculty profile: " + e.message);
  }
}

// --- CHARTS IMPLEMENTATION ---
function renderRiskDoughnut(high, mod, safe) {
  const ctx = document.getElementById('riskDoughnutChart');
  if (!ctx) return;

  if (state.charts.riskDoughnut) {
    state.charts.riskDoughnut.destroy();
  }

  state.charts.riskDoughnut = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['High Risk', 'Moderate Risk', 'Safe / On Track'],
      datasets: [{
        data: [high, mod, safe],
        backgroundColor: ['#ef4444', '#f59e0b', '#10b981'],
        borderColor: '#0f172a',
        borderWidth: 3,
        hoverOffset: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ${ctx.label}: ${ctx.raw} Students`
          }
        }
      },
      cutout: '72%'
    }
  });
}

function renderCourseAttendanceBarChart(courses) {
  const ctx = document.getElementById('courseAttendanceChart');
  if (!ctx) return;

  if (state.charts.courseAttBar) {
    state.charts.courseAttBar.destroy();
  }

  const labels = courses.map(c => c.code);
  const avgAtt = courses.map(c => c.avg_attendance);
  const defaulters = courses.map(c => c.defaulters_count);

  state.charts.courseAttBar = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [
        {
          label: 'Class Avg Attendance %',
          data: avgAtt,
          backgroundColor: 'rgba(59, 130, 246, 0.75)',
          borderRadius: 6,
          order: 2
        },
        {
          label: 'Defaulters (<75%)',
          data: defaulters,
          type: 'line',
          borderColor: '#f87171',
          backgroundColor: '#ef4444',
          borderWidth: 2.5,
          pointRadius: 4,
          pointBackgroundColor: '#ef4444',
          order: 1,
          yAxisID: 'y1'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          labels: { color: '#94a3b8', font: { size: 11, family: 'Inter' } }
        }
      },
      scales: {
        x: {
          ticks: { color: '#94a3b8', font: { size: 10 } },
          grid: { color: 'rgba(255, 255, 255, 0.05)' }
        },
        y: {
          min: 40,
          max: 100,
          ticks: { color: '#94a3b8', callback: v => v + '%' },
          grid: { color: 'rgba(255, 255, 255, 0.05)' }
        },
        y1: {
          position: 'right',
          min: 0,
          max: 15,
          grid: { drawOnChartArea: false },
          ticks: { color: '#f87171', stepSize: 2 }
        }
      }
    }
  });
}

// --- COURSE DETAILS & ANALYTICS ---
async function loadCourseDetails(courseId) {
  try {
    const res = await fetch(`/api/courses/${courseId}/analytics`);
    const data = await res.json();
    
    document.getElementById('cDetailCodeName').textContent = `${data.course.code} - ${data.course.name}`;
    document.getElementById('cDetailFaculty').textContent = `Faculty: ${data.course.faculty_name || 'Department Chair'}`;
    document.getElementById('cDetailAvgAtt').textContent = `${round1(data.attendance_stats.avg_att)}%`;
    document.getElementById('cDetailEnrolled').textContent = data.attendance_stats.total;
    document.getElementById('cDetailDefaulters').textContent = data.attendance_stats.below_75;

    const passRate = data.marks_stats.avg_marks ? round1(100 - (data.marks_stats.fail_count / Math.max(1, data.attendance_stats.total) * 100)) : 100;
    document.getElementById('cDetailPassRate').textContent = `${passRate}%`;

    renderCourseBracketCharts(data);

    const tbody = document.getElementById('courseRosterBody');
    tbody.innerHTML = data.roster.map(r => {
      const isDefaulter = r.attendance_pct < 75.0;
      return `
        <tr class="hover:bg-slate-800/40 transition">
          <td class="px-5 py-3 font-mono font-medium text-slate-300">${r.roll_no}</td>
          <td class="px-5 py-3 font-semibold text-white">
            <button onclick="openStudentModal(${r.student_id})" class="hover:text-indigo-400 text-left">${r.full_name}</button>
          </td>
          <td class="px-4 py-3 text-slate-500">${r.section}</td>
          <td class="px-4 py-3 text-center text-slate-300">${r.total_classes}</td>
          <td class="px-4 py-3 text-center text-slate-300">${r.attended_classes}</td>
          <td class="px-4 py-3 text-center font-bold ${isDefaulter ? 'text-rose-400' : 'text-emerald-400'}">
            ${r.attendance_pct}%
          </td>
          <td class="px-4 py-3 text-center">
            <span class="px-2 py-0.5 rounded text-[11px] font-bold ${isDefaulter ? 'badge-danger' : 'badge-success'}">
              ${isDefaulter ? 'DEFAULTER' : 'ELIGIBLE'}
            </span>
          </td>
          <td class="px-4 py-3 text-center text-slate-200 font-medium">${r.marks_avg_pct}%</td>
        </tr>
      `;
    }).join('');

  } catch (err) {
    console.error("Failed to load course details:", err);
  }
}

function renderCourseBracketCharts(data) {
  const ctxAtt = document.getElementById('courseAttDistChart');
  if (ctxAtt) {
    if (state.charts.courseAttBracket) state.charts.courseAttBracket.destroy();
    state.charts.courseAttBracket = new Chart(ctxAtt, {
      type: 'pie',
      data: {
        labels: ['< 75% (Shortage)', '75% - 85% (Safe)', '>= 85% (Distinction)'],
        datasets: [{
          data: [
            data.attendance_stats.below_75,
            data.attendance_stats.between_75_85,
            data.attendance_stats.above_85
          ],
          backgroundColor: ['#ef4444', '#f59e0b', '#10b981'],
          borderColor: '#0f172a',
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { color: '#94a3b8', font: { size: 10 } } }
        }
      }
    });
  }

  const ctxMarks = document.getElementById('courseMarksDistChart');
  if (ctxMarks) {
    if (state.charts.courseMarksBracket) state.charts.courseMarksBracket.destroy();
    state.charts.courseMarksBracket = new Chart(ctxMarks, {
      type: 'bar',
      data: {
        labels: ['< 40% (Fail)', '40% - 60% (Pass)', '60% - 80% (First)', '>= 80% (Dist)'],
        datasets: [{
          label: 'Students Count',
          data: [
            data.marks_stats.fail_count,
            data.marks_stats.grade_second,
            data.marks_stats.grade_first,
            data.marks_stats.grade_distinction
          ],
          backgroundColor: ['#ef4444', '#f59e0b', '#3b82f6', '#10b981'],
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: '#94a3b8', font: { size: 10 } }, grid: { display: false } },
          y: { ticks: { color: '#94a3b8', stepSize: 5 }, grid: { color: 'rgba(255, 255, 255, 0.05)' } }
        }
      }
    });
  }
}

// --- RENDER STUDENTS DIRECTORY ---
function renderStudentsTable(students) {
  const tbody = document.getElementById('studentDirectoryBody');
  if (!tbody) return;

  if (students.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center py-8 text-slate-500">No matching students found.</td></tr>`;
    return;
  }

  tbody.innerHTML = students.map(s => {
    const isDefaulter = s.min_attendance < 75.0;
    const riskBadge = getRiskBadgeHtml(s.risk_level);

    return `
      <tr class="hover:bg-slate-800/40 transition">
        <td class="px-5 py-3 font-mono font-medium text-slate-300">${s.roll_no}</td>
        <td class="px-5 py-3 font-semibold text-white">
          <button onclick="openStudentModal(${s.id})" class="hover:text-indigo-400 text-left flex items-center space-x-2">
            <span>${s.full_name}</span>
          </button>
        </td>
        <td class="px-4 py-3 text-slate-500">Sec ${s.section}</td>
        <td class="px-4 py-3 text-center font-medium ${s.avg_attendance < 75 ? 'text-rose-400 font-bold' : 'text-slate-200'}">
          ${s.avg_attendance}%
        </td>
        <td class="px-4 py-3 text-center font-bold ${isDefaulter ? 'text-rose-400' : 'text-emerald-400'}">
          ${s.min_attendance}%
        </td>
        <td class="px-4 py-3 text-center">
          ${riskBadge}
        </td>
        <td class="px-5 py-3 text-slate-300 max-w-xs truncate" title="${s.primary_reason}">
          ${s.primary_reason}
        </td>
        <td class="px-5 py-3 text-right">
          <div class="flex items-center justify-end space-x-2">
            <button onclick="openStudentModal(${s.id})" class="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium transition">
              Dossier
            </button>
            <a href="/api/reports/student/${s.id}/pdf" target="_blank" class="p-1 rounded text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition" title="Download PDF Grade Card">
              <i class="fa-solid fa-file-pdf"></i>
            </a>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function filterStudents() {
  const search = document.getElementById('studentSearchInput').value.toLowerCase().trim();
  const risk = document.getElementById('studentRiskFilter').value;
  const secEl = document.getElementById('studentSectionFilter');
  const section = secEl ? secEl.value.trim().toUpperCase() : '';
  const defaulter = document.getElementById('studentDefaulterOnly').checked;

  const filtered = state.students.filter(s => {
    const matchesSearch = s.full_name.toLowerCase().includes(search) || 
                          s.roll_no.toLowerCase().includes(search) ||
                          (s.register_no && s.register_no.toLowerCase().includes(search));
    const matchesRisk = !risk || s.risk_level === risk;
    const matchesSection = !section || (s.section && s.section.toUpperCase() === section);
    const matchesDefaulter = !defaulter || s.min_attendance < 75.0;
    return matchesSearch && matchesRisk && matchesSection && matchesDefaulter;
  });

  renderStudentsTable(filtered);
}

// --- WATCHLIST ON OVERVIEW ---
function renderOverviewWatchlist() {
  const tbody = document.getElementById('overviewWatchlistBody');
  if (!tbody) return;

  const highRiskStudents = state.students
    .filter(s => s.min_attendance < 75.0 || s.risk_level === 'High Risk')
    .slice(0, 8);

  tbody.innerHTML = highRiskStudents.map(s => {
    return `
      <tr class="hover:bg-slate-800/40 transition">
        <td class="px-5 py-3">
          <div class="font-bold text-white">${s.full_name}</div>
          <div class="text-[10px] font-mono text-slate-500">${s.roll_no}</div>
        </td>
        <td class="px-4 py-3 text-slate-500">CSE - Sec ${s.section}</td>
        <td class="px-4 py-3 text-center font-bold ${s.avg_attendance < 75 ? 'text-rose-400' : 'text-slate-300'}">${s.avg_attendance}%</td>
        <td class="px-4 py-3 text-center font-bold text-rose-400">${s.min_attendance}%</td>
        <td class="px-4 py-3 text-center">${getRiskBadgeHtml(s.risk_level)}</td>
        <td class="px-5 py-3 text-slate-300 text-xs">${s.primary_reason}</td>
        <td class="px-4 py-3 text-right">
          <button onclick="openStudentModal(${s.id})" class="px-2.5 py-1 rounded-lg bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600/30 font-medium">
            Intervene
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

// --- ML RISK TABLE ---
function renderMLRiskTable(students) {
  const tbody = document.getElementById('mlRiskTableBody');
  if (!tbody) return;

  tbody.innerHTML = students.map(s => {
    return `
      <tr class="hover:bg-slate-800/40 transition">
        <td class="px-5 py-3 font-mono font-medium text-slate-300">${s.roll_no}</td>
        <td class="px-5 py-3 font-semibold text-white">
          <button onclick="openStudentModal(${s.id})" class="hover:text-purple-400 text-left">${s.full_name}</button>
        </td>
        <td class="px-4 py-3 text-center">${getRiskBadgeHtml(s.risk_level)}</td>
        <td class="px-4 py-3 text-center font-bold font-mono ${s.risk_score >= 60 ? 'text-rose-400' : (s.risk_score >= 35 ? 'text-amber-400' : 'text-emerald-400')}">
          ${s.risk_score}%
        </td>
        <td class="px-5 py-3 text-slate-300 text-xs">${s.primary_reason}</td>
        <td class="px-5 py-3 text-xs text-slate-500">Schedule mentor session & deficiency note</td>
        <td class="px-4 py-3 text-center">
          <button onclick="openXaiModal(${s.id})" class="px-2.5 py-1 rounded bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/30 text-xs font-bold transition flex items-center justify-center space-x-1 mx-auto">
            <i class="fa-solid fa-brain"></i>
            <span>XAI Explain</span>
          </button>
        </td>
        <td class="px-4 py-3 text-right">
          <a href="/api/reports/student/${s.id}/pdf" target="_blank" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-rose-400 text-xs font-semibold">
            <i class="fa-solid fa-file-pdf"></i> Report
          </a>
        </td>
      </tr>
    `;
  }).join('');
}

// --- STUDENT DOSSIER MODAL WITH SMART CALCULATOR ---
async function openStudentModal(studentId) {
  try {
    state.currentModalStudentId = studentId;
    const res = await fetch(`/api/students/${studentId}`);
    const data = await res.json();
    const s = data.student;
    const ml = data.ml_prediction;

    document.getElementById('modalStudentName').textContent = s.full_name;
    document.getElementById('modalStudentRollReg').textContent = `Roll: ${s.roll_no} | Register: ${s.register_no} | Batch: ${s.batch_year}`;
    document.getElementById('modalDownloadPdfBtn').href = `/api/reports/student/${s.id}/pdf`;

    document.getElementById('modalStudentDept').textContent = s.department;
    document.getElementById('modalStudentSem').textContent = `Semester ${s.semester} - Section ${s.section}`;
    document.getElementById('modalStudentEmail').textContent = s.email;
    document.getElementById('modalStudentPhone').textContent = s.phone || 'N/A';
    document.getElementById('modalStudentParent').textContent = s.parent_name || 'N/A';
    document.getElementById('modalStudentParentPhone').textContent = s.parent_phone || 'N/A';

    const banner = document.getElementById('modalRiskBanner');
    const icon = document.getElementById('modalRiskIcon');
    const title = document.getElementById('modalRiskTitle');
    const reason = document.getElementById('modalRiskReason');
    const action = document.getElementById('modalRiskAction');

    if (ml && ml.risk_level === 'High Risk') {
      banner.className = "p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 flex items-start space-x-3";
      icon.innerHTML = `<i class="fa-solid fa-triangle-exclamation text-rose-400"></i>`;
      title.className = "font-bold text-sm text-rose-400";
      title.textContent = `CRITICAL ACADEMIC RISK DETECTED (${ml.risk_score}% Risk Index)`;
      reason.textContent = `Diagnostic: ${ml.primary_reason} | Factors: ${ml.contributing_factors}`;
      action.className = "mt-1.5 font-medium text-rose-300";
      action.textContent = `Prescribed Intervention: ${ml.recommended_action}`;
    } else if (ml && ml.risk_level === 'Moderate Risk') {
      banner.className = "p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 flex items-start space-x-3";
      icon.innerHTML = `<i class="fa-solid fa-circle-exclamation text-amber-400"></i>`;
      title.className = "font-bold text-sm text-amber-400";
      title.textContent = `MODERATE ATTENTION REQUIRED (${ml.risk_score}% Risk Index)`;
      reason.textContent = `Diagnostic: ${ml.primary_reason}`;
      action.className = "mt-1.5 font-medium text-amber-300";
      action.textContent = `Prescribed Intervention: ${ml.recommended_action}`;
    } else {
      banner.className = "p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 flex items-start space-x-3";
      icon.innerHTML = `<i class="fa-solid fa-circle-check text-emerald-400"></i>`;
      title.className = "font-bold text-sm text-emerald-400";
      title.textContent = `STUDENT IS ON TRACK & SATISFACTORY`;
      reason.textContent = `Satisfying 75% attendance threshold across all subjects with passing scores.`;
      action.className = "mt-1.5 font-medium text-emerald-300";
      action.textContent = `Recommendation: Continue standard academic progression.`;
    }

    const attTbody = document.getElementById('modalAttendanceTableBody');
    attTbody.innerHTML = data.attendance.map(a => {
      const isShort = a.percentage < 75.0;
      return `
        <tr class="hover:bg-slate-900/50">
          <td class="px-4 py-2.5">
            <div class="font-bold text-white">${a.course_code}</div>
            <div class="text-[10px] text-slate-500">${a.course_name}</div>
          </td>
          <td class="px-3 py-2.5 text-center text-slate-300">${a.total_classes}</td>
          <td class="px-3 py-2.5 text-center text-slate-300">${a.attended_classes}</td>
          <td class="px-4 py-2.5 text-center font-bold ${isShort ? 'text-rose-400' : 'text-emerald-400'}">
            ${a.percentage}%
          </td>
          <td class="px-4 py-2.5">
            <span class="px-2 py-0.5 rounded text-[10px] font-bold ${isShort ? 'badge-danger' : 'badge-success'}">
              ${isShort ? 'DEFAULTER (FLAGGED)' : 'COMPLIANT'}
            </span>
          </td>
        </tr>
      `;
    }).join('');

    const marksTbody = document.getElementById('modalMarksTableBody');
    marksTbody.innerHTML = data.marks.map(m => {
      const isFail = m.percentage < 40.0;
      return `
        <tr class="hover:bg-slate-900/50">
          <td class="px-4 py-2.5 font-bold text-white">${m.course_code}</td>
          <td class="px-3 py-2.5 text-slate-300">${m.assessment_type}</td>
          <td class="px-3 py-2.5 text-center font-mono text-slate-200">${m.marks_obtained} / ${m.max_marks}</td>
          <td class="px-4 py-2.5 text-center font-bold ${isFail ? 'text-rose-400' : 'text-slate-200'}">
            ${round1(m.percentage)}%
          </td>
          <td class="px-4 py-2.5">
            <span class="px-2 py-0.5 rounded text-[10px] font-bold ${isFail ? 'badge-danger' : 'badge-success'}">
              ${isFail ? 'FAIL (REMEDIAL NEEDED)' : 'PASSED'}
            </span>
          </td>
        </tr>
      `;
    }).join('');

    // Course Assignments & Submissions in Dossier
    const assignTbody = document.getElementById('modalAssignmentsTableBody');
    const assignBadge = document.getElementById('modalAssignmentsSummaryBadge');
    if (assignTbody && data.assignments) {
      let pendingCount = 0;
      assignTbody.innerHTML = data.assignments.map(a => {
        const isSubmitted = a.submission_status === 'Submitted';
        if (!isSubmitted) pendingCount++;
        return `
          <tr class="hover:bg-slate-900/50">
            <td class="px-4 py-2.5 font-bold text-white">${a.course_code}</td>
            <td class="px-4 py-2.5 text-slate-200">
              <div class="font-semibold text-white">${a.title}</div>
              <div class="text-[10px] text-slate-500">${a.course_name}</div>
            </td>
            <td class="px-3 py-2.5 text-center font-mono text-slate-300">${a.due_date}</td>
            <td class="px-3 py-2.5 text-center font-mono text-slate-500">${a.max_marks}</td>
            <td class="px-3 py-2.5 text-center">
              <span class="px-2 py-0.5 rounded text-[10px] font-bold ${isSubmitted ? 'badge-success' : 'badge-danger'}">
                ${isSubmitted ? 'SUBMITTED' : 'PENDING'}
              </span>
            </td>
            <td class="px-4 py-2.5 text-center font-mono ${a.marks_awarded != null ? 'text-emerald-400 font-bold' : 'text-slate-500'}">
              ${a.marks_awarded != null ? a.marks_awarded : '-'}
            </td>
          </tr>
        `;
      }).join('');
      if (assignBadge) {
        assignBadge.textContent = `${data.assignments.length} Coursework Assignments • ${pendingCount} Pending`;
        assignBadge.className = pendingCount > 0 ? "text-[11px] text-amber-400 font-semibold" : "text-[11px] text-emerald-400 font-semibold";
      }
    }

    // Pre-populate inline student editor form
    const editName = document.getElementById('editStudentName');
    if (editName) {
      editName.value = s.full_name || '';
      document.getElementById('editStudentRoll').value = s.roll_no || '';
      document.getElementById('editStudentSection').value = s.section || 'A';
      document.getElementById('editStudentDept').value = s.department || '';
      document.getElementById('editStudentEmail').value = s.email || '';
      document.getElementById('editStudentPhone').value = s.phone || '';
      document.getElementById('editStudentParent').value = s.parent_name || '';
      document.getElementById('editStudentParentPhone').value = s.parent_phone || '';
      
      const drawer = document.getElementById('studentEditDrawer');
      if (drawer) drawer.classList.add('hidden');
      const label = document.getElementById('btnEditStudentLabel');
      if (label) label.textContent = "Edit Profile";
    }

    document.getElementById('studentDossierModal').classList.remove('hidden');

  } catch (err) {
    console.error("Error opening student dossier:", err);
  }
}

function toggleEditStudentDrawer() {
  const drawer = document.getElementById('studentEditDrawer');
  const label = document.getElementById('btnEditStudentLabel');
  if (!drawer) return;
  drawer.classList.toggle('hidden');
  if (label) {
    label.textContent = drawer.classList.contains('hidden') ? "Edit Profile" : "Close Editor";
  }
}

async function saveStudentProfile() {
  const sid = state.currentModalStudentId;
  if (!sid) return;

  const payload = {
    full_name: document.getElementById('editStudentName').value.trim(),
    roll_no: document.getElementById('editStudentRoll').value.trim().toUpperCase(),
    section: document.getElementById('editStudentSection').value,
    department: document.getElementById('editStudentDept').value.trim(),
    email: document.getElementById('editStudentEmail').value.trim(),
    phone: document.getElementById('editStudentPhone').value.trim(),
    parent_name: document.getElementById('editStudentParent').value.trim(),
    parent_phone: document.getElementById('editStudentParentPhone').value.trim()
  };

  try {
    const res = await fetch(`/api/students/${sid}/update`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const err = await res.json();
      alert("Failed to update student: " + (err.detail || "Unknown error"));
      return;
    }

    alert(`Student profile for "${payload.full_name}" (${payload.roll_no}) updated successfully!`);
    toggleEditStudentDrawer();
    
    // Refresh modal, tables & student switchers
    await openStudentModal(sid);
    await loadStudents();
    if (state.activeStudentId === sid) {
      await loadStudentPersonalDashboard(sid);
    }
  } catch (e) {
    alert("Error updating student: " + e.message);
  }
}

function closeStudentModal() {
  document.getElementById('studentDossierModal').classList.add('hidden');
}

// --- FILE DRAG & DROP & UPLOAD LOGIC ---
function setupDropzone(dropzoneId, inputId, labelId, btnId) {
  const dropzone = document.getElementById(dropzoneId);
  const input = document.getElementById(inputId);

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('drag-active');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('drag-active');
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('drag-active');
    if (e.dataTransfer.files.length > 0) {
      input.files = e.dataTransfer.files;
      handleFileSelected(input, labelId, btnId);
    }
  });
}

function handleFileSelected(input, labelId, btnId) {
  if (input.files.length > 0) {
    const file = input.files[0];
    const lbl = document.getElementById(labelId);
    lbl.textContent = `Selected: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
    lbl.classList.remove('hidden');
    document.getElementById(btnId).disabled = false;
  }
}

async function uploadFile(type) {
  const isAtt = type === 'attendance';
  const input = document.getElementById(isAtt ? 'fileInputAttendance' : 'fileInputMarks');
  const btn = document.getElementById(isAtt ? 'btnUploadAttendance' : 'btnUploadMarks');

  if (!input.files || input.files.length === 0) return;

  const file = input.files[0];
  const formData = new FormData();
  formData.append('file', file);

  btn.disabled = true;
  btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Processing...</span>`;

  try {
    const endpoint = isAtt ? '/api/upload/attendance' : '/api/upload/marks';
    const res = await fetch(endpoint, {
      method: 'POST',
      body: formData
    });

    const result = await res.json();
    renderUploadFeedback(result, type);
    await refreshAllData();

  } catch (err) {
    alert("Upload failed: " + err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<i class="fa-solid fa-bolt"></i> <span>Process ${isAtt ? 'Attendance' : 'Marks'} File</span>`;
  }
}

function renderUploadFeedback(result, type) {
  const panel = document.getElementById('uploadFeedbackPanel');
  const content = document.getElementById('uploadFeedbackContent');
  panel.classList.remove('hidden');

  let html = `
    <div class="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-400 font-medium">
      Successfully parsed and stored <b>${result.successful_records}</b> of <b>${result.total_rows}</b> records.
    </div>
  `;

  if (result.flagged_records && result.flagged_records.length > 0) {
    html += `
      <div class="mt-3">
        <div class="font-bold text-rose-400 mb-1 flex items-center space-x-1">
          <i class="fa-solid fa-triangle-exclamation"></i>
          <span>AUTOMATICALLY FLAGGED STUDENTS (${result.flagged_records.length}):</span>
        </div>
        <div class="space-y-1.5 max-h-48 overflow-y-auto">
          ${result.flagged_records.map(f => `
            <div class="p-2 rounded bg-rose-500/10 border border-rose-500/20 text-rose-300 flex items-center justify-between">
              <div>
                <b>${f.roll_no} - ${f.student_name}</b>: ${f.reason} (${f.course_code})
              </div>
              <button onclick="openStudentModal(${f.student_id})" class="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-[10px] font-bold">
                Inspect
              </button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  if (result.errors && result.errors.length > 0) {
    html += `
      <div class="mt-3 p-3 bg-slate-900 border border-amber-500/30 rounded-xl text-amber-300">
        <div class="font-bold mb-1">Warnings / Skipped Rows:</div>
        <ul class="list-disc pl-4 space-y-0.5">
          ${result.errors.slice(0, 5).map(e => `<li>${e}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  content.innerHTML = html;
}

// --- ML RETRAIN ---
async function retrainMLModel() {
  const btn = event.target;
  const original = btn.innerHTML;
  btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Retraining...</span>`;
  btn.disabled = true;

  try {
    const res = await fetch('/api/ml/retrain', { method: 'POST' });
    const data = await res.json();
    alert(`Scikit-Learn Logistic Regression model retrained! Evaluated ${data.students_updated} active student records.`);
    await refreshAllData();
  } catch (err) {
    alert("Retrain failed: " + err.message);
  } finally {
    btn.innerHTML = original;
    btn.disabled = false;
  }
}

// --- LEAVES PORTAL ---
function renderLeavesTable(leaves) {
  const tbody = document.getElementById('leavesTableBody');
  if (!tbody) return;

  if (leaves.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center py-6 text-slate-500">No leave applications recorded.</td></tr>`;
    return;
  }

  tbody.innerHTML = leaves.map(l => {
    let statusBadge = '';
    if (l.status === 'Approved') statusBadge = `<span class="badge-success px-2 py-0.5 rounded text-[10px] font-bold">APPROVED</span>`;
    else if (l.status === 'Rejected') statusBadge = `<span class="badge-danger px-2 py-0.5 rounded text-[10px] font-bold">REJECTED</span>`;
    else statusBadge = `<span class="badge-warning px-2 py-0.5 rounded text-[10px] font-bold">PENDING</span>`;

    const canReview = (state.currentRole === 'faculty' || state.currentRole === 'admin') && l.status === 'Pending';

    return `
      <tr class="hover:bg-slate-800/40 transition">
        <td class="px-5 py-3.5">
          <div class="font-bold text-white">${l.student_name}</div>
          <div class="text-[10px] font-mono text-slate-500">${l.roll_no} • Sec ${l.section}</div>
        </td>
        <td class="px-4 py-3.5 text-slate-300 font-medium">${l.leave_type}</td>
        <td class="px-4 py-3.5 text-slate-500 text-[11px]">${l.start_date} to ${l.end_date}</td>
        <td class="px-5 py-3.5 text-slate-300 max-w-xs truncate" title="${l.reason}">${l.reason}</td>
        <td class="px-4 py-3.5 text-center">${statusBadge}</td>
        <td class="px-4 py-3.5 text-slate-500 text-xs">${l.reviewed_by || '-'}</td>
        <td class="px-5 py-3.5 text-right">
          ${canReview ? `
            <div class="flex items-center justify-end space-x-1.5">
              <button onclick="reviewLeave(${l.id}, 'Approved')" class="px-2 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 rounded text-[11px] font-semibold">
                Approve
              </button>
              <button onclick="reviewLeave(${l.id}, 'Rejected')" class="px-2 py-1 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 rounded text-[11px] font-semibold">
                Reject
              </button>
            </div>
          ` : `<span class="text-xs text-slate-500 font-medium">${l.status}</span>`}
        </td>
      </tr>
    `;
  }).join('');
}

function openApplyLeaveModal() {
  if (state.currentUser && state.currentUser.roll_no) {
    document.getElementById('leaveRollNo').value = state.currentUser.roll_no;
  }
  document.getElementById('applyLeaveModal').classList.remove('hidden');
}

function closeApplyLeaveModal() {
  document.getElementById('applyLeaveModal').classList.add('hidden');
}

async function submitLeaveApplication() {
  const roll = document.getElementById('leaveRollNo').value.trim().toUpperCase();
  const type = document.getElementById('leaveTypeSelect').value;
  const start = document.getElementById('leaveStartDate').value;
  const end = document.getElementById('leaveEndDate').value;
  const reason = document.getElementById('leaveReason').value.trim();

  if (!roll || !start || !end || !reason) {
    alert("Please complete all required leave application fields.");
    return;
  }

  const s = state.students.find(st => st.roll_no.toUpperCase() === roll);
  if (!s) {
    alert(`Student roll number '${roll}' not found.`);
    return;
  }

  try {
    const res = await fetch('/api/leaves/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: s.id,
        leave_type: type,
        start_date: start,
        end_date: end,
        reason: reason
      })
    });
    const data = await res.json();
    alert(data.message);
    closeApplyLeaveModal();
    await loadLeaves();
  } catch (err) {
    alert("Leave submission failed: " + err.message);
  }
}

async function reviewLeave(leaveId, status) {
  try {
    const res = await fetch(`/api/leaves/${leaveId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: status,
        remarks: `Reviewed by ${state.currentUser.full_name} (${state.currentUser.role})`,
        reviewed_by: state.currentUser.full_name
      })
    });
    const data = await res.json();
    await loadLeaves();
  } catch (err) {
    alert("Error updating leave: " + err.message);
  }
}

// --- NOTICES ---
function renderNotices(notices) {
  const container = document.getElementById('noticesContainer');
  if (!container) return;

  container.innerHTML = notices.map(n => {
    let catColor = "border-indigo-500/30 text-indigo-400 bg-indigo-500/10";
    if (n.category === 'Urgent') catColor = "border-rose-500/30 text-rose-400 bg-rose-500/10";
    else if (n.category === 'Attendance') catColor = "border-amber-500/30 text-amber-400 bg-amber-500/10";

    return `
      <div class="glass-panel p-5 rounded-2xl flex flex-col justify-between space-y-3">
        <div>
          <div class="flex items-center justify-between mb-2">
            <span class="px-2 py-0.5 rounded text-[10px] font-bold border ${catColor}">
              ${n.category.toUpperCase()}
            </span>
            <span class="text-[11px] text-slate-500">${n.date_posted}</span>
          </div>
          <h3 class="text-sm font-bold text-white">${n.title}</h3>
          <p class="text-xs text-slate-300 mt-1.5 leading-relaxed">${n.content}</p>
        </div>
        <div class="text-[11px] text-slate-500 border-t border-slate-800 pt-2 flex items-center justify-between">
          <span>Authority: <b class="text-slate-200">${n.posted_by}</b></span>
          <span>Target: ${n.target_audience}</span>
        </div>
      </div>
    `;
  }).join('');
}

function openNewNoticeModal() {
  document.getElementById('newNoticeModal').classList.remove('hidden');
}

function closeNewNoticeModal() {
  document.getElementById('newNoticeModal').classList.add('hidden');
}

async function submitNotice() {
  const title = document.getElementById('noticeTitle').value.trim();
  const cat = document.getElementById('noticeCategory').value;
  const content = document.getElementById('noticeContent').value.trim();
  const postedBy = document.getElementById('noticePostedBy').value.trim();

  if (!title || !content) {
    alert("Please enter title and content.");
    return;
  }

  try {
    const res = await fetch('/api/notices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: title,
        category: cat,
        content: content,
        posted_by: postedBy,
        target_audience: "All",
        is_pinned: 1
      })
    });
    const data = await res.json();
    closeNewNoticeModal();
    await loadNotices();
  } catch (err) {
    alert("Failed to post notice: " + err.message);
  }
}

// --- SETTINGS CONFIG ---
async function saveSystemConfig() {
  const name = document.getElementById('cfgCollegeName').value.trim();
  const attThresh = document.getElementById('cfgAttThreshold').value.trim();
  const passThresh = document.getElementById('cfgPassThreshold').value.trim();

  try {
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        college_name: name,
        attendance_threshold: attThresh,
        pass_marks_threshold: passThresh
      })
    });
    const data = await res.json();
    alert("Configuration saved! All statistics & ML metrics updated.");
    await refreshAllData();
  } catch (err) {
    alert("Error updating config: " + err.message);
  }
}

// --- UTILITIES ---
function getRiskBadgeHtml(risk) {
  if (risk === 'High Risk') {
    return `<span class="badge-danger px-2 py-0.5 rounded text-[10px] font-bold">HIGH RISK</span>`;
  } else if (risk === 'Moderate Risk') {
    return `<span class="badge-warning px-2 py-0.5 rounded text-[10px] font-bold">MODERATE</span>`;
  }
  return `<span class="badge-success px-2 py-0.5 rounded text-[10px] font-bold">ON TRACK</span>`;
}

function round1(val) {
  return (Math.round((val || 0) * 10) / 10).toFixed(1);
}

// ============================================================================
// UPGRADED MODULE 1: MULTI-MODEL ML BENCHMARK & EXPLAINABLE AI (XAI)
// ============================================================================

async function loadMLBenchmark(force = false) {
  const tbody = document.getElementById('mlBenchmarkLeaderboardBody');
  if (!tbody) return;

  try {
    const res = await fetch('/api/ml/benchmark');
    if (!res.ok) return;
    const data = await res.json();
    const board = data.leaderboard || [];

    tbody.innerHTML = board.map(m => {
      let roleHtml = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300">Baseline</span>`;
      if (m.model_name.includes("Logistic")) {
        roleHtml = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40">Primary (XAI Certified)</span>`;
      } else if (m.model_name.includes("Random Forest")) {
        roleHtml = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/40">Ensemble Challenger</span>`;
      }

      return `
        <tr class="hover:bg-slate-800/40 transition">
          <td class="px-4 py-3 font-semibold text-white font-sans flex items-center space-x-2">
            <i class="fa-solid fa-microchip text-purple-400"></i>
            <span>${m.model_name}</span>
          </td>
          <td class="px-4 py-3 text-center text-emerald-400 font-bold">${m.accuracy}%</td>
          <td class="px-4 py-3 text-center text-slate-200">${m.precision}%</td>
          <td class="px-4 py-3 text-center text-slate-200">${m.recall}%</td>
          <td class="px-4 py-3 text-center text-indigo-400 font-bold">${m.f1_score}%</td>
          <td class="px-4 py-3 text-center text-purple-300 font-bold">${m.roc_auc}%</td>
          <td class="px-4 py-3 text-right font-sans">${roleHtml}</td>
        </tr>
      `;
    }).join('');

    if (force) {
      alert("Multi-Model Benchmark metrics successfully recomputed!");
    }
  } catch (err) {
    console.error("Error loading ML benchmark:", err);
  }
}

async function openXaiModal(studentId) {
  try {
    const res = await fetch(`/api/ml/explain/${studentId}`);
    if (!res.ok) return;
    const data = await res.json();

    const pred = data.prediction;
    const feat = data.features;
    const attrs = data.attributions;
    const roadmap = data.remedial_roadmap;

    document.getElementById('xaiStudentSubtitle').textContent = `Student ID: ${studentId} • Aggregate Att: ${feat.avg_att}% • Marks Avg: ${feat.avg_marks}%`;
    document.getElementById('xaiDownloadPdfBtn').href = `/api/reports/student/${studentId}/pdf`;

    // Banner
    const banner = document.getElementById('xaiRiskBanner');
    if (pred.risk_level === 'High Risk') {
      banner.className = "p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 flex items-center justify-between";
      banner.innerHTML = `
        <div class="flex items-center space-x-3">
          <i class="fa-solid fa-triangle-exclamation text-rose-400 text-2xl"></i>
          <div>
            <div class="font-bold text-sm text-rose-400">CRITICAL ACADEMIC RISK (${pred.risk_score}% PROBABILITY)</div>
            <div class="text-xs text-slate-300 mt-0.5">${pred.primary_reason}</div>
          </div>
        </div>
        <span class="px-2.5 py-1 rounded text-xs font-bold badge-danger">HIGH RISK</span>
      `;
    } else if (pred.risk_level === 'Moderate Risk') {
      banner.className = "p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 flex items-center justify-between";
      banner.innerHTML = `
        <div class="flex items-center space-x-3">
          <i class="fa-solid fa-circle-exclamation text-amber-400 text-2xl"></i>
          <div>
            <div class="font-bold text-sm text-amber-400">MODERATE ACADEMIC RISK (${pred.risk_score}% PROBABILITY)</div>
            <div class="text-xs text-slate-300 mt-0.5">${pred.primary_reason}</div>
          </div>
        </div>
        <span class="px-2.5 py-1 rounded text-xs font-bold badge-warning">MODERATE</span>
      `;
    } else {
      banner.className = "p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-between";
      banner.innerHTML = `
        <div class="flex items-center space-x-3">
          <i class="fa-solid fa-circle-check text-emerald-400 text-2xl"></i>
          <div>
            <div class="font-bold text-sm text-emerald-400">COMPLIANT & SAFE (${pred.risk_score}% PROBABILITY)</div>
            <div class="text-xs text-slate-300 mt-0.5">${pred.primary_reason}</div>
          </div>
        </div>
        <span class="px-2.5 py-1 rounded text-xs font-bold badge-success">ON TRACK</span>
      `;
    }

    // Attributions List
    const attrContainer = document.getElementById('xaiAttributionsList');
    attrContainer.innerHTML = attrs.map(a => {
      const barColor = a.is_adverse ? 'bg-rose-500' : 'bg-emerald-500';
      const textColor = a.is_adverse ? 'text-rose-400 font-bold' : 'text-slate-300';
      return `
        <div class="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5">
          <div class="flex items-center justify-between">
            <span class="font-semibold text-slate-200">${a.feature}</span>
            <span class="font-mono ${textColor}">${a.value} (Influence: +${a.impact_score})</span>
          </div>
          <div class="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
            <div class="${barColor} h-2 rounded-full transition-all duration-500" style="width: ${Math.max(5, a.percentage_of_risk)}%"></div>
          </div>
          <div class="text-[10px] text-slate-500 flex justify-between">
            <span>Risk Weighting: ${a.percentage_of_risk}%</span>
            <span>${a.is_adverse ? '⚠️ Adverse Risk Contributor' : '✅ Compliant Factor'}</span>
          </div>
        </div>
      `;
    }).join('');

    // Roadmap List
    const roadmapContainer = document.getElementById('xaiRoadmapList');
    roadmapContainer.innerHTML = roadmap.map(r => {
      let badgeCls = 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40';
      if (r.urgency === 'CRITICAL') badgeCls = 'bg-rose-500/20 text-rose-300 border-rose-500/40';
      else if (r.urgency === 'HIGH') badgeCls = 'bg-amber-500/20 text-amber-300 border-amber-500/40';

      return `
        <div class="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex items-start justify-between gap-3">
          <div class="space-y-0.5">
            <div class="font-bold text-white text-xs">${r.milestone}</div>
            <div class="text-xs text-slate-300">${r.action}</div>
          </div>
          <span class="px-2 py-0.5 rounded text-[10px] font-extrabold border shrink-0 ${badgeCls}">${r.urgency}</span>
        </div>
      `;
    }).join('');

    document.getElementById('modalXaiExplainer').classList.remove('hidden');
  } catch (err) {
    alert("Error fetching XAI explanation: " + err.message);
  }
}

function closeXaiModal() {
  document.getElementById('modalXaiExplainer').classList.add('hidden');
}

// ============================================================================
// UPGRADED MODULE 2: EMERGENCY PARENT BROADCAST & ALERTS HUB
// ============================================================================

async function loadAlertsHub() {
  const tbody = document.getElementById('parentAlertsHistoryBody');
  if (!tbody) return;

  try {
    const res = await fetch('/api/alerts/history');
    if (!res.ok) return;
    const list = await res.json();

    tbody.innerHTML = list.map(a => {
      let chanBadge = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300"><i class="fa-brands fa-whatsapp"></i> WhatsApp</span>`;
      if (a.channel === 'SMS') {
        chanBadge = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300"><i class="fa-solid fa-comment-sms"></i> SMS</span>`;
      } else if (a.channel === 'Email') {
        chanBadge = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/20 text-purple-300"><i class="fa-solid fa-envelope"></i> Email</span>`;
      }

      return `
        <tr class="hover:bg-slate-800/40 transition">
          <td class="px-4 py-3">
            <div class="font-bold text-white">${a.student_name}</div>
            <div class="font-mono text-[11px] text-slate-500">${a.roll_no} • ${a.department}</div>
          </td>
          <td class="px-4 py-3">
            <div class="text-slate-200 font-medium">${a.parent_name}</div>
            <div class="text-[11px] text-slate-500 font-mono">${a.parent_phone}</div>
          </td>
          <td class="px-4 py-3">${chanBadge}</td>
          <td class="px-4 py-3 text-slate-300 text-xs">${a.template_type}</td>
          <td class="px-5 py-3 text-xs text-slate-300 max-w-xs truncate" title="${a.message_body}">${a.message_body}</td>
          <td class="px-4 py-3 text-center">
            <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 flex items-center justify-center space-x-1 mx-auto w-20">
              <i class="fa-solid fa-check"></i>
              <span>${a.delivery_status}</span>
            </span>
          </td>
          <td class="px-4 py-3 text-right text-slate-500 font-mono text-[11px]">${a.sent_at}</td>
        </tr>
      `;
    }).join('');

    updateAlertPreview();
  } catch (err) {
    console.error("Error loading alerts:", err);
  }
}

function updateAlertPreview() {
  const channelRadio = document.querySelector('input[name="broadcastChannel"]:checked');
  const channel = channelRadio ? channelRadio.value : 'WhatsApp';
  const target = document.getElementById('broadcastTargetGroup').value;
  const template = document.getElementById('broadcastTemplateType').value;
  const customNote = document.getElementById('broadcastCustomNote').value.trim();

  const previewBadge = document.getElementById('previewChannelBadge');
  if (previewBadge) {
    previewBadge.textContent = channel;
    if (channel === 'WhatsApp') previewBadge.className = "px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30";
    else if (channel === 'SMS') previewBadge.className = "px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30";
    else previewBadge.className = "px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30";
  }

  let text = "";
  if (template === "Exam Debarment Notice") {
    text = `🚨 <b>OFFICIAL DEBARMENT ORDER:</b> Your ward Rohan Gupta (23CS002) has an aggregate attendance of <b>62.6%</b> (&lt;75% mandatory threshold) at Apex Institute of Technology and is <b>DEBARRED</b> from appearing in Semester End Examinations 2026. Submit medical condonation appeal within 48 hours.`;
  } else if (template === "Performance Alert") {
    text = `⚠️ <b>ACADEMIC ADVISORY:</b> Your ward Rohan Gupta has been flagged for assessment score decline. Immediate faculty mentor counseling has been scheduled.`;
  } else {
    text = `🚨 <b>ATTENDANCE DEFICIENCY ALERT:</b> Your ward Rohan Gupta (23CS002) currently has <b>62.6%</b> attendance. Under University Regulation Sec 14, minimum 75% attendance is required. Please ensure immediate attendance recovery.`;
  }

  if (customNote) {
    text += `<br/><br/><i>Dean's Note: ${customNote}</i>`;
  }

  const previewTextEl = document.getElementById('alertMessagePreviewText');
  if (previewTextEl) {
    previewTextEl.innerHTML = text;
  }
}

async function handleBroadcastAlerts() {
  const channelRadio = document.querySelector('input[name="broadcastChannel"]:checked');
  const channel = channelRadio ? channelRadio.value : 'WhatsApp';
  const target = document.getElementById('broadcastTargetGroup').value;
  const template = document.getElementById('broadcastTemplateType').value;
  const customNote = document.getElementById('broadcastCustomNote').value.trim();

  const btn = document.getElementById('broadcastSubmitBtn');
  btn.disabled = true;
  btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Broadcasting to Parents...</span>`;

  try {
    const res = await fetch('/api/alerts/broadcast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel: channel,
        template_type: template,
        target_group: target,
        custom_note: customNote,
        sent_by: "Office of the Dean"
      })
    });
    const data = await res.json();
    alert(`Success! ${data.message}`);
    await loadAlertsHub();
  } catch (err) {
    alert("Broadcast failed: " + err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> <span>⚡ Dispatch Broadcast Alerts to Parents Now</span>`;
  }
}

// ============================================================================
// UPGRADED MODULE 3: EXAM HALL SEATING & LIVE QR VERIFIER
// ============================================================================

async function loadExamCenter() {
  const tbody = document.getElementById('examTimetableBody');
  if (!tbody) return;

  try {
    const res = await fetch('/api/exam-schedules');
    if (!res.ok) return;
    const schedules = await res.json();

    tbody.innerHTML = schedules.map(s => {
      return `
        <tr class="hover:bg-slate-800/40 transition">
          <td class="px-4 py-3 font-mono font-bold text-white">${s.course_code}</td>
          <td class="px-5 py-3">
            <div class="font-bold text-white">${s.course_name}</div>
            <div class="text-[11px] text-slate-500">Credits: ${s.credits} • ${s.department}</div>
          </td>
          <td class="px-4 py-3 font-semibold text-indigo-400">${s.exam_date}</td>
          <td class="px-4 py-3 text-slate-300 font-mono text-xs">${s.start_time} - ${s.end_time}</td>
          <td class="px-4 py-3">
            <span class="px-2 py-0.5 rounded text-xs font-bold bg-amber-500/10 text-amber-300 border border-amber-500/30">
              ${s.exam_hall}
            </span>
          </td>
          <td class="px-5 py-3 text-slate-300 text-xs">${s.invigilator_name}</td>
          <td class="px-4 py-3 text-right">
            <button onclick="testQuickVerify('23CS001')" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-emerald-400 font-bold transition">
              <i class="fa-solid fa-qrcode"></i> Verify
            </button>
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    console.error("Error loading exam timetable:", err);
  }
}

async function handleVerifySearch() {
  const input = document.getElementById('qrScannerInput').value.trim();
  if (!input) {
    alert("Please enter a student roll number (e.g. 23CS001 or 23CS002).");
    return;
  }
  await executeVerification(input);
}

function testQuickVerify(roll) {
  document.getElementById('qrScannerInput').value = roll;
  executeVerification(roll);
}

async function executeVerification(identifier) {
  const container = document.getElementById('qrVerificationResultCard');
  if (!container) return;

  container.classList.remove('hidden');
  container.innerHTML = `<div class="p-4 text-center text-slate-500 text-xs"><i class="fa-solid fa-spinner fa-spin"></i> Scanning QR / Validating Candidate Database...</div>`;

  try {
    const res = await fetch(`/api/verify-admit-card/${encodeURIComponent(identifier)}`);
    const data = await res.json();

    if (!data.verified) {
      container.className = "rounded-2xl p-6 bg-slate-950/90 border border-slate-700 space-y-2";
      container.innerHTML = `
        <div class="text-rose-400 font-bold text-sm flex items-center space-x-2">
          <i class="fa-solid fa-circle-xmark"></i>
          <span>CANDIDATE NOT FOUND</span>
        </div>
        <p class="text-xs text-slate-300">${data.message}</p>
      `;
      return;
    }

    const s = data.student;
    const a = data.attendance;
    const seat = data.exam_seating;
    const isEligible = data.is_eligible;

    if (isEligible) {
      container.className = "rounded-2xl p-6 bg-gradient-to-r from-emerald-950/80 via-slate-900 to-slate-900 border-2 border-emerald-500 shadow-2xl shadow-emerald-500/20 space-y-4";
      container.innerHTML = `
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-500/30">
          <div class="flex items-center space-x-3">
            <div class="w-12 h-12 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center text-2xl font-black">
              <i class="fa-solid fa-circle-check"></i>
            </div>
            <div>
              <div class="px-2.5 py-0.5 rounded text-[10px] font-black bg-emerald-500 text-slate-950 uppercase tracking-wider inline-block">ADMITTED / ELIGIBLE FOR EXAM</div>
              <h3 class="text-lg font-bold text-white mt-1">${s.full_name} (${s.roll_no})</h3>
            </div>
          </div>
          <div class="text-right">
            <div class="text-xs text-slate-500">Gate Verification: <span class="text-emerald-400 font-bold">PASSED</span></div>
            <div class="text-[11px] text-slate-500">${data.verification_timestamp}</div>
          </div>
        </div>

        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div class="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
            <span class="text-[11px] text-slate-500">Aggregate Attendance</span>
            <div class="text-xl font-black text-emerald-400 mt-1">${a.overall_percentage}%</div>
            <div class="text-[10px] text-emerald-300 mt-0.5">Satisfies 75% rule</div>
          </div>
          <div class="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
            <span class="text-[11px] text-slate-500">Assigned Exam Hall</span>
            <div class="text-sm font-bold text-white mt-1">${seat.hall}</div>
            <div class="text-[10px] text-slate-500 mt-0.5">Campus Block A</div>
          </div>
          <div class="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
            <span class="text-[11px] text-slate-500">Assigned Desk / Seat</span>
            <div class="text-sm font-bold text-amber-400 mt-1">${seat.seat_no}</div>
            <div class="text-[10px] text-slate-500 mt-0.5">Desk Tag Verified</div>
          </div>
          <div class="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
            <span class="text-[11px] text-slate-500">Reporting Time</span>
            <div class="text-sm font-bold text-white mt-1">${seat.reporting_time}</div>
            <div class="text-[10px] text-slate-500 mt-0.5">Entry Gate 1</div>
          </div>
        </div>

        <div class="flex items-center justify-between pt-2">
          <span class="text-xs text-slate-300 font-medium">${data.statutory_note}</span>
          <a href="/api/reports/student/${s.id}/hall-ticket" target="_blank" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center space-x-2">
            <i class="fa-solid fa-file-pdf"></i>
            <span>View Full Admit Card PDF</span>
          </a>
        </div>
      `;
    } else {
      container.className = "rounded-2xl p-6 bg-gradient-to-r from-rose-950/90 via-slate-900 to-slate-900 border-2 border-rose-500 shadow-2xl shadow-rose-500/20 space-y-4";
      container.innerHTML = `
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-rose-500/30">
          <div class="flex items-center space-x-3">
            <div class="w-12 h-12 rounded-xl bg-rose-500 text-white flex items-center justify-center text-2xl font-black">
              <i class="fa-solid fa-ban"></i>
            </div>
            <div>
              <div class="px-2.5 py-0.5 rounded text-[10px] font-black bg-rose-500 text-white uppercase tracking-wider inline-block">EXAMINATION ENTRY BLOCKED • DEBARRED</div>
              <h3 class="text-lg font-bold text-white mt-1">${s.full_name} (${s.roll_no})</h3>
            </div>
          </div>
          <div class="text-right">
            <div class="text-xs text-slate-500">Gate Verification: <span class="text-rose-400 font-bold">REJECTED</span></div>
            <div class="text-[11px] text-slate-500">${data.verification_timestamp}</div>
          </div>
        </div>

        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div class="p-3 rounded-xl bg-slate-950/70 border border-rose-500/30">
            <span class="text-[11px] text-slate-500">Aggregate Attendance</span>
            <div class="text-xl font-black text-rose-400 mt-1">${a.overall_percentage}%</div>
            <div class="text-[10px] text-rose-300 mt-0.5">Mandatory: 75.0%</div>
          </div>
          <div class="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
            <span class="text-[11px] text-slate-500">Shortfall Deficit</span>
            <div class="text-sm font-bold text-rose-400 mt-1">-${round1(75.0 - a.overall_percentage)}% Deficit</div>
            <div class="text-[10px] text-slate-500 mt-0.5">Critical Attendance Shortage</div>
          </div>
          <div class="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
            <span class="text-[11px] text-slate-500">Lowest Subject Att.</span>
            <div class="text-sm font-bold text-white mt-1">${a.minimum_subject_att}%</div>
            <div class="text-[10px] text-slate-500 mt-0.5">CS301 Critical</div>
          </div>
          <div class="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
            <span class="text-[11px] text-slate-500">Parent / Guardian Contact</span>
            <div class="text-sm font-bold text-white mt-1">${s.parent_name}</div>
            <div class="text-[10px] text-slate-500 mt-0.5">${s.parent_phone}</div>
          </div>
        </div>

        <div class="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">
          <b>STATUTORY ACTION:</b> Candidate is prohibited from entering the examination hall under Academic Ordinance Clause 8(b). The candidate and guardian must report to the Dean of Academic Affairs for formal hearing.
        </div>

        <div class="flex items-center justify-between pt-2">
          <span class="text-xs text-slate-500">Notice issued to guardian via WhatsApp/SMS</span>
          <a href="/api/reports/student/${s.id}/hall-ticket" target="_blank" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition flex items-center space-x-2">
            <i class="fa-solid fa-file-pdf"></i>
            <span>Download Official Debarment Notice PDF</span>
          </a>
        </div>
      `;
    }
  } catch (err) {
    container.innerHTML = `<div class="p-4 text-rose-400 text-xs">Verification query error: ${err.message}</div>`;
  }
}

// ============================================================================
// UPGRADED MODULE 4: AI ACADEMIC COPILOT & STUDENT ASSISTANT
// ============================================================================

function getCurrentStudentId() {
  if (state.activeStudentId) {
    return state.activeStudentId;
  }
  if (state.currentUser && state.currentUser.student_id) {
    return state.currentUser.student_id;
  }
  if (state.studentDashboardData && state.studentDashboardData.student) {
    return state.studentDashboardData.student.id;
  }
  return 1; // Default to Aarav (Student 1)
}

async function loadStudentCopilotSnapshot(studentId) {
  try {
    const res = await fetch(`/api/student/${studentId}/ai-assistant/context`);
    if (!res.ok) return;
    const data = await res.json();
    state.copilotContext = data;

    const b = data.attendance.bunk_calculator;
    const asg = data.assignments;
    const ex = data.exams;

    // 1. Bunks
    const bunksEl = document.getElementById('copilotKpiBunks');
    const bunksSub = document.getElementById('copilotKpiBunksSub');
    if (bunksEl && bunksSub) {
      if (b.is_defaulter) {
        bunksEl.className = "text-lg font-bold text-rose-400";
        bunksEl.textContent = "0 Classes (Deficit)";
        bunksSub.textContent = `🚨 Attend next ${b.classes_needed_to_reach_75} lectures to recover 75%`;
      } else {
        bunksEl.className = "text-lg font-bold text-emerald-400";
        bunksEl.textContent = `${b.bunks_available_above_75} Safe Bunks`;
        bunksSub.textContent = `Can miss up to ${b.bunks_available_above_75} classes and stay >=75%`;
      }
    }

    // 2. Pending Assignments
    const asgEl = document.getElementById('copilotKpiAsg');
    const asgSub = document.getElementById('copilotKpiAsgSub');
    if (asgEl && asgSub) {
      asgEl.textContent = `${asg.pending.length} Due Soon`;
      if (asg.overdue.length > 0) {
        asgEl.className = "text-lg font-bold text-rose-400";
        asgSub.textContent = `⚠️ ${asg.overdue.length} overdue assignment(s) require submission!`;
      } else if (asg.pending.length > 0) {
        asgEl.className = "text-lg font-bold text-amber-400";
        asgSub.textContent = `Next: ${asg.pending[0].course_code} due ${asg.pending[0].due_date}`;
      } else {
        asgEl.className = "text-lg font-bold text-emerald-400";
        asgSub.textContent = "All coursework assignments completed!";
      }
    }

    // 3. Next Exam
    const examEl = document.getElementById('copilotKpiExam');
    const examSub = document.getElementById('copilotKpiExamSub');
    if (examEl && examSub) {
      if (ex.next_exam) {
        examEl.textContent = `${ex.next_exam.course_code} (${ex.next_exam.exam_date})`;
        examSub.textContent = `${ex.next_exam.exam_hall} • Desk ${ex.next_exam.assigned_seat}`;
      } else {
        examEl.textContent = "No Exams";
        examSub.textContent = "All examinations cleared";
      }
    }
  } catch (err) {
    console.error("Error loading copilot snapshot:", err);
  }
}

function askCopilot(query) {
  const input = document.getElementById('copilotInlineInput');
  if (input) {
    input.value = query;
    handleCopilotInlineSubmit();
  }
}

async function handleCopilotInlineSubmit() {
  const input = document.getElementById('copilotInlineInput');
  const box = document.getElementById('copilotInlineAnswerBox');
  if (!input || !box) return;

  const query = input.value.trim();
  if (!query) return;

  box.classList.remove('hidden');
  box.innerHTML = `<div class="flex items-center space-x-2 text-indigo-400"><i class="fa-solid fa-spinner fa-spin"></i><span>Apex Copilot is analyzing your attendance, assignments & exams...</span></div>`;

  const sid = getCurrentStudentId();

  try {
    const res = await fetch('/api/student/ai-assistant/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: query, student_id: sid })
    });
    const data = await res.json();

    let pillsHtml = "";
    if (data.quick_pills && data.quick_pills.length > 0) {
      pillsHtml = `
        <div class="flex flex-wrap gap-2 pt-3 mt-3 border-t border-slate-800">
          ${data.quick_pills.map(p => `
            <button onclick="handleCopilotAction('${p.action}')" class="px-3 py-1.5 rounded-lg bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 border border-indigo-500/40 text-xs font-semibold transition">
              ${p.label}
            </button>
          `).join('')}
        </div>
      `;
    }

    box.innerHTML = `
      <div class="font-sans">${formatMarkdownHtml(data.reply)}</div>
      ${pillsHtml}
    `;
  } catch (err) {
    box.innerHTML = `<span class="text-rose-400">Copilot Error: ${err.message}</span>`;
  }
}

// Global Floating Chat Drawer Logic
function toggleAiDrawer() {
  const drawer = document.getElementById('aiFloatingChatDrawer');
  if (!drawer) return;

  drawer.classList.toggle('hidden');
  if (!drawer.classList.contains('hidden')) {
    const thread = document.getElementById('aiChatThread');
    if (thread && thread.children.length === 0) {
      const sid = getCurrentStudentId();
      const sName = (state.studentDashboardData && state.studentDashboardData.student) ? state.studentDashboardData.student.full_name : "Student";
      thread.innerHTML = `
        <div class="p-3 rounded-2xl bg-slate-950/80 border border-indigo-500/30 space-y-1">
          <div class="font-bold text-white flex items-center space-x-1.5 text-xs">
            <i class="fa-solid fa-robot text-indigo-400"></i>
            <span>Apex AI Copilot</span>
          </div>
          <p class="text-slate-300 text-xs leading-relaxed">
            Hi <b>${sName}</b>! I am your AI Academic Copilot. Ask me anything about how many classes you can bunk, your pending assignments & submission dates, or your next exam schedule!
          </p>
        </div>
      `;
    }
    const input = document.getElementById('aiChatInput');
    if (input) input.focus();
  }
}

function sendChatMessage(text) {
  const input = document.getElementById('aiChatInput');
  if (input) {
    input.value = text;
    submitChatInput();
  }
}

async function submitChatInput() {
  const input = document.getElementById('aiChatInput');
  const thread = document.getElementById('aiChatThread');
  if (!input || !thread) return;

  const query = input.value.trim();
  if (!query) return;

  input.value = "";

  // Append user message
  const userBubble = document.createElement('div');
  userBubble.className = "flex justify-end";
  userBubble.innerHTML = `
    <div class="p-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white max-w-[85%] text-xs shadow-md">
      ${escapeHtml(query)}
    </div>
  `;
  thread.appendChild(userBubble);

  // Append temporary thinking indicator
  const thinkingBubble = document.createElement('div');
  thinkingBubble.className = "flex justify-start";
  thinkingBubble.innerHTML = `
    <div class="p-3 rounded-2xl bg-slate-950/80 border border-indigo-500/30 text-indigo-300 max-w-[85%] text-xs flex items-center space-x-2">
      <i class="fa-solid fa-spinner fa-spin"></i>
      <span>Analyzing attendance records & schedule...</span>
    </div>
  `;
  thread.appendChild(thinkingBubble);
  thread.scrollTop = thread.scrollHeight;

  const sid = getCurrentStudentId();

  try {
    const res = await fetch('/api/student/ai-assistant/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: query, student_id: sid })
    });
    const data = await res.json();

    let pillsHtml = "";
    if (data.quick_pills && data.quick_pills.length > 0) {
      pillsHtml = `
        <div class="flex flex-wrap gap-1.5 pt-2 mt-2 border-t border-slate-800">
          ${data.quick_pills.map(p => `
            <button onclick="handleCopilotAction('${p.action}')" class="px-2 py-1 rounded bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 border border-indigo-500/40 text-[10px] font-bold transition">
              ${p.label}
            </button>
          `).join('')}
        </div>
      `;
    }

    thinkingBubble.innerHTML = `
      <div class="p-3 rounded-2xl bg-slate-950/90 border border-indigo-500/30 text-slate-200 max-w-[90%] text-xs leading-relaxed space-y-1.5 shadow-lg">
        <div class="font-bold text-indigo-400 text-[11px] flex items-center space-x-1">
          <i class="fa-solid fa-robot"></i>
          <span>Apex AI Copilot</span>
        </div>
        <div class="font-sans">${formatMarkdownHtml(data.reply)}</div>
        ${pillsHtml}
      </div>
    `;
  } catch (err) {
    thinkingBubble.innerHTML = `
      <div class="p-3 rounded-2xl bg-rose-950/80 border border-rose-500/30 text-rose-300 max-w-[85%] text-xs">
        Failed to get response: ${err.message}
      </div>
    `;
  }

  thread.scrollTop = thread.scrollHeight;
}

function handleCopilotAction(action) {
  const sid = getCurrentStudentId();
  if (action === "downloadAdmitCard" || action === "downloadDebarment") {
    window.open(`/api/reports/student/${sid}/hall-ticket`, '_blank');
  } else if (action === "openCalculator" || action === "openSimulator") {
    switchTab('tab-student-portal');
    const el = document.getElementById('spRecoveryAdviceBox');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  } else if (action === "openCourses") {
    switchTab('tab-courses');
  } else if (action === "openExamCenter") {
    switchTab('tab-exam-center');
  } else if (action === "openXai") {
    openXaiModal(sid);
  }
}

function formatMarkdownHtml(text) {
  if (!text) return "";
  let html = text
    .replace(/\*\*(.*?)\*\*/g, '<b>$1</b>')
    .replace(/\*(.*?)\*/g, '<i>$1</i>')
    .replace(/^• (.*$)/gim, '<div class="pl-2 py-0.5">• $1</div>')
    .replace(/\n\n---/g, '<hr class="my-2 border-slate-800"/>')
    .replace(/\n/g, '<br/>');
  return html;
}

function escapeHtml(str) {
  return str.replace(/[&<>'"]/g, 
    tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
  );
}



// ============================================================
// SYLLABUS & CHAPTER WEIGHTAGE MODULE
// ============================================================

let syllabusState = { courseId: null, chapters: [], courses: [] };

// Called when Syllabus tab is opened — load summary cards + course picker
async function loadSyllabusOverview() {
  try {
    const res  = await fetch('/api/syllabus/all');
    const data = await res.json();
    syllabusState.courses = data;

    // Fill coverage summary cards
    const cardsEl = document.getElementById('syllabusCoverageCards');
    if (cardsEl) {
      cardsEl.innerHTML = data.map(c => {
        const pct   = c.coverage_pct;
        const color = pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-400' : 'bg-zinc-300';
        const label = pct >= 80 ? 'text-emerald-700' : pct >= 50 ? 'text-amber-700' : 'text-slate-500';
        return `
          <div class="bg-white border border-slate-200 rounded-xl p-3 cursor-pointer hover:border-violet-400 hover:shadow transition"
               onclick="loadSyllabus(${c.course_id}); document.getElementById('syllabusCoursePicker').value=${c.course_id}">
            <div class="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">${c.code}</div>
            <div class="text-xs font-bold text-slate-900 leading-tight mb-2 truncate" title="${c.name}">${c.name}</div>
            <div class="w-full bg-indigo-50/40 rounded-full h-1.5 mb-1">
              <div class="${color} h-1.5 rounded-full transition-all" style="width:${pct}%"></div>
            </div>
            <div class="flex justify-between text-[10px] mt-1">
              <span class="${label} font-bold">${pct}% done</span>
              <span class="text-slate-500">${c.completed}/${c.total_units} units</span>
            </div>
          </div>`;
      }).join('');
    }

    // Fill course picker dropdown
    const picker = document.getElementById('syllabusCoursePicker');
    if (picker) {
      picker.innerHTML = '<option value="">— Select Course —</option>' +
        data.map(c => `<option value="${c.course_id}">${c.code} — ${c.name}</option>`).join('');
    }

    // Also fill modal course picker
    const mPicker = document.getElementById('chapterCourseId');
    if (mPicker) {
      mPicker.innerHTML = data.map(c => `<option value="${c.course_id}">${c.code} — ${c.name}</option>`).join('');
    }

    // Auto-load first course
    if (data.length > 0) {
      loadSyllabus(data[0].course_id);
      if (picker) picker.value = data[0].course_id;
    }
  } catch (err) {
    console.error('loadSyllabusOverview error:', err);
  }
}

async function loadSyllabus(courseId) {
  if (!courseId) return;
  syllabusState.courseId = parseInt(courseId);
  const tbody  = document.getElementById('syllabusTableBody');
  const footer = document.getElementById('syllabusFooter');
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="7" class="text-center py-8 text-slate-500"><i class="fa-solid fa-spinner fa-spin"></i> Loading...</td></tr>`;
  try {
    const res  = await fetch(`/api/courses/${courseId}/syllabus`);
    const data = await res.json();
    syllabusState.chapters = data.chapters;

    if (!data.chapters.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center py-10 text-slate-500">No syllabus data found for this course.<br>
        <button onclick="openAddChapterModal()" class="mt-3 text-xs px-4 py-1.5 bg-black text-white rounded-lg">+ Add First Unit</button></td></tr>`;
      return;
    }

    tbody.innerHTML = data.chapters.map(ch => {
      const statusColor = ch.status === 'Completed'   ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                        : ch.status === 'In Progress' ? 'bg-amber-100 text-amber-700 border-amber-200'
                        :                               'bg-indigo-50/40 text-slate-500 border-slate-200';
      const barColor    = ch.status === 'Completed'   ? 'bg-emerald-500'
                        : ch.status === 'In Progress' ? 'bg-amber-400'
                        :                               'bg-zinc-300';
      const icon        = ch.status === 'Completed'   ? '✅'
                        : ch.status === 'In Progress' ? '🔄'
                        :                               '⏳';
      return `
        <tr class="border-b border-slate-100 hover:bg-white transition">
          <td class="px-4 py-3 text-center font-bold text-slate-700">
            <span class="inline-flex w-7 h-7 items-center justify-center rounded-full bg-indigo-50/40 text-slate-700 text-xs font-black">${ch.unit_no}</span>
          </td>
          <td class="px-4 py-3">
            <div class="font-semibold text-slate-900 text-xs">${escapeHtml(ch.chapter_name)}</div>
          </td>
          <td class="px-4 py-3 hidden md:table-cell text-slate-500 max-w-xs">
            ${escapeHtml(ch.topics)}
          </td>
          <td class="px-4 py-3 text-center">
            <span class="font-black text-slate-900">${ch.weightage_marks}</span>
            <span class="text-slate-500 text-[10px]"> / ${data.stats.total_marks}M</span>
          </td>
          <td class="px-4 py-3">
            <div class="flex flex-col items-center gap-1">
              <div class="w-full bg-indigo-50/40 rounded-full h-2">
                <div class="${barColor} h-2 rounded-full" style="width:${ch.weightage_pct}%"></div>
              </div>
              <span class="text-[10px] font-bold text-slate-600">${ch.weightage_pct}%</span>
            </div>
          </td>
          <td class="px-4 py-3 text-center">
            <span class="inline-flex items-center gap-1 px-2 py-1 rounded-full border text-[10px] font-bold ${statusColor}">
              ${icon} ${ch.status}
            </span>
          </td>
          <td class="px-4 py-3 text-center">
            <button onclick="openEditChapterModal(${ch.id})" class="p-1.5 rounded-lg hover:bg-indigo-50/40 text-slate-500 hover:text-violet-600 transition" title="Edit">
              <i class="fa-solid fa-pen-to-square text-xs"></i>
            </button>
            <button onclick="deleteChapter(${ch.id})" class="p-1.5 rounded-lg hover:bg-red-50 text-slate-500 hover:text-red-500 transition" title="Delete">
              <i class="fa-solid fa-trash text-xs"></i>
            </button>
          </td>
        </tr>`;
    }).join('');

    // Update footer stats
    const s = data.stats;
    if (footer) {
      footer.classList.remove('hidden');
      document.getElementById('sfTotal').innerHTML   = `<b>${s.total_units}</b> Units`;
      document.getElementById('sfDone').innerHTML    = `✅ <b>${s.completed}</b> Completed`;
      document.getElementById('sfInProg').innerHTML  = `🔄 <b>${s.in_progress}</b> In Progress`;
      document.getElementById('sfPending').innerHTML = `⏳ <b>${s.pending}</b> Pending`;
      document.getElementById('sfMarks').innerHTML   = `📊 Total Marks: <b>${s.total_marks}</b>`;
      document.getElementById('sfCoverage').innerHTML= `📈 Coverage: <b>${s.coverage_pct}%</b>`;
    }
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center py-8 text-red-400">Error loading syllabus: ${err.message}</td></tr>`;
  }
}

function openAddChapterModal() {
  document.getElementById('editChapterId').value = '';
  document.getElementById('chapterModalTitle').innerHTML = '<i class="fa-solid fa-plus-circle text-violet-600"></i> Add Unit / Chapter';
  document.getElementById('chapterSaveLabel').textContent = 'Add Chapter';
  document.getElementById('chapterUnitNo').value  = '';
  document.getElementById('chapterName').value    = '';
  document.getElementById('chapterTopics').value  = '';
  document.getElementById('chapterMarks').value   = '20';
  document.getElementById('chapterStatus').value  = 'Pending';
  // Set course picker to current selected
  if (syllabusState.courseId) {
    const cp = document.getElementById('chapterCourseId');
    if (cp) cp.value = syllabusState.courseId;
  }
  document.getElementById('addChapterModal').classList.remove('hidden');
}

function openEditChapterModal(chapterId) {
  const ch = syllabusState.chapters.find(c => c.id === chapterId);
  if (!ch) return;
  document.getElementById('editChapterId').value = ch.id;
  document.getElementById('chapterModalTitle').innerHTML = `<i class="fa-solid fa-pen text-violet-600"></i> Edit Unit ${ch.unit_no}`;
  document.getElementById('chapterSaveLabel').textContent = 'Save Changes';
  document.getElementById('chapterCourseId').value = ch.course_id;
  document.getElementById('chapterUnitNo').value   = ch.unit_no;
  document.getElementById('chapterName').value     = ch.chapter_name;
  document.getElementById('chapterTopics').value   = ch.topics;
  document.getElementById('chapterMarks').value    = ch.weightage_marks;
  document.getElementById('chapterStatus').value   = ch.status;
  document.getElementById('addChapterModal').classList.remove('hidden');
}

function closeAddChapterModal() {
  document.getElementById('addChapterModal').classList.add('hidden');
}

async function saveChapter() {
  const editId     = document.getElementById('editChapterId').value;
  const courseId   = document.getElementById('chapterCourseId').value;
  const unitNo     = parseInt(document.getElementById('chapterUnitNo').value);
  const name       = document.getElementById('chapterName').value.trim();
  const topics     = document.getElementById('chapterTopics').value.trim();
  const marks      = parseInt(document.getElementById('chapterMarks').value);
  const status     = document.getElementById('chapterStatus').value;

  if (!courseId || !unitNo || !name || !topics || !marks) {
    alert('Please fill in all fields.'); return;
  }

  try {
    let res;
    if (editId) {
      // Update existing
      res = await fetch(`/api/syllabus/chapter/${editId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chapter_name: name, topics, weightage_marks: marks, status })
      });
    } else {
      // Add new
      res = await fetch(`/api/courses/${courseId}/syllabus/chapter`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unit_no: unitNo, chapter_name: name, topics, weightage_marks: marks, status })
      });
    }
    const data = await res.json();
    if (data.status === 'success') {
      closeAddChapterModal();
      await loadSyllabus(courseId);
      await loadSyllabusOverview(); // refresh coverage cards
    } else {
      alert(data.message || 'Error saving chapter');
    }
  } catch (err) {
    alert('Error: ' + err.message);
  }
}

async function deleteChapter(chapterId) {
  if (!confirm('Delete this chapter from the syllabus?')) return;
  try {
    const res = await fetch(`/api/syllabus/chapter/${chapterId}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.status === 'success') {
      await loadSyllabus(syllabusState.courseId);
      await loadSyllabusOverview();
    } else {
      alert(data.message || 'Delete failed');
    }
  } catch (err) {
    alert('Error: ' + err.message);
  }
}

// ============================================================
// SECURE PARENT VERIFICATION & PARENT-STUDENT LINKING MODULE
// ============================================================

let parentRegLinkingMode = false;

function openParentRegisterModal(isLinkingChild = false) {
  parentRegLinkingMode = !!isLinkingChild;
  document.getElementById('prModalTitle').textContent = isLinkingChild
    ? 'Link Another Child (Invite Code + OTP)'
    : 'Parent Registration (Invite Code + OTP)';
  document.getElementById('prNewAccountFields').classList.toggle('hidden', isLinkingChild);
  document.getElementById('prStep1').classList.remove('hidden');
  document.getElementById('prStep2').classList.add('hidden');
  document.getElementById('prErrorBox').classList.add('hidden');
  document.getElementById('prSuccessBox').classList.add('hidden');
  document.getElementById('prInviteCode').value = '';
  document.getElementById('prMobile').value = '';
  document.getElementById('prOtp').value = '';
  document.getElementById('parentRegisterModal').classList.remove('hidden');
}

async function initiateParentOtp() {
  const invite_code = document.getElementById('prInviteCode').value.trim().toUpperCase();
  const mobile = document.getElementById('prMobile').value.trim();
  const errBox = document.getElementById('prErrorBox');
  const okBox = document.getElementById('prSuccessBox');
  errBox.classList.add('hidden');
  okBox.classList.add('hidden');

  try {
    const res = await fetch('/api/parent/register/initiate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invite_code, mobile })
    });
    const data = await res.json();
    if (!res.ok) {
      errBox.textContent = data.detail || 'Verification failed.';
      errBox.classList.remove('hidden');
      return;
    }

    okBox.innerHTML = `✅ <b>${data.message}</b><br>Student: <b>${escapeHtml(data.student_name)}</b> (${data.roll_no}) • Guardian: <b>${escapeHtml(data.guardian_name)}</b> (${data.relation})<br><span class="text-indigo-700 font-mono">Simulated SMS OTP: <b>${data.demo_otp}</b></span>`;
    okBox.classList.remove('hidden');
    document.getElementById('prStep1').classList.add('hidden');
    document.getElementById('prStep2').classList.remove('hidden');
  } catch (err) {
    errBox.textContent = 'Network error: ' + err.message;
    errBox.classList.remove('hidden');
  }
}

async function verifyParentOtpAndLink() {
  const invite_code = document.getElementById('prInviteCode').value.trim().toUpperCase();
  const mobile = document.getElementById('prMobile').value.trim();
  const otp = document.getElementById('prOtp').value.trim();
  const username = document.getElementById('prUsername').value.trim();
  const password = document.getElementById('prPassword').value.trim();
  const errBox = document.getElementById('prErrorBox');
  const okBox = document.getElementById('prSuccessBox');
  errBox.classList.add('hidden');

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (parentRegLinkingMode && state.token) {
      headers['Authorization'] = `Bearer ${state.token}`;
    }
    const res = await fetch('/api/parent/register/verify-otp', {
      method: 'POST',
      headers,
      body: JSON.stringify({ invite_code, mobile, otp, username: username || null, password: password || null })
    });
    const data = await res.json();
    if (!res.ok) {
      errBox.textContent = data.detail || 'OTP verification failed.';
      errBox.classList.remove('hidden');
      return;
    }

    document.getElementById('parentRegisterModal').classList.add('hidden');
    alert(data.message);

    if (data.token && data.user) {
      state.token = data.token;
      state.currentUser = data.user;
      localStorage.setItem('erp_token', data.token);
      localStorage.setItem('erp_user', JSON.stringify(data.user));
      showAppScreen();
      await loadParentPersonalDashboard(data.linked_children && data.linked_children[0] ? data.linked_children[0].id : 1);
    }
  } catch (err) {
    errBox.textContent = 'Error: ' + err.message;
    errBox.classList.remove('hidden');
  }
}

async function loadStudentVerifiedGuardians(studentId) {
  const container = document.getElementById('spVerifiedGuardiansList');
  if (!container) return;
  try {
    const res = await fetch(`/api/students/${studentId}/guardians`);
    const list = await res.json();
    if (!list.length) {
      container.innerHTML = `<div class="text-xs text-slate-400 col-span-2">No school-verified guardians registered yet. Contact School Admin.</div>`;
      return;
    }
    container.innerHTML = list.map(g => `
      <div class="p-3 rounded-xl border ${g.verified ? 'border-emerald-200 bg-emerald-50/40' : 'border-amber-200 bg-amber-50/40'} flex items-center justify-between gap-2">
        <div>
          <div class="text-xs font-bold text-slate-900 flex items-center gap-1.5">
            <span>${escapeHtml(g.guardian_name)}</span>
            <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-white border border-slate-200 text-slate-600">${escapeHtml(g.relation)}</span>
            ${g.is_primary ? '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-700">Primary</span>' : ''}
          </div>
          <div class="text-[11px] font-mono text-slate-600 mt-1">📱 ${escapeHtml(g.mobile)}</div>
        </div>
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${g.verified ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">
          ${g.verified ? '✓ Verified' : '⏳ Pending OTP'}
        </span>
      </div>
    `).join('');
  } catch (e) {
    console.error('loadStudentVerifiedGuardians error:', e);
  }
}

function renderParentLinkedChildrenAndGuardians(data) {
  const childrenEl = document.getElementById('ppLinkedChildrenList');
  const guardiansEl = document.getElementById('ppVerifiedGuardiansRow');
  const currentSid = data.student.id;

  if (childrenEl) {
    const children = data.linked_children || [];
    if (children.length > 0) {
      childrenEl.innerHTML = children.map(c => {
        const active = c.id === currentSid;
        return `
          <button type="button" onclick="loadParentPersonalDashboard(${c.id})"
            class="px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
              active
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                : 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100'
            }">
            <i class="fa-solid fa-user-graduate"></i>
            <span>${escapeHtml(c.full_name)} (${c.roll_no})</span>
            <span class="text-[10px] opacity-80">• ${c.relation}</span>
          </button>`;
      }).join('');
    } else {
      childrenEl.innerHTML = `<span class="text-xs text-slate-500">Viewing ward: <b>${escapeHtml(data.student.full_name)}</b> (${data.student.roll_no})</span>`;
    }
  }

  if (guardiansEl) {
    const gs = data.verified_guardians || [];
    guardiansEl.innerHTML = `<span class="font-semibold text-slate-700">School-Verified Guardians:</span>` +
      gs.map(g => `
        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
          g.verified ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-amber-100 text-amber-800 border border-amber-200'
        }">
          ${g.verified ? '✓' : '⏳'} ${escapeHtml(g.guardian_name)} (${g.relation}) • ${escapeHtml(g.mobile)}
        </span>
      `).join('');
  }
}

// --- ADMIN PARENT VERIFICATION & NUMBER CHANGE APPROVALS ---
async function loadAdminParentVerification() {
  await Promise.all([loadAdminNumberChangeQueue(), loadAdminGuardiansTable()]);
}

async function loadAdminNumberChangeQueue() {
  const tbody = document.getElementById('adminNumberChangeTableBody');
  const badge = document.getElementById('pendingChangeBadge');
  if (!tbody) return;
  try {
    const res = await fetch('/api/admin/number-change-requests');
    const rows = await res.json();
    const pendingCount = rows.filter(r => r.status === 'pending').length;
    if (badge) badge.textContent = `${pendingCount} Pending`;

    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center py-6 text-slate-400">No number change requests yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = rows.map(r => {
      const stCls = r.status === 'approved' ? 'bg-emerald-100 text-emerald-700'
                  : r.status === 'rejected' ? 'bg-rose-100 text-rose-700'
                  : 'bg-amber-100 text-amber-700';
      return `
        <tr class="border-b border-slate-100 hover:bg-slate-50">
          <td class="px-4 py-2.5 font-semibold text-slate-900">${escapeHtml(r.student_name)} <span class="text-slate-400 font-mono">(${r.roll_no})</span></td>
          <td class="px-4 py-2.5">${escapeHtml(r.guardian_name)} (${r.relation})</td>
          <td class="px-4 py-2.5 font-mono text-slate-500">${escapeHtml(r.old_mobile)}</td>
          <td class="px-4 py-2.5 font-mono font-bold text-indigo-700">${escapeHtml(r.new_mobile)}</td>
          <td class="px-4 py-2.5 text-slate-600">${escapeHtml(r.reason || '-')} <span class="text-[10px] text-slate-400">by ${escapeHtml(r.requested_by)}</span></td>
          <td class="px-4 py-2.5 text-center"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${stCls}">${r.status}</span></td>
          <td class="px-4 py-2.5 text-center">
            ${r.status === 'pending' ? `
              <button onclick="reviewNumberChange(${r.id}, 'approve')" class="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold mr-1">Approve</button>
              <button onclick="reviewNumberChange(${r.id}, 'reject')" class="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold">Reject</button>
            ` : `<span class="text-[10px] text-slate-400">Reviewed</span>`}
          </td>
        </tr>`;
    }).join('');
  } catch (e) {
    console.error('loadAdminNumberChangeQueue error:', e);
  }
}

async function reviewNumberChange(reqId, action) {
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (state.token) headers['Authorization'] = `Bearer ${state.token}`;
    const res = await fetch(`/api/admin/number-change-requests/${reqId}/review`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action })
    });
    const data = await res.json();
    alert(data.message || data.detail);
    await loadAdminParentVerification();
  } catch (e) {
    alert('Error: ' + e.message);
  }
}

async function loadAdminGuardiansTable() {
  const tbody = document.getElementById('adminGuardiansTableBody');
  if (!tbody) return;
  const search = (document.getElementById('adminGuardianSearch')?.value || '').trim();
  try {
    const res = await fetch(`/api/admin/guardians${search ? '?search=' + encodeURIComponent(search) : ''}`);
    const rows = await res.json();
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center py-8 text-slate-400">No guardian records found.</td></tr>`;
      return;
    }
    tbody.innerHTML = rows.slice(0, 60).map(g => `
      <tr class="border-b border-slate-100 hover:bg-slate-50">
        <td class="px-4 py-2.5">
          <div class="font-bold text-slate-900">${escapeHtml(g.student_name)}</div>
          <div class="text-[10px] text-slate-400 font-mono">${g.roll_no} • Sec ${g.section}</div>
        </td>
        <td class="px-4 py-2.5">
          <span class="font-semibold text-slate-800">${escapeHtml(g.guardian_name)}</span>
          <span class="ml-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">${g.relation}</span>
          ${g.is_primary ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[10px] font-bold">Primary</span>' : ''}
        </td>
        <td class="px-4 py-2.5 font-mono font-semibold text-slate-800">${escapeHtml(g.mobile)}</td>
        <td class="px-4 py-2.5 text-center">
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${g.verified ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">
            ${g.verified ? '✓ Verified' : '⏳ Unverified'}
          </span>
        </td>
        <td class="px-4 py-2.5 text-center">
          <code class="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px] font-bold text-indigo-700">${g.invite_code || '—'}</code>
          <span class="block text-[9px] text-slate-400 uppercase mt-0.5">${g.invite_status || ''}</span>
        </td>
        <td class="px-4 py-2.5 text-center">
          <button onclick="regenerateInviteCode(${g.id})" class="px-2.5 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
            New Invite Code
          </button>
        </td>
      </tr>
    `).join('');
  } catch (e) {
    console.error('loadAdminGuardiansTable error:', e);
  }
}

async function regenerateInviteCode(guardianId) {
  try {
    const headers = {};
    if (state.token) headers['Authorization'] = `Bearer ${state.token}`;
    const res = await fetch(`/api/admin/guardians/${guardianId}/invite`, { method: 'POST', headers });
    const data = await res.json();
    alert(`Fresh one-time invitation code generated: ${data.invite_code}`);
    await loadAdminGuardiansTable();
  } catch (e) {
    alert('Error: ' + e.message);
  }
}

function openAdminAddGuardianModal() {
  const sel = document.getElementById('agStudentId');
  if (sel && state.students) {
    sel.innerHTML = state.students.map(s => `<option value="${s.id}">${s.roll_no} - ${escapeHtml(s.full_name)}</option>`).join('');
  }
  document.getElementById('agName').value = '';
  document.getElementById('agMobile').value = '';
  document.getElementById('agIsPrimary').checked = false;
  document.getElementById('adminAddGuardianModal').classList.remove('hidden');
}

async function submitAdminAddGuardian() {
  const student_id = parseInt(document.getElementById('agStudentId').value);
  const guardian_name = document.getElementById('agName').value.trim();
  const relation = document.getElementById('agRelation').value;
  const mobile = document.getElementById('agMobile').value.trim();
  const is_primary = document.getElementById('agIsPrimary').checked ? 1 : 0;

  if (!guardian_name || !mobile) { alert('Guardian name and mobile are required.'); return; }
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (state.token) headers['Authorization'] = `Bearer ${state.token}`;
    const res = await fetch('/api/admin/guardians/add', {
      method: 'POST',
      headers,
      body: JSON.stringify({ student_id, guardian_name, relation, mobile, is_primary })
    });
    const data = await res.json();
    if (!res.ok) { alert(data.detail || 'Failed'); return; }
    document.getElementById('adminAddGuardianModal').classList.add('hidden');
    alert(data.message);
    await loadAdminGuardiansTable();
  } catch (e) {
    alert('Error: ' + e.message);
  }
}

// --- NUMBER CHANGE REQUEST MODAL (STUDENT / PARENT) ---
async function openNumberChangeModal(source) {
  const sid = state.activeStudentId || (state.currentUser && state.currentUser.student_id) || 1;
  const sel = document.getElementById('ncGuardianSelect');
  try {
    const res = await fetch(`/api/students/${sid}/guardians`);
    const gs = await res.json();
    if (sel) {
      sel.innerHTML = gs.map(g => `<option value="${g.id}">${escapeHtml(g.guardian_name)} (${g.relation} • ${g.mobile})</option>`).join('');
    }
    document.getElementById('ncNewMobile').value = '';
    document.getElementById('ncReason').value = '';
    document.getElementById('numberChangeModal').classList.remove('hidden');
  } catch (e) {
    alert('Could not load guardians: ' + e.message);
  }
}

async function submitNumberChangeRequest() {
  const sid = state.activeStudentId || (state.currentUser && state.currentUser.student_id) || 1;
  const guardian_id = parseInt(document.getElementById('ncGuardianSelect').value);
  const new_mobile = document.getElementById('ncNewMobile').value.trim();
  const reason = document.getElementById('ncReason').value.trim();
  if (!guardian_id || !new_mobile) { alert('Please enter the new mobile number.'); return; }

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (state.token) headers['Authorization'] = `Bearer ${state.token}`;
    const res = await fetch('/api/parent/number-change/request', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        guardian_id,
        student_id: sid,
        new_mobile,
        reason,
        requested_by: state.currentUser ? state.currentUser.username : 'student_portal'
      })
    });
    const data = await res.json();
    if (!res.ok) { alert(data.detail || 'Error'); return; }
    document.getElementById('numberChangeModal').classList.add('hidden');
    alert(data.message);
  } catch (e) {
    alert('Error: ' + e.message);
  }
}

// --- TEACHER VERIFIED-ONLY PARENT CONTACTS ---
async function loadTeacherVerifiedContacts() {
  const tbody = document.getElementById('teacherVerifiedContactsBody');
  if (!tbody) return;
  const search = (document.getElementById('teacherContactSearch')?.value || '').trim();
  try {
    const res = await fetch(`/api/faculty/verified-parent-contacts${search ? '?search=' + encodeURIComponent(search) : ''}`);
    const rows = await res.json();
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center py-8 text-slate-400">No verified parent contacts found.</td></tr>`;
      return;
    }
    tbody.innerHTML = rows.map(r => `
      <tr class="border-b border-slate-100 hover:bg-slate-50">
        <td class="px-4 py-3">
          <div class="font-bold text-slate-900">${escapeHtml(r.student_name)}</div>
          <div class="text-[10px] text-slate-400 font-mono">${r.roll_no} • Sec ${r.section}</div>
        </td>
        <td class="px-4 py-3 text-center font-bold ${r.avg_attendance < 75 ? 'text-rose-600' : 'text-emerald-600'}">
          ${r.avg_attendance || 0}%
        </td>
        <td class="px-4 py-3">
          <span class="font-semibold text-slate-800">${escapeHtml(r.guardian_name)}</span>
          <span class="ml-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">${r.relation}</span>
        </td>
        <td class="px-4 py-3 font-mono font-bold text-slate-800">${escapeHtml(r.mobile)}</td>
        <td class="px-4 py-3 text-center">
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 border border-emerald-200">✓ School-Verified</span>
        </td>
        <td class="px-4 py-3 text-center">
          <button onclick="openTeacherContactModal(${r.guardian_id}, '${escapeHtml(r.guardian_name)}', '${r.relation}', '${escapeHtml(r.mobile)}', '${escapeHtml(r.student_name)}')"
            class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition">
            <i class="fa-solid fa-paper-plane mr-1"></i> Contact
          </button>
        </td>
      </tr>
    `).join('');
  } catch (e) {
    console.error('loadTeacherVerifiedContacts error:', e);
  }
}

function openTeacherContactModal(guardianId, name, relation, mobile, studentName) {
  document.getElementById('tcGuardianId').value = guardianId;
  document.getElementById('tcGuardianInfo').innerHTML = `Verified Recipient: <b>${name}</b> (${relation} of ${studentName}) • 📱 <b>${mobile}</b>`;
  document.getElementById('tcMessage').value = `Dear ${name}, regarding ${studentName}'s academic attendance and progress at Apex Institute of Technology.`;
  document.getElementById('teacherContactModal').classList.remove('hidden');
}

async function submitTeacherContactParent() {
  const guardian_id = parseInt(document.getElementById('tcGuardianId').value);
  const channel = document.getElementById('tcChannel').value;
  const message = document.getElementById('tcMessage').value.trim();
  if (!message) { alert('Please enter a message.'); return; }

  try {
    const res = await fetch('/api/faculty/contact-parent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guardian_id,
        channel,
        message,
        sent_by: state.currentUser ? state.currentUser.full_name : 'Faculty Mentor'
      })
    });
    const data = await res.json();
    if (!res.ok) { alert(data.detail || 'Blocked'); return; }
    document.getElementById('teacherContactModal').classList.add('hidden');
    alert(data.message);
  } catch (e) {
    alert('Error: ' + e.message);
  }
}
