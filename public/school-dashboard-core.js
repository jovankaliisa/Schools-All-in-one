/* ACCESS UG — School Control Center Core */
const SUPABASE_URL = "https://iotmozwesvmieqvsonov.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_4dKiWSMcl6wCe5Nn6m0mcQ_Vi8HiSZZ";
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
window.supabaseClient = supabaseClient;
window.SUPABASE_URL = SUPABASE_URL;
window.SUPABASE_PUBLISHABLE_KEY = SUPABASE_PUBLISHABLE_KEY;

let session = null, school = null, schoolId = null;
let teachers = [], students = [], classes = [], schoolSubjectsCatalog = [];
let teacherAttendance = [], studentAttendance = [], behaviour = [], reports = [], notifications = [];
let staffCache = [], academicTermsCache = [], officialCalendarEvents = [], reportTemplatesCache = [];
let timetableSlots = [], paymentCodesMap = {}, scaleSettings = {}, auditLogs = [], broadcastHistory = [];
let charts = {};

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c]));
const safe = esc;
const nameOf = (x) => [x?.first_name, x?.last_name].filter(Boolean).join(" ").trim() || x?.full_name || x?.name || x?.student_name || x?.teacher_name || "Unknown";
const clsName = (x) => x?.name || [x?.level, x?.stream].filter(Boolean).join(" ") || x?.class_level || "—";
const today = () => new Date().toISOString().slice(0, 10);
const money = (v) => "UGX " + Number(v || 0).toLocaleString("en-UG", { maximumFractionDigits: 2 });

function toast(m) {
  const e = $("toast");
  if (!e) return;
  e.textContent = m;
  e.classList.add("show");
  setTimeout(() => e.classList.remove("show"), 3200);
}
function notice(id, msg, type = "info") {
  const e = $(id);
  if (e) {
    e.textContent = msg;
    e.className = "notice show " + type;
  }
}
function showMessage(id, text, type) {
  const e = $(id);
  if (e) {
    e.textContent = text;
    e.className = "db-message show " + (type || "info");
  }
}
function clearMessage(id) {
  const e = $(id);
  if (e) {
    e.textContent = "";
    e.className = "db-message";
  }
}
function initials(n) {
  return String(n || "S").split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join("").toUpperCase() || "S";
}
function safeError(e) {
  return e?.message || String(e || "Unknown error");
}
function schoolKey(base) {
  return `${base}_school_${schoolId || "pending"}`;
}
function readSchoolJson(base, fallback) {
  try {
    return JSON.parse(localStorage.getItem(schoolKey(base)) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
function writeSchoolJson(base, value) {
  try {
    localStorage.setItem(schoolKey(base), JSON.stringify(value));
  } catch {}
}
function logAudit(action, target, details) {
  auditLogs.unshift({
    timestamp: new Date().toISOString(),
    actor: school?.name || session?.user?.email || "School Portal",
    action,
    target,
    details
  });
  auditLogs = auditLogs.slice(0, 150);
  writeSchoolJson("accessug_school_audit", auditLogs);
  if (typeof window.renderSchoolAuditLog === "function") window.renderSchoolAuditLog();
}
function downloadCsv(filename, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8;" }));
  a.download = filename;
  a.click();
}
window.copyText = (txt) => {
  navigator.clipboard?.writeText(txt).then(() => toast("Copied: " + txt)).catch(() => toast(txt));
};
function openModal(title, html) {
  $("modalTitle").textContent = title;
  $("modalBody").innerHTML = html;
  $("modal").classList.add("show");
}
$("closeModal")?.addEventListener("click", () => $("modal").classList.remove("show"));
$("modal")?.addEventListener("click", (e) => {
  if (e.target === $("modal")) $("modal").classList.remove("show");
});
async function withTimeout(promise, ms = 5500, label = "Request") {
  return await Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(label + " timed out.")), ms))
  ]);
}

/* =========================
   SAFE AUTH & CREDENTIAL HELPERS
========================= */
function generateStrongPassword(len = 10) {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const nums = "23456789";
  const syms = "@#$!";
  const all = upper + lower + nums + syms;
  const pick = (pool) => pool[Math.floor(Math.random() * pool.length)];
  const chars = [pick(upper), pick(lower), pick(nums), pick(syms)];
  while (chars.length < len) chars.push(pick(all));
  return chars.sort(() => Math.random() - 0.5).join("");
}
window.togglePwField = (inputId, btn) => {
  const el = $(inputId);
  if (!el) return;
  const show = el.type === "password";
  el.type = show ? "text" : "password";
  if (btn) btn.textContent = show ? "Hide" : "Show";
};
function getSchoolDomainSlug() {
  const nm = school?.code || school?.name || "school";
  return (String(nm).toLowerCase().replace(/[^a-z0-9]+/g, "") || "school").slice(0, 14) + ".accessug.ac.ug";
}
function wireAutoEmailField(inputIds, emailInputId) {
  const sync = () => {
    const emailEl = $(emailInputId);
    if (!emailEl || emailEl.dataset.userEdited === "true") return;
    const parts = inputIds.map((id) => String($(id)?.value || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "")).filter(Boolean);
    if (!parts.length) return;
    emailEl.value = `${parts.join(".")}@${getSchoolDomainSlug()}`;
  };
  $(emailInputId)?.addEventListener("input", () => {
    const el = $(emailInputId);
    if (el) el.dataset.userEdited = el.value.trim() ? "true" : "";
  });
  inputIds.forEach((id) => $(id)?.addEventListener("input", sync));
}
async function provisionAuthAccount({ email, password, fullName, role, username = null, staffRole = null }) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail || !password || password.length < 6) {
    return { ok: false, error: "Valid email and password (min 6 chars) are required." };
  }
  try {
    const tempClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: "accessug_school_prov_" + Date.now() + "_" + Math.floor(Math.random() * 9999)
      }
    });
    const signRes = await tempClient.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          full_name: fullName || cleanEmail.split("@")[0],
          role: role || "staff",
          school_id: schoolId || null,
          username: username || null,
          staff_role: staffRole || null
        }
      }
    });
    if (signRes.error) return { ok: false, error: signRes.error.message };
    const uid = signRes.data?.user?.id || null;
    if (uid) {
      await supabaseClient.from("profiles").upsert({
        id: uid,
        email: cleanEmail,
        full_name: fullName || cleanEmail.split("@")[0],
        role: role || "staff",
        school_id: schoolId || null
      }, { onConflict: "id" }).then(() => {}).catch(() => {});
    }
    return { ok: true, userId: uid, email: cleanEmail, password };
  } catch (err) {
    return { ok: false, error: err?.message || "Account provisioning failed." };
  }
}
async function invokeSchoolEdge(name, body) {
  try {
    const auth = await supabaseClient.auth.getSession();
    const token = auth.data?.session?.access_token;
    if (token) {
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE_PUBLISHABLE_KEY,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
      });
      let data = null;
      try { data = await resp.json(); } catch {}
      if (resp.ok) return { data, error: null };
      return { data, error: new Error(data?.error || `Edge service returned ${resp.status}`) };
    }
  } catch (err) {
    return { data: null, error: err };
  }
  return await supabaseClient.functions.invoke(name, { body });
}

/* =========================
   PAYMENT CODE HELPERS
========================= */
function generateStudentPaymentCode() {
  const codePrefix = String(school?.code || school?.name || "SCH").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "SCH";
  const yr = String(new Date().getFullYear()).slice(-2);
  const rand = String(Math.floor(10000 + Math.random() * 89999));
  return `AUG-${codePrefix}-${yr}${rand}`;
}
function getStudentPaymentCode(st) {
  return st?.payment_code || st?.pay_code || paymentCodesMap[String(st?.id)]?.code || "—";
}
function getStudentPaymentChannel(st) {
  return st?.payment_provider || st?.payment_channel || paymentCodesMap[String(st?.id)]?.provider || "SchoolPay / Bank";
}
window.assignMissingPaymentCode = async (studentId) => {
  const st = students.find((s) => String(s.id) === String(studentId));
  if (!st) return;
  const code = generateStudentPaymentCode();
  paymentCodesMap[String(studentId)] = { code, provider: "SchoolPay" };
  writeSchoolJson("accessug_payment_codes", paymentCodesMap);
  await supabaseClient.from("students").update({ payment_code: code }).eq("id", studentId).eq("school_id", schoolId).then(() => {}).catch(() => {});
  st.payment_code = code;
  toast(`Generated payment code ${code} for ${nameOf(st)}.`);
  if (typeof window.renderPaymentCodesRegistry === "function") window.renderPaymentCodesRegistry();
  renderStudents();
};

/* =========================
   APPEARANCE STUDIO (SCHOOL)
========================= */
const UI_DEFAULTS = {
  mode: "light",
  primary: "#0b3d82",
  sidebar: "#061a38",
  font: '"Inter",system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
  radius: "14px",
  brandName: "ACCESS UG",
  brandLogo: "AU",
  brandSub: "School Control Portal",
  welcomeSub: "Manage teachers, students, attendance, behaviour, terms, report cards, fees and lab devices."
};
function applyAppearance(cfg) {
  const c = { ...UI_DEFAULTS, ...cfg };
  document.documentElement.classList.toggle("theme-dark", c.mode === "dark");
  document.documentElement.style.setProperty("--navy2", c.primary);
  document.documentElement.style.setProperty("--blue", c.primary);
  document.documentElement.style.setProperty("--navy", c.sidebar);
  document.documentElement.style.setProperty("--sidebar-bg", `linear-gradient(180deg, ${c.sidebar}, ${c.primary})`);
  document.documentElement.style.setProperty("--font-sans", c.font);
  document.documentElement.style.setProperty("--radius", c.radius);
  if (c.mode === "light") document.documentElement.style.setProperty("--accent", c.primary);

  if ($("brandTitleText")) $("brandTitleText").textContent = c.brandName || "ACCESS UG";
  if ($("brandLogoMark")) $("brandLogoMark").textContent = c.brandLogo || "AU";
  if ($("brandSubText")) $("brandSubText").textContent = c.brandSub || "School Portal";
  if ($("uiPrimaryColor")) $("uiPrimaryColor").value = c.primary;
  if ($("uiSidebarColor")) $("uiSidebarColor").value = c.sidebar;
  if ($("uiFontFamily")) $("uiFontFamily").value = c.font;
  if ($("uiRadius")) $("uiRadius").value = c.radius;
  if ($("uiBrandName")) $("uiBrandName").value = c.brandName;
  if ($("uiBrandLogo")) $("uiBrandLogo").value = c.brandLogo;
  if ($("uiBrandSub")) $("uiBrandSub").value = c.brandSub;
  if ($("uiWelcomeSub")) $("uiWelcomeSub").value = c.welcomeSub;
  document.querySelectorAll("[data-ui-mode]").forEach((b) => b.classList.toggle("active", b.dataset.uiMode === c.mode));
}
function getSavedAppearance() {
  try {
    return JSON.parse(localStorage.getItem("accessug_school_appearance_" + (schoolId || "default")) || "null") || {};
  } catch {
    return {};
  }
}
function saveAppearance(patch) {
  const next = { ...UI_DEFAULTS, ...getSavedAppearance(), ...patch };
  try {
    localStorage.setItem("accessug_school_appearance_" + (schoolId || "default"), JSON.stringify(next));
  } catch {}
  applyAppearance(next);
}
window.saveSchoolAppearance = saveAppearance;

/* =========================
   NAVIGATION & SHELL
========================= */
const titles = {
  dashboard: "School Dashboard",
  inbox: "School Inbox",
  messages: "Messages & Broadcasts",
  teachers: "Teachers",
  students: "Students & Payment Codes",
  bulk: "Bulk Student Registration",
  staff: "Staff & Co-Administrators",
  attendance: "Attendance & Authorizations",
  "qr-management": "School QR Attendance",
  behaviour: "Behaviour & Assessment Scale",
  academics: "Academics & Terms",
  "report-cards": "Report Card Studio",
  timetable: "Timetable & Official Calendar",
  "fees-update": "Fees & Structures",
  "fees-analysis": "Fees Analysis",
  "fees-codes": "Payment Codes Registry",
  reports: "Reports & Triage",
  users: "School Users & Password Reset",
  "proca-overview": "PROCA Device Policies",
  "proca-devices": "PROCA Devices & Fleet",
  "proca-agent": "PROCA Launcher & Simulator",
  "proca-apps": "PROCA App Whitelisting",
  "proca-filtering": "PROCA Web Filtering",
  "proca-monitoring": "PROCA Live Telemetry",
  "proca-branding": "PROCA Device Branding",
  appearance: "Appearance Studio",
  settings: "School Settings & Governance"
};

function showPage(p) {
  if (p === "proca") p = "proca-overview";
  const page = $(p);
  if (!page) return;
  document.querySelectorAll(".page").forEach((x) => x.classList.remove("active"));
  page.classList.add("active");
  document.querySelectorAll("[data-page]").forEach((b) => b.classList.toggle("active", b.dataset.page === p));
  if ($("pageTitle")) $("pageTitle").textContent = titles[p] || "School Dashboard";
  $("sidebar")?.classList.remove("open");
  $("mobileScrim")?.classList.remove("show");

  if (p === "teachers") renderTeachers();
  if (p === "students") renderStudents();
  if (p === "staff" && window.loadStaff) window.loadStaff();
  if (p === "attendance") { renderTeacherAttendance(); renderStudentAttendance(); }
  if (p === "qr-management") loadSchoolQr();
  if (p === "behaviour" && window.initBehaviourModule) window.initBehaviourModule();
  if (p === "academics" && window.initAcademicsModule) window.initAcademicsModule();
  if (p === "report-cards" && window.initSchoolReportCards) window.initSchoolReportCards();
  if (p === "timetable" && window.initTimetableAndCalendar) window.initTimetableAndCalendar();
  if (p === "reports") renderReports();
  if (p === "inbox") renderInbox();
  if (p === "messages" && window.initSchoolMessages) window.initSchoolMessages();
  if (p === "users" && window.loadSchoolDirectory) window.loadSchoolDirectory();
  if (p === "fees-update" && window.accessugLoadSchoolFees) window.accessugLoadSchoolFees("update");
  if (p === "fees-analysis" && window.accessugLoadSchoolFees) window.accessugLoadSchoolFees("analysis");
  if (p === "fees-codes" && window.renderPaymentCodesRegistry) window.renderPaymentCodesRegistry();
  if (p.startsWith("proca-") && window.renderSchoolProca) window.renderSchoolProca(p);
  if (p === "settings" && window.loadSchoolSettingsModule) window.loadSchoolSettingsModule();
  if (p === "appearance") applyAppearance(getSavedAppearance());
  window.scrollTo({ top: 0, behavior: "smooth" });
}
window.showPage = showPage;

document.querySelectorAll("[data-page]").forEach((b) => b.addEventListener("click", () => showPage(b.dataset.page)));
document.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => showPage(b.dataset.go)));
$("bellBtn")?.addEventListener("click", () => showPage("inbox"));
$("menuBtn")?.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();
  $("sidebar")?.classList.toggle("open");
  $("mobileScrim")?.classList.toggle("show");
});
$("mobileScrim")?.addEventListener("click", () => {
  $("sidebar")?.classList.remove("open");
  $("mobileScrim")?.classList.remove("show");
});
$("navSearchInput")?.addEventListener("input", (e) => {
  const q = e.target.value.trim().toLowerCase();
  document.querySelectorAll("#sidebarNav [data-page]").forEach((b) => {
    b.style.display = !q || b.textContent.toLowerCase().includes(q) ? "" : "none";
  });
});
$("themeQuickToggle")?.addEventListener("click", () => {
  const cur = getSavedAppearance();
  saveAppearance({ mode: cur.mode === "dark" ? "light" : "dark" });
});

/* =========================
   CORE DATA LOADERS
========================= */
function renderSchoolShell() {
  const nm = school?.name || school?.school_name || localStorage.getItem("accessug_school_name") || "Your School";
  if ($("welcome")) $("welcome").textContent = "Welcome, " + nm;
  if ($("schoolSub")) $("schoolSub").textContent = (school?.district ? school.district + " · " : "") + (getSavedAppearance().welcomeSub || UI_DEFAULTS.welcomeSub);
  if ($("topEmail")) $("topEmail").textContent = session?.user?.email || "";
  if ($("topAvatar") && !$("topAvatar").querySelector("img")) $("topAvatar").textContent = initials(nm);
}
async function loadSchool() {
  const r = await supabaseClient.from("schools").select("*").eq("id", schoolId).maybeSingle();
  if (r.error) throw r.error;
  if (!r.data) throw new Error("Your school record could not be found.");
  school = r.data;
  renderSchoolShell();
}
async function loadTeachers() {
  const r = await supabaseClient.from("teachers").select("*").eq("school_id", schoolId).order("last_name").order("first_name");
  if (r.error) throw r.error;
  teachers = (r.data || []).filter((t) => String(t.status || "active").toLowerCase() !== "inactive");
  if ($("teacherTotal")) $("teacherTotal").textContent = teachers.length;
  if ($("navTchCount")) $("navTchCount").textContent = teachers.length;
  if ($("teacherSub")) $("teacherSub").textContent = "Active teachers in this school";
}
async function loadStudents() {
  const r = await supabaseClient.from("students").select("*").eq("school_id", schoolId).order("last_name").order("first_name");
  if (r.error) throw r.error;
  students = (r.data || []).filter((s) => String(s.status || "active").toLowerCase() !== "inactive");
  if ($("studentTotal")) $("studentTotal").textContent = students.length;
  if ($("navStuCount")) $("navStuCount").textContent = students.length;
  if ($("studentSub")) $("studentSub").textContent = "Active learners in this school";
  const levels = [...new Set(students.map((s) => s.class_level).filter(Boolean))].sort();
  if ($("studentClassFilter")) {
    $("studentClassFilter").innerHTML = '<option value="">All classes</option>' + levels.map((x) => `<option value="${esc(x)}">${esc(x)}</option>`).join("");
  }
}
async function loadClasses() {
  const r = await supabaseClient.from("classes").select("*").eq("school_id", schoolId).order("name");
  if (r.error) { classes = []; return; }
  classes = r.data || [];
}
async function loadSchoolSubjectsCatalog() {
  try {
    const ss = await supabaseClient.from("school_subjects").select("subject_id").eq("school_id", schoolId);
    const ids = [...new Set((ss.data || []).map((x) => String(x.subject_id)).filter(Boolean))];
    if (ids.length) {
      const sr = await supabaseClient.from("subjects").select("*").in("id", ids);
      if (!sr.error) schoolSubjectsCatalog = sr.data || [];
    }
  } catch {}
}
async function loadTeacherAttendance() {
  const r = await supabaseClient.from("teacher_attendance").select("*").eq("school_id", schoolId).eq("attendance_date", today());
  if (r.error) { teacherAttendance = []; return; }
  teacherAttendance = r.data || [];
}
async function loadStudentAttendance() {
  const r = await supabaseClient.from("student_attendance").select("*").eq("school_id", schoolId).eq("attendance_date", today());
  if (r.error) { studentAttendance = []; return; }
  studentAttendance = r.data || [];
}
async function loadBehaviour() {
  const r = await supabaseClient.from("behaviour_records").select("*").eq("school_id", schoolId).order("created_at", { ascending: false }).limit(400);
  const local = readSchoolJson("accessug_behaviour_local", []);
  if (!r.error && Array.isArray(r.data)) {
    const ids = new Set(r.data.map((d) => String(d.id)));
    behaviour = [...r.data, ...local.filter((l) => !ids.has(String(l.id)))];
  } else {
    behaviour = local;
  }
}
async function loadReports() {
  const r = await supabaseClient.from("reports").select("*").eq("school_id", schoolId).order("created_at", { ascending: false }).limit(200);
  if (r.error) { reports = []; return; }
  reports = r.data || [];
}
async function loadNotifications() {
  const r = await supabaseClient.from("notifications").select("*").eq("recipient_user_id", session.user.id).order("created_at", { ascending: false }).limit(150);
  if (r.error) { notifications = []; return; }
  notifications = r.data || [];
  renderInbox();
  updateUnread();
}
function updateUnread() {
  const n = notifications.filter((x) => !x.is_read).length;
  if ($("unreadTotal")) $("unreadTotal").textContent = n;
  if ($("bellBadge")) {
    $("bellBadge").textContent = n > 99 ? "99+" : n;
    $("bellBadge").style.display = n ? "grid" : "none";
  }
  if ($("navUnread")) {
    $("navUnread").textContent = n > 99 ? "99+" : n;
    $("navUnread").style.display = n ? "inline-flex" : "none";
  }
}

/* =========================
   RENDERERS: TEACHERS, STUDENTS, ATTENDANCE, QR, CHARTS
========================= */
function statusBadge(s) {
  const v = String(s || "").toLowerCase();
  const c = v === "present" ? "present" : v === "authorized_absence" ? "auth" : v === "late" ? "late" : "absent";
  return `<span class="badge ${c}">${esc((s || "absent").replaceAll("_", " "))}</span>`;
}
const teacherAtt = (tid) => teacherAttendance.find((a) => String(a.teacher_id) === String(tid));
const studentAtt = (sid) => studentAttendance.find((a) => String(a.student_id) === String(sid));

let armedRemoveTeacherId = null;
let armedRemoveStudentId = null;
let armedAuthorizeKey = null;

function renderTeachers() {
  const q = ($("teacherSearch")?.value || "").trim().toLowerCase();
  const rows = teachers.filter((t) => [nameOf(t), t.email, t.username, t.employee_number, t.employee_no].some((v) => String(v || "").toLowerCase().includes(q)));
  if (!$("teachersTable")) return;
  $("teachersTable").innerHTML = rows.length ? `<div class="table-wrap"><table><thead><tr><th>Teacher</th><th>Login Email</th><th>Employee No.</th><th>Attendance</th><th>Status</th><th>Actions</th></tr></thead><tbody>${rows.map((t) => {
    const a = teacherAtt(t.id);
    return `<tr>
      <td><strong>${esc(nameOf(t))}</strong><div class="muted">${esc(t.subject || "")}</div></td>
      <td class="font-mono">${esc(t.email || t.username || "—")}</td>
      <td class="font-mono">${esc(t.employee_number || t.employee_no || "—")}</td>
      <td>${a ? statusBadge(a.status) : '<span class="badge neutral">Not recorded</span>'}</td>
      <td><span class="badge active">${esc(t.status || "Active")}</span></td>
      <td><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn small secondary" type="button" onclick="viewTeacher('${esc(t.id)}')">View</button><button class="btn small danger" type="button" onclick="deactivateTeacher('${esc(t.id)}')">Remove</button></div></td>
    </tr>`;
  }).join("")}</tbody></table></div>` : '<div class="empty">No teachers match your search.</div>';
}

function renderStudents() {
  const q = ($("studentSearch")?.value || "").trim().toLowerCase();
  const cf = $("studentClassFilter")?.value || "";
  const rows = students.filter((s) => (!cf || String(s.class_level || "") === cf) && [nameOf(s), s.email, s.student_email, s.student_number, getStudentPaymentCode(s)].some((v) => String(v || "").toLowerCase().includes(q)));
  if (!$("studentsTable")) return;
  $("studentsTable").innerHTML = rows.length ? `<div class="table-wrap"><table><thead><tr><th>Student</th><th>Student No.</th><th>Payment Code</th><th>Class</th><th>Attendance</th><th>Behaviour</th><th>Actions</th></tr></thead><tbody>${rows.map((s) => {
    const a = studentAtt(s.id);
    const pts = behaviour.filter((b) => String(b.student_id) === String(s.id)).reduce((n, b) => n + Number(b.points ?? b.score ?? 0), 0);
    const pCode = getStudentPaymentCode(s);
    return `<tr>
      <td><strong>${esc(nameOf(s))}</strong><div class="muted">${esc(s.email || s.student_email || "")}</div></td>
      <td class="font-mono">${esc(s.student_number || "—")}</td>
      <td class="font-mono">${pCode !== "—" ? `<span class="badge">${esc(pCode)}</span>` : `<button class="small-btn" type="button" onclick="assignMissingPaymentCode('${esc(s.id)}')">Generate</button>`}</td>
      <td>${esc(s.class_level || "—")}</td>
      <td>${a ? statusBadge(a.status) : '<span class="badge neutral">Not recorded</span>'}</td>
      <td><strong>${pts}</strong></td>
      <td><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn small secondary" type="button" onclick="viewStudent('${esc(s.id)}')">View</button><button class="btn small danger" type="button" onclick="deactivateStudent('${esc(s.id)}')">Remove</button></div></td>
    </tr>`;
  }).join("")}</tbody></table></div>` : '<div class="empty">No students match your search.</div>';
}

function renderTeacherAttendance() {
  if (!$("teacherAttendanceTable")) return;
  const rows = teachers.map((t) => ({ t, a: teacherAtt(t.id) }));
  $("teacherAttendanceTable").innerHTML = `<div class="table-wrap attendance-scroll"><table class="attendance-school-table"><thead><tr><th>Teacher</th><th>Sign-in</th><th>Status</th><th>Action</th></tr></thead><tbody>${rows.map((x) => {
    const a = x.a;
    const rawStatus = String(a?.status || "absent").toLowerCase().trim();
    const isAbsent = rawStatus === "absent" || !a;
    const action = isAbsent ? `<button class="btn small secondary" type="button" onclick="authorizeSchoolAttendance('teacher','${esc(x.t.id)}','${esc(a?.id || "")}')">Authorize absence</button>` : "—";
    return `<tr><td><strong>${esc(nameOf(x.t))}</strong></td><td>${a?.clock_in ? new Date(a.clock_in).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}</td><td>${a ? statusBadge(a.status) : '<span class="badge absent">Absent</span>'}</td><td>${action}</td></tr>`;
  }).join("")}</tbody></table></div>`;
}

function renderStudentAttendance() {
  if (!$("studentAttendanceTable")) return;
  $("studentAttendanceTable").innerHTML = `<div class="table-wrap attendance-scroll"><table class="attendance-school-table"><thead><tr><th>Student</th><th>Class</th><th>Status</th><th>Action</th></tr></thead><tbody>${students.map((s) => {
    const a = studentAtt(s.id);
    const rawStatus = String(a?.status || "absent").toLowerCase().trim();
    const isAbsent = rawStatus === "absent" || !a;
    const action = isAbsent ? `<button class="btn small secondary" type="button" onclick="authorizeSchoolAttendance('student','${esc(s.id)}','${esc(a?.id || "")}')">Authorize absence</button>` : "—";
    return `<tr><td><strong>${esc(nameOf(s))}</strong></td><td>${esc(s.class_level || "—")}</td><td>${a ? statusBadge(a.status) : '<span class="badge absent">Absent</span>'}</td><td>${action}</td></tr>`;
  }).join("")}</tbody></table></div>`;
}

window.authorizeSchoolAttendance = async (type, userId, attendanceId) => {
  const key = `${type}:${userId}`;
  if (armedAuthorizeKey !== key) {
    armedAuthorizeKey = key;
    toast("Click Authorize absence again within 5 seconds to confirm.");
    setTimeout(() => { if (armedAuthorizeKey === key) armedAuthorizeKey = null; }, 5000);
    return;
  }
  armedAuthorizeKey = null;
  try {
    notice("attendanceNotice", "Authorizing absence…", "info");
    const r = await invokeSchoolEdge("school-authorize-absence", {
      attendance_id: attendanceId || null,
      type,
      user_id: userId,
      school_id: schoolId,
      attendance_date: today()
    });
    if (r.error || r.data?.error) {
      const tbl = type === "teacher" ? "teacher_attendance" : "student_attendance";
      const col = type === "teacher" ? "teacher_id" : "student_id";
      if (attendanceId) {
        const u = await supabaseClient.from(tbl).update({ status: "authorized_absence" }).eq("id", attendanceId).eq("school_id", schoolId);
        if (u.error) throw new Error(r.data?.error || r.error?.message || u.error.message);
      } else {
        const ins = await supabaseClient.from(tbl).insert({ school_id: schoolId, [col]: userId, attendance_date: today(), status: "authorized_absence" });
        if (ins.error) throw new Error(r.data?.error || r.error?.message || ins.error.message);
      }
    }
    toast("Absence authorized and recorded.");
    await Promise.all([loadTeacherAttendance(), loadStudentAttendance()]);
    renderTeacherAttendance();
    renderStudentAttendance();
    loadDashboardCharts();
    logAudit("Absence Authorized", `${type} ${userId}`, today());
    notice("attendanceNotice", "Absence authorized and recorded successfully.", "ok");
  } catch (e) {
    notice("attendanceNotice", "Authorization failed: " + safeError(e), "err");
  }
};

window.deactivateTeacher = async (id) => {
  if (armedRemoveTeacherId !== id) {
    armedRemoveTeacherId = id;
    toast("Click Remove again within 5 seconds to remove this teacher.");
    setTimeout(() => { if (armedRemoveTeacherId === id) armedRemoveTeacherId = null; }, 5000);
    return;
  }
  armedRemoveTeacherId = null;
  const r = await supabaseClient.from("teachers").update({ status: "inactive" }).eq("id", id).eq("school_id", schoolId);
  if (r.error) { notice("teacherNotice", "Could not remove teacher: " + r.error.message, "err"); return; }
  logAudit("Teacher Removed", id, "Deactivated from school");
  toast("Teacher removed.");
  await loadTeachers();
  renderTeachers();
};

window.deactivateStudent = async (id) => {
  if (armedRemoveStudentId !== id) {
    armedRemoveStudentId = id;
    toast("Click Remove again within 5 seconds to remove this student.");
    setTimeout(() => { if (armedRemoveStudentId === id) armedRemoveStudentId = null; }, 5000);
    return;
  }
  armedRemoveStudentId = null;
  const r = await supabaseClient.from("students").update({ status: "inactive" }).eq("id", id).eq("school_id", schoolId);
  if (r.error) { notice("studentNotice", "Could not remove student: " + r.error.message, "err"); return; }
  logAudit("Student Removed", id, "Deactivated from school");
  toast("Student removed.");
  await loadStudents();
  renderStudents();
};

window.viewTeacher = (id) => {
  const t = teachers.find((x) => String(x.id) === String(id));
  if (!t) return;
  const a = teacherAttendance.filter((x) => String(x.teacher_id) === String(id));
  const late = a.filter((x) => String(x.status).toLowerCase() === "late").length;
  const abs = a.filter((x) => ["absent", "authorized_absence"].includes(String(x.status).toLowerCase())).length;
  openModal("Teacher Preview", `<div class="preview"><h4>${esc(nameOf(t))}</h4><div class="profile-grid"><div class="profile-item"><small>Login Email</small><strong>${esc(t.email || "—")}</strong></div><div class="profile-item"><small>Username</small><strong>${esc(t.username || "—")}</strong></div><div class="profile-item"><small>Employee No.</small><strong>${esc(t.employee_number || t.employee_no || "—")}</strong></div><div class="profile-item"><small>Phone</small><strong>${esc(t.phone || "—")}</strong></div><div class="profile-item"><small>Today's Status</small><strong>${a[0] ? esc(a[0].status) : "No record"}</strong></div><div class="profile-item"><small>Late / Absences</small><strong>${late} late · ${abs} absent</strong></div></div></div>`);
};

window.viewStudent = (id) => {
  const s = students.find((x) => String(x.id) === String(id));
  if (!s) return;
  const a = studentAttendance.filter((x) => String(x.student_id) === String(id));
  const rec = behaviour.filter((x) => String(x.student_id) === String(id));
  const pts = rec.reduce((n, b) => n + Number(b.points ?? b.score ?? 0), 0);
  const negative = rec.filter((b) => ["D", "E"].includes(String(b.grade || "").toUpperCase())).length;
  openModal("Student Preview", `<div class="preview"><h4>${esc(nameOf(s))}</h4><div class="profile-grid"><div class="profile-item"><small>Login Email</small><strong>${esc(s.email || s.student_email || "—")}</strong></div><div class="profile-item"><small>Student No.</small><strong>${esc(s.student_number || "—")}</strong></div><div class="profile-item"><small>Payment Code</small><strong>${esc(getStudentPaymentCode(s))}</strong></div><div class="profile-item"><small>Class</small><strong>${esc(s.class_level || "—")}</strong></div><div class="profile-item"><small>Today's Attendance</small><strong>${esc(a[0]?.status || "No record")}</strong></div><div class="profile-item"><small>Behaviour Total / Negative</small><strong>${pts} (${negative} D/E)</strong></div><div class="profile-item"><small>Parent / Guardian</small><strong>${esc(s.parent_name || "—")}</strong></div><div class="profile-item"><small>Parent Phone</small><strong>${esc(s.parent_phone || "—")}</strong></div></div></div>`);
};

async function loadSchoolQr() {
  const box = $("schoolQrImage"), token = $("schoolQrToken"), err = $("schoolQrError");
  if (!box || !token) return;
  if (err) err.style.display = "none";
  box.innerHTML = '<div class="empty">Loading today’s QR…</div>';
  token.textContent = "Loading…";
  const day = new Date().getDay();
  if (day === 0 || day === 6) {
    box.innerHTML = '<div class="empty">Schools are closed today. No attendance QR code is generated on weekends.</div>';
    token.textContent = "No weekend QR";
    return;
  }
  try {
    const r = await supabaseClient.rpc("get_my_school_qr");
    if (r.error) throw r.error;
    const row = Array.isArray(r.data) ? r.data[0] : r.data;
    if (!row?.token) throw new Error("No school attendance QR code is available yet.");
    token.textContent = row.token;
    box.innerHTML = "";
    const img = document.createElement("img");
    img.alt = "Today’s school attendance QR code";
    img.src = "https://api.qrserver.com/v1/create-qr-code/?size=600x600&data=" + encodeURIComponent(row.token);
    img.onerror = () => { box.innerHTML = '<div class="empty">QR image could not be loaded. Refresh to try again.</div>'; };
    box.appendChild(img);
  } catch (e) {
    box.innerHTML = '<div class="empty">No active QR code.</div>';
    token.textContent = "No active QR";
    if (err) {
      err.textContent = e.message || "Unable to load QR.";
      err.style.display = "block";
    }
  }
}
window.loadSchoolQr = loadSchoolQr;
$("schoolQrRefresh")?.addEventListener("click", loadSchoolQr);

function loadDashboardCharts() {
  const norm = (x) => String(x?.status || "").trim().toLowerCase();
  const tp = teacherAttendance.filter((x) => norm(x) === "present").length;
  const tl = teacherAttendance.filter((x) => norm(x) === "late").length;
  const ta = teacherAttendance.filter((x) => norm(x) === "absent").length;
  const tauth = teacherAttendance.filter((x) => ["authorized_absence", "authorized absent", "authorized"].includes(norm(x))).length;
  const sp = studentAttendance.filter((x) => norm(x) === "present").length;
  const sa = studentAttendance.filter((x) => norm(x) === "absent").length;
  const sauth = studentAttendance.filter((x) => ["authorized_absence", "authorized absent", "authorized"].includes(norm(x))).length;
  if ($("studentPresent")) $("studentPresent").textContent = sp;
  if ($("studentAttendanceSub")) $("studentAttendanceSub").textContent = `${sa} absent · ${sauth} authorized`;

  if (typeof window.Chart === "function") {
    if ($("attendanceChart")) {
      if (charts.att) charts.att.destroy();
      charts.att = new window.Chart($("attendanceChart"), {
        type: "doughnut",
        data: { labels: ["Present", "Absent", "Authorized absence"], datasets: [{ data: [sp, sa, sauth], backgroundColor: ["#15966b", "#d64545", "#d99419"] }] },
        options: { responsive: true, maintainAspectRatio: false, cutout: "65%", plugins: { legend: { position: "bottom" } } }
      });
    }
    if ($("teacherChart")) {
      if (charts.t) charts.t.destroy();
      charts.t = new window.Chart($("teacherChart"), {
        type: "doughnut",
        data: { labels: ["Present", "Late", "Absent", "Authorized absence"], datasets: [{ data: [tp, tl, ta, tauth], backgroundColor: ["#1769d2", "#d99419", "#d64545", "#0f9f6e"] }] },
        options: { responsive: true, maintainAspectRatio: false, cutout: "65%", plugins: { legend: { position: "bottom" } } }
      });
    }
  }
  const ranked = students.map((s) => ({
    s,
    pts: behaviour.filter((b) => String(b.student_id) === String(s.id)).reduce((n, b) => n + Number(b.points ?? b.score ?? 0), 0)
  })).sort((a, b) => b.pts - a.pts).slice(0, 5);
  if ($("topBehaviour")) {
    $("topBehaviour").innerHTML = ranked.length
      ? ranked.map((x, i) => `<div class="notice-row"><span class="pill">${i + 1}</span><div class="notice-main"><strong>${esc(nameOf(x.s))}</strong><p>${esc(x.s.class_level || "—")} · ${x.pts} pts</p></div></div>`).join("")
      : '<div class="empty">No behaviour records yet.</div>';
  }
}

/* =========================
   ADD TEACHER & ADD STUDENT (WITH EMAIL+PASSWORD+PAYMENT CODE)
========================= */
let teacherAvailableClasses = [], teacherAvailableSubjects = [];
const subjectDisplayName = (s) => s?.name || s?.subject_name || s?.title || "Subject";
const classDisplayName = (c) => c?.name || [c?.level, c?.stream].filter(Boolean).join(" ") || "Class";

async function loadTeacherAssignmentOptions(sid) {
  const status = $("teacherAssignmentLoading"), container = $("teacherAssignments"), year = $("teacherAssignmentYear");
  if (!status || !container) return;
  container.innerHTML = "";
  teacherAvailableClasses = [];
  teacherAvailableSubjects = [];
  status.style.display = "block";
  status.textContent = "Loading your classes and subjects…";
  try {
    const cr = await supabaseClient.from("classes").select("*").eq("school_id", sid).order("academic_year", { ascending: false }).order("name");
    if (cr.error) throw cr.error;
    teacherAvailableClasses = (cr.data || []).filter((c) => !c.status || String(c.status).toLowerCase() === "active");
    const ss = await supabaseClient.from("school_subjects").select("subject_id").eq("school_id", sid);
    const ids = [...new Set((ss.data || []).map((x) => String(x.subject_id)).filter(Boolean))];
    if (ids.length) {
      const sr = await supabaseClient.from("subjects").select("*").in("id", ids);
      if (!sr.error) {
        teacherAvailableSubjects = (sr.data || []).filter((s) => s.active !== false && s.is_active !== false).sort((a, b) => subjectDisplayName(a).localeCompare(subjectDisplayName(b)));
      }
    }
    if (year) year.textContent = teacherAvailableClasses.length + " class(es)";
    if (!teacherAvailableClasses.length) { status.textContent = "No active classes registered for this school yet."; return; }
    status.style.display = "none";
    container.innerHTML = teacherAvailableClasses.map((cls) => {
      const cid = esc(cls.id), name = esc(classDisplayName(cls)), yr = cls.academic_year ? " · " + cls.academic_year : "";
      const subs = teacherAvailableSubjects.map((s) => `<label class="subject-check"><input type="checkbox" class="teacher-subject-check" data-class-id="${cid}" value="${esc(s.id)}"><span>${esc(subjectDisplayName(s))}</span></label>`).join("");
      return `<div class="teacher-assignment-row" data-class-id="${cid}"><div class="assignment-class-head"><label class="assignment-class-check"><input type="checkbox" class="teacher-class-check" value="${cid}"><span>${name}${yr}</span></label><button type="button" class="assignment-select-all" data-select-class="${cid}">Select all</button></div><div class="subject-checks">${subs || '<div class="muted">No subjects mapped.</div>'}</div></div>`;
    }).join("");
    container.querySelectorAll(".teacher-class-check").forEach((cb) => cb.addEventListener("change", () => cb.closest(".teacher-assignment-row")?.classList.toggle("selected", cb.checked)));
    container.querySelectorAll(".teacher-subject-check").forEach((cb) => cb.addEventListener("change", () => {
      const row = cb.closest(".teacher-assignment-row"), cc = row?.querySelector(".teacher-class-check");
      if (cb.checked && cc) { cc.checked = true; row.classList.add("selected"); }
      if (row && !row.querySelector(".teacher-subject-check:checked") && cc) { cc.checked = false; row.classList.remove("selected"); }
    }));
    container.querySelectorAll("[data-select-class]").forEach((b) => b.addEventListener("click", () => {
      const row = container.querySelector(`.teacher-assignment-row[data-class-id="${CSS.escape(b.dataset.selectClass)}"]`);
      if (!row) return;
      const checks = [...row.querySelectorAll(".teacher-subject-check")], all = checks.some((x) => !x.checked);
      checks.forEach((x) => { x.checked = all; });
      const cc = row.querySelector(".teacher-class-check");
      if (cc) cc.checked = all;
      row.classList.toggle("selected", all);
      b.textContent = all ? "Clear" : "Select all";
    }));
  } catch (e) {
    status.textContent = e.message || String(e);
    status.style.display = "block";
  }
}
function getTeacherAssignmentsFromForm() {
  const result = [];
  document.querySelectorAll(".teacher-assignment-row").forEach((row) => {
    const cc = row.querySelector(".teacher-class-check");
    if (!cc?.checked) return;
    const ids = [...row.querySelectorAll(".teacher-subject-check:checked")].map((x) => x.value);
    if (!ids.length) throw new Error("Select at least one subject for each selected class.");
    result.push({ classId: cc.value, subjectIds: ids });
  });
  if (!result.length) throw new Error("Select at least one class and subject.");
  return result;
}
function schoolFormSelect() {
  [$("teacherSchool"), $("studentSchool")].forEach((el) => {
    if (el) {
      el.innerHTML = `<option value="${esc(schoolId)}">${esc(school?.name || "Your school")}</option>`;
      el.value = schoolId;
    }
  });
}
window.openTeacherModal = () => {
  clearMessage("teacherMessage");
  $("teacherForm")?.reset();
  if ($("teacherEmail")) $("teacherEmail").dataset.userEdited = "";
  if ($("teacherPassword")) $("teacherPassword").value = generateStrongPassword();
  schoolFormSelect();
  $("teacherModal")?.classList.add("show");
  loadTeacherAssignmentOptions(schoolId);
};
window.closeTeacherModal = () => { $("teacherModal")?.classList.remove("show"); clearMessage("teacherMessage"); };
window.openStudentModal = async () => {
  clearMessage("studentMessage");
  $("studentForm")?.reset();
  if ($("studentEmail")) $("studentEmail").dataset.userEdited = "";
  if ($("studentPassword")) $("studentPassword").value = generateStrongPassword();
  if ($("studentParentPassword")) $("studentParentPassword").value = generateStrongPassword();
  if ($("studentPaymentCode")) $("studentPaymentCode").value = generateStudentPaymentCode();
  schoolFormSelect();
  $("studentModal")?.classList.add("show");
  const cls = $("studentClass");
  if (cls) {
    cls.disabled = true;
    cls.innerHTML = '<option value="">Loading classes…</option>';
    const r = await supabaseClient.from("classes").select("id,name,level,stream,academic_year,status").eq("school_id", schoolId).order("academic_year", { ascending: false }).order("name");
    cls.innerHTML = '<option value="">Select a class / stream</option>' + (r.data || []).filter((x) => !x.status || String(x.status).toLowerCase() === "active").map((x) => `<option value="${esc(x.id)}">${esc(classDisplayName(x))}${x.academic_year ? " — " + x.academic_year : ""}</option>`).join("");
    cls.disabled = false;
  }
};
window.closeStudentModal = () => { $("studentModal")?.classList.remove("show"); clearMessage("studentMessage"); };

$("generateTeacherPwBtn")?.addEventListener("click", () => {
  if ($("teacherPassword")) { $("teacherPassword").value = generateStrongPassword(); $("teacherPassword").type = "text"; }
});
$("generateStudentPwBtn")?.addEventListener("click", () => {
  if ($("studentPassword")) { $("studentPassword").value = generateStrongPassword(); $("studentPassword").type = "text"; }
});
$("generateStudentPayCodeBtn")?.addEventListener("click", () => {
  if ($("studentPaymentCode")) $("studentPaymentCode").value = generateStudentPaymentCode();
});
wireAutoEmailField(["teacherFirstName", "teacherLastName"], "teacherEmail");
wireAutoEmailField(["studentFirstName", "studentLastName"], "studentEmail");

function wireUserSuggest(firstId, lastId, inputId, boxId) {
  const update = () => {
    const f = String($(firstId)?.value || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    const l = String($(lastId)?.value || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    const box = $(boxId), inp = $(inputId);
    if (!f || !l) { if (box) box.textContent = "Enter first and last name."; return; }
    const opts = [`${f}.${l}`, `${f}${l}`];
    if (box) box.innerHTML = opts.map((x) => `<button type="button" class="small-btn" style="margin:2px" onclick="document.getElementById('${inputId}').value='${x}'">${x}</button>`).join("");
    if (inp && !inp.value.trim()) inp.value = opts[0];
  };
  $(firstId)?.addEventListener("input", update);
  $(lastId)?.addEventListener("input", update);
}
wireUserSuggest("teacherFirstName", "teacherLastName", "teacherUsername", "teacherUsernameSuggestions");
wireUserSuggest("studentFirstName", "studentLastName", "studentUsername", "studentUsernameSuggestions");
$("studentParentName")?.addEventListener("input", function () {
  const w = this.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (w.length < 2) return;
  const f = w[0].replace(/[^a-z0-9]/g, ""), l = w[w.length - 1].replace(/[^a-z0-9]/g, "");
  const opts = [`${f}.${l}`, `${f}${l}`];
  if ($("studentParentUsernameSuggestions")) {
    $("studentParentUsernameSuggestions").innerHTML = opts.map((x) => `<button type="button" class="small-btn" style="margin:2px" onclick="document.getElementById('studentParentUsername').value='${x}'">${x}</button>`).join("");
  }
  if ($("studentParentUsername") && !$("studentParentUsername").value.trim()) $("studentParentUsername").value = opts[0];
  if ($("studentParentEmail") && !$("studentParentEmail").value.trim()) $("studentParentEmail").value = `${opts[0]}@${getSchoolDomainSlug()}`;
});

$("teacherForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("saveTeacherBtn");
  btn.disabled = true; btn.textContent = "Creating Login & Saving…";
  clearMessage("teacherMessage");
  try {
    const plan = getTeacherAssignmentsFromForm();
    const first = $("teacherFirstName").value.trim();
    const last = $("teacherLastName").value.trim();
    const username = $("teacherUsername").value.trim();
    const email = $("teacherEmail").value.trim().toLowerCase();
    const password = $("teacherPassword").value;
    if (!first || !last || !username) throw new Error("First name, last name and username are required.");
    if (!email || password.length < 6) throw new Error("Provide a valid Authenticated Login Email and Password (min 6 characters).");
    const subjectNames = [...new Set(plan.flatMap((p) => p.subjectIds.map((id) => subjectDisplayName(teacherAvailableSubjects.find((s) => String(s.id) === String(id))))))];
    const empNo = $("teacherEmployeeNumber").value.trim() || `TCH-${Math.floor(1000 + Math.random() * 8999)}`;

    const payload = {
      type: "teacher", school_id: schoolId, username, email, password, teacher_email: email, teacher_password: password,
      first_name: first, last_name: last, gender: $("teacherGender").value || null,
      date_of_birth: $("teacherDob").value || null, phone: $("teacherPhone").value.trim() || null,
      employee_number: empNo, subject: subjectNames.join(", ") || "Assigned",
      address: $("teacherAddress").value.trim() || null
    };

    let teacherId = null, finalEmail = email, finalPw = password, authNote = "";
    const edgeRes = await invokeSchoolEdge("school-register-user", payload);
    if (!edgeRes.error && !edgeRes.data?.error && (edgeRes.data?.record_id || edgeRes.data?.record?.id)) {
      teacherId = edgeRes.data.record_id || edgeRes.data.record?.id;
      finalEmail = edgeRes.data.teacher_email || email;
      finalPw = edgeRes.data.teacher_password || password;
    } else {
      const auth = await provisionAuthAccount({ email, password, fullName: `${first} ${last}`, role: "teacher", username });
      if (!auth.ok) authNote = ` (Auth note: ${auth.error})`;
      const baseRow = {
        school_id: schoolId, first_name: first, last_name: last, gender: payload.gender,
        date_of_birth: payload.date_of_birth, phone: payload.phone, employee_number: empNo,
        subject: payload.subject, address: payload.address, status: "Active"
      };
      let ins = await supabaseClient.from("teachers").insert({ ...baseRow, user_id: auth.userId || null, email: finalEmail, username }).select("id").single();
      if (ins.error) {
        ins = await supabaseClient.from("teachers").insert(baseRow).select("id").single();
        if (ins.error) throw new Error(ins.error.message || edgeRes.data?.error || edgeRes.error?.message || "Could not create teacher.");
      }
      teacherId = ins.data?.id;
    }

    if (teacherId) {
      await supabaseClient.from("teachers").update({ email: finalEmail, username }).eq("id", teacherId).then(() => {}).catch(() => {});
      const rows = plan.flatMap((p) => p.subjectIds.map((subject_id) => {
        const c = teacherAvailableClasses.find((x) => String(x.id) === String(p.classId));
        return { teacher_id: teacherId, class_id: p.classId, subject_id, academic_year: c?.academic_year || new Date().getFullYear(), status: "active" };
      }));
      await supabaseClient.from("teacher_class_assignments").insert(rows).then(() => {}).catch(() => {});
    }
    showMessage("teacherMessage", `✓ ${first} ${last} registered${authNote}.\nLogin Email: ${finalEmail}\nPassword: ${finalPw}`, "ok");
    logAudit("Teacher Registered", `${first} ${last}`, `Email: ${finalEmail}`);
    await loadTeachers();
    renderTeachers();
  } catch (err) {
    showMessage("teacherMessage", safeError(err), "error");
  } finally {
    btn.disabled = false; btn.textContent = "Save Teacher & Create Login";
  }
});

$("studentForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("saveStudentBtn");
  btn.disabled = true; btn.textContent = "Creating Logins & Saving…";
  clearMessage("studentMessage");
  try {
    const classId = $("studentClass").value;
    if (!classId) throw new Error("Select a class / stream.");
    const c = await supabaseClient.from("classes").select("id,name,level,stream,academic_year").eq("id", classId).eq("school_id", schoolId).maybeSingle();
    if (c.error || !c.data) throw new Error("Selected class does not belong to this school.");

    const first = $("studentFirstName").value.trim(), last = $("studentLastName").value.trim();
    const username = $("studentUsername").value.trim();
    const studentEmail = $("studentEmail").value.trim().toLowerCase();
    const studentPassword = $("studentPassword").value;
    const parentName = $("studentParentName").value.trim();
    const parentUsername = $("studentParentUsername").value.trim();
    const parentPhone = $("studentParentPhone").value.trim();
    const parentEmail = $("studentParentEmail").value.trim().toLowerCase() || `${parentUsername}@${getSchoolDomainSlug()}`;
    const parentPassword = $("studentParentPassword").value || generateStrongPassword();
    const payCode = $("studentPaymentCode").value.trim().toUpperCase() || generateStudentPaymentCode();
    const payProvider = $("studentPaymentProvider").value || "SchoolPay";
    const studentNum = $("studentNumber").value.trim() || `STU-${Math.floor(10000 + Math.random() * 89999)}`;

    if (!first || !last || !username || !parentName || !parentUsername || !parentPhone) {
      throw new Error("Student and Parent required fields must be filled.");
    }
    if (!studentEmail || studentPassword.length < 6) {
      throw new Error("Provide a valid Student Login Email and Password (min 6 chars).");
    }

    const body = {
      type: "student", school_id: schoolId, username, email: studentEmail, password: studentPassword,
      student_email: studentEmail, student_password: studentPassword, first_name: first, last_name: last,
      gender: $("studentGender").value || null, date_of_birth: $("studentDob").value || null,
      student_number: studentNum, class_id: classId, class_level: classDisplayName(c.data),
      parent_name: parentName, parent_username: parentUsername, parent_phone: parentPhone,
      parent_email: parentEmail, parent_password: parentPassword,
      address: $("studentAddress").value.trim() || null, payment_code: payCode, payment_provider: payProvider
    };

    let sid = null, sEmail = studentEmail, sPw = studentPassword, pEmail = parentEmail, pPw = parentPassword, note = "";
    const edgeRes = await invokeSchoolEdge("school-register-user", body);
    if (!edgeRes.error && !edgeRes.data?.error && (edgeRes.data?.record_id || edgeRes.data?.record?.id)) {
      sid = edgeRes.data.record_id || edgeRes.data.record?.id;
      sEmail = edgeRes.data.student_email || studentEmail;
      sPw = edgeRes.data.student_password || studentPassword;
      pEmail = edgeRes.data.parent_email || parentEmail;
      pPw = edgeRes.data.parent_password || parentPassword;
    } else {
      const stuAuth = await provisionAuthAccount({ email: studentEmail, password: studentPassword, fullName: `${first} ${last}`, role: "student", username });
      const parAuth = await provisionAuthAccount({ email: parentEmail, password: parentPassword, fullName: parentName, role: "parent", username: parentUsername });
      if (!stuAuth.ok) note = ` (Auth note: ${stuAuth.error})`;
      const baseRow = {
        school_id: schoolId, class_id: classId, class_level: classDisplayName(c.data),
        first_name: first, last_name: last, student_number: studentNum, gender: body.gender,
        date_of_birth: body.date_of_birth, parent_name: parentName, parent_phone: parentPhone,
        address: body.address, status: "Active"
      };
      let ins = await supabaseClient.from("students").insert({ ...baseRow, user_id: stuAuth.userId || null, email: sEmail, username, parent_username: parentUsername, parent_user_id: parAuth.userId || null, payment_code: payCode, payment_provider: payProvider }).select("id").single();
      if (ins.error) {
        ins = await supabaseClient.from("students").insert(baseRow).select("id").single();
        if (ins.error) throw new Error(ins.error.message || edgeRes.data?.error || edgeRes.error?.message || "Student save failed.");
      }
      sid = ins.data?.id;
    }

    if (sid) {
      paymentCodesMap[String(sid)] = { code: payCode, provider: payProvider };
      writeSchoolJson("accessug_payment_codes", paymentCodesMap);
      await supabaseClient.from("students").update({ email: sEmail, username, parent_username: parentUsername, payment_code: payCode, payment_provider: payProvider }).eq("id", sid).then(() => {}).catch(() => {});
    }
    showMessage("studentMessage", `✓ ${first} ${last} registered${note}.\nPayment Code: ${payCode} (${payProvider})\nStudent Login: ${sEmail} | Password: ${sPw}\nParent Login: ${pEmail} | Password: ${pPw}`, "ok");
    logAudit("Student Registered", `${first} ${last}`, `Code: ${payCode} · ${sEmail}`);
    await loadStudents();
    renderStudents();
  } catch (err) {
    showMessage("studentMessage", safeError(err), "error");
  } finally {
    btn.disabled = false; btn.textContent = "Save Student & Create Logins";
  }
});

/* =========================
   INITIAL BOOT
========================= */
function startSchoolAttendanceRealtime() {
  if (!schoolId) return;
  try {
    supabaseClient.channel("school-attendance-live-" + String(schoolId))
      .on("postgres_changes", { event: "*", schema: "public", table: "student_attendance", filter: "school_id=eq." + String(schoolId) }, async () => { await loadStudentAttendance(); renderStudentAttendance(); loadDashboardCharts(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "teacher_attendance", filter: "school_id=eq." + String(schoolId) }, async () => { await loadTeacherAttendance(); renderTeacherAttendance(); loadDashboardCharts(); })
      .subscribe();
  } catch {}
}

async function initialLoad() {
  try {
    const auth = await withTimeout(supabaseClient.auth.getSession(), 3500, "Auth check");
    if (auth.error) throw auth.error;
    session = auth.data.session;
    if (!session?.user) { location.replace("./admin-login.html?portal=school"); return; }

    const meta = session.user.user_metadata || {};
    const storedId = sessionStorage.getItem("accessug_school_id") || localStorage.getItem("accessug_school_id");
    const storedName = sessionStorage.getItem("accessug_school_name") || localStorage.getItem("accessug_school_name");
    try {
      const rr = await withTimeout(supabaseClient.rpc("school_find_by_user", { p_user_id: session.user.id }), 3000, "School lookup");
      if (!rr.error && rr.data) schoolId = rr.data;
    } catch {}
    if (!schoolId) schoolId = meta.school_id || storedId || null;
    if (!schoolId) {
      try {
        const pr = await supabaseClient.from("profiles").select("role,school_id").eq("id", session.user.id).maybeSingle();
        if (pr.data?.school_id) schoolId = pr.data.school_id;
        else if (["administrator", "platform_admin", "admin", "super_admin"].includes(String(pr.data?.role || "").toLowerCase())) {
          const sr = await supabaseClient.from("schools").select("id,name").order("name").limit(1);
          if (sr.data?.[0]) { schoolId = sr.data[0].id; school = sr.data[0]; }
        }
      } catch {}
    }
    if (!school && storedName) school = { id: schoolId, name: storedName };

    applyAppearance(getSavedAppearance());
    renderSchoolShell();

    if (!schoolId) {
      notice("dashNotice", "Your school could not be identified. Please sign out and sign in again.", "err");
      return;
    }
    sessionStorage.setItem("accessug_school_id", String(schoolId));
    localStorage.setItem("accessug_school_id", String(schoolId));

    paymentCodesMap = readSchoolJson("accessug_payment_codes", {});
    scaleSettings = readSchoolJson("accessug_scale_settings", {});
    auditLogs = readSchoolJson("accessug_school_audit", []);
    broadcastHistory = readSchoolJson("accessug_school_broadcasts", []);
    timetableSlots = readSchoolJson("accessug_timetable_slots", []);
    officialCalendarEvents = readSchoolJson("accessug_official_calendar", []);
    reportTemplatesCache = readSchoolJson("accessug_report_templates", []);

    void withTimeout(loadSchool(), 3500, "School details").then(() => {
      localStorage.setItem("accessug_school_name", school?.name || "");
      applyAppearance(getSavedAppearance());
    }).catch(() => {});

    await Promise.all([
      ["teachers", loadTeachers], ["students", loadStudents], ["classes", loadClasses],
      ["subjects", loadSchoolSubjectsCatalog], ["teacher attendance", loadTeacherAttendance],
      ["student attendance", loadStudentAttendance], ["behaviour", loadBehaviour],
      ["reports", loadReports], ["notifications", loadNotifications]
    ].map(async ([lbl, fn]) => {
      try { await withTimeout(fn(), 6500, lbl); } catch (e) { console.warn(lbl, e); }
    }));

    renderTeachers();
    renderStudents();
    renderTeacherAttendance();
    renderStudentAttendance();
    if (typeof window.renderReports === "function") window.renderReports();
    if (typeof window.renderInbox === "function") window.renderInbox();
    if (typeof window.initBehaviourModule === "function") window.initBehaviourModule();
    if (typeof window.syncSchoolProcaFromSupabase === "function") {
      try { await withTimeout(window.syncSchoolProcaFromSupabase(), 4500, "PROCA sync"); } catch {}
    }
    try { loadDashboardCharts(); } catch {}
    startSchoolAttendanceRealtime();
  } catch (e) {
    notice("dashNotice", "Dashboard opened, but some data could not sync: " + safeError(e), "err");
  }
}

$("refreshTeachers")?.addEventListener("click", async () => { await loadTeachers(); renderTeachers(); });
$("refreshStudents")?.addEventListener("click", async () => { await loadStudents(); renderStudents(); });
$("refreshTeacherAttendance")?.addEventListener("click", async () => { await loadTeacherAttendance(); renderTeacherAttendance(); loadDashboardCharts(); });
$("refreshStudentAttendance")?.addEventListener("click", async () => { await loadStudentAttendance(); renderStudentAttendance(); loadDashboardCharts(); });
$("teacherSearch")?.addEventListener("input", renderTeachers);
$("studentSearch")?.addEventListener("input", renderStudents);
$("studentClassFilter")?.addEventListener("change", renderStudents);
$("logoutBtn")?.addEventListener("click", async () => { await supabaseClient.auth.signOut(); location.replace("./admin-login.html?portal=school"); });
supabaseClient.auth.onAuthStateChange((e) => { if (e === "SIGNED_OUT") location.replace("./admin-login.html?portal=school"); });

window.addEventListener("DOMContentLoaded", initialLoad);
