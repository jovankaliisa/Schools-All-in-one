/* ACCESS UG — School Control Center Modules */
/* Depends on globals & helpers from school-dashboard-core.js */

/* =========================
   1. QUICK ADD BUTTONS & GOVERNANCE BANNER
========================= */
$("addTeacherBtn")?.addEventListener("click", () => window.openTeacherModal?.());
$("addStudentBtn")?.addEventListener("click", () => window.openStudentModal?.());
$("dashRefreshBtn")?.addEventListener("click", async () => {
  toast("Refreshing school data…");
  await Promise.all([
    loadTeachers(), loadStudents(), loadClasses(), loadTeacherAttendance(),
    loadStudentAttendance(), loadBehaviour(), loadReports(), loadNotifications()
  ].map((p) => p.catch(() => {})));
  renderTeachers(); renderStudents(); renderTeacherAttendance(); renderStudentAttendance();
  if (typeof window.renderReports === "function") window.renderReports();
  if (typeof window.initBehaviourModule === "function") window.initBehaviourModule();
  loadDashboardCharts();
  toast("School data synchronized.");
});

/* =========================
   2. STAFF & CO-ADMINISTRATORS MODULE
========================= */
let staffSearchVal = "";
let staffRoleFilterVal = "";
let armedDeleteStaffId = null;

async function loadStaff() {
  if (!schoolId) return;
  const local = readSchoolJson("accessug_school_staff", []);
  try {
    const r = await supabaseClient.from("staff").select("*").eq("school_id", schoolId).order("created_at", { ascending: false });
    if (!r.error && Array.isArray(r.data)) {
      const dbRows = r.data.filter((x) => String(x.status || "active").toLowerCase() !== "inactive");
      const dbIds = new Set(dbRows.map((x) => String(x.id)));
      const dbEmails = new Set(dbRows.map((x) => String(x.email || "").toLowerCase()).filter(Boolean));
      staffCache = [...dbRows, ...local.filter((l) => !dbIds.has(String(l.id)) && !dbEmails.has(String(l.email || "").toLowerCase()))];
    } else {
      staffCache = local;
    }
  } catch {
    staffCache = local;
  }
  if ($("navStaffCount")) $("navStaffCount").textContent = staffCache.length;
  renderStaffTable();
}
window.loadStaff = loadStaff;

function renderStaffTable() {
  const box = $("staffTable");
  if (!box) return;
  const q = ($("staffSearch")?.value || staffSearchVal || "").trim().toLowerCase();
  const rf = $("staffRoleFilter")?.value || staffRoleFilterVal || "";
  const rows = staffCache.filter((s) => {
    const role = String(s.role || s.staff_role || s.department || "").toLowerCase();
    if (rf && !role.includes(rf.toLowerCase())) return false;
    return [s.full_name, s.first_name, s.last_name, s.email, s.phone, s.role, s.staff_role, s.department, s.employee_number]
      .some((v) => String(v || "").toLowerCase().includes(q));
  });
  if ($("staffTotalCount")) $("staffTotalCount").textContent = staffCache.length;
  if ($("staffAdminCount")) $("staffAdminCount").textContent = staffCache.filter((s) => /admin|bursar|secretary/i.test(String(s.role || s.staff_role || ""))).length;
  if ($("staffSupportCount")) $("staffSupportCount").textContent = staffCache.filter((s) => /cook|kitchen|clean|secur|driver|nurse|matron|librar/i.test(String(s.role || s.staff_role || ""))).length;

  box.innerHTML = rows.length ? `<div class="table-wrap"><table><thead><tr><th>Staff Member</th><th>Role / Department</th><th>Login Email</th><th>Phone</th><th>Status</th><th>Actions</th></tr></thead><tbody>${rows.map((s) => {
    const fullName = s.full_name || nameOf(s);
    const roleLbl = s.role || s.staff_role || "Staff";
    const isAdminRole = /admin|bursar|secretary/i.test(roleLbl);
    return `<tr>
      <td><strong>${esc(fullName)}</strong><div class="muted">${esc(s.employee_number || "")}</div></td>
      <td><span class="badge ${isAdminRole ? "auth" : "neutral"}">${esc(roleLbl)}</span>${s.department ? `<div class="muted">${esc(s.department)}</div>` : ""}</td>
      <td class="font-mono">${esc(s.email || "—")}</td>
      <td>${esc(s.phone || "—")}</td>
      <td><span class="badge active">${esc(s.status || "Active")}</span></td>
      <td><div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn small secondary" type="button" onclick="openStaffModal('${esc(s.id)}')">Edit</button>
        <button class="btn small danger" type="button" onclick="deleteStaffMember('${esc(s.id)}')">Remove</button>
      </div></td>
    </tr>`;
  }).join("")}</tbody></table></div>` : '<div class="empty">No staff members registered yet. Click "+ Add Staff / Co-Admin" to register cooks, bursars, nurses, security, or co-administrators with login credentials.</div>';
}

window.openStaffModal = (id = "") => {
  clearMessage("staffMessage");
  $("staffForm")?.reset();
  if ($("staffId")) $("staffId").value = id || "";
  if ($("staffEmail")) $("staffEmail").dataset.userEdited = "";
  if (id) {
    const s = staffCache.find((x) => String(x.id) === String(id));
    if (s) {
      const parts = String(s.full_name || "").split(/\s+/);
      if ($("staffFirstName")) $("staffFirstName").value = s.first_name || parts[0] || "";
      if ($("staffLastName")) $("staffLastName").value = s.last_name || parts.slice(1).join(" ") || "";
      if ($("staffRoleSelect")) {
        const matched = [...$("staffRoleSelect").options].some((o) => o.value === (s.role || s.staff_role));
        $("staffRoleSelect").value = matched ? (s.role || s.staff_role) : "Custom";
      }
      if ($("staffCustomRole")) $("staffCustomRole").value = s.role || s.staff_role || "";
      if ($("staffDepartment")) $("staffDepartment").value = s.department || "";
      if ($("staffPhone")) $("staffPhone").value = s.phone || "";
      if ($("staffEmpNo")) $("staffEmpNo").value = s.employee_number || "";
      if ($("staffEmail")) { $("staffEmail").value = s.email || ""; $("staffEmail").dataset.userEdited = "true"; }
      if ($("staffPassword")) { $("staffPassword").value = ""; $("staffPassword").required = false; }
      if ($("staffModalTitle")) $("staffModalTitle").textContent = "Edit Staff Member";
    }
  } else {
    if ($("staffModalTitle")) $("staffModalTitle").textContent = "Add Staff / Co-Administrator";
    if ($("staffPassword")) { $("staffPassword").value = generateStrongPassword(); $("staffPassword").required = true; }
  }
  $("staffCustomRoleWrap")?.classList.toggle("hidden", $("staffRoleSelect")?.value !== "Custom");
  $("staffModal")?.classList.add("show");
};
window.closeStaffModal = () => { $("staffModal")?.classList.remove("show"); clearMessage("staffMessage"); };

$("staffRoleSelect")?.addEventListener("change", (e) => {
  $("staffCustomRoleWrap")?.classList.toggle("hidden", e.target.value !== "Custom");
});
$("generateStaffPwBtn")?.addEventListener("click", () => {
  if ($("staffPassword")) { $("staffPassword").value = generateStrongPassword(); $("staffPassword").type = "text"; }
});
wireAutoEmailField(["staffFirstName", "staffLastName"], "staffEmail");

$("staffForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("saveStaffBtn");
  btn.disabled = true; btn.textContent = "Saving & Creating Login…";
  clearMessage("staffMessage");
  try {
    const id = $("staffId")?.value || "";
    const first = $("staffFirstName").value.trim();
    const last = $("staffLastName").value.trim();
    const fullName = `${first} ${last}`.trim();
    const selRole = $("staffRoleSelect").value;
    const roleLabel = selRole === "Custom" ? ($("staffCustomRole").value.trim() || "Staff") : selRole;
    const dept = $("staffDepartment").value.trim() || roleLabel;
    const phone = $("staffPhone").value.trim() || null;
    const empNo = $("staffEmpNo").value.trim() || `STF-${Math.floor(1000 + Math.random() * 8999)}`;
    const email = $("staffEmail").value.trim().toLowerCase();
    const password = $("staffPassword").value;
    if (!first || !last || !email) throw new Error("First name, last name, and login email are required.");
    if (!id && password.length < 6) throw new Error("Password must be at least 6 characters for new accounts.");

    const isSchoolAdmin = /school admin|co-administrator/i.test(roleLabel);
    const sysRole = isSchoolAdmin ? "school" : "staff";
    let authUserId = null, authNote = "";

    if (!id || password.length >= 6) {
      const edge = await invokeSchoolEdge("school-register-user", {
        type: "staff", school_id: schoolId, first_name: first, last_name: last, full_name: fullName,
        email, password, staff_role: roleLabel, role: sysRole, department: dept, phone, employee_number: empNo
      });
      if (!edge.error && !edge.data?.error) {
        authUserId = edge.data?.user_id || edge.data?.record?.user_id || null;
      } else {
        const auth = await provisionAuthAccount({ email, password: password || generateStrongPassword(), fullName, role: sysRole, staffRole: roleLabel });
        if (auth.ok) authUserId = auth.userId;
        else authNote = ` (Auth note: ${auth.error})`;
      }
    }

    const rowData = {
      id: id || ("stf_" + Date.now() + "_" + Math.floor(Math.random() * 999)),
      school_id: schoolId,
      user_id: authUserId,
      first_name: first,
      last_name: last,
      full_name: fullName,
      role: roleLabel,
      staff_role: roleLabel,
      department: dept,
      phone,
      employee_number: empNo,
      email,
      status: "Active",
      created_at: new Date().toISOString()
    };

    if (id) {
      const u = await supabaseClient.from("staff").update({ first_name: first, last_name: last, full_name: fullName, role: roleLabel, department: dept, phone, employee_number: empNo, email }).eq("id", id).eq("school_id", schoolId);
      if (u.error) console.warn("staff table update fallback:", u.error.message);
      const local = readSchoolJson("accessug_school_staff", []);
      const idx = local.findIndex((x) => String(x.id) === String(id));
      if (idx >= 0) local[idx] = { ...local[idx], ...rowData };
      else local.unshift(rowData);
      writeSchoolJson("accessug_school_staff", local);
    } else {
      const dbPayload = { school_id: schoolId, user_id: authUserId, first_name: first, last_name: last, full_name: fullName, role: roleLabel, department: dept, phone, employee_number: empNo, email, status: "Active" };
      const ins = await supabaseClient.from("staff").insert(dbPayload).select("*").single();
      if (!ins.error && ins.data) rowData.id = ins.data.id;
      const local = readSchoolJson("accessug_school_staff", []);
      local.unshift(rowData);
      writeSchoolJson("accessug_school_staff", local);
    }

    logAudit(id ? "Staff Updated" : "Staff Registered", fullName, `${roleLabel} · ${email}`);
    showMessage("staffMessage", `✓ ${fullName} (${roleLabel}) saved${authNote}.\nLogin Email: ${email}${password ? "\nPassword: " + password : ""}`, "ok");
    await loadStaff();
  } catch (err) {
    showMessage("staffMessage", safeError(err), "error");
  } finally {
    btn.disabled = false; btn.textContent = "Save Staff & Create Login";
  }
});

window.deleteStaffMember = async (id) => {
  if (armedDeleteStaffId !== id) {
    armedDeleteStaffId = id;
    toast("Click Remove again within 5 seconds to deactivate this staff member.");
    setTimeout(() => { if (armedDeleteStaffId === id) armedDeleteStaffId = null; }, 5000);
    return;
  }
  armedDeleteStaffId = null;
  await supabaseClient.from("staff").update({ status: "inactive" }).eq("id", id).eq("school_id", schoolId).then(() => {}).catch(() => {});
  const local = readSchoolJson("accessug_school_staff", []).filter((x) => String(x.id) !== String(id));
  writeSchoolJson("accessug_school_staff", local);
  staffCache = staffCache.filter((x) => String(x.id) !== String(id));
  renderStaffTable();
  logAudit("Staff Removed", id, "Deactivated");
  toast("Staff member removed.");
};

$("addStaffBtn")?.addEventListener("click", () => window.openStaffModal());
$("refreshStaffBtn")?.addEventListener("click", loadStaff);
$("staffSearch")?.addEventListener("input", renderStaffTable);
$("staffRoleFilter")?.addEventListener("change", renderStaffTable);
$("exportStaffBtn")?.addEventListener("click", () => {
  const csv = ["Name,Role,Department,Email,Phone,Employee No"]
    .concat(staffCache.map((s) => [s.full_name || nameOf(s), s.role || "", s.department || "", s.email || "", s.phone || "", s.employee_number || ""].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")))
    .join("\n");
  downloadCsv(`school-staff-${today()}.csv`, csv);
});

/* =========================
   3. FLEXIBLE BEHAVIOUR & ASSESSMENT SCALE MODULE
========================= */
const DEFAULT_SCALE = { maxBehaviour: 59, maxAssessment: 100, mode: "assessment" };
let armedDeleteBehaviourId = null;

function getActiveScale() {
  const s = scaleSettings && Number(scaleSettings.maxBehaviour) >= 5 ? scaleSettings : DEFAULT_SCALE;
  return {
    maxBehaviour: Math.max(5, Math.min(500, Number(s.maxBehaviour || 59))),
    maxAssessment: Math.max(10, Math.min(500, Number(s.maxAssessment || 100))),
    mode: s.mode || "assessment"
  };
}
function scoreToGrade(score, maxVal = getActiveScale().maxBehaviour) {
  const pct = (Number(score || 0) / Math.max(1, Number(maxVal))) * 100;
  if (pct >= 80) return "A";
  if (pct >= 65) return "B";
  if (pct >= 50) return "C";
  if (pct >= 35) return "D";
  return "E";
}
function gradeDefaultScore(grade, maxVal = getActiveScale().maxBehaviour) {
  const map = { A: 0.9, B: 0.72, C: 0.57, D: 0.4, E: 0.2 };
  return Math.round((map[String(grade || "A").toUpperCase()] ?? 0.7) * Number(maxVal));
}

async function initBehaviourModule() {
  if (!schoolId) return;
  try {
    const r = await supabaseClient.from("school_settings").select("*").eq("school_id", schoolId).maybeSingle();
    if (!r.error && r.data) {
      if (Number(r.data.behaviour_max_scale) >= 5) scaleSettings.maxBehaviour = Number(r.data.behaviour_max_scale);
      if (Number(r.data.assessment_max_scale) >= 10) scaleSettings.maxAssessment = Number(r.data.assessment_max_scale);
      writeSchoolJson("accessug_scale_settings", scaleSettings);
    }
  } catch {}
  renderScaleUI();
  renderBehaviour();
}
window.initBehaviourModule = initBehaviourModule;

function renderScaleUI() {
  const sc = getActiveScale();
  if ($("behMaxInput")) $("behMaxInput").value = sc.maxBehaviour;
  if ($("acadMaxInput")) $("acadMaxInput").value = sc.maxAssessment;
  if ($("behScaleMode")) $("behScaleMode").value = sc.mode;
  if ($("behScaleBadge")) $("behScaleBadge").textContent = `Out of ${sc.maxBehaviour}`;
  document.querySelectorAll("[data-beh-preset]").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.behPreset) === sc.maxBehaviour);
  });
  const m = sc.maxBehaviour;
  if ($("scaleBandPreview")) {
    $("scaleBandPreview").innerHTML = [
      ["A (Exemplary)", `${Math.ceil(m * 0.8)}–${m}`, "present"],
      ["B (Good)", `${Math.ceil(m * 0.65)}–${Math.ceil(m * 0.8) - 1}`, "active"],
      ["C (Fair)", `${Math.ceil(m * 0.5)}–${Math.ceil(m * 0.65) - 1}`, "auth"],
      ["D (Concern)", `${Math.ceil(m * 0.35)}–${Math.ceil(m * 0.5) - 1}`, "late"],
      ["E (Critical)", `0–${Math.ceil(m * 0.35) - 1}`, "absent"]
    ].map(([lbl, rng, cls]) => `<span class="badge ${cls}">${lbl}: ${rng}/${m}</span>`).join(" ");
  }
}

async function saveScaleSettings(maxBeh, maxAcad, mode) {
  scaleSettings = {
    maxBehaviour: Math.max(5, Math.min(500, Number(maxBeh) || 59)),
    maxAssessment: Math.max(10, Math.min(500, Number(maxAcad) || 100)),
    mode: mode || "assessment"
  };
  writeSchoolJson("accessug_scale_settings", scaleSettings);
  renderScaleUI();
  renderBehaviour();
  try {
    await supabaseClient.from("school_settings").upsert({
      school_id: schoolId, updated_by: session?.user?.id || null, updated_at: new Date().toISOString()
    }, { onConflict: "school_id" });
    await supabaseClient.from("school_settings").update({
      behaviour_max_scale: scaleSettings.maxBehaviour,
      assessment_max_scale: scaleSettings.maxAssessment
    }).eq("school_id", schoolId);
  } catch {}
  logAudit("Scale Updated", `Behaviour /${scaleSettings.maxBehaviour}`, `Exam /${scaleSettings.maxAssessment}`);
  toast(`Assessment scale updated: Behaviour out of ${scaleSettings.maxBehaviour}, Exam out of ${scaleSettings.maxAssessment}.`);
}

document.querySelectorAll("[data-beh-preset]").forEach((b) => {
  b.addEventListener("click", () => saveScaleSettings(Number(b.dataset.behPreset), $("acadMaxInput")?.value || getActiveScale().maxAssessment, $("behScaleMode")?.value));
});
$("applyScaleBtn")?.addEventListener("click", () => {
  saveScaleSettings($("behMaxInput")?.value, $("acadMaxInput")?.value, $("behScaleMode")?.value);
});

function renderBehaviour() {
  const sc = getActiveScale();
  const q = ($("behSearch")?.value || "").trim().toLowerCase();
  const gf = $("behGradeFilter")?.value || "";
  const stuMap = new Map(students.map((s) => [String(s.id), s]));

  const totalRecs = behaviour.length;
  const negRecs = behaviour.filter((b) => ["D", "E"].includes(String(b.grade || scoreToGrade(b.score ?? b.points ?? 0, b.max_score || sc.maxBehaviour)).toUpperCase())).length;
  const avgScore = totalRecs ? (behaviour.reduce((a, b) => a + Number(b.score ?? b.points ?? 0), 0) / totalRecs).toFixed(1) : "0";
  if ($("behTotalRecords")) $("behTotalRecords").textContent = totalRecs;
  if ($("behAvgScore")) $("behAvgScore").textContent = `${avgScore} / ${sc.maxBehaviour}`;
  if ($("behFlaggedCount")) $("behFlaggedCount").textContent = negRecs;

  const filtered = behaviour.filter((b) => {
    const st = stuMap.get(String(b.student_id));
    const nm = st ? nameOf(st) : (b.student_name || "Student");
    const grade = String(b.grade || scoreToGrade(b.score ?? b.points ?? 0, b.max_score || sc.maxBehaviour)).toUpperCase();
    if (gf && grade !== gf) return false;
    return [nm, st?.student_number, st?.class_level, b.category, b.note, b.notes, b.reason].some((v) => String(v || "").toLowerCase().includes(q));
  });

  if ($("behaviourTable")) {
    $("behaviourTable").innerHTML = filtered.length ? `<div class="table-wrap"><table><thead><tr><th>Student</th><th>Class</th><th>Category / Note</th><th>Score</th><th>Grade</th><th>Date</th><th>Actions</th></tr></thead><tbody>${filtered.slice(0, 120).map((b) => {
      const st = stuMap.get(String(b.student_id));
      const nm = st ? nameOf(st) : (b.student_name || "Student");
      const rawScore = Number(b.score ?? b.points ?? 0);
      const recMax = Number(b.max_score || sc.maxBehaviour);
      const scaled = Math.round((rawScore / Math.max(1, recMax)) * sc.maxBehaviour);
      const grade = String(b.grade || scoreToGrade(scaled, sc.maxBehaviour)).toUpperCase();
      const gCls = grade === "A" || grade === "B" ? "present" : grade === "C" ? "auth" : "absent";
      return `<tr>
        <td><strong>${esc(nm)}</strong><div class="muted">${esc(st?.student_number || "")}</div></td>
        <td>${esc(st?.class_level || "—")}</td>
        <td><strong>${esc(b.category || "Conduct")}</strong><div class="muted">${esc(b.note || b.notes || b.reason || "—")}</div></td>
        <td class="font-mono"><strong>${scaled} / ${sc.maxBehaviour}</strong></td>
        <td><span class="badge ${gCls}">Grade ${esc(grade)}</span></td>
        <td>${esc((b.recorded_date || b.created_at || today()).slice(0, 10))}</td>
        <td><div style="display:flex;gap:6px"><button class="btn small secondary" type="button" onclick="openBehaviourModal('${esc(b.id)}')">Edit</button><button class="btn small danger" type="button" onclick="deleteBehaviourRecord('${esc(b.id)}')">Delete</button></div></td>
      </tr>`;
    }).join("")}</tbody></table></div>` : '<div class="empty">No behaviour assessments recorded yet for this filter.</div>';
  }
}
window.renderBehaviour = renderBehaviour;

window.openBehaviourModal = (id = "") => {
  const sc = getActiveScale();
  clearMessage("behaviourMessage");
  $("behaviourForm")?.reset();
  if ($("behRecId")) $("behRecId").value = id || "";
  if ($("behRecMaxLabel")) $("behRecMaxLabel").textContent = `Out of ${sc.maxBehaviour}`;
  if ($("behRecScore")) { $("behRecScore").max = sc.maxBehaviour; $("behRecScore").value = Math.round(sc.maxBehaviour * 0.8); }
  if ($("behRecStudent")) {
    $("behRecStudent").innerHTML = '<option value="">Select a student</option>' + students.map((s) => `<option value="${esc(s.id)}">${esc(nameOf(s))} (${esc(s.class_level || "No class")})</option>`).join("");
  }
  if ($("behRecDate")) $("behRecDate").value = today();
  if (id) {
    const rec = behaviour.find((x) => String(x.id) === String(id));
    if (rec) {
      if ($("behRecStudent")) $("behRecStudent").value = rec.student_id || "";
      if ($("behRecCategory")) $("behRecCategory").value = rec.category || "Discipline";
      if ($("behRecScore")) $("behRecScore").value = Number(rec.score ?? rec.points ?? 0);
      if ($("behRecGrade")) $("behRecGrade").value = rec.grade || scoreToGrade(rec.score ?? rec.points ?? 0, sc.maxBehaviour);
      if ($("behRecNote")) $("behRecNote").value = rec.note || rec.notes || rec.reason || "";
      if ($("behRecDate")) $("behRecDate").value = (rec.recorded_date || rec.created_at || today()).slice(0, 10);
    }
  } else if ($("behRecGrade")) {
    $("behRecGrade").value = scoreToGrade($("behRecScore")?.value || sc.maxBehaviour * 0.8, sc.maxBehaviour);
  }
  $("behaviourModal")?.classList.add("show");
};
window.closeBehaviourModal = () => { $("behaviourModal")?.classList.remove("show"); clearMessage("behaviourMessage"); };

$("behRecScore")?.addEventListener("input", () => {
  const sc = getActiveScale();
  if ($("behRecGrade")) $("behRecGrade").value = scoreToGrade($("behRecScore").value, sc.maxBehaviour);
});
$("behRecGrade")?.addEventListener("change", () => {
  const sc = getActiveScale();
  if ($("behRecScore")) $("behRecScore").value = gradeDefaultScore($("behRecGrade").value, sc.maxBehaviour);
});

$("behaviourForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("saveBehaviourBtn");
  btn.disabled = true; btn.textContent = "Saving…";
  clearMessage("behaviourMessage");
  try {
    const sc = getActiveScale();
    const id = $("behRecId")?.value || "";
    const studentId = $("behRecStudent").value;
    if (!studentId) throw new Error("Select a student.");
    const st = students.find((s) => String(s.id) === String(studentId));
    const score = Math.max(0, Math.min(sc.maxBehaviour, Number($("behRecScore").value || 0)));
    const grade = $("behRecGrade").value || scoreToGrade(score, sc.maxBehaviour);
    const category = $("behRecCategory").value || "Conduct";
    const note = $("behRecNote").value.trim() || "Assessed via School Control Center";
    const recDate = $("behRecDate").value || today();

    const row = {
      id: id || ("beh_" + Date.now() + "_" + Math.floor(Math.random() * 999)),
      school_id: schoolId,
      student_id: studentId,
      student_name: st ? nameOf(st) : "Student",
      points: score,
      score,
      max_score: sc.maxBehaviour,
      grade,
      category,
      note,
      notes: note,
      recorded_date: recDate,
      created_at: new Date().toISOString()
    };

    if (id && !String(id).startsWith("beh_")) {
      await supabaseClient.from("behaviour_records").update({ points: score, grade, category, notes: note }).eq("id", id).eq("school_id", schoolId).then(() => {}).catch(() => {});
    } else if (!id) {
      const ins = await supabaseClient.from("behaviour_records").insert({
        school_id: schoolId, student_id: studentId, points: score, grade, notes: note, category
      }).select("*").single();
      if (!ins.error && ins.data) {
        row.id = ins.data.id;
      } else {
        const minIns = await supabaseClient.from("behaviour_records").insert({
          school_id: schoolId, student_id: studentId, points: score, grade, notes: note
        }).select("*").single();
        if (!minIns.error && minIns.data) row.id = minIns.data.id;
      }
    }

    const local = readSchoolJson("accessug_behaviour_local", []);
    const idx = local.findIndex((x) => String(x.id) === String(row.id));
    if (idx >= 0) local[idx] = row; else local.unshift(row);
    writeSchoolJson("accessug_behaviour_local", local);

    const mIdx = behaviour.findIndex((x) => String(x.id) === String(row.id));
    if (mIdx >= 0) behaviour[mIdx] = row; else behaviour.unshift(row);

    logAudit("Behaviour Recorded", row.student_name, `${score}/${sc.maxBehaviour} (Grade ${grade})`);
    window.closeBehaviourModal();
    renderBehaviour();
    loadDashboardCharts();
    toast(`Saved assessment for ${row.student_name}: ${score}/${sc.maxBehaviour} (Grade ${grade}).`);
  } catch (err) {
    showMessage("behaviourMessage", safeError(err), "error");
  } finally {
    btn.disabled = false; btn.textContent = "Save Assessment";
  }
});

window.deleteBehaviourRecord = async (id) => {
  if (armedDeleteBehaviourId !== id) {
    armedDeleteBehaviourId = id;
    toast("Click Delete again within 5 seconds to delete this record.");
    setTimeout(() => { if (armedDeleteBehaviourId === id) armedDeleteBehaviourId = null; }, 5000);
    return;
  }
  armedDeleteBehaviourId = null;
  await supabaseClient.from("behaviour_records").delete().eq("id", id).eq("school_id", schoolId).then(() => {}).catch(() => {});
  writeSchoolJson("accessug_behaviour_local", readSchoolJson("accessug_behaviour_local", []).filter((x) => String(x.id) !== String(id)));
  behaviour = behaviour.filter((x) => String(x.id) !== String(id));
  renderBehaviour();
  loadDashboardCharts();
  toast("Behaviour record deleted.");
};

$("addBehaviourBtn")?.addEventListener("click", () => window.openBehaviourModal());
$("refreshBehaviour")?.addEventListener("click", async () => { await loadBehaviour(); renderBehaviour(); loadDashboardCharts(); });
$("behSearch")?.addEventListener("input", renderBehaviour);
$("behGradeFilter")?.addEventListener("change", renderBehaviour);
$("exportBehaviourBtn")?.addEventListener("click", () => {
  const sc = getActiveScale();
  const stuMap = new Map(students.map((s) => [String(s.id), s]));
  const csv = ["Student,Class,Category,Score,Out Of,Grade,Note,Date"]
    .concat(behaviour.map((b) => {
      const st = stuMap.get(String(b.student_id));
      const score = Number(b.score ?? b.points ?? 0);
      return [st ? nameOf(st) : (b.student_name || ""), st?.class_level || "", b.category || "Conduct", score, sc.maxBehaviour, b.grade || scoreToGrade(score, sc.maxBehaviour), b.note || b.notes || "", (b.recorded_date || b.created_at || "").slice(0, 10)]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",");
    })).join("\n");
  downloadCsv(`school-behaviour-${today()}.csv`, csv);
});

/* =========================
   4. ACADEMIC TERMS & ACADEMICS MODULE
========================= */
let armedDeleteTermId = null;
let examResultsCache = [];

async function loadAcademicTerms() {
  if (!schoolId) return;
  const local = readSchoolJson("accessug_school_terms", []);
  try {
    const r = await supabaseClient.from("academic_terms").select("*").eq("school_id", schoolId).order("academic_year", { ascending: false }).order("term_number");
    if (!r.error && Array.isArray(r.data) && r.data.length) {
      academicTermsCache = r.data;
    } else if (local.length) {
      academicTermsCache = local;
    } else {
      const yr = new Date().getFullYear();
      academicTermsCache = [
        { id: `term_${yr}_1`, school_id: schoolId, name: "Term 1", term_number: 1, academic_year: yr, start_date: `${yr}-02-02`, end_date: `${yr}-05-01`, is_current: true },
        { id: `term_${yr}_2`, school_id: schoolId, name: "Term 2", term_number: 2, academic_year: yr, start_date: `${yr}-05-25`, end_date: `${yr}-08-21`, is_current: false },
        { id: `term_${yr}_3`, school_id: schoolId, name: "Term 3", term_number: 3, academic_year: yr, start_date: `${yr}-09-14`, end_date: `${yr}-12-04`, is_current: false }
      ];
      writeSchoolJson("accessug_school_terms", academicTermsCache);
    }
  } catch {
    academicTermsCache = local;
  }
  syncDynamicTermSelects();
  renderAcademicTermsTable();
}

function syncDynamicTermSelects() {
  const opts = academicTermsCache.map((t) => `<option value="${esc(t.id)}" ${t.is_current ? "selected" : ""}>${esc(t.name)} (${esc(t.academic_year || new Date().getFullYear())})${t.is_current ? " ★ Current" : ""}</option>`).join("");
  ["acadTermSelect", "ttTermSelect", "rcTermSelect"].forEach((id) => {
    const el = $(id);
    if (!el) return;
    const prev = el.value;
    el.innerHTML = opts || `<option value="term_1">Term 1 (${new Date().getFullYear()})</option>`;
    if (prev && [...el.options].some((o) => o.value === prev)) el.value = prev;
  });
}

function renderAcademicTermsTable() {
  const box = $("academicTermsTable");
  if (!box) return;
  box.innerHTML = academicTermsCache.length ? `<div class="table-wrap"><table><thead><tr><th>Term Name</th><th>Year</th><th>Start Date</th><th>End Date</th><th>Status</th><th>Actions</th></tr></thead><tbody>${academicTermsCache.map((t) => `<tr>
    <td><strong>${esc(t.name)}</strong></td>
    <td class="font-mono">${esc(t.academic_year || "—")}</td>
    <td>${esc(t.start_date || "—")}</td>
    <td>${esc(t.end_date || "—")}</td>
    <td>${t.is_current ? '<span class="badge present">Current Term</span>' : '<span class="badge neutral">Scheduled</span>'}</td>
    <td><div style="display:flex;gap:6px;flex-wrap:wrap">
      ${t.is_current ? "" : `<button class="btn small secondary" type="button" onclick="setCurrentAcademicTerm('${esc(t.id)}')">Set Current</button>`}
      <button class="btn small secondary" type="button" onclick="openAcademicTermModal('${esc(t.id)}')">Edit</button>
      <button class="btn small danger" type="button" onclick="deleteAcademicTerm('${esc(t.id)}')">Delete</button>
    </div></td>
  </tr>`).join("")}</tbody></table></div>` : '<div class="empty">No academic terms defined yet. Click "+ Add Term" to create terms 1–3.</div>';
}

window.openAcademicTermModal = (id = "") => {
  clearMessage("academicTermMessage");
  $("academicTermForm")?.reset();
  if ($("termId")) $("termId").value = id || "";
  if ($("termYearInput")) $("termYearInput").value = new Date().getFullYear();
  if (id) {
    const t = academicTermsCache.find((x) => String(x.id) === String(id));
    if (t) {
      if ($("termNameInput")) $("termNameInput").value = t.name || "";
      if ($("termNumberInput")) $("termNumberInput").value = t.term_number || 1;
      if ($("termYearInput")) $("termYearInput").value = t.academic_year || new Date().getFullYear();
      if ($("termStartInput")) $("termStartInput").value = t.start_date || "";
      if ($("termEndInput")) $("termEndInput").value = t.end_date || "";
      if ($("termCurrentCheck")) $("termCurrentCheck").checked = !!t.is_current;
    }
  }
  $("academicTermModal")?.classList.add("show");
};
window.closeAcademicTermModal = () => { $("academicTermModal")?.classList.remove("show"); clearMessage("academicTermMessage"); };

$("academicTermForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("saveAcademicTermBtn");
  btn.disabled = true; btn.textContent = "Saving…";
  clearMessage("academicTermMessage");
  try {
    const id = $("termId")?.value || "";
    const name = $("termNameInput").value.trim();
    const termNum = Number($("termNumberInput").value || 1);
    const yr = Number($("termYearInput").value || new Date().getFullYear());
    const start = $("termStartInput").value || null;
    const end = $("termEndInput").value || null;
    const isCur = !!$("termCurrentCheck")?.checked;
    if (!name) throw new Error("Term name is required.");

    if (isCur) {
      academicTermsCache.forEach((t) => { t.is_current = false; });
      await supabaseClient.from("academic_terms").update({ is_current: false }).eq("school_id", schoolId).then(() => {}).catch(() => {});
    }

    const row = { id: id || `term_${yr}_${termNum}_${Date.now()}`, school_id: schoolId, name, term_number: termNum, academic_year: yr, start_date: start, end_date: end, is_current: isCur };
    if (id && !String(id).startsWith("term_")) {
      await supabaseClient.from("academic_terms").update({ name, term_number: termNum, academic_year: yr, start_date: start, end_date: end, is_current: isCur }).eq("id", id).eq("school_id", schoolId).then(() => {}).catch(() => {});
    } else if (!id) {
      const ins = await supabaseClient.from("academic_terms").insert({ school_id: schoolId, name, term_number: termNum, academic_year: yr, start_date: start, end_date: end, is_current: isCur }).select("*").single();
      if (!ins.error && ins.data) row.id = ins.data.id;
    }

    const idx = academicTermsCache.findIndex((x) => String(x.id) === String(row.id));
    if (idx >= 0) academicTermsCache[idx] = row; else academicTermsCache.push(row);
    writeSchoolJson("accessug_school_terms", academicTermsCache);
    syncDynamicTermSelects();
    renderAcademicTermsTable();
    window.closeAcademicTermModal();
    logAudit("Academic Term Saved", `${name} (${yr})`, isCur ? "Set as current term" : "Scheduled");
    toast(`Saved ${name} (${yr}).`);
  } catch (err) {
    showMessage("academicTermMessage", safeError(err), "error");
  } finally {
    btn.disabled = false; btn.textContent = "Save Academic Term";
  }
});

window.setCurrentAcademicTerm = async (id) => {
  academicTermsCache.forEach((t) => { t.is_current = String(t.id) === String(id); });
  writeSchoolJson("accessug_school_terms", academicTermsCache);
  await supabaseClient.from("academic_terms").update({ is_current: false }).eq("school_id", schoolId).then(() => {}).catch(() => {});
  if (!String(id).startsWith("term_")) {
    await supabaseClient.from("academic_terms").update({ is_current: true }).eq("id", id).eq("school_id", schoolId).then(() => {}).catch(() => {});
  }
  syncDynamicTermSelects();
  renderAcademicTermsTable();
  toast("Active academic term updated.");
};

window.deleteAcademicTerm = async (id) => {
  if (armedDeleteTermId !== id) {
    armedDeleteTermId = id;
    toast("Click Delete again within 5 seconds to remove this academic term.");
    setTimeout(() => { if (armedDeleteTermId === id) armedDeleteTermId = null; }, 5000);
    return;
  }
  armedDeleteTermId = null;
  if (!String(id).startsWith("term_")) {
    await supabaseClient.from("academic_terms").delete().eq("id", id).eq("school_id", schoolId).then(() => {}).catch(() => {});
  }
  academicTermsCache = academicTermsCache.filter((t) => String(t.id) !== String(id));
  writeSchoolJson("accessug_school_terms", academicTermsCache);
  syncDynamicTermSelects();
  renderAcademicTermsTable();
  toast("Academic term removed.");
};

async function loadAcademicsView() {
  if (!schoolId) return;
  if ($("acadClassFilter")) {
    const prev = $("acadClassFilter").value;
    $("acadClassFilter").innerHTML = '<option value="">All Classes</option>' + classes.map((c) => `<option value="${esc(c.id)}">${esc(clsName(c))}</option>`).join("");
    if (prev) $("acadClassFilter").value = prev;
  }
  if ($("acadSubjectFilter")) {
    const prevS = $("acadSubjectFilter").value;
    $("acadSubjectFilter").innerHTML = '<option value="">All Subjects</option>' + schoolSubjectsCatalog.map((s) => `<option value="${esc(s.id)}">${esc(s.name || s.subject_name || "Subject")}</option>`).join("");
    if (prevS) $("acadSubjectFilter").value = prevS;
  }
  try {
    const r = await supabaseClient.from("exam_results").select("*").eq("school_id", schoolId).order("created_at", { ascending: false }).limit(500);
    examResultsCache = r.error ? [] : (r.data || []);
  } catch {
    examResultsCache = [];
  }
  renderAcademicsResults();
}

function renderAcademicsResults() {
  const sc = getActiveScale();
  const cf = $("acadClassFilter")?.value || "";
  const sf = $("acadSubjectFilter")?.value || "";
  const tf = $("acadTermSelect")?.value || "";
  const stuMap = new Map(students.map((s) => [String(s.id), s]));
  const subMap = new Map(schoolSubjectsCatalog.map((s) => [String(s.id), s.name || s.subject_name || "Subject"]));

  const rows = examResultsCache.filter((r) => {
    if (cf && String(r.class_id || "") !== String(cf)) {
      const st = stuMap.get(String(r.student_id));
      const c = classes.find((x) => String(x.id) === String(cf));
      if (!c || st?.class_level !== clsName(c)) return false;
    }
    if (sf && String(r.subject_id || "") !== String(sf)) return false;
    if (tf && r.term_id && String(r.term_id) !== String(tf)) return false;
    return true;
  });

  const avg = rows.length ? (rows.reduce((n, r) => n + Number(r.score ?? r.marks ?? 0), 0) / rows.length).toFixed(1) : "—";
  const passCount = rows.filter((r) => (Number(r.score ?? r.marks ?? 0) / Math.max(1, Number(r.max_score || sc.maxAssessment))) >= 0.5).length;
  if ($("acadClassesCount")) $("acadClassesCount").textContent = classes.length;
  if ($("acadSubjectsCount")) $("acadSubjectsCount").textContent = schoolSubjectsCatalog.length;
  if ($("acadAvgScore")) $("acadAvgScore").textContent = rows.length ? `${avg} / ${sc.maxAssessment}` : "No marks yet";
  if ($("acadPassRate")) $("acadPassRate").textContent = rows.length ? Math.round((passCount / rows.length) * 100) + "%" : "—";

  if ($("academicsResultsTable")) {
    $("academicsResultsTable").innerHTML = rows.length ? `<div class="table-wrap"><table><thead><tr><th>Student</th><th>Subject</th><th>Score</th><th>Scaled / ${sc.maxAssessment}</th><th>Grade</th><th>Exam / Term</th></tr></thead><tbody>${rows.slice(0, 120).map((r) => {
      const st = stuMap.get(String(r.student_id));
      const raw = Number(r.score ?? r.marks ?? 0);
      const maxS = Number(r.max_score || 100);
      const scaled = Math.round((raw / Math.max(1, maxS)) * sc.maxAssessment);
      const grade = r.grade || scoreToGrade(scaled, sc.maxAssessment);
      return `<tr>
        <td><strong>${esc(st ? nameOf(st) : (r.student_name || "Student"))}</strong><div class="muted">${esc(st?.class_level || "")}</div></td>
        <td>${esc(r.subject_name || subMap.get(String(r.subject_id)) || "Subject")}</td>
        <td class="font-mono">${raw} / ${maxS}</td>
        <td class="font-mono"><strong>${scaled} / ${sc.maxAssessment}</strong></td>
        <td><span class="badge ${["A", "B"].includes(grade) ? "present" : grade === "C" ? "auth" : "absent"}">${esc(grade)}</span></td>
        <td>${esc(r.exam_name || r.assessment_type || "Assessment")}</td>
      </tr>`;
    }).join("")}</tbody></table></div>` : `<div class="empty">No exam results synced yet for this filter (${classes.length} classes, ${schoolSubjectsCatalog.length} subjects mapped).</div>`;
  }
}

async function initAcademicsModule() {
  await loadAcademicTerms();
  await loadAcademicsView();
}
window.initAcademicsModule = initAcademicsModule;

$("addAcademicTermBtn")?.addEventListener("click", () => window.openAcademicTermModal());
$("acadClassFilter")?.addEventListener("change", renderAcademicsResults);
$("acadSubjectFilter")?.addEventListener("change", renderAcademicsResults);
$("acadTermSelect")?.addEventListener("change", renderAcademicsResults);
$("refreshAcademicsBtn")?.addEventListener("click", initAcademicsModule);
$("exportAcademicsBtn")?.addEventListener("click", () => {
  const stuMap = new Map(students.map((s) => [String(s.id), s]));
  const csv = ["Student,Class,Subject,Score,Grade,Type"]
    .concat(examResultsCache.map((r) => {
      const st = stuMap.get(String(r.student_id));
      return [st ? nameOf(st) : (r.student_name || ""), st?.class_level || "", r.subject_name || "", r.score ?? r.marks ?? 0, r.grade || "", r.exam_name || "Exam"].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",");
    })).join("\n");
  downloadCsv(`school-academics-${today()}.csv`, csv);
});

/* =========================
   5. REPORT CARD STUDIO & REPORT TEMPLATES
========================= */
const REPORT_TEMPLATES_BUCKET = "accessug-report-templates";
const officialReportTemplatesState = { assessment: null, end_term: null };
let armedDeleteReportTplId = null;

function safeFileName(name) {
  return String(name || "template").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^\.+/, "") || "template";
}
function renderOfficialReportTemplateCard(type) {
  const isA = type === "assessment";
  const row = officialReportTemplatesState[type];
  const box = $(isA ? "assessmentTemplateCurrent" : "endTemplateCurrent");
  const status = $(isA ? "assessmentTemplateStatus" : "endTemplateStatus");
  const view = $(isA ? "assessmentTemplateView" : "endTemplateView");
  const count = $(isA ? "assessmentRequiredSubjects" : "endRequiredSubjects");
  if (!box || !status) return;
  const label = isA ? "Assessment" : "End-of-Term";
  if (!row) {
    status.textContent = "Not configured";
    status.className = "badge neutral";
    if (view) view.disabled = true;
    box.innerHTML = `<div class="empty">No active ${label.toLowerCase()} template is configured yet.</div>`;
    if (count) count.value = 9;
    return;
  }
  status.textContent = "Active";
  status.className = "badge present";
  if (view) view.disabled = !row.file_path;
  box.innerHTML = `<div class="profile-grid">
    <div class="profile-item"><small>Template name</small><strong>${esc(row.name || label + " Report")}</strong></div>
    <div class="profile-item"><small>File</small><strong>${esc(row.file_name || "Registered template")}</strong></div>
    <div class="profile-item"><small>Required subjects</small><strong>${esc(row.required_subject_count || 9)}</strong></div>
    <div class="profile-item"><small>Updated</small><strong>${esc(row.updated_at ? new Date(row.updated_at).toLocaleString() : "—")}</strong></div>
  </div>`;
  if (count) count.value = row.required_subject_count || 9;
  if (view) {
    view.onclick = async () => {
      if (!row.file_path) return;
      try {
        const r = await supabaseClient.storage.from(REPORT_TEMPLATES_BUCKET).createSignedUrl(row.file_path, 600);
        if (r.error) throw r.error;
        if (!r.data?.signedUrl) throw new Error("Template link could not be created.");
        openModal(`${label} Report Template`, `<p class="muted" style="margin-bottom:14px">Your secure signed template link is ready (valid for 10 minutes):</p><div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn" href="${esc(r.data.signedUrl)}" target="_blank" rel="noopener noreferrer">Open / Download Template File</a><button class="btn secondary" type="button" onclick="copyText('${esc(r.data.signedUrl)}')">Copy Link</button></div>`);
      } catch (e) {
        notice("reportCardsNotice", "Could not open template: " + safeError(e), "err");
      }
    };
  }
}

async function loadOfficialReportTemplates() {
  if (!schoolId) return;
  try {
    const r = await supabaseClient.from("report_templates").select("*").eq("school_id", schoolId).eq("active", true).order("updated_at", { ascending: false });
    if (!r.error) {
      officialReportTemplatesState.assessment = (r.data || []).find((x) => x.report_type === "assessment") || null;
      officialReportTemplatesState.end_term = (r.data || []).find((x) => x.report_type === "end_term") || null;
      renderOfficialReportTemplateCard("assessment");
      renderOfficialReportTemplateCard("end_term");
    }
  } catch (e) {
    notice("reportCardsNotice", "Could not load official templates: " + safeError(e), "err");
  }
}

async function saveOfficialReportTemplate(type) {
  const isA = type === "assessment";
  const file = $(isA ? "assessmentTemplateFile" : "endTemplateFile")?.files?.[0];
  const countEl = $(isA ? "assessmentRequiredSubjects" : "endRequiredSubjects");
  const btn = $(isA ? "assessmentTemplateSave" : "endTemplateSave");
  const required = Math.max(1, Math.min(50, Number(countEl?.value || 9)));
  const label = isA ? "Assessment" : "End-of-Term";
  if (!file && !officialReportTemplatesState[type]) {
    notice("reportCardsNotice", `Choose a ${label.toLowerCase()} template file first.`, "err");
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = "Saving…"; }
  try {
    let filePath = officialReportTemplatesState[type]?.file_path || null;
    let fileName = officialReportTemplatesState[type]?.file_name || null;
    let mime = officialReportTemplatesState[type]?.mime_type || file?.type || "application/octet-stream";
    if (file) {
      filePath = `${schoolId}/${type}/${Date.now()}-${safeFileName(file.name)}`;
      const up = await supabaseClient.storage.from(REPORT_TEMPLATES_BUCKET).upload(filePath, file, { contentType: mime, upsert: false });
      if (up.error) throw up.error;
      fileName = file.name;
    }
    const off = await supabaseClient.from("report_templates").update({ active: false, updated_at: new Date().toISOString() }).eq("school_id", schoolId).eq("report_type", type).eq("active", true);
    if (off.error) throw off.error;
    const ins = await supabaseClient.from("report_templates").insert({
      school_id: schoolId, report_type: type, name: fileName || officialReportTemplatesState[type]?.name || `${label} Report`,
      file_path: filePath, file_name: fileName, mime_type: mime, field_map: {}, required_subject_count: required,
      active: true, created_by: session?.user?.id || null, updated_at: new Date().toISOString()
    }).select().single();
    if (ins.error) throw ins.error;
    officialReportTemplatesState[type] = ins.data;
    renderOfficialReportTemplateCard(type);
    if (file && $(isA ? "assessmentTemplateFile" : "endTemplateFile")) $(isA ? "assessmentTemplateFile" : "endTemplateFile").value = "";
    notice("reportCardsNotice", `${label} report template saved and activated for student report generation.`, "ok");
    logAudit("Report Template Saved", label, fileName || "Updated required subject count");
    await supabaseClient.rpc("school_regenerate_ready_student_reports", { p_school_id: schoolId }).then(() => {}).catch(() => {});
  } catch (e) {
    notice("reportCardsNotice", `Could not save ${label.toLowerCase()} template: ` + safeError(e), "err");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = isA ? "Save Assessment Template" : "Save End-of-Term Template"; }
  }
}

$("assessmentTemplateSave")?.addEventListener("click", () => saveOfficialReportTemplate("assessment"));
$("endTemplateSave")?.addEventListener("click", () => saveOfficialReportTemplate("end_term"));

function defaultCustomTemplates() {
  const sName = school?.name || "ACCESS UG School";
  return [
    {
      id: "tpl_classic_ug",
      school_id: schoolId,
      name: "Standard Term Report Card",
      motto: "Excellence Through Discipline & Knowledge",
      accent: "#0b3d82",
      grade_bands: "A:80-100, B:65-79, C:50-64, D:35-49, E:0-34",
      sign_off: "Head Teacher / Principal",
      show_rank: true,
      show_attendance: true,
      show_behaviour: true,
      is_default: true,
      header_title: sName
    },
    {
      id: "tpl_midterm_summary",
      school_id: schoolId,
      name: "Mid-Term Assessment Slip",
      motto: "Continuous Competency Tracking",
      accent: "#0f9f6e",
      grade_bands: "A:80-100, B:65-79, C:50-64, D:35-49, E:0-34",
      sign_off: "Director of Studies",
      show_rank: false,
      show_attendance: true,
      show_behaviour: true,
      is_default: false,
      header_title: sName
    }
  ];
}

async function initSchoolReportCards() {
  if (!schoolId) return;
  await loadOfficialReportTemplates();
  await loadAcademicTerms();
  try {
    const r = await supabaseClient.from("report_card_templates").select("*").eq("school_id", schoolId);
    if (!r.error && Array.isArray(r.data) && r.data.length) reportTemplatesCache = r.data;
  } catch {}
  if (!reportTemplatesCache.length) {
    reportTemplatesCache = readSchoolJson("accessug_report_templates", defaultCustomTemplates());
    writeSchoolJson("accessug_report_templates", reportTemplatesCache);
  }
  renderReportTemplatesGrid();
  syncPreviewDropdowns();
  renderReportCardPreview();
}
window.initSchoolReportCards = initSchoolReportCards;

function renderReportTemplatesGrid() {
  const grid = $("rcTemplatesGrid");
  if (!grid) return;
  grid.innerHTML = reportTemplatesCache.map((tpl) => `<div class="card" style="border-top:4px solid ${esc(tpl.accent || "#0b3d82")}">
    <div class="card-head" style="margin-bottom:8px">
      <div><strong>${esc(tpl.name)}</strong><div class="muted">${esc(tpl.motto || "")}</div></div>
      ${tpl.is_default ? '<span class="badge present">Active Default</span>' : '<span class="badge neutral">Template</span>'}
    </div>
    <p class="muted" style="font-size:12px;margin-bottom:10px">Sign-off: <b>${esc(tpl.sign_off || "Head Teacher")}</b> · Rank: ${tpl.show_rank ? "Yes" : "No"} · Conduct: ${tpl.show_behaviour ? "Yes" : "No"}</p>
    <div style="display:flex;gap:6px;flex-wrap:wrap">
      ${tpl.is_default ? "" : `<button class="btn small secondary" type="button" onclick="setDefaultReportTemplate('${esc(tpl.id)}')">Set Default</button>`}
      <button class="btn small secondary" type="button" onclick="openReportTemplateModal('${esc(tpl.id)}')">Edit</button>
      <button class="btn small secondary" type="button" onclick="duplicateReportTemplate('${esc(tpl.id)}')">Duplicate</button>
      <button class="btn small danger" type="button" onclick="deleteReportTemplate('${esc(tpl.id)}')">Delete</button>
    </div>
  </div>`).join("");
}

function syncPreviewDropdowns() {
  if ($("rcTemplateSelect")) {
    $("rcTemplateSelect").innerHTML = reportTemplatesCache.map((t) => `<option value="${esc(t.id)}" ${t.is_default ? "selected" : ""}>${esc(t.name)}</option>`).join("");
  }
  if ($("rcStudentSelect")) {
    $("rcStudentSelect").innerHTML = students.length
      ? students.map((s) => `<option value="${esc(s.id)}">${esc(nameOf(s))} — ${esc(s.class_level || "No class")}</option>`).join("")
      : '<option value="">No students registered yet</option>';
  }
}

function renderReportCardPreview() {
  const sheet = $("rcPreviewSheet");
  if (!sheet) return;
  const tpl = reportTemplatesCache.find((t) => String(t.id) === String($("rcTemplateSelect")?.value)) || reportTemplatesCache[0] || defaultCustomTemplates()[0];
  const st = students.find((s) => String(s.id) === String($("rcStudentSelect")?.value)) || students[0];
  const term = academicTermsCache.find((t) => String(t.id) === String($("rcTermSelect")?.value)) || academicTermsCache[0];
  const sc = getActiveScale();

  const stuRecs = st ? behaviour.filter((b) => String(b.student_id) === String(st.id)) : [];
  const behAvg = stuRecs.length ? Math.round(stuRecs.reduce((a, b) => a + Number(b.score ?? b.points ?? 0), 0) / stuRecs.length) : Math.round(sc.maxBehaviour * 0.85);
  const behGrade = scoreToGrade(behAvg, sc.maxBehaviour);
  const stuAttList = st ? studentAttendance.filter((a) => String(a.student_id) === String(st.id)) : [];
  const attStatus = stuAttList[0]?.status || "present";

  const subs = schoolSubjectsCatalog.length ? schoolSubjectsCatalog.slice(0, 8) : [
    { name: "Mathematics" }, { name: "English Language" }, { name: "Biology" }, { name: "Chemistry" }, { name: "Physics" }, { name: "History" }
  ];
  const stuResults = st ? examResultsCache.filter((r) => String(r.student_id) === String(st.id)) : [];

  sheet.innerHTML = `<div class="rc-sheet-head" style="border-bottom-color:${esc(tpl.accent || "#0b3d82")}">
    <div>
      <h2 style="margin:0;color:${esc(tpl.accent || "#0b3d82")}">${esc(school?.name || tpl.header_title || "ACCESS UG School")}</h2>
      <div style="font-size:12px;color:#475569;margin-top:3px">${esc(tpl.motto || "")} · ${esc(school?.district || "Uganda")}</div>
    </div>
    <div style="text-align:right">
      <strong style="font-size:15px">${esc(tpl.name)}</strong>
      <div style="font-size:12px;color:#475569">${esc(term ? `${term.name} (${term.academic_year})` : "Current Academic Term")}</div>
    </div>
  </div>
  <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:14px;font-size:12.5px">
    <div><strong>Learner:</strong> ${esc(st ? nameOf(st) : "Sample Learner")}</div>
    <div><strong>Student No:</strong> ${esc(st?.student_number || "STU-SAMPLE")}</div>
    <div><strong>Class / Stream:</strong> ${esc(st?.class_level || "S.1 North")}</div>
    <div><strong>Payment Code:</strong> ${esc(st ? getStudentPaymentCode(st) : "AUG-SCH-001")}</div>
    ${tpl.show_attendance ? `<div><strong>Today's Attendance:</strong> ${esc(attStatus)}</div>` : ""}
    ${tpl.show_behaviour ? `<div><strong>Conduct Score:</strong> ${behAvg}/${sc.maxBehaviour} (Grade ${esc(behGrade)})</div>` : ""}
  </div>
  <table style="min-width:0;width:100%;border:1px solid #cbd5e1;margin-bottom:14px">
    <thead><tr><th>Subject</th><th>Score (/ ${sc.maxAssessment})</th><th>Grade</th><th>Teacher Remark</th></tr></thead>
    <tbody>${subs.map((sub, i) => {
      const hit = stuResults.find((r) => String(r.subject_id) === String(sub.id) || String(r.subject_name || "").toLowerCase() === String(sub.name || "").toLowerCase());
      const score = hit ? Math.round((Number(hit.score ?? hit.marks ?? 0) / Math.max(1, Number(hit.max_score || 100))) * sc.maxAssessment) : Math.max(55, Math.min(sc.maxAssessment, Math.round((0.72 + ((i % 4) * 0.06)) * sc.maxAssessment)));
      const g = scoreToGrade(score, sc.maxAssessment);
      const rem = g === "A" ? "Distinction — Exemplary" : g === "B" ? "Very Good" : g === "C" ? "Good Effort" : "Needs Support";
      return `<tr><td><strong>${esc(sub.name || sub.subject_name)}</strong></td><td>${score} / ${sc.maxAssessment}</td><td><strong>${esc(g)}</strong></td><td>${rem}</td></tr>`;
    }).join("")}</tbody>
  </table>
  <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px;padding-top:12px;border-top:1px dashed #cbd5e1;font-size:12px">
    <div><strong>Grade Key:</strong> ${esc(tpl.grade_bands || "A:80-100, B:65-79, C:50-64, D:35-49, E:0-34")}</div>
    <div style="text-align:right"><div style="border-top:1px solid #334155;padding-top:4px;min-width:170px"><strong>${esc(tpl.sign_off || "Head Teacher")}</strong></div></div>
  </div>`;
}

window.openReportTemplateModal = (id = "") => {
  clearMessage("reportTemplateMessage");
  $("reportTemplateForm")?.reset();
  if ($("rcTplId")) $("rcTplId").value = id || "";
  if (id) {
    const t = reportTemplatesCache.find((x) => String(x.id) === String(id));
    if (t) {
      if ($("rcTplName")) $("rcTplName").value = t.name || "";
      if ($("rcTplMotto")) $("rcTplMotto").value = t.motto || "";
      if ($("rcTplAccent")) $("rcTplAccent").value = t.accent || "#0b3d82";
      if ($("rcTplSignOff")) $("rcTplSignOff").value = t.sign_off || "";
      if ($("rcTplBands")) $("rcTplBands").value = t.grade_bands || "";
      if ($("rcTplShowRank")) $("rcTplShowRank").checked = !!t.show_rank;
      if ($("rcTplShowAtt")) $("rcTplShowAtt").checked = !!t.show_attendance;
      if ($("rcTplShowBeh")) $("rcTplShowBeh").checked = !!t.show_behaviour;
    }
  } else {
    if ($("rcTplAccent")) $("rcTplAccent").value = "#0b3d82";
    if ($("rcTplBands")) $("rcTplBands").value = "A:80-100, B:65-79, C:50-64, D:35-49, E:0-34";
    if ($("rcTplShowAtt")) $("rcTplShowAtt").checked = true;
    if ($("rcTplShowBeh")) $("rcTplShowBeh").checked = true;
  }
  $("reportTemplateModal")?.classList.add("show");
};
window.closeReportTemplateModal = () => { $("reportTemplateModal")?.classList.remove("show"); clearMessage("reportTemplateMessage"); };

$("reportTemplateForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = $("rcTplId")?.value || "";
  const tpl = {
    id: id || "tpl_" + Date.now(),
    school_id: schoolId,
    name: $("rcTplName").value.trim() || "Custom Template",
    motto: $("rcTplMotto").value.trim(),
    accent: $("rcTplAccent").value || "#0b3d82",
    sign_off: $("rcTplSignOff").value.trim() || "Head Teacher",
    grade_bands: $("rcTplBands").value.trim(),
    show_rank: !!$("rcTplShowRank")?.checked,
    show_attendance: !!$("rcTplShowAtt")?.checked,
    show_behaviour: !!$("rcTplShowBeh")?.checked,
    is_default: id ? !!reportTemplatesCache.find((x) => String(x.id) === String(id))?.is_default : false
  };
  const idx = reportTemplatesCache.findIndex((x) => String(x.id) === String(tpl.id));
  if (idx >= 0) reportTemplatesCache[idx] = tpl; else reportTemplatesCache.push(tpl);
  writeSchoolJson("accessug_report_templates", reportTemplatesCache);
  await supabaseClient.from("report_card_templates").upsert(tpl, { onConflict: "id" }).then(() => {}).catch(() => {});
  renderReportTemplatesGrid();
  syncPreviewDropdowns();
  renderReportCardPreview();
  window.closeReportTemplateModal();
  logAudit("Report Card Design Saved", tpl.name, "Synced to Report Card Studio");
  toast("Report card template saved.");
});

window.setDefaultReportTemplate = (id) => {
  reportTemplatesCache.forEach((t) => { t.is_default = String(t.id) === String(id); });
  writeSchoolJson("accessug_report_templates", reportTemplatesCache);
  renderReportTemplatesGrid();
  syncPreviewDropdowns();
  renderReportCardPreview();
  toast("Default report card template updated.");
};
window.duplicateReportTemplate = (id) => {
  const t = reportTemplatesCache.find((x) => String(x.id) === String(id));
  if (!t) return;
  reportTemplatesCache.push({ ...t, id: "tpl_" + Date.now(), name: `${t.name} (Copy)`, is_default: false });
  writeSchoolJson("accessug_report_templates", reportTemplatesCache);
  renderReportTemplatesGrid();
  syncPreviewDropdowns();
  toast("Template duplicated.");
};
window.deleteReportTemplate = (id) => {
  if (reportTemplatesCache.length <= 1) { toast("Keep at least one active template."); return; }
  if (armedDeleteReportTplId !== id) {
    armedDeleteReportTplId = id;
    toast("Click Delete again within 5 seconds to remove this template.");
    setTimeout(() => { if (armedDeleteReportTplId === id) armedDeleteReportTplId = null; }, 5000);
    return;
  }
  armedDeleteReportTplId = null;
  reportTemplatesCache = reportTemplatesCache.filter((t) => String(t.id) !== String(id));
  if (!reportTemplatesCache.some((t) => t.is_default) && reportTemplatesCache[0]) reportTemplatesCache[0].is_default = true;
  writeSchoolJson("accessug_report_templates", reportTemplatesCache);
  renderReportTemplatesGrid();
  syncPreviewDropdowns();
  renderReportCardPreview();
  toast("Template deleted.");
};

$("addReportTemplateBtn")?.addEventListener("click", () => window.openReportTemplateModal());
$("rcTemplateSelect")?.addEventListener("change", renderReportCardPreview);
$("rcStudentSelect")?.addEventListener("change", renderReportCardPreview);
$("rcTermSelect")?.addEventListener("change", renderReportCardPreview);
$("printReportCardBtn")?.addEventListener("click", () => window.print());

/* =========================
   6. TIMETABLE STUDIO & OFFICIAL SCHOOL CALENDAR
========================= */
const TT_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const TT_PERIODS = [
  { id: "P1", label: "08:00 – 09:00" },
  { id: "P2", label: "09:00 – 10:00" },
  { id: "BRK", label: "10:00 – 10:30", isBreak: true, breakName: "Morning Tea Break" },
  { id: "P3", label: "10:30 – 11:30" },
  { id: "P4", label: "11:30 – 12:30" },
  { id: "LUN", label: "12:30 – 13:30", isBreak: true, breakName: "Lunch & Midday Break" },
  { id: "P5", label: "13:30 – 14:30" },
  { id: "P6", label: "14:30 – 15:30" },
  { id: "P7", label: "15:30 – 16:30" }
];
let calViewDate = new Date();
let armedClearTimetable = false;
let armedDeleteCalEventId = null;

async function initTimetableAndCalendar() {
  if (!schoolId) return;
  await loadAcademicTerms();
  if ($("ttClassSelect")) {
    const prev = $("ttClassSelect").value;
    $("ttClassSelect").innerHTML = classes.length
      ? classes.map((c) => `<option value="${esc(c.id)}">${esc(clsName(c))}</option>`).join("")
      : '<option value="default_cls">General Class</option>';
    if (prev && [...$("ttClassSelect").options].some((o) => o.value === prev)) $("ttClassSelect").value = prev;
  }
  try {
    const tr = await supabaseClient.from("timetable_slots").select("*").eq("school_id", schoolId);
    if (!tr.error && Array.isArray(tr.data) && tr.data.length) timetableSlots = tr.data;
  } catch {}
  try {
    const cr = await supabaseClient.from("school_calendar_events").select("*").eq("school_id", schoolId);
    if (!cr.error && Array.isArray(cr.data) && cr.data.length) officialCalendarEvents = cr.data;
  } catch {}
  renderTimetableGrid();
  renderOfficialCalendar();
}
window.initTimetableAndCalendar = initTimetableAndCalendar;

function renderTimetableGrid() {
  const wrap = $("ttGridWrap");
  if (!wrap) return;
  const classId = $("ttClassSelect")?.value || "default_cls";
  const termId = $("ttTermSelect")?.value || "term_1";
  const slots = timetableSlots.filter((s) => String(s.class_id) === String(classId) && String(s.term_id || termId) === String(termId));

  const bodyRows = TT_PERIODS.map((p) => {
    if (p.isBreak) {
      return `<tr class="tt-break-row"><td>${esc(p.label)}</td><td colspan="5">${esc(p.breakName)}</td></tr>`;
    }
    const cells = TT_DAYS.map((day) => {
      const hit = slots.find((s) => s.day === day && s.period === p.id);
      if (!hit) {
        return `<td><button type="button" class="tt-cell-empty" onclick="openTimetableModal('${esc(day)}','${esc(p.id)}')">+ Assign</button></td>`;
      }
      return `<td><button type="button" class="tt-slot-card ${esc(hit.color || "")}" onclick="openTimetableModal('${esc(day)}','${esc(p.id)}')">
        <strong>${esc(hit.subject_name)}</strong>
        <small>${esc(hit.teacher_name || "Unassigned")}</small>
        ${hit.room ? `<small>Room ${esc(hit.room)}</small>` : ""}
      </button></td>`;
    }).join("");
    return `<tr><td>${esc(p.id)} · ${esc(p.label)}</td>${cells}</tr>`;
  }).join("");

  wrap.innerHTML = `<table class="tt-grid"><thead><tr><th>Time / Period</th>${TT_DAYS.map((d) => `<th>${d}</th>`).join("")}</tr></thead><tbody>${bodyRows}</tbody></table>`;
}

window.openTimetableModal = (day, periodId) => {
  clearMessage("ttMessage");
  $("ttForm")?.reset();
  const classId = $("ttClassSelect")?.value || "default_cls";
  const termId = $("ttTermSelect")?.value || "term_1";
  if ($("ttDayInput")) $("ttDayInput").value = day;
  if ($("ttPeriodInput")) $("ttPeriodInput").value = periodId;
  if ($("ttSlotLabel")) $("ttSlotLabel").textContent = `${day} · ${periodId}`;
  if ($("ttSubjectInput")) {
    const subs = schoolSubjectsCatalog.length ? schoolSubjectsCatalog.map((s) => s.name || s.subject_name) : ["Mathematics", "English", "Biology", "Chemistry", "Physics", "History", "Geography", "ICT"];
    $("ttSubjectInput").innerHTML = subs.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
  }
  if ($("ttTeacherInput")) {
    $("ttTeacherInput").innerHTML = '<option value="">Assign Teacher</option>' + teachers.map((t) => `<option value="${esc(t.id)}">${esc(nameOf(t))}</option>`).join("");
  }
  const existing = timetableSlots.find((s) => String(s.class_id) === String(classId) && String(s.term_id || termId) === String(termId) && s.day === day && s.period === periodId);
  if (existing) {
    if ($("ttSubjectInput")) $("ttSubjectInput").value = existing.subject_name || "";
    if ($("ttTeacherInput")) $("ttTeacherInput").value = existing.teacher_id || "";
    if ($("ttRoomInput")) $("ttRoomInput").value = existing.room || "";
    if ($("ttColorInput")) $("ttColorInput").value = existing.color || "";
    $("ttRemoveSlotBtn")?.classList.remove("hidden");
  } else {
    $("ttRemoveSlotBtn")?.classList.add("hidden");
  }
  $("timetableModal")?.classList.add("show");
};
window.closeTimetableModal = () => { $("timetableModal")?.classList.remove("show"); clearMessage("ttMessage"); };

$("ttForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const classId = $("ttClassSelect")?.value || "default_cls";
  const termId = $("ttTermSelect")?.value || "term_1";
  const day = $("ttDayInput").value;
  const period = $("ttPeriodInput").value;
  const teacherId = $("ttTeacherInput").value || "";
  const teacherObj = teachers.find((t) => String(t.id) === String(teacherId));
  const teacherName = teacherObj ? nameOf(teacherObj) : "Unassigned";

  // Check teacher conflict across other classes at exact day & period
  if (teacherId) {
    const clash = timetableSlots.find((s) => String(s.teacher_id) === String(teacherId) && s.day === day && s.period === period && String(s.class_id) !== String(classId) && String(s.term_id || termId) === String(termId));
    if (clash) {
      const clashCls = classes.find((c) => String(c.id) === String(clash.class_id));
      showMessage("ttMessage", `Conflict warning: ${teacherName} is already teaching ${clash.subject_name} in ${clashCls ? clsName(clashCls) : "another class"} at ${day} ${period}.`, "error");
      return;
    }
  }

  const slot = {
    id: `tt_${classId}_${termId}_${day}_${period}`,
    school_id: schoolId,
    class_id: classId,
    term_id: termId,
    day,
    period,
    subject_name: $("ttSubjectInput").value,
    teacher_id: teacherId || null,
    teacher_name: teacherName,
    room: $("ttRoomInput").value.trim(),
    color: $("ttColorInput").value || ""
  };
  timetableSlots = timetableSlots.filter((s) => !(String(s.class_id) === String(classId) && String(s.term_id || termId) === String(termId) && s.day === day && s.period === period));
  timetableSlots.push(slot);
  writeSchoolJson("accessug_timetable_slots", timetableSlots);
  await supabaseClient.from("timetable_slots").upsert(slot, { onConflict: "id" }).then(() => {}).catch(() => {});
  renderTimetableGrid();
  window.closeTimetableModal();
  toast(`Saved ${slot.subject_name} on ${day} ${period}.`);
});

$("ttRemoveSlotBtn")?.addEventListener("click", () => {
  const classId = $("ttClassSelect")?.value || "default_cls";
  const termId = $("ttTermSelect")?.value || "term_1";
  const day = $("ttDayInput").value;
  const period = $("ttPeriodInput").value;
  timetableSlots = timetableSlots.filter((s) => !(String(s.class_id) === String(classId) && String(s.term_id || termId) === String(termId) && s.day === day && s.period === period));
  writeSchoolJson("accessug_timetable_slots", timetableSlots);
  renderTimetableGrid();
  window.closeTimetableModal();
  toast("Timetable slot cleared.");
});

$("ttAutoFillBtn")?.addEventListener("click", () => {
  const classId = $("ttClassSelect")?.value || "default_cls";
  const termId = $("ttTermSelect")?.value || "term_1";
  const subs = schoolSubjectsCatalog.length ? schoolSubjectsCatalog.map((s) => s.name || s.subject_name) : ["Mathematics", "English", "Biology", "Chemistry", "Physics", "History", "Geography"];
  const colors = ["", "c-green", "c-amber", "c-cyan", "c-violet"];
  let idx = 0;
  TT_DAYS.forEach((day) => {
    TT_PERIODS.filter((p) => !p.isBreak).forEach((p) => {
      const exists = timetableSlots.some((s) => String(s.class_id) === String(classId) && String(s.term_id || termId) === String(termId) && s.day === day && s.period === p.id);
      if (!exists) {
        const tch = teachers.length ? teachers[idx % teachers.length] : null;
        timetableSlots.push({
          id: `tt_${classId}_${termId}_${day}_${p.id}`,
          school_id: schoolId, class_id: classId, term_id: termId, day, period: p.id,
          subject_name: subs[idx % subs.length],
          teacher_id: tch?.id || null,
          teacher_name: tch ? nameOf(tch) : "Assigned Staff",
          room: "R-" + ((idx % 6) + 1),
          color: colors[idx % colors.length]
        });
      }
      idx++;
    });
  });
  writeSchoolJson("accessug_timetable_slots", timetableSlots);
  renderTimetableGrid();
  toast("Empty periods auto-filled for this class.");
});

$("ttClearClassBtn")?.addEventListener("click", () => {
  if (!armedClearTimetable) {
    armedClearTimetable = true;
    toast("Click Clear Class again within 5 seconds to confirm.");
    setTimeout(() => { armedClearTimetable = false; }, 5000);
    return;
  }
  armedClearTimetable = false;
  const classId = $("ttClassSelect")?.value || "default_cls";
  const termId = $("ttTermSelect")?.value || "term_1";
  timetableSlots = timetableSlots.filter((s) => !(String(s.class_id) === String(classId) && String(s.term_id || termId) === String(termId)));
  writeSchoolJson("accessug_timetable_slots", timetableSlots);
  renderTimetableGrid();
  toast("Class timetable cleared.");
});
$("ttExportCsvBtn")?.addEventListener("click", () => {
  const classId = $("ttClassSelect")?.value || "default_cls";
  const termId = $("ttTermSelect")?.value || "term_1";
  const rows = timetableSlots.filter((s) => String(s.class_id) === String(classId) && String(s.term_id || termId) === String(termId));
  const csv = ["Day,Period,Subject,Teacher,Room"].concat(rows.map((r) => [r.day, r.period, r.subject_name, r.teacher_name, r.room].map((v) => `"${String(v || "").replace(/"/g, '""')}"`).join(","))).join("\n");
  downloadCsv(`timetable-${today()}.csv`, csv);
});
$("ttClassSelect")?.addEventListener("change", renderTimetableGrid);
$("ttTermSelect")?.addEventListener("change", renderTimetableGrid);

function renderOfficialCalendar() {
  const grid = $("calGrid");
  if (!grid) return;
  const yr = calViewDate.getFullYear(), mo = calViewDate.getMonth();
  if ($("calMonthLabel")) $("calMonthLabel").textContent = calViewDate.toLocaleDateString("en-UG", { month: "long", year: "numeric" });

  const firstDay = new Date(yr, mo, 1);
  const startOffset = (firstDay.getDay() + 6) % 7; // Monday start
  const startDate = new Date(yr, mo, 1 - startOffset);
  const todayIso = today();
  const dows = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  let html = dows.map((d) => `<div class="cal-dow">${d}</div>`).join("");

  for (let i = 0; i < 42; i++) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const isOutside = d.getMonth() !== mo;
    const isToday = iso === todayIso;
    const dayEvents = officialCalendarEvents.filter((ev) => ev.event_date === iso);
    html += `<div class="cal-day ${isOutside ? "outside" : ""} ${isToday ? "today" : ""}" onclick="openCalendarEventModal('${iso}')">
      <div class="cal-day-num"><span>${d.getDate()}</span>${dayEvents.length ? `<span class="badge neutral" style="padding:1px 6px">${dayEvents.length}</span>` : ""}</div>
      ${dayEvents.slice(0, 3).map((ev) => `<button type="button" class="cal-pill ${esc(ev.category || "event")}" onclick="event.stopPropagation();openCalendarEventModal('${iso}','${esc(ev.id)}')">${esc(ev.title)}</button>`).join("")}
    </div>`;
  }
  grid.innerHTML = html;

  if ($("calUpcomingList")) {
    const upcoming = [...officialCalendarEvents].filter((e) => (e.event_date || "") >= todayIso).sort((a, b) => (a.event_date || "").localeCompare(b.event_date || "")).slice(0, 8);
    $("calUpcomingList").innerHTML = upcoming.length
      ? upcoming.map((ev) => `<div class="notice-row">
          <div class="notice-main"><strong>${esc(ev.title)}</strong><p>${esc(ev.event_date)} · ${esc(ev.category || "Official Day")}${ev.description ? " — " + esc(ev.description) : ""}</p></div>
          <div style="display:flex;gap:6px"><button class="btn small secondary" type="button" onclick="openCalendarEventModal('${esc(ev.event_date)}','${esc(ev.id)}')">Edit</button><button class="btn small danger" type="button" onclick="deleteCalendarEvent('${esc(ev.id)}')">Delete</button></div>
        </div>`).join("")
      : '<div class="empty">No upcoming official calendar events. Tap any date on the calendar to mark a special school day.</div>';
  }
}

window.openCalendarEventModal = (dateStr = today(), eventId = "") => {
  clearMessage("calEventMessage");
  $("calEventForm")?.reset();
  if ($("calEventId")) $("calEventId").value = eventId || "";
  if ($("calEventDate")) $("calEventDate").value = dateStr || today();
  if ($("calEventVisibleAll")) $("calEventVisibleAll").checked = true;
  if (eventId) {
    const ev = officialCalendarEvents.find((x) => String(x.id) === String(eventId));
    if (ev) {
      if ($("calEventTitle")) $("calEventTitle").value = ev.title || "";
      if ($("calEventCategory")) $("calEventCategory").value = ev.category || "event";
      if ($("calEventDesc")) $("calEventDesc").value = ev.description || "";
      if ($("calEventVisibleAll")) $("calEventVisibleAll").checked = ev.visible_to_all !== false;
    }
  }
  $("calendarEventModal")?.classList.add("show");
};
window.closeCalendarEventModal = () => { $("calendarEventModal")?.classList.remove("show"); clearMessage("calEventMessage"); };

$("calEventForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = $("calEventId")?.value || "";
  const title = $("calEventTitle").value.trim();
  const event_date = $("calEventDate").value;
  const category = $("calEventCategory").value || "event";
  const description = $("calEventDesc").value.trim();
  const visible_to_all = !!$("calEventVisibleAll")?.checked;
  if (!title || !event_date) { showMessage("calEventMessage", "Title and date are required.", "error"); return; }

  const evObj = {
    id: id || "cal_" + Date.now(),
    school_id: schoolId,
    title,
    event_date,
    category,
    description,
    visible_to_all,
    created_by: session?.user?.id || null
  };
  const idx = officialCalendarEvents.findIndex((x) => String(x.id) === String(evObj.id));
  if (idx >= 0) officialCalendarEvents[idx] = evObj; else officialCalendarEvents.push(evObj);
  writeSchoolJson("accessug_official_calendar", officialCalendarEvents);
  await supabaseClient.from("school_calendar_events").upsert(evObj, { onConflict: "id" }).then(() => {}).catch(() => {});

  if ($("calBroadcastCheck")?.checked) {
    await sendBroadcastToAudience("all", `Official School Day: ${title} (${event_date})`, description || `Marked on the school calendar as ${category}.`, "normal");
  }
  renderOfficialCalendar();
  window.closeCalendarEventModal();
  logAudit("Calendar Day Marked", title, `${event_date} (${category})`);
  toast(`Marked "${title}" on ${event_date} (visible to all school users).`);
});

window.deleteCalendarEvent = async (id) => {
  if (armedDeleteCalEventId !== id) {
    armedDeleteCalEventId = id;
    toast("Click Delete again within 5 seconds to remove this calendar event.");
    setTimeout(() => { if (armedDeleteCalEventId === id) armedDeleteCalEventId = null; }, 5000);
    return;
  }
  armedDeleteCalEventId = null;
  officialCalendarEvents = officialCalendarEvents.filter((x) => String(x.id) !== String(id));
  writeSchoolJson("accessug_official_calendar", officialCalendarEvents);
  await supabaseClient.from("school_calendar_events").delete().eq("id", id).eq("school_id", schoolId).then(() => {}).catch(() => {});
  renderOfficialCalendar();
  toast("Calendar event deleted.");
};

$("calPrevBtn")?.addEventListener("click", () => { calViewDate = new Date(calViewDate.getFullYear(), calViewDate.getMonth() - 1, 1); renderOfficialCalendar(); });
$("calNextBtn")?.addEventListener("click", () => { calViewDate = new Date(calViewDate.getFullYear(), calViewDate.getMonth() + 1, 1); renderOfficialCalendar(); });
$("calTodayBtn")?.addEventListener("click", () => { calViewDate = new Date(); renderOfficialCalendar(); });
$("calAddEventBtn")?.addEventListener("click", () => window.openCalendarEventModal(today()));

/* =========================
   7. REPORTS & TRIAGE MODULE
========================= */
let schoolReportFilter = "all";

function renderReports() {
  const q = ($("reportSearch")?.value || "").trim().toLowerCase();
  const sf = $("reportStatusFilter")?.value || "";
  const stuCount = reports.filter((r) => String(r.submitted_by_role || r.reporter_role || "").toLowerCase() === "student").length;
  const tchCount = reports.filter((r) => String(r.submitted_by_role || r.reporter_role || "").toLowerCase() === "teacher").length;
  if ($("schoolAllReports")) $("schoolAllReports").textContent = reports.length;
  if ($("schoolStudentReports")) $("schoolStudentReports").textContent = stuCount;
  if ($("schoolTeacherReports")) $("schoolTeacherReports").textContent = tchCount;

  const filtered = reports.filter((r) => {
    const role = String(r.submitted_by_role || r.reporter_role || "school").toLowerCase();
    if (schoolReportFilter !== "all" && role !== schoolReportFilter) return false;
    if (sf && String(r.status || "open").toLowerCase() !== sf) return false;
    return [r.title, r.subject, r.description, r.message, r.reporter_name, r.submitted_by_name].some((v) => String(v || "").toLowerCase().includes(q));
  });

  if ($("reportsTable")) {
    $("reportsTable").innerHTML = filtered.length ? `<div class="table-wrap"><table><thead><tr><th>Title / Message</th><th>Submitted By</th><th>Priority</th><th>Status</th><th>Date</th><th>Action</th></tr></thead><tbody>${filtered.map((r) => {
      const status = String(r.status || "open").toLowerCase();
      const sCls = status === "resolved" ? "present" : status === "in_review" ? "auth" : "absent";
      const prio = String(r.priority || "normal").toLowerCase();
      return `<tr>
        <td><strong>${esc(r.title || r.subject || r.category || "Report")}</strong><div class="muted">${esc(String(r.description || r.message || "").slice(0, 120))}</div></td>
        <td><strong>${esc(r.reporter_name || r.submitted_by_name || "School Member")}</strong><div class="muted">${esc(r.submitted_by_role || r.reporter_role || "user")}</div></td>
        <td><span class="badge ${prio === "urgent" ? "absent" : "neutral"}">${esc(prio)}</span></td>
        <td><span class="badge ${sCls}">${esc(status.replace("_", " "))}</span></td>
        <td>${esc(r.created_at ? new Date(r.created_at).toLocaleDateString() : "—")}</td>
        <td><button class="btn small secondary" type="button" onclick="openSchoolReportModal('${esc(r.id)}')">Manage</button></td>
      </tr>`;
    }).join("")}</tbody></table></div>` : '<div class="empty">No reports match this filter.</div>';
  }
}
window.renderReports = renderReports;

window.openSchoolReportModal = (id) => {
  const r = reports.find((x) => String(x.id) === String(id));
  if (!r) return;
  clearMessage("reportTriageMessage");
  if ($("triageReportId")) $("triageReportId").value = r.id;
  if ($("triageReportTitle")) $("triageReportTitle").textContent = r.title || r.subject || "Report";
  if ($("triageReportMeta")) $("triageReportMeta").textContent = `${r.reporter_name || r.submitted_by_name || "Member"} (${r.submitted_by_role || r.reporter_role || "user"}) · ${r.created_at ? new Date(r.created_at).toLocaleString() : ""}`;
  if ($("triageReportBody")) $("triageReportBody").textContent = r.description || r.message || "No description provided.";
  if ($("triageStatus")) $("triageStatus").value = String(r.status || "open").toLowerCase();
  if ($("triagePriority")) $("triagePriority").value = String(r.priority || "normal").toLowerCase();
  if ($("triageNotes")) $("triageNotes").value = r.admin_notes || r.resolution_notes || "";
  $("reportTriageModal")?.classList.add("show");
};
window.closeSchoolReportModal = () => { $("reportTriageModal")?.classList.remove("show"); };

$("reportTriageForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = $("triageReportId").value;
  const status = $("triageStatus").value;
  const priority = $("triagePriority").value;
  const notes = $("triageNotes").value.trim();
  const r = await supabaseClient.from("reports").update({ status, priority, admin_notes: notes }).eq("id", id).eq("school_id", schoolId);
  if (r.error) {
    await supabaseClient.from("reports").update({ status }).eq("id", id).eq("school_id", schoolId).then(() => {}).catch(() => {});
  }
  const hit = reports.find((x) => String(x.id) === String(id));
  if (hit) { hit.status = status; hit.priority = priority; hit.admin_notes = notes; }
  logAudit("Report Triaged", id, `Status: ${status}, Priority: ${priority}`);
  renderReports();
  window.closeSchoolReportModal();
  toast("Report status updated.");
});

document.querySelectorAll("[data-school-report-filter]").forEach((b) => {
  b.addEventListener("click", () => {
    document.querySelectorAll("[data-school-report-filter]").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    schoolReportFilter = b.dataset.schoolReportFilter;
    renderReports();
  });
});
$("refreshReports")?.addEventListener("click", async () => { await loadReports(); renderReports(); });
$("reportSearch")?.addEventListener("input", renderReports);
$("reportStatusFilter")?.addEventListener("change", renderReports);
$("exportReportsBtn")?.addEventListener("click", () => {
  const csv = ["Title,Submitted By,Role,Priority,Status,Date,Description"]
    .concat(reports.map((r) => [r.title || r.subject || "", r.reporter_name || "", r.submitted_by_role || "", r.priority || "normal", r.status || "open", r.created_at || "", r.description || r.message || ""].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))).join("\n");
  downloadCsv(`school-reports-${today()}.csv`, csv);
});

/* =========================
   8. INBOX, DIRECT MESSAGES, DIRECTORY & SCHOOL BROADCASTS
========================= */
let schoolDirectory = [], activeChat = null, chatChannel = null, armedResetUid = null;

function renderInbox() {
  const rec = $("recentInbox"), list = $("inboxList");
  const q = ($("inboxSearch")?.value || "").trim().toLowerCase();
  const flt = $("inboxFilter")?.value || "all";
  const rows = notifications.filter((n) => {
    if (flt === "unread" && n.is_read) return false;
    if (flt === "read" && !n.is_read) return false;
    return [n.title, n.body, n.message].some((v) => String(v || "").toLowerCase().includes(q));
  });
  const html = (n) => `<div class="notice-row ${n.is_read ? "read" : "unread"}">
    <span class="dot"></span>
    <div class="notice-main">
      <strong>${esc(n.title || "Notification")}</strong>
      <p>${esc(n.body || n.message || "")}</p>
      <div class="notice-meta">${n.created_at ? new Date(n.created_at).toLocaleString() : ""}</div>
    </div>
    <div style="display:flex;gap:6px;flex-wrap:wrap">
      ${n.sender_id ? `<button class="btn small secondary" type="button" onclick="replyFromInbox('${esc(n.sender_id)}')">Reply</button>` : ""}
      ${n.is_read ? "" : `<button class="btn small secondary" type="button" onclick="markRead('${esc(n.id)}')">Mark read</button>`}
    </div>
  </div>`;

  if (rec) rec.innerHTML = notifications.length ? notifications.slice(0, 5).map(html).join("") : '<div class="empty">No notifications yet.</div>';
  if (list) list.innerHTML = rows.length ? rows.map(html).join("") : '<div class="empty">Your school inbox has no matching messages.</div>';
}
window.renderInbox = renderInbox;

window.markRead = async (id) => {
  await supabaseClient.from("notifications").update({ is_read: true }).eq("id", id);
  const hit = notifications.find((x) => String(x.id) === String(id));
  if (hit) hit.is_read = true;
  renderInbox(); updateUnread();
};
$("markAllRead")?.addEventListener("click", async () => {
  const ids = notifications.filter((x) => !x.is_read).map((x) => x.id);
  if (!ids.length) return;
  await supabaseClient.from("notifications").update({ is_read: true }).in("id", ids);
  notifications.forEach((x) => { x.is_read = true; });
  renderInbox(); updateUnread();
  toast("All inbox notifications marked as read.");
});
$("inboxSearch")?.addEventListener("input", renderInbox);
$("inboxFilter")?.addEventListener("change", renderInbox);
window.replyFromInbox = async (senderId) => {
  showPage("messages");
  await loadSchoolDirectory();
  openChat(senderId);
};

async function loadSchoolDirectory() {
  if (!schoolId) return;
  try {
    const r = await supabaseClient.from("profiles").select("id,full_name,username,school_id,role,email,avatar_url").eq("school_id", schoolId).order("full_name");
    const byId = new Map();
    (r.data || []).forEach((u) => byId.set(String(u.id), u));
    teachers.forEach((t) => { if (t.user_id && !byId.has(String(t.user_id))) byId.set(String(t.user_id), { id: t.user_id, full_name: nameOf(t), email: t.email, role: "teacher" }); });
    students.forEach((s) => { if (s.user_id && !byId.has(String(s.user_id))) byId.set(String(s.user_id), { id: s.user_id, full_name: nameOf(s), email: s.email, role: "student" }); });
    staffCache.forEach((s) => { if (s.user_id && !byId.has(String(s.user_id))) byId.set(String(s.user_id), { id: s.user_id, full_name: s.full_name || nameOf(s), email: s.email, role: s.role || "staff" }); });
    schoolDirectory = [...byId.values()];
  } catch {
    schoolDirectory = [];
  }
  renderSchoolUsers();
  renderMessageSearch();
}
window.loadSchoolDirectory = loadSchoolDirectory;

function avatarHTML(u) {
  const src = String(u?.avatar_url || "");
  if (/^https:\/\//i.test(src)) return `<img class="avatar-circle" style="object-fit:cover" src="${esc(src)}" alt="Avatar">`;
  return `<div class="avatar-circle">${esc(initials(u?.full_name || u?.email || "U"))}</div>`;
}

function renderSchoolUsers() {
  const el = $("schoolUsersList");
  if (!el) return;
  const q = ($("userSearch")?.value || "").trim().toLowerCase();
  const rows = schoolDirectory.filter((u) => [u.full_name, u.username, u.email, u.role].some((v) => String(v || "").toLowerCase().includes(q)));
  el.innerHTML = rows.length ? rows.map((u) => `<div class="directory-row">
    ${avatarHTML(u)}
    <div style="flex:1;min-width:0"><strong>${esc(u.full_name || u.username || "School user")}</strong><small>${esc(u.email || u.username || "No email")} · ${esc(u.role || "user")}</small></div>
    <div style="display:flex;gap:6px">
      <button class="btn small secondary" type="button" onclick="replyFromInbox('${esc(u.id)}')">Message</button>
      <button class="btn small secondary" type="button" onclick="resetSchoolUser('${esc(u.id)}')">Send reset email</button>
    </div>
  </div>`).join("") : '<div class="empty">No user accounts found in this school directory yet.</div>';
}

window.resetSchoolUser = async (uid) => {
  const u = schoolDirectory.find((x) => String(x.id) === String(uid));
  if (!u?.email) { notice("usersNotice", "This account has no email address available.", "err"); return; }
  if (armedResetUid !== uid) {
    armedResetUid = uid;
    toast(`Click Send reset email again within 5 seconds to email ${u.email}.`);
    setTimeout(() => { if (armedResetUid === uid) armedResetUid = null; }, 5000);
    return;
  }
  armedResetUid = null;
  const r = await supabaseClient.auth.resetPasswordForEmail(u.email, { redirectTo: location.origin + location.pathname });
  notice("usersNotice", r.error ? "Could not send reset email: " + r.error.message : "Password reset email requested for " + u.email + ".", r.error ? "err" : "ok");
};
$("userSearch")?.addEventListener("input", renderSchoolUsers);

function renderMessageSearch() {
  const el = $("messageSearchResults");
  if (!el) return;
  const q = ($("messageSearch")?.value || "").trim().toLowerCase();
  const rows = schoolDirectory.filter((u) => String(u.id) !== String(session?.user?.id) && (!q || [u.full_name, u.username, u.email, u.role].some((v) => String(v || "").toLowerCase().includes(q)))).slice(0, 25);
  el.innerHTML = rows.length ? rows.map((u) => `<div class="directory-row ${String(activeChat?.id) === String(u.id) ? "active" : ""}" onclick="openChat('${esc(u.id)}')">
    ${avatarHTML(u)}<div><strong>${esc(u.full_name || u.username || "User")}</strong><small>${esc(u.email || "")} · ${esc(u.role || "")}</small></div>
  </div>`).join("") : '<div class="empty">No matching school users.</div>';
}

async function openChat(uid) {
  activeChat = schoolDirectory.find((u) => String(u.id) === String(uid));
  if (!activeChat) return;
  if ($("chatHeader")) $("chatHeader").textContent = `${activeChat.full_name || activeChat.email} (${activeChat.role || "user"})`;
  if ($("chatMessages")) $("chatMessages").innerHTML = '<div class="empty">Loading conversation…</div>';
  if (chatChannel) { supabaseClient.removeChannel(chatChannel); chatChannel = null; }
  await loadMessages(uid);
  chatChannel = supabaseClient.channel("direct-messages-" + [session.user.id, uid].sort().join("-"))
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "direct_messages" }, (payload) => {
      const m = payload.new;
      if ((m.sender_id === session.user.id && m.recipient_id === uid) || (m.sender_id === uid && m.recipient_id === session.user.id)) loadMessages(uid);
    }).subscribe();
  loadConversations();
  renderMessageSearch();
}
window.openChat = openChat;

async function loadMessages(uid) {
  const el = $("chatMessages");
  if (!el || !session?.user) return;
  const r = await supabaseClient.from("direct_messages").select("*")
    .or(`and(sender_id.eq.${session.user.id},recipient_id.eq.${uid}),and(sender_id.eq.${uid},recipient_id.eq.${session.user.id})`)
    .order("created_at", { ascending: true }).limit(200);
  if (r.error) { el.innerHTML = `<div class="empty">${esc(r.error.message)}</div>`; return; }
  const rendered = await Promise.all((r.data || []).map(async (m) => {
    let attachment = "";
    if (m.attachment_url) {
      let url = m.attachment_url;
      if (!/^https:\/\//i.test(url)) {
        const signed = await supabaseClient.storage.from("message-attachments").createSignedUrl(url, 604800);
        url = signed.error ? "" : (signed.data?.signedUrl || "");
      }
      if (url) attachment = `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer"><img src="${esc(url)}" alt="Attachment"></a>`;
    }
    return `<div class="message-bubble ${m.sender_id === session.user.id ? "mine" : ""}">${m.body ? `<div>${esc(m.body)}</div>` : ""}${attachment}<small class="muted">${esc(new Date(m.created_at).toLocaleString())}</small></div>`;
  }));
  el.innerHTML = rendered.length ? rendered.join("") : '<div class="empty">No messages yet. Say hello.</div>';
  el.scrollTop = el.scrollHeight;
}

async function loadConversations() {
  const el = $("conversationList");
  if (!el || !session?.user) return;
  const r = await supabaseClient.from("direct_messages").select("*").or(`sender_id.eq.${session.user.id},recipient_id.eq.${session.user.id}`).order("created_at", { ascending: false }).limit(100);
  if (r.error) { el.innerHTML = '<div class="empty">Recent chats unavailable.</div>'; return; }
  const latest = new Map();
  (r.data || []).forEach((m) => {
    const other = m.sender_id === session.user.id ? m.recipient_id : m.sender_id;
    if (!latest.has(other)) latest.set(other, m);
  });
  const rows = [...latest.entries()];
  el.innerHTML = rows.length ? rows.map(([uid, m]) => {
    const u = schoolDirectory.find((x) => String(x.id) === String(uid));
    return `<div class="conversation-row" onclick="openChat('${esc(uid)}')">${avatarHTML(u)}<div><strong>${esc(u?.full_name || u?.email || "School user")}</strong><small>${esc(m.body || "Attachment")}</small></div></div>`;
  }).join("") : '<div class="empty">No recent conversations yet.</div>';
}

$("sendMessageForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!activeChat || !session?.user) return notice("messagesNotice", "Choose a school user first.", "err");
  const body = $("messageText").value.trim();
  const file = $("messageImage").files?.[0];
  if (!body && !file) return;
  let attachment_url = null;
  if (file) {
    if (file.size > 5 * 1024 * 1024) return notice("messagesNotice", "Choose an image under 5 MB.", "err");
    const path = `${schoolId}/${session.user.id}/${Date.now()}-${safeFileName(file.name)}`;
    let up = await supabaseClient.storage.from("message-attachments").upload(path, file, { upsert: false, contentType: file.type });
    if (up.error) {
      const avUp = await supabaseClient.storage.from("avatars").upload(path, file, { upsert: false, contentType: file.type });
      if (avUp.error) return notice("messagesNotice", "Image upload failed: " + up.error.message, "err");
      attachment_url = supabaseClient.storage.from("avatars").getPublicUrl(path).data?.publicUrl || path;
    } else {
      attachment_url = path;
    }
  }
  const r = await supabaseClient.from("direct_messages").insert({ sender_id: session.user.id, recipient_id: activeChat.id, school_id: schoolId, body: body || null, attachment_url });
  if (r.error) return notice("messagesNotice", "Message could not be sent: " + r.error.message, "err");
  $("messageText").value = ""; $("messageImage").value = "";
  if ($("attachmentLabel")) $("attachmentLabel").textContent = "";
  await loadMessages(activeChat.id);
  await loadConversations();
});
$("messageImage")?.addEventListener("change", (e) => { if ($("attachmentLabel")) $("attachmentLabel").textContent = e.target.files?.[0]?.name || ""; });
$("messageSearch")?.addEventListener("input", renderMessageSearch);

async function sendBroadcastToAudience(audience, title, body, priority = "normal") {
  await loadSchoolDirectory();
  const targets = schoolDirectory.filter((u) => {
    if (String(u.id) === String(session?.user?.id)) return false;
    const role = String(u.role || "").toLowerCase();
    return audience === "all" || role.includes(audience);
  });
  let sentCount = 0;
  if (targets.length) {
    const rows = targets.map((u) => ({
      recipient_user_id: u.id, sender_id: session?.user?.id || null, school_id: schoolId,
      title, body, message: body, is_read: false, category: priority
    }));
    const ins = await supabaseClient.from("notifications").insert(rows);
    if (!ins.error) sentCount = rows.length;
  }
  broadcastHistory.unshift({ id: "bc_" + Date.now(), audience, title, body, priority, count: sentCount || targets.length, created_at: new Date().toISOString() });
  broadcastHistory = broadcastHistory.slice(0, 50);
  writeSchoolJson("accessug_school_broadcasts", broadcastHistory);
  renderBroadcastHistory();
  return sentCount || targets.length;
}

function renderBroadcastHistory() {
  const el = $("broadcastHistoryList");
  if (!el) return;
  el.innerHTML = broadcastHistory.length ? broadcastHistory.map((b) => `<div class="notice-row">
    <div class="notice-main"><strong>${esc(b.title)}</strong><p>${esc(b.body)}</p><div class="notice-meta">Audience: ${esc(b.audience)} · Priority: ${esc(b.priority)} · Delivered to ${b.count} account(s) · ${esc(new Date(b.created_at).toLocaleString())}</div></div>
  </div>`).join("") : '<div class="empty">No school broadcasts sent yet.</div>';
}

$("broadcastForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("sendBroadcastBtn");
  btn.disabled = true; btn.textContent = "Dispatching…";
  try {
    const audience = $("broadcastAudience").value;
    const title = $("broadcastTitle").value.trim();
    const body = $("broadcastBody").value.trim();
    const prio = $("broadcastPriority").value;
    if (!title || !body) throw new Error("Enter a broadcast subject and message.");
    const count = await sendBroadcastToAudience(audience, title, body, prio);
    $("broadcastForm").reset();
    logAudit("School Broadcast", audience, title);
    notice("messagesNotice", `Broadcast "${title}" dispatched to ${count} ${audience} account(s) in this school.`, "ok");
  } catch (err) {
    notice("messagesNotice", safeError(err), "err");
  } finally {
    btn.disabled = false; btn.textContent = "Send School Broadcast";
  }
});

$("msgTabDirect")?.addEventListener("click", () => {
  $("msgTabDirect").classList.add("active"); $("msgTabBroadcast")?.classList.remove("active");
  $("msgDirectPanel")?.classList.remove("hidden"); $("msgBroadcastPanel")?.classList.add("hidden");
});
$("msgTabBroadcast")?.addEventListener("click", () => {
  $("msgTabBroadcast").classList.add("active"); $("msgTabDirect")?.classList.remove("active");
  $("msgBroadcastPanel")?.classList.remove("hidden"); $("msgDirectPanel")?.classList.add("hidden");
  renderBroadcastHistory();
});

async function initSchoolMessages() {
  await loadSchoolDirectory();
  await loadConversations();
  renderBroadcastHistory();
}
window.initSchoolMessages = initSchoolMessages;

/* =========================
   9. FEES, PAYMENT CODES REGISTRY & BULK IMPORT
========================= */
let feeClasses = [], feeAnalysis = [], feeFilter = "all";

function yearOptions() {
  const y = $("schoolFeesYear");
  if (!y) return;
  const years = [...new Set(classes.map((c) => Number(c.academic_year)).filter(Boolean))].sort((a, b) => b - a);
  if (!years.includes(new Date().getFullYear())) years.unshift(new Date().getFullYear());
  y.innerHTML = years.map((x) => `<option value="${x}">${x}</option>`).join("");
}
function classLabel(c) { return c ? `${c.level || c.name || "Class"}${c.stream ? " — " + c.stream : ""}` : "Class"; }

async function loadFeeClasses() {
  if (!$("schoolFeesClasses")) return;
  yearOptions();
  const yr = Number($("schoolFeesYear")?.value || new Date().getFullYear());
  const cls = classes.filter((c) => Number(c.academic_year) === yr && String(c.status || "active").toLowerCase() !== "inactive");
  if (!cls.length) { $("schoolFeesClasses").innerHTML = '<div class="empty">No classes/streams registered for this academic year.</div>'; return; }
  const fr = await supabaseClient.from("fee_structures").select("id,class_id,total_amount,academic_year,active").in("class_id", cls.map((c) => c.id)).eq("academic_year", yr);
  const fmap = new Map((fr.data || []).map((f) => [String(f.class_id), f]));
  feeClasses = cls.map((c) => ({ ...c, fee: fmap.get(String(c.id)) || null }));
  $("schoolFeesClasses").innerHTML = `<div class="table-wrap"><table><thead><tr><th>Class</th><th>Stream</th><th>Fee (UGX)</th><th>Action</th></tr></thead><tbody>${feeClasses.map((c) => `<tr class="fees-class-row" data-fee-class="${esc(c.id)}">
    <td><strong>${esc(c.level || c.name || "—")}</strong></td><td>${esc(c.stream || "—")}</td>
    <td><div class="fees-inline"><input class="fee-amount-input" data-class-id="${esc(c.id)}" type="number" min="0" step="0.01" value="${esc(c.fee?.total_amount ?? "")}" placeholder="Not set"></div></td>
    <td><button class="btn small fee-save-btn" data-class-id="${esc(c.id)}" type="button">Save Fee</button></td>
  </tr><tr><td colspan="4"><div id="feeStudents-${esc(c.id)}" class="fees-student-panel" style="display:none"></div></td></tr>`).join("")}</tbody></table></div>`;

  document.querySelectorAll(".fee-save-btn").forEach((b) => {
    b.onclick = async (e) => {
      e.stopPropagation();
      const id = b.dataset.classId;
      const amount = Number(document.querySelector(`.fee-amount-input[data-class-id="${CSS.escape(id)}"]`)?.value);
      if (!Number.isFinite(amount) || amount < 0) return notice("feesNotice", "Enter a valid non-negative fee amount.", "err");
      b.disabled = true;
      try {
        const r = await supabaseClient.rpc("set_fee_structure", { p_class_id: id, p_academic_year: yr, p_total_amount: amount });
        if (r.error) throw r.error;
        notice("feesNotice", `Fee updated for ${classLabel(feeClasses.find((x) => String(x.id) === String(id)))}: ${money(amount)}.`, "ok");
        await loadFeeClasses(); await loadFeeAnalysis();
      } catch (err) {
        notice("feesNotice", "Could not update fee: " + safeError(err), "err");
      } finally { b.disabled = false; }
    };
  });
  document.querySelectorAll(".fees-class-row").forEach((row) => {
    row.onclick = (e) => { if (!e.target.closest("button") && !e.target.closest("input")) openFeeStudents(row.dataset.feeClass, yr); };
  });
}

async function openFeeStudents(classId, yr) {
  const box = $(`feeStudents-${classId}`);
  if (!box) return;
  document.querySelectorAll(".fees-student-panel").forEach((x) => { x.style.display = "none"; });
  box.style.display = "block"; box.innerHTML = '<div class="empty">Loading students…</div>';
  try {
    const r = await supabaseClient.rpc("get_school_fee_students", { p_class_id: classId, p_academic_year: yr });
    if (r.error) throw r.error;
    const rows = r.data || [];
    box.innerHTML = `<div class="card-head"><div><h3>${esc(classLabel(feeClasses.find((x) => String(x.id) === String(classId))))}</h3><div class="muted">${rows.length} student(s)</div></div></div>` + (rows.length ? `<div class="table-wrap"><table><thead><tr><th>Student</th><th>Student No.</th><th>Total Fees</th><th>Paid</th><th>Balance</th><th>Status</th><th></th></tr></thead><tbody>${rows.map((x) => {
      const badge = x.status === "Paid" ? '<span class="badge present">Paid</span>' : x.status === "No fee set" ? '<span class="badge neutral">No fee set</span>' : '<span class="badge absent">Balance due</span>';
      const action = Number(x.balance) > 0 ? `<button class="btn small" type="button" onclick="openFeePayment('${esc(x.student_id)}','${esc(x.student_name)}',${yr})">Record Payment</button>` : "";
      return `<tr><td><strong>${esc(x.student_name)}</strong></td><td>${esc(x.student_number || "—")}</td><td>${money(x.total_fees)}</td><td class="fees-paid">${money(x.paid)}</td><td class="fees-balance ${Number(x.balance) > 0 ? "fees-due" : "fees-paid"}">${money(x.balance)}</td><td>${badge}</td><td>${action}</td></tr>`;
    }).join("")}</tbody></table></div>` : '<div class="empty">No active students in this class/stream.</div>');
  } catch (err) {
    box.innerHTML = `<div class="notice show err">Could not load students: ${esc(safeError(err))}</div>`;
  }
}

async function loadFeeAnalysis() {
  if (!$("schoolFeesAnalysis")) return;
  const yr = Number($("schoolFeesYear")?.value || new Date().getFullYear());
  const r = await supabaseClient.rpc("get_fee_analysis", { p_school_id: schoolId, p_academic_year: yr });
  if (r.error) { notice("feesAnalysisNotice", r.error.message, "err"); return; }
  feeAnalysis = r.data || [];
  renderFeeAnalysis();
}

function renderFeeAnalysis() {
  const rows = feeFilter === "paid" ? feeAnalysis.filter((x) => x.status === "Paid")
    : feeFilter === "due" ? feeAnalysis.filter((x) => x.status === "Balance due")
    : feeFilter === "none" ? feeAnalysis.filter((x) => x.status === "No fee set")
    : feeAnalysis;
  const paid = feeAnalysis.filter((x) => x.status === "Paid").length;
  const due = feeAnalysis.filter((x) => x.status === "Balance due").length;
  const totalBal = feeAnalysis.reduce((n, x) => n + Number(x.balance || 0), 0);
  if ($("schoolFeesCount")) $("schoolFeesCount").textContent = feeAnalysis.length;
  if ($("schoolFeesPaidCount")) $("schoolFeesPaidCount").textContent = paid;
  if ($("schoolFeesDueCount")) $("schoolFeesDueCount").textContent = due;
  if ($("schoolFeesBalanceTotal")) $("schoolFeesBalanceTotal").textContent = money(totalBal);
  $("schoolFeesAnalysis").innerHTML = rows.length ? `<div class="table-wrap"><table><thead><tr><th>Student</th><th>Class / Stream</th><th>Total Fees</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead><tbody>${rows.map((x) => `<tr>
    <td><strong>${esc(x.student_name)}</strong></td><td>${esc(x.class_name || "—")}</td><td>${money(x.total_fees)}</td>
    <td class="fees-paid">${money(x.paid)}</td>
    <td class="fees-balance ${Number(x.balance) > 0 ? "fees-due" : "fees-paid"}">${money(x.balance)}</td>
    <td>${x.status === "Paid" ? '<span class="badge present">Paid</span>' : x.status === "No fee set" ? '<span class="badge neutral">No fee set</span>' : '<span class="badge absent">Balance due</span>'}</td>
  </tr>`).join("")}</tbody></table></div>` : '<div class="empty">No students match this filter.</div>';
}

window.openFeePayment = (id, name, yr = new Date().getFullYear(), codeRef = "") => {
  $("feePaymentStudentId").value = id;
  $("feePaymentYear").value = yr;
  $("feePaymentStudentLabel").textContent = name + (codeRef ? ` (${codeRef})` : "");
  $("feePaymentDate").value = today();
  $("feePaymentAmount").value = "";
  $("feePaymentReference").value = codeRef || "";
  $("feePaymentNote").value = "";
  clearMessage("feePaymentMessage");
  $("feePaymentModal").classList.add("show");
};
function closeFeePayment() { $("feePaymentModal")?.classList.remove("show"); }
$("feePaymentClose")?.addEventListener("click", closeFeePayment);
$("feePaymentCancel")?.addEventListener("click", closeFeePayment);
$("feePaymentForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const b = $("feePaymentSave");
  b.disabled = true; b.textContent = "Saving…";
  try {
    const r = await supabaseClient.rpc("record_fee_payment", {
      p_student_id: $("feePaymentStudentId").value,
      p_academic_year: Number($("feePaymentYear").value),
      p_amount: Number($("feePaymentAmount").value),
      p_payment_date: $("feePaymentDate").value || null,
      p_reference: $("feePaymentReference").value.trim() || null,
      p_note: $("feePaymentNote").value.trim() || null
    });
    if (r.error) throw r.error;
    closeFeePayment();
    logAudit("Fee Payment Recorded", $("feePaymentStudentLabel").textContent, money($("feePaymentAmount").value));
    notice("feesNotice", "Payment recorded. Student and parent have been notified.", "ok");
    await loadFeeAnalysis(); await loadFeeClasses();
  } catch (err) {
    notice("feePaymentMessage", safeError(err), "err");
  } finally { b.disabled = false; b.textContent = "Save Payment"; }
});

$("schoolFeesRefresh")?.addEventListener("click", () => window.accessugLoadSchoolFees("update"));
$("schoolFeesYear")?.addEventListener("change", () => window.accessugLoadSchoolFees("update"));
document.querySelectorAll("[data-fees-filter]").forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll("[data-fees-filter]").forEach((x) => x.classList.remove("active"));
    b.classList.add("active"); feeFilter = b.dataset.feesFilter; renderFeeAnalysis();
  };
});
window.accessugLoadSchoolFees = async (mode) => {
  try {
    if (mode === "analysis") await loadFeeAnalysis();
    else await loadFeeClasses();
  } catch (e) { notice(mode === "analysis" ? "feesAnalysisNotice" : "feesNotice", safeError(e), "err"); }
};

function renderPaymentCodesRegistry() {
  const box = $("paymentCodesTable");
  if (!box) return;
  const q = ($("payCodeSearchInput")?.value || "").trim().toLowerCase();
  const rows = students.filter((s) => [nameOf(s), s.student_number, s.class_level, getStudentPaymentCode(s), getStudentPaymentChannel(s)].some((v) => String(v || "").toLowerCase().includes(q)));
  box.innerHTML = rows.length ? `<div class="table-wrap"><table><thead><tr><th>Student</th><th>Class</th><th>Payment Code</th><th>Channel</th><th>Actions</th></tr></thead><tbody>${rows.map((s) => {
    const code = getStudentPaymentCode(s);
    const ch = getStudentPaymentChannel(s);
    return `<tr>
      <td><strong>${esc(nameOf(s))}</strong><div class="muted">${esc(s.student_number || "—")}</div></td>
      <td>${esc(s.class_level || "—")}</td>
      <td class="font-mono">${code !== "—" ? `<span class="badge">${esc(code)}</span>` : '<span class="badge neutral">Not assigned</span>'}</td>
      <td>${esc(ch)}</td>
      <td><div style="display:flex;gap:6px;flex-wrap:wrap">
        ${code !== "—" ? `<button class="btn small secondary" type="button" onclick="copyText('${esc(code)}')">Copy</button>` : `<button class="btn small secondary" type="button" onclick="assignMissingPaymentCode('${esc(s.id)}')">Generate</button>`}
        <button class="btn small" type="button" onclick="openFeePayment('${esc(s.id)}','${esc(nameOf(s))}',new Date().getFullYear(),'${esc(code !== "—" ? code : "")}')">Record Payment</button>
      </div></td>
    </tr>`;
  }).join("")}</tbody></table></div>` : '<div class="empty">No students found in this school.</div>';
}
window.renderPaymentCodesRegistry = renderPaymentCodesRegistry;

$("payCodeSearchInput")?.addEventListener("input", renderPaymentCodesRegistry);
$("payByCodeBtn")?.addEventListener("click", () => {
  const code = ($("quickPayCodeInput")?.value || "").trim().toUpperCase();
  if (!code) { toast("Enter an AUG-... student payment code first."); return; }
  const st = students.find((s) => getStudentPaymentCode(s).toUpperCase() === code);
  if (!st) { toast(`No student matches payment code ${code}.`); return; }
  window.openFeePayment(st.id, nameOf(st), new Date().getFullYear(), code);
});
$("generateAllCodesBtn")?.addEventListener("click", async () => {
  let count = 0;
  for (const s of students) {
    if (getStudentPaymentCode(s) === "—") {
      const code = generateStudentPaymentCode();
      paymentCodesMap[String(s.id)] = { code, provider: "SchoolPay" };
      s.payment_code = code;
      count++;
      await supabaseClient.from("students").update({ payment_code: code }).eq("id", s.id).eq("school_id", schoolId).then(() => {}).catch(() => {});
    }
  }
  writeSchoolJson("accessug_payment_codes", paymentCodesMap);
  renderPaymentCodesRegistry(); renderStudents();
  toast(count ? `Generated ${count} missing student payment code(s).` : "All active students already have payment codes.");
});
$("exportPayCodesBtn")?.addEventListener("click", () => {
  const csv = ["Student,Student No,Class,Payment Code,Channel"]
    .concat(students.map((s) => [nameOf(s), s.student_number || "", s.class_level || "", getStudentPaymentCode(s), getStudentPaymentChannel(s)].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))).join("\n");
  downloadCsv(`school-payment-codes-${today()}.csv`, csv);
});

// Bulk Student Import
(function initBulkImport() {
  const fileInput = $("schoolBulkFile"), drop = $("bulkDrop"), validateBtn = $("bulkValidate");
  if (!fileInput || !drop) return;
  let mapped = [], selectedFile = null, importing = false;
  const n = (v) => String(v ?? "").trim();
  const req = ["first_name", "last_name", "parent_name", "class_level", "stream", "academic_year"];
  const classFor = (r) => classes.filter((c) => String(c.level || c.class_level || "").toLowerCase() === n(r.class_level).toLowerCase() && String(c.stream || "").toLowerCase() === n(r.stream).toLowerCase() && Number(c.academic_year) === Number(r.academic_year));

  async function choose(file) {
    selectedFile = file;
    if ($("bulkFileName")) $("bulkFileName").textContent = "Selected: " + file.name;
    if (validateBtn) validateBtn.disabled = false;
    try {
      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(buf, { type: "array" });
      const raw = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "", raw: true });
      if (!raw.length) throw new Error("Spreadsheet has no student rows.");
      const issues = [];
      mapped = raw.map((row, i) => {
        const obj = {}; Object.keys(row).forEach((k) => { obj[k.trim().toLowerCase().replace(/\s+/g, "_")] = row[k]; });
        const matches = classFor(obj);
        const res = { ...obj, __row: i + 2, __class: matches[0] || null };
        const miss = req.filter((k) => !n(res[k]));
        if (miss.length) issues.push(`Row ${res.__row}: missing ${miss.join(", ")}`);
        if (!matches.length) issues.push(`Row ${res.__row}: class ${n(res.class_level)} ${n(res.stream)} (${n(res.academic_year)}) not found`);
        return res;
      });
      $("bulkPreview").innerHTML = `<table><thead><tr><th>Row</th><th>Student</th><th>Parent</th><th>Class</th><th>Stream</th><th>Year</th><th>Status</th></tr></thead><tbody>${mapped.slice(0, 100).map((r) => {
        const bad = issues.some((x) => x.startsWith(`Row ${r.__row}:`));
        return `<tr><td>${r.__row}</td><td><strong>${esc(n(r.first_name) + " " + n(r.last_name))}</strong></td><td>${esc(n(r.parent_name) || "—")}</td><td>${esc(n(r.class_level) || "—")}</td><td>${esc(n(r.stream) || "—")}</td><td>${esc(n(r.academic_year) || "—")}</td><td>${bad ? '<span class="badge absent">Error</span>' : '<span class="badge active">Ready</span>'}</td></tr>`;
      }).join("")}</tbody></table>`;
      $("bulkSummary").innerHTML = issues.length
        ? `<div class="notice show err"><strong>Validation found ${issues.length} issue(s).</strong><div style="margin-top:6px;max-height:160px;overflow:auto">${issues.slice(0, 40).map((x) => `• ${esc(x)}`).join("<br>")}</div></div>`
        : `<div class="notice show ok"><strong>All ${mapped.length} rows passed validation.</strong></div><div class="actions"><button class="btn success" id="bulkRegister" type="button">Register ${mapped.length} Students</button></div>`;
      $("bulkRegister")?.addEventListener("click", async () => {
        if (importing) return; importing = true;
        $("bulkProgress").style.display = "block"; $("bulkPercent").textContent = "40%"; $("bulkBar").style.width = "40%";
        try {
          const rows = mapped.map((r) => ({ first_name: n(r.first_name), last_name: n(r.last_name), gender: n(r.gender) || null, date_of_birth: n(r.date_of_birth) || null, class_id: r.__class.id, parent_name: n(r.parent_name), parent_phone: n(r.parent_phone) || null, address: n(r.address) || null, payment_code: n(r.payment_code) || generateStudentPaymentCode() }));
          const res = await invokeSchoolEdge("school-bulk-register-students", { school_id: schoolId, rows });
          if (res.error || res.data?.error) throw new Error(res.data?.error || res.error?.message || "Bulk import failed");
          $("bulkPercent").textContent = "100%"; $("bulkBar").style.width = "100%";
          notice("bulkNotice", `Successfully registered ${res.data?.registered || rows.length} students.`, "ok");
          await loadStudents(); renderStudents();
        } catch (err) {
          notice("bulkNotice", safeError(err), "err");
        } finally { importing = false; }
      });
    } catch (err) {
      notice("bulkNotice", safeError(err), "err");
    }
  }
  fileInput.addEventListener("change", (e) => { if (e.target.files?.[0]) choose(e.target.files[0]); });
  validateBtn?.addEventListener("click", () => { if (selectedFile) choose(selectedFile); });
  $("bulkClear")?.addEventListener("click", () => { fileInput.value = ""; selectedFile = null; mapped = []; if (validateBtn) validateBtn.disabled = true; $("bulkFileName").textContent = ""; $("bulkSummary").innerHTML = '<div class="empty">Choose a spreadsheet to begin.</div>'; $("bulkPreview").innerHTML = '<div class="empty">Nothing to preview yet.</div>'; });
  ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.style.borderColor = "#1769d2"; }));
  ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.style.borderColor = "#b9cbe2"; }));
  drop.addEventListener("drop", (e) => { if (e.dataTransfer.files?.[0]) choose(e.dataTransfer.files[0]); });
})();

/* =========================
   10. SCHOOL-SCOPED PROCA DEVICE CONTROL & AUDIT LOG
========================= */
const PROCA_POLICY_DEFAULTS = {
  lockdown_enabled: true, allow_task_manager: false, allow_control_panel: false, allow_settings: false,
  allow_powershell: false, allow_command_prompt: false, allow_usb_storage: false, allow_windows_store: false,
  allow_task_switching: false, block_social_media: true, enforce_browser_profile: true
};
const PROCA_POLICY_OPTIONS = [
  { key: "lockdown_enabled", label: "Kiosk / Launcher lockdown", desc: "Enforce the PROCA Launcher or restricted shell.", group: "System controls" },
  { key: "allow_task_manager", label: "Task Manager", desc: "Allow students to open Task Manager.", group: "System controls", inverted: true },
  { key: "allow_control_panel", label: "Control Panel", desc: "Allow classic system configuration.", group: "System controls", inverted: true },
  { key: "allow_settings", label: "Windows Settings", desc: "Allow system Settings access.", group: "System controls", inverted: true },
  { key: "allow_powershell", label: "PowerShell", desc: "Allow PowerShell command execution.", group: "System controls", inverted: true },
  { key: "allow_command_prompt", label: "Command Prompt", desc: "Allow cmd.exe for student sessions.", group: "System controls", inverted: true },
  { key: "allow_usb_storage", label: "USB storage", desc: "Allow removable USB drives on lab PCs.", group: "Device access", inverted: true },
  { key: "allow_windows_store", label: "Microsoft Store", desc: "Allow Store app installation.", group: "Device access", inverted: true },
  { key: "allow_task_switching", label: "Task switching", desc: "Allow Alt+Tab app switching.", group: "Device access", inverted: true },
  { key: "block_social_media", label: "Social media blocking", desc: "Block social domains for student sessions.", group: "Web protection" },
  { key: "enforce_browser_profile", label: "Mandatory Google Chrome", desc: "Require Google Chrome & auto-install if missing.", group: "Web protection" }
];

const DEFAULT_SCHOOL_PROCA_DEVICES = [
  { id: "dev-lab-1", device_name: "LAB-1-PC01", location: "Main Computer Lab", platform: "windows", status: "online", updated_at: new Date().toISOString() },
  { id: "dev-lab-2", device_name: "LAB-2-PC01", location: "Science Lab", platform: "windows", status: "online", updated_at: new Date().toISOString() },
  { id: "dev-lib-1", device_name: "LIB-TAB-01", location: "School Library", platform: "android", status: "offline", updated_at: new Date().toISOString() }
];
const DEFAULT_SCHOOL_WHITELIST = [
  { id: "w1", app_name: "AccessUg Learning Portal", executable_name: "chrome.exe --app=https://jovankaliisa.github.io/AccessUg/", enabled: true },
  { id: "w2", app_name: "Google Chrome (Mandatory)", executable_name: "chrome.exe", enabled: true },
  { id: "w3", app_name: "Microsoft Word (OneDrive)", executable_name: "chrome.exe --app=https://word.office.com", enabled: true }
];
const DEFAULT_SCHOOL_DOMAINS = [
  { id: "d1", domain: "web.whatsapp.com", category: "Chatting", enabled: true },
  { id: "d2", domain: "telegram.org", category: "Chatting", enabled: true },
  { id: "d3", domain: "discord.com", category: "Chatting", enabled: true }
];

const procaState = {
  devices: [...DEFAULT_SCHOOL_PROCA_DEVICES],
  policies: {},
  whitelist: [...DEFAULT_SCHOOL_WHITELIST],
  domains: [...DEFAULT_SCHOOL_DOMAINS],
  branding: {
    school_display_name: "School Managed Computer Lab",
    motto: "LEARN. FOCUS. ACHIEVE.",
    welcome_banner: "Sign in with your verified school account.",
    accent_color: "#0b3d82"
  },
  policyGroup: "all",
  agentSubTab: "builder",
  simPlatform: "windows",
  simRole: "student",
  simActiveApp: "chrome",
  simOmnibox: "",
  simWordTitle: "Physics_Notes.docx",
  simWordText: "Term Revision Notes — Waves & Optics\nSaved automatically to School OneDrive.",
  simCalcVal: "0",
  simSyncedFiles: [
    { name: "Physics_Notes.docx", folder: "OneDrive", updated: "Synced" },
    { name: "School_Timetable.pdf", folder: "School Docs", updated: "Yesterday" }
  ],
  simChromeTabs: [{ id: "tab_1", title: "New Tab", url: "chrome://newtab" }],
  simChromeActiveTab: "tab_1",
  procaTablesAvailable: false,
  syncedForSchoolId: null
};
let armedDeleteDeviceId = null;

function hydrateSchoolProcaLocal() {
  if (!schoolId) return;
  procaState.devices = readSchoolJson("proca_devices_cache", DEFAULT_SCHOOL_PROCA_DEVICES);
  procaState.policies = readSchoolJson("proca_policies_cache", {});
  procaState.whitelist = readSchoolJson("proca_whitelist_cache", DEFAULT_SCHOOL_WHITELIST);
  procaState.domains = readSchoolJson("proca_domains_cache", DEFAULT_SCHOOL_DOMAINS);
  const schoolDisplay = school?.name || "School Managed Computer Lab";
  procaState.branding = readSchoolJson("proca_branding_cache", {
    school_display_name: schoolDisplay,
    motto: "LEARN. FOCUS. ACHIEVE.",
    welcome_banner: `Welcome to ${schoolDisplay} Managed Lab`,
    accent_color: "#0b3d82"
  });
  if ($("navDevCount")) $("navDevCount").textContent = procaState.devices.length;
}

function saveSchoolProcaLocal() {
  if (!schoolId) return;
  writeSchoolJson("proca_devices_cache", procaState.devices);
  writeSchoolJson("proca_policies_cache", procaState.policies);
  writeSchoolJson("proca_whitelist_cache", procaState.whitelist);
  writeSchoolJson("proca_domains_cache", procaState.domains);
  writeSchoolJson("proca_branding_cache", procaState.branding);
  if ($("navDevCount")) $("navDevCount").textContent = procaState.devices.length;
}

async function syncSchoolProcaFromSupabase() {
  if (!schoolId) return;
  if (procaState.syncedForSchoolId !== schoolId) {
    hydrateSchoolProcaLocal();
    procaState.syncedForSchoolId = schoolId;
  }
  try {
    const devRes = await supabaseClient.from("devices").select("*").eq("school_id", schoolId).order("device_name");
    if (!devRes.error && Array.isArray(devRes.data)) {
      procaState.procaTablesAvailable = true;
      if (devRes.data.length) procaState.devices = devRes.data;
      const [polRes, appRes, domRes, brRes] = await Promise.all([
        supabaseClient.from("device_policies").select("*").eq("school_id", schoolId),
        supabaseClient.from("app_whitelist").select("*").eq("school_id", schoolId),
        supabaseClient.from("blocked_domains").select("*").eq("school_id", schoolId),
        supabaseClient.from("device_branding").select("*").eq("school_id", schoolId).maybeSingle()
      ]);
      if (!polRes.error && Array.isArray(polRes.data)) {
        polRes.data.forEach((p) => { if (p.device_id) procaState.policies[p.device_id] = p; });
      }
      if (!appRes.error && Array.isArray(appRes.data) && appRes.data.length) procaState.whitelist = appRes.data;
      if (!domRes.error && Array.isArray(domRes.data) && domRes.data.length) procaState.domains = domRes.data;
      if (!brRes.error && brRes.data) procaState.branding = brRes.data;
      saveSchoolProcaLocal();
    }
  } catch { /* retain school local cache */ }
}
window.syncSchoolProcaFromSupabase = syncSchoolProcaFromSupabase;

function evaluateSimUrl(urlVal) {
  const raw = String(urlVal || "").trim();
  if (!raw || raw === "chrome://newtab") return { kind: "newtab", url: "chrome://newtab" };
  if (!raw.includes(".") || raw.includes(" ")) return { kind: "search", query: raw, url: "https://google.com/search?q=" + encodeURIComponent(raw) };
  const full = raw.startsWith("http") ? raw : "https://" + raw;
  const host = full.replace(/^https?:\/\//i, "").split("/")[0].toLowerCase();
  if (["whatsapp", "telegram", "discord", "messenger.com", "snapchat"].some((k) => host.includes(k))) {
    return { kind: "blocked", url: full, reason: `Chatting apps (${host}) are blocked for both Students and Teachers.` };
  }
  if (procaState.domains.some((d) => d.enabled !== false && host.includes(String(d.domain || "").toLowerCase()))) {
    if (procaState.simRole === "teacher" && ["youtube", "youtu.be"].some((k) => host.includes(k))) {
      return { kind: "youtube_teacher", url: full };
    }
    return { kind: "blocked", url: full, reason: `${host} is blocked under your school's PROCA Web Filtering policy.` };
  }
  if (["youtube", "youtu.be", "tiktok", "instagram", "facebook"].some((k) => host.includes(k))) {
    if (procaState.simRole === "teacher") return { kind: "youtube_teacher", url: full };
    return { kind: "blocked", url: full, reason: `${host} is restricted for Student accounts.` };
  }
  if (host.includes("accessug")) return { kind: "accessug", url: "https://jovankaliisa.github.io/AccessUg/" };
  return { kind: "web", url: full, host };
}

async function renderSchoolProca(page = "proca-overview") {
  if (!schoolId) return;
  if (procaState.syncedForSchoolId !== schoolId) await syncSchoolProcaFromSupabase();
  saveSchoolProcaLocal();

  if (page === "proca-overview") {
    const devSel = $("procaDeviceSelect");
    const grid = $("procaPolicyGrid");
    if (!devSel || !grid) return;
    const curDev = devSel.value || procaState.devices[0]?.id || "";
    devSel.innerHTML = procaState.devices.map((d) => `<option value="${esc(d.id)}">${esc(d.device_name || d.name)} · ${esc(d.status || "online")}</option>`).join("") || '<option value="">No school devices enrolled</option>';
    if (curDev) devSel.value = curDev;
    const activeDevId = devSel.value;
    const pol = { ...PROCA_POLICY_DEFAULTS, ...(procaState.policies[activeDevId] || {}) };
    const list = PROCA_POLICY_OPTIONS.filter((p) => procaState.policyGroup === "all" || p.group === procaState.policyGroup);
    grid.innerHTML = list.map((p) => {
      const on = Boolean(pol[p.key]);
      const badgeCls = on ? "ok" : "warn";
      const badgeLabel = on ? (p.inverted ? "Allowed" : "Enforced") : (p.inverted ? "Restricted" : "Disabled");
      return `
        <article class="card" style="display:flex;flex-direction:column;justify-content:space-between">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
              <span class="muted" style="font-weight:650">${esc(p.group)}</span>
              <span class="badge ${badgeCls}">${badgeLabel}</span>
            </div>
            <h4>${esc(p.label)}</h4>
            <p class="muted" style="margin-top:5px">${esc(p.desc)}</p>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;padding-top:11px;border-top:1px solid var(--line)">
            <span class="font-mono muted" style="font-size:11px">${esc(p.key)}</span>
            <button type="button" class="switch" aria-checked="${on}" aria-label="Toggle ${esc(p.label)}" ${activeDevId ? "" : "disabled"} onclick="toggleProcaPolicy('${esc(activeDevId)}','${p.key}')"><span></span></button>
          </div>
        </article>
      `;
    }).join("");
  }
  else if (page === "proca-devices") {
    const tbody = $("procaDevicesTable");
    if (!tbody) return;
    tbody.innerHTML = procaState.devices.map((d) => {
      const st = String(d.status || "online").toLowerCase();
      const badgeCls = st === "online" ? "ok" : (st === "locked" ? "err" : "warn");
      return `
        <tr>
          <td class="font-mono"><strong>${esc(d.device_name || d.name)}</strong></td>
          <td>${esc(d.platform || "windows")} · <span class="muted">${esc(d.location || d.lab_name || "Computer Lab")}</span></td>
          <td><span class="badge ${badgeCls}">${esc(d.status || "online")}</span></td>
          <td class="muted">${d.updated_at ? esc(new Date(d.updated_at).toLocaleString()) : "—"}</td>
          <td>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button class="small-btn" type="button" onclick="if($('procaDeviceSelect'))$('procaDeviceSelect').value='${esc(d.id)}';showPage('proca-overview')">Configure Policy</button>
              <button class="small-btn" type="button" onclick="toggleProcaDeviceLock('${esc(d.id)}')">${st === "locked" ? "Unlock" : "Lock"}</button>
              <button class="small-btn danger-btn" type="button" onclick="removeProcaDevice('${esc(d.id)}')">Remove</button>
            </div>
          </td>
        </tr>
      `;
    }).join("") || '<tr><td colspan="5" class="empty">No school endpoints enrolled yet. Click "+ Enroll Endpoint" above.</td></tr>';
  }
  else if (page === "proca-apps") {
    const body = $("procaAppsBody");
    if (!body) return;
    body.innerHTML = `
      <form id="procaAppForm" class="toolbar">
        <div class="field"><label>Application Name *</label><input id="pAppName" required placeholder="e.g., Khan Academy"></div>
        <div class="field"><label>Executable or Web URL *</label><input id="pAppExe" class="font-mono" required placeholder="https://... or notepad.exe"></div>
        <button class="btn" type="submit">+ Add Whitelist Rule</button>
      </form>
      <div class="table-wrap"><table><thead><tr><th>Application</th><th>Target Executable / App URL</th><th>Status</th><th>Action</th></tr></thead><tbody>
        ${procaState.whitelist.map((w) => `<tr><td><strong>${esc(w.app_name)}</strong></td><td class="font-mono">${esc(w.executable_name)}</td><td><span class="badge ${w.enabled !== false ? "ok" : "warn"}">${w.enabled !== false ? "Enabled" : "Paused"}</span></td><td><button class="small-btn danger-btn" type="button" onclick="delProcaApp('${esc(w.id)}')">Delete</button></td></tr>`).join("") || '<tr><td colspan="4" class="empty">No whitelisted apps yet.</td></tr>'}
      </tbody></table></div>
    `;
    $("procaAppForm").onsubmit = async (e) => {
      e.preventDefault();
      let exe = $("pAppExe").value.trim();
      if (/^https?:\/\//i.test(exe)) exe = "chrome.exe --app=" + exe;
      const item = { id: "w_" + Date.now(), school_id: schoolId, app_name: $("pAppName").value.trim(), executable_name: exe, enabled: true };
      procaState.whitelist.unshift(item);
      if (procaState.procaTablesAvailable) {
        await supabaseClient.from("app_whitelist").insert({ school_id: schoolId, app_name: item.app_name, executable_name: item.executable_name, enabled: true }).then(() => {}).catch(() => {});
      }
      saveSchoolProcaLocal();
      logAudit("PROCA App Whitelisted", item.app_name, exe);
      toast(`Whitelisted ${item.app_name} for this school.`);
      renderSchoolProca("proca-apps");
    };
  }
  else if (page === "proca-filtering") {
    const body = $("procaFilteringBody");
    if (!body) return;
    body.innerHTML = `
      <form id="procaDomForm" class="toolbar">
        <div class="field"><label>Domain to Block *</label><input id="pDomName" class="font-mono" required placeholder="e.g., tiktok.com"></div>
        <div class="field"><label>Category</label><select id="pDomCat"><option>Social Media</option><option>Chatting</option><option>Gaming</option><option>Streaming</option></select></div>
        <button class="btn" type="submit">+ Block Domain</button>
      </form>
      <div class="table-wrap"><table><thead><tr><th>Domain</th><th>Category</th><th>Status</th><th>Action</th></tr></thead><tbody>
        ${procaState.domains.map((d) => `<tr><td class="font-mono"><strong>${esc(d.domain)}</strong></td><td>${esc(d.category || "General")}</td><td><span class="badge err">Blocked</span></td><td><button class="small-btn danger-btn" type="button" onclick="delProcaDom('${esc(d.id)}')">Remove</button></td></tr>`).join("") || '<tr><td colspan="4" class="empty">No blocked domains configured.</td></tr>'}
      </tbody></table></div>
    `;
    $("procaDomForm").onsubmit = async (e) => {
      e.preventDefault();
      const dom = $("pDomName").value.trim().toLowerCase();
      if (!dom) return;
      const item = { id: "d_" + Date.now(), school_id: schoolId, domain: dom, category: $("pDomCat").value, enabled: true };
      procaState.domains.unshift(item);
      if (procaState.procaTablesAvailable) {
        await supabaseClient.from("blocked_domains").insert({ school_id: schoolId, domain: item.domain, category: item.category, enabled: true }).then(() => {}).catch(() => {});
      }
      saveSchoolProcaLocal();
      logAudit("PROCA Domain Blocked", item.domain, item.category);
      toast(`Blocked ${item.domain} for this school.`);
      renderSchoolProca("proca-filtering");
    };
  }
  else if (page === "proca-monitoring") {
    const body = $("procaMonitoringBody");
    if (body) {
      const onlineCount = procaState.devices.filter((d) => String(d.status || "").toLowerCase() === "online").length;
      body.innerHTML = `
        <div class="cards" style="margin-bottom:18px">
          <div class="card stat"><div class="label">School Avg Latency</div><div class="value">18 ms</div></div>
          <div class="card stat"><div class="label">Online Endpoints</div><div class="value">${onlineCount}</div></div>
          <div class="card stat"><div class="label">Blocked Domains</div><div class="value">${procaState.domains.length}</div></div>
          <div class="card stat"><div class="label">Chrome Shield</div><div class="value" style="color:var(--green)">100%</div></div>
        </div>
        <div class="table-wrap"><table><thead><tr><th>Device</th><th>Room / Platform</th><th>Status</th><th>Throughput</th><th>Chrome Policy</th></tr></thead><tbody>
          ${procaState.devices.map((d, i) => {
            const on = String(d.status || "").toLowerCase() === "online";
            return `<tr><td class="font-mono"><strong>${esc(d.device_name || d.name)}</strong></td><td>${esc(d.location || "Lab")} · ${esc(d.platform || "windows")}</td><td><span class="badge ${on ? "ok" : "warn"}">${esc(d.status || "online")}</span></td><td class="font-mono">${on ? (76 + i * 5) + " Mbps" : "0 Mbps"}</td><td>Enforced</td></tr>`;
          }).join("") || '<tr><td colspan="5" class="empty">No telemetry devices enrolled.</td></tr>'}
        </tbody></table></div>
      `;
    }
    renderSchoolAuditLog();
  }
  else if (page === "proca-branding") {
    const body = $("procaBrandingBody");
    if (!body) return;
    const b = procaState.branding;
    body.innerHTML = `
      <div class="grid-2">
        <div class="lockscreen-preview" style="background:radial-gradient(circle at 75% 20%,${esc(b.accent_color || "#0b3d82")},#041d59 60%,#040d21)">
          <div style="display:flex;justify-content:space-between;font-size:11px;letter-spacing:.08em"><span>PROCA MANAGED · ${esc(school?.code || "SCHOOL")}</span><span class="font-mono">08:30</span></div>
          <div style="text-align:center;padding:12px 0">
            <strong style="font-size:21px;display:block;color:#fff">${esc(b.school_display_name)}</strong>
            <span class="font-mono" style="font-size:11.5px;color:#38bdf8;display:block;margin-top:6px">${esc(b.motto)}</span>
            <div style="font-size:12.5px;margin-top:10px;color:#e2e8f0">${esc(b.welcome_banner)}</div>
          </div>
          <div style="font-size:11px;opacity:.8">ACCESS UG · PROCA Endpoint Shell</div>
        </div>
        <form id="procaBrandForm" style="display:grid;gap:14px">
          <div class="field"><label>Endpoint Display Name *</label><input id="pbName" required value="${esc(b.school_display_name)}"></div>
          <div class="field"><label>School Motto</label><input id="pbMotto" value="${esc(b.motto)}"></div>
          <div class="field"><label>Lock-Screen Welcome Banner</label><input id="pbBanner" value="${esc(b.welcome_banner)}"></div>
          <div class="field"><label>Accent Color</label><input id="pbColor" type="color" value="${esc(b.accent_color || "#0b3d82")}"></div>
          <div class="actions"><button class="btn" type="submit">Save Device Branding</button></div>
        </form>
      </div>
    `;
    $("procaBrandForm").onsubmit = async (e) => {
      e.preventDefault();
      procaState.branding = {
        school_display_name: $("pbName").value.trim() || school?.name || "School Lab",
        motto: $("pbMotto").value.trim(),
        welcome_banner: $("pbBanner").value.trim(),
        accent_color: $("pbColor").value
      };
      if (procaState.procaTablesAvailable) {
        await supabaseClient.from("device_branding").upsert({ school_id: schoolId, ...procaState.branding }, { onConflict: "school_id" }).then(() => {}).catch(() => {});
      }
      saveSchoolProcaLocal();
      logAudit("PROCA Device Branding Saved", school?.name || "School", procaState.branding.school_display_name);
      toast("School device branding saved.");
      renderSchoolProca("proca-branding");
    };
  }
  else if (page === "proca-agent") {
    const body = $("procaAgentBody");
    if (!body) return;
    let qrImg = "";
    if (typeof window.qrcode === "function") {
      try {
        const qr = window.qrcode(0, "M");
        qr.addData(JSON.stringify({ platform: "proca_android_dpc", school_id: schoolId, apps: procaState.whitelist.map((w) => w.executable_name) }));
        qr.make();
        qrImg = qr.createImgTag(4, 4);
      } catch {}
    }
    if (procaState.agentSubTab === "builder") {
      body.innerHTML = `
        <div class="grid-2">
          <div class="card">
            <h4>Windows Auto-Chrome &amp; Launcher Bundle</h4>
            <p class="muted" style="margin:8px 0 16px">Downloads school-scoped <code>proca-policy.json</code>, UAC installer, PowerShell provisioner, and Google Chrome auto-installer.</p>
            <button class="btn" type="button" onclick="downloadProcaZip('windows')">Download Windows Agent (.zip)</button>
          </div>
          <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap">
            <div style="flex:1;min-width:200px">
              <h4>Android DPC &amp; QR Provisioning</h4>
              <p class="muted" style="margin:8px 0 16px">Scan QR on factory-reset school tablets or download the DPC config package.</p>
              <button class="btn" type="button" onclick="downloadProcaZip('android')">Download Android DPC (.zip)</button>
            </div>
            ${qrImg ? `<div style="background:#fff;padding:10px;border-radius:12px;border:1px solid var(--line)">${qrImg}</div>` : ""}
          </div>
        </div>
      `;
    } else {
      const osApps = [
        { id: "chrome", label: "Chrome", icon: "🌐" },
        { id: "accessug", label: "AccessUg", icon: "🎓" },
        { id: "word", label: "MS Word", icon: "📝" },
        { id: "onedrive", label: "OneDrive", icon: "☁️" },
        { id: "calc", label: "Calculator", icon: "🧮" }
      ];
      const activeTab = procaState.simChromeTabs.find((t) => t.id === procaState.simChromeActiveTab) || procaState.simChromeTabs[0];
      const tabState = evaluateSimUrl(activeTab?.url);
      const appBody = () => {
        if (procaState.simActiveApp === "chrome") {
          return `
            <div style="display:flex;flex-direction:column;height:100%;background:#fff;color:#0f172a">
              <div style="display:flex;gap:4px;background:#dee4ef;padding:6px 8px 0">
                ${procaState.simChromeTabs.map((t) => `<button type="button" onclick="simSelectTab('${esc(t.id)}')" style="border:0;padding:5px 10px;border-radius:7px 7px 0 0;font-size:11px;font-weight:${t.id === activeTab.id ? "700" : "500"};background:${t.id === activeTab.id ? "#fff" : "transparent"}">${esc(t.title)}</button>`).join("")}
                <button type="button" onclick="simNewTab()" style="border:0;background:transparent;font-weight:700;padding:4px 8px">+</button>
              </div>
              <form id="simNavForm" style="display:flex;gap:6px;padding:8px;border-bottom:1px solid #e2e8f0;align-items:center">
                <button type="button" class="small-btn" onclick="simNavigate('chrome://newtab')">🏠</button>
                <input id="simNavInput" value="${esc(procaState.simOmnibox)}" placeholder="Search or enter URL (AccessUg, youtube.com, web.whatsapp.com)" style="flex:1;min-height:36px;border-radius:999px;background:#f1f5f9;color:#0f172a">
                <button class="btn small" type="submit">Go</button>
              </form>
              <div style="display:flex;gap:8px;padding:6px 10px;background:#f8faff;border-bottom:1px solid #e2e8f0;font-size:11px;flex-wrap:wrap">
                <button type="button" class="small-btn" onclick="simNavigate('https://jovankaliisa.github.io/AccessUg/')">AccessUg</button>
                <button type="button" class="small-btn" onclick="simNavigate('UNEB Physics Notes')">SafeSearch</button>
                <button type="button" class="small-btn" onclick="simNavigate('https://youtube.com')">YouTube</button>
                <button type="button" class="small-btn" onclick="simNavigate('https://web.whatsapp.com')">WhatsApp Web</button>
              </div>
              <div style="flex:1;padding:16px;overflow:auto">
                ${tabState.kind === "newtab" ? `<div style="text-align:center;margin-top:20px"><h3>Google Chrome · PROCA Managed</h3><p style="color:#475569;margin-top:6px">Signed in as <strong>${esc(procaState.simRole)}</strong> · ${esc(school?.name || "School Lab")}</p></div>`
                : tabState.kind === "blocked" ? `<div style="padding:18px;border-radius:10px;background:#fff1f2;color:#881337;border:1px solid #fecdd3"><strong>Blocked by PROCA Web Shield</strong><p style="margin-top:4px">${esc(tabState.reason)}</p></div>`
                : tabState.kind === "youtube_teacher" ? `<div style="padding:16px;border-radius:10px;background:#041d59;color:#fff"><strong>YouTube Teacher Instructional Mode</strong><p style="margin-top:4px;color:#cbd5e1">Allowed for Teacher role. Chatting apps remain strictly blocked.</p></div>`
                : tabState.kind === "accessug" ? `<iframe title="AccessUg Live" src="https://jovankaliisa.github.io/AccessUg/" style="width:100%;height:260px;border:1px solid #e2e8f0;border-radius:8px"></iframe>`
                : `<div style="padding:14px;border:1px solid #dbeafe;border-radius:8px"><strong>${esc(tabState.url)}</strong><p style="color:#475569;margin-top:4px">Loaded in Mandatory Google Chrome under PROCA SafeSearch policy.</p></div>`}
              </div>
            </div>`;
        }
        if (procaState.simActiveApp === "accessug") {
          return `<iframe title="AccessUg App" src="https://jovankaliisa.github.io/AccessUg/" style="width:100%;height:100%;border:0;background:#fff"></iframe>`;
        }
        if (procaState.simActiveApp === "word") {
          return `
            <div style="display:flex;flex-direction:column;height:100%;background:#f3f6fc;color:#0f172a">
              <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;background:#0648ef;color:#fff;gap:8px">
                <input id="simWordTitleIn" value="${esc(procaState.simWordTitle)}" style="width:220px;min-height:34px;background:rgba(255,255,255,.18);border:0;color:#fff">
                <button type="button" class="small-btn" onclick="simSyncOneDrive()">Save &amp; Sync OneDrive</button>
              </div>
              <textarea id="simWordArea" style="flex:1;margin:10px;resize:none;color:#0f172a;background:#fff">${esc(procaState.simWordText)}</textarea>
            </div>`;
        }
        if (procaState.simActiveApp === "onedrive") {
          return `<div style="height:100%;background:#fff;color:#0f172a;padding:14px;overflow:auto"><h4 style="margin-bottom:10px;color:#0f172a">Microsoft OneDrive (${esc(procaState.simRole)})</h4>${procaState.simSyncedFiles.map((f) => `<div style="padding:10px;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:8px;display:flex;justify-content:space-between"><strong>${esc(f.name)}</strong><span style="color:#64748b">${esc(f.folder)} · ${esc(f.updated)}</span></div>`).join("")}</div>`;
        }
        return `
          <div style="height:100%;background:#071432;color:#fff;padding:16px;display:flex;flex-direction:column;justify-content:space-between">
            <div style="background:#040d21;padding:14px;border-radius:10px;text-align:right;font-size:24px;color:#12c7f5" class="font-mono">${esc(procaState.simCalcVal)}</div>
            <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px">
              ${["C","(",")","/","7","8","9","*","4","5","6","-","1","2","3","+","0",".","⌫","="].map((k) => `<button type="button" onclick="simCalcPress('${k}')" style="height:38px;border:0;border-radius:8px;background:${k === "=" ? "#0648ef" : "rgba(255,255,255,.12)"};color:#fff;font-weight:700">${k}</button>`).join("")}
            </div>
          </div>`;
      };

      body.innerHTML = `
        <div class="card" style="background:#040d21;color:#fff;min-height:500px;display:flex;flex-direction:column;border-color:rgba(255,255,255,.14)">
          <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:12px;border-bottom:1px solid rgba(255,255,255,.14);flex-wrap:wrap;gap:8px">
            <strong>PROCA OS Simulator · ${procaState.simPlatform.toUpperCase()} (${procaState.simRole.toUpperCase()})</strong>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button class="small-btn" type="button" onclick="procaState.simPlatform='windows';renderSchoolProca('proca-agent')">Windows</button>
              <button class="small-btn" type="button" onclick="procaState.simPlatform='android';renderSchoolProca('proca-agent')">Android</button>
              <button class="small-btn" type="button" onclick="procaState.simRole='student';renderSchoolProca('proca-agent')">Student</button>
              <button class="small-btn" type="button" onclick="procaState.simRole='teacher';renderSchoolProca('proca-agent')">Teacher</button>
            </div>
          </div>
          <div style="flex:1;display:flex;gap:12px;padding-top:14px;min-height:400px;flex-wrap:wrap">
            <div style="width:90px;display:grid;gap:8px;align-content:start">
              ${osApps.map((ap) => `<button type="button" onclick="procaState.simActiveApp='${ap.id}';renderSchoolProca('proca-agent')" style="border:1px solid ${procaState.simActiveApp === ap.id ? "#12c7f5" : "rgba(255,255,255,.15)"};background:rgba(255,255,255,.06);color:#fff;padding:8px 4px;border-radius:10px;display:grid;gap:3px;place-items:center;font-size:11px"><span style="font-size:18px">${ap.icon}</span><span>${ap.label}</span></button>`).join("")}
            </div>
            <div style="flex:1;min-width:250px;border-radius:12px;overflow:hidden;border:1px solid rgba(255,255,255,.2);min-height:380px">${appBody()}</div>
          </div>
        </div>
      `;
      $("simNavForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        simNavigate($("simNavInput").value);
      });
    }
  }
}
window.renderSchoolProca = renderSchoolProca;
window.procaState = procaState;

window.simNavigate = (raw) => {
  const target = String(raw || "").trim() || "chrome://newtab";
  procaState.simOmnibox = target === "chrome://newtab" ? "" : target;
  procaState.simChromeTabs = procaState.simChromeTabs.map((t) =>
    t.id === procaState.simChromeActiveTab ? { ...t, url: target, title: target === "chrome://newtab" ? "New Tab" : target.slice(0, 18) } : t
  );
  renderSchoolProca("proca-agent");
};
window.simSelectTab = (id) => {
  procaState.simChromeActiveTab = id;
  const tab = procaState.simChromeTabs.find((t) => t.id === id);
  procaState.simOmnibox = tab && tab.url !== "chrome://newtab" ? tab.url : "";
  renderSchoolProca("proca-agent");
};
window.simNewTab = () => {
  const id = "tab_" + Date.now();
  procaState.simChromeTabs.push({ id, title: "New Tab", url: "chrome://newtab" });
  procaState.simChromeActiveTab = id;
  procaState.simOmnibox = "";
  renderSchoolProca("proca-agent");
};
window.simSyncOneDrive = () => {
  const title = $("simWordTitleIn")?.value.trim() || "Classwork.docx";
  procaState.simWordTitle = title;
  procaState.simWordText = $("simWordArea")?.value || procaState.simWordText;
  procaState.simSyncedFiles.unshift({ name: title, folder: "OneDrive", updated: "Just now" });
  toast("Synced " + title + " to OneDrive.");
};
window.simCalcPress = (k) => {
  if (k === "C") procaState.simCalcVal = "0";
  else if (k === "⌫") procaState.simCalcVal = procaState.simCalcVal.length <= 1 ? "0" : procaState.simCalcVal.slice(0, -1);
  else if (k === "=") {
    try { if (/^[0-9+\-*/().\s]+$/.test(procaState.simCalcVal)) procaState.simCalcVal = String(Function("return (" + procaState.simCalcVal + ")")()); }
    catch { procaState.simCalcVal = "Error"; }
  } else {
    procaState.simCalcVal = procaState.simCalcVal === "0" ? k : procaState.simCalcVal + k;
  }
  renderSchoolProca("proca-agent");
};

$("procaTabBuilder")?.addEventListener("click", () => { procaState.agentSubTab = "builder"; $("procaTabBuilder").classList.add("active"); $("procaTabSim").classList.remove("active"); renderSchoolProca("proca-agent"); });
$("procaTabSim")?.addEventListener("click", () => { procaState.agentSubTab = "simulator"; $("procaTabSim").classList.add("active"); $("procaTabBuilder").classList.remove("active"); renderSchoolProca("proca-agent"); });

window.toggleProcaPolicy = async (deviceId, key) => {
  if (!deviceId || !schoolId) return;
  const cur = { ...PROCA_POLICY_DEFAULTS, ...(procaState.policies[deviceId] || {}) };
  cur[key] = !cur[key];
  procaState.policies[deviceId] = cur;
  if (procaState.procaTablesAvailable) {
    await supabaseClient.from("device_policies").upsert({ school_id: schoolId, device_id: deviceId, ...cur }, { onConflict: "device_id" }).then(() => {}).catch(() => {});
  }
  saveSchoolProcaLocal();
  logAudit("PROCA Policy Updated", deviceId, `${key} = ${cur[key]}`);
  toast("School PROCA policy updated.");
  renderSchoolProca("proca-overview");
};
document.querySelectorAll("[data-proca-pgroup]").forEach((b) => b.addEventListener("click", () => {
  procaState.policyGroup = b.dataset.procaPgroup;
  document.querySelectorAll("[data-proca-pgroup]").forEach((x) => x.classList.toggle("active", x === b));
  renderSchoolProca("proca-overview");
}));
$("procaDeviceSelect")?.addEventListener("change", () => renderSchoolProca("proca-overview"));

function openProcaEnrollModal() { $("procaEnrollModal")?.classList.add("show"); }
function closeProcaEnrollModal() { $("procaEnrollModal")?.classList.remove("show"); }
window.openProcaEnrollModal = openProcaEnrollModal;
window.closeProcaEnrollModal = closeProcaEnrollModal;
$("procaOpenEnrollBtn")?.addEventListener("click", openProcaEnrollModal);
$("procaEnrollForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!schoolId) return;
  const name = $("procaEnrollName").value.trim().toUpperCase();
  const lab = $("procaEnrollLab")?.value.trim() || "Computer Lab 1";
  const dev = {
    id: "dev_" + Date.now(), school_id: schoolId, device_name: name,
    location: lab, platform: $("procaEnrollPlatform").value,
    status: $("procaEnrollStatus").value, updated_at: new Date().toISOString()
  };
  if (procaState.procaTablesAvailable) {
    const ins = await supabaseClient.from("devices").insert({ school_id: schoolId, device_name: dev.device_name, location: lab, platform: dev.platform, status: dev.status }).select("*").single();
    if (!ins.error && ins.data?.id) dev.id = ins.data.id;
  }
  procaState.devices.unshift(dev);
  saveSchoolProcaLocal();
  logAudit("PROCA Device Enrolled", name, `${dev.platform} · ${lab}`);
  $("procaEnrollForm").reset();
  closeProcaEnrollModal();
  renderSchoolProca("proca-devices");
  showPage("proca-devices");
  toast("Enrolled endpoint " + name);
});

window.toggleProcaDeviceLock = async (id) => {
  const d = procaState.devices.find((x) => String(x.id) === String(id));
  if (!d) return;
  d.status = String(d.status || "").toLowerCase() === "locked" ? "online" : "locked";
  d.updated_at = new Date().toISOString();
  saveSchoolProcaLocal();
  if (procaState.procaTablesAvailable) {
    await supabaseClient.from("devices").update({ status: d.status }).eq("id", id).eq("school_id", schoolId).then(() => {}).catch(() => {});
  }
  renderSchoolProca("proca-devices");
  toast(`${d.device_name || "Device"} set to ${d.status}.`);
};
window.removeProcaDevice = async (id) => {
  if (armedDeleteDeviceId !== id) {
    armedDeleteDeviceId = id;
    toast("Click Remove again within 5 seconds to unenroll endpoint.");
    setTimeout(() => { if (armedDeleteDeviceId === id) armedDeleteDeviceId = null; }, 5000);
    return;
  }
  armedDeleteDeviceId = null;
  procaState.devices = procaState.devices.filter((d) => String(d.id) !== String(id));
  if (procaState.procaTablesAvailable) await supabaseClient.from("devices").delete().eq("id", id).eq("school_id", schoolId).then(() => {}).catch(() => {});
  saveSchoolProcaLocal();
  renderSchoolProca("proca-devices");
  toast("Endpoint removed.");
};
window.delProcaApp = async (id) => {
  procaState.whitelist = procaState.whitelist.filter((w) => String(w.id) !== String(id));
  if (procaState.procaTablesAvailable) await supabaseClient.from("app_whitelist").delete().eq("id", id).eq("school_id", schoolId).then(() => {}).catch(() => {});
  saveSchoolProcaLocal();
  renderSchoolProca("proca-apps");
};
window.delProcaDom = async (id) => {
  procaState.domains = procaState.domains.filter((d) => String(d.id) !== String(id));
  if (procaState.procaTablesAvailable) await supabaseClient.from("blocked_domains").delete().eq("id", id).eq("school_id", schoolId).then(() => {}).catch(() => {});
  saveSchoolProcaLocal();
  renderSchoolProca("proca-filtering");
};
$("procaExportDevicesBtn")?.addEventListener("click", () => {
  const csv = ["Hostname,Room,Platform,Status", ...procaState.devices.map((d) => `"${d.device_name || ""}","${d.location || ""}","${d.platform || "windows"}","${d.status || "online"}"`)].join("\n");
  downloadCsv("school-proca-devices.csv", csv);
});
window.downloadProcaZip = async (type) => {
  if (typeof window.JSZip !== "function") { toast("JSZip loading… try again in a moment."); return; }
  const zip = new window.JSZip();
  zip.file("proca-policy.json", JSON.stringify({ school_id: schoolId, school_name: school?.name || "", branding: procaState.branding, whitelist: procaState.whitelist, blockedDomains: procaState.domains }, null, 2));
  if (type === "windows") {
    zip.file("Install-PROCA-Agent.cmd", "@echo off\nnet session >nul 2>&1 || (powershell -Command \"Start-Process '%~f0' -Verb RunAs\" & exit /b)\npowershell -ExecutionPolicy Bypass -File \"%~dp0PROCA-Provisioner.ps1\"\npause\n");
    zip.file("PROCA-Provisioner.ps1", "$Root='C:\\ProgramData\\PROCA'; New-Item -ItemType Directory -Force -Path $Root | Out-Null; Copy-Item -Force \"$PSScriptRoot\\proca-policy.json\" \"$Root\\proca-policy.json\"; Write-Host 'PROCA Managed Launcher & Chrome configured.'");
  } else {
    zip.file("android-provisioning-qr.json", JSON.stringify({ platform: "proca_android_dpc", school_id: schoolId, apps: procaState.whitelist }, null, 2));
  }
  const blob = await zip.generateAsync({ type: "blob" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `PROCA-${type}-school-bundle.zip`;
  a.click();
  toast(`Downloaded school PROCA ${type} package.`);
};

function renderSchoolAuditLog() {
  const el = $("schoolAuditLog");
  if (!el) return;
  el.innerHTML = auditLogs.length ? `<div class="table-wrap"><table><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Target</th><th>Details</th></tr></thead><tbody>${auditLogs.slice(0, 40).map((a) => `<tr>
    <td class="font-mono">${esc(new Date(a.timestamp).toLocaleString())}</td>
    <td>${esc(a.actor)}</td><td><strong>${esc(a.action)}</strong></td><td>${esc(a.target)}</td><td>${esc(a.details || "—")}</td>
  </tr>`).join("")}</tbody></table></div>` : '<div class="empty">No school activity recorded yet in this session.</div>';
}
window.renderSchoolAuditLog = renderSchoolAuditLog;

/* =========================
   11. SCHOOL SETTINGS GOVERNANCE & APPEARANCE & PROFILE
========================= */
async function loadSchoolSettingsModule() {
  if (!schoolId) return;
  if ($("settingSchoolName")) $("settingSchoolName").value = school?.name || "";
  if ($("settingDistrict")) $("settingDistrict").value = school?.district || "";
  if ($("settingEmail")) $("settingEmail").value = school?.email || "";
  if ($("settingPhone")) $("settingPhone").value = school?.phone || "";
  if ($("settingRadius")) $("settingRadius").value = school?.attendance_radius_meters || 500;
  if ($("settingGeofence")) $("settingGeofence").checked = school?.geofence_enabled !== false;
  if ($("subscriptionSummary")) {
    $("subscriptionSummary").innerHTML = `<strong>${esc(school?.subscription_plan || "Standard")}</strong><p class="muted">Status: ${esc(school?.subscription_status || "Active")}</p>`;
  }

  let row = readSchoolJson("accessug_school_governance", {});
  try {
    const r = await supabaseClient.from("school_settings").select("*").eq("school_id", schoolId).maybeSingle();
    if (!r.error && r.data) row = { ...row, ...r.data };
  } catch {}
  applyGovernanceToUI(row);
}
window.loadSchoolSettingsModule = loadSchoolSettingsModule;

function applyGovernanceToUI(row) {
  if ($("pauseAttendance")) $("pauseAttendance").checked = !!row.attendance_paused;
  if ($("pauseResults")) $("pauseResults").checked = !!row.results_updates_paused;
  if ($("schoolMessagingEnabled")) $("schoolMessagingEnabled").checked = row.messaging_enabled !== false;
  if ($("schoolNotificationsEnabled")) $("schoolNotificationsEnabled").checked = row.notifications_enabled !== false;
  if ($("govSystemPaused")) $("govSystemPaused").checked = !!row.system_paused;
  if ($("govReportsPaused")) $("govReportsPaused").checked = !!row.reports_paused;
  if ($("govBehaviourPaused")) $("govBehaviourPaused").checked = !!row.behaviour_paused;
  if ($("govReportCardsPaused")) $("govReportCardsPaused").checked = !!row.report_cards_paused;
  if ($("govFeesPaused")) $("govFeesPaused").checked = !!row.fees_paused;
  if ($("govBannerText")) $("govBannerText").value = row.maintenance_banner || "";

  const banner = $("systemLockBanner");
  if (banner) {
    if (row.system_paused || row.attendance_paused || row.results_updates_paused) {
      banner.classList.remove("hidden");
      if ($("systemLockBannerText")) {
        const paused = [row.system_paused && "MASTER SCHOOL PAUSE", row.attendance_paused && "Attendance", row.results_updates_paused && "Results", row.reports_paused && "Reports", row.behaviour_paused && "Behaviour", row.fees_paused && "Fees"].filter(Boolean);
        $("systemLockBannerText").textContent = (row.maintenance_banner ? row.maintenance_banner + " — " : "") + "Paused modules: " + paused.join(", ");
      }
    } else {
      banner.classList.add("hidden");
    }
  }
}

async function persistGovernanceControls() {
  if (!schoolId) return;
  const corePatch = {
    school_id: schoolId,
    attendance_paused: !!$("pauseAttendance")?.checked,
    results_updates_paused: !!$("pauseResults")?.checked,
    messaging_enabled: $("schoolMessagingEnabled")?.checked !== false,
    notifications_enabled: $("schoolNotificationsEnabled")?.checked !== false,
    updated_by: session?.user?.id || null,
    updated_at: new Date().toISOString()
  };
  const extPatch = {
    system_paused: !!$("govSystemPaused")?.checked,
    reports_paused: !!$("govReportsPaused")?.checked,
    behaviour_paused: !!$("govBehaviourPaused")?.checked,
    report_cards_paused: !!$("govReportCardsPaused")?.checked,
    fees_paused: !!$("govFeesPaused")?.checked,
    maintenance_banner: $("govBannerText")?.value.trim() || ""
  };
  const combined = { ...corePatch, ...extPatch };
  writeSchoolJson("accessug_school_governance", combined);
  applyGovernanceToUI(combined);

  const up = await supabaseClient.from("school_settings").upsert(corePatch, { onConflict: "school_id" });
  if (up.error) { notice("settingsNotice", "Saved locally; DB sync note: " + up.error.message, "err"); return; }
  await supabaseClient.from("school_settings").update(extPatch).eq("school_id", schoolId).then(() => {}).catch(() => {});
  logAudit("Governance Controls Saved", school?.name || "School", extPatch.system_paused ? "Master Pause Enabled" : "Controls Updated");
  notice("settingsNotice", "School workflow and module pause controls saved.", "ok");
  toast("School governance controls updated.");
}

$("saveWorkflowSettings")?.addEventListener("click", persistGovernanceControls);
$("govPauseAllBtn")?.addEventListener("click", () => {
  ["govSystemPaused", "pauseAttendance", "pauseResults", "govReportsPaused", "govBehaviourPaused", "govReportCardsPaused", "govFeesPaused"].forEach((id) => { if ($(id)) $(id).checked = true; });
  persistGovernanceControls();
});
$("govResumeAllBtn")?.addEventListener("click", () => {
  ["govSystemPaused", "pauseAttendance", "pauseResults", "govReportsPaused", "govBehaviourPaused", "govReportCardsPaused", "govFeesPaused"].forEach((id) => { if ($(id)) $(id).checked = false; });
  persistGovernanceControls();
});
$("schoolSettingsForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!schoolId) return;
  const patch = {
    name: $("settingSchoolName").value.trim(),
    district: $("settingDistrict").value.trim(),
    email: $("settingEmail").value.trim() || null,
    phone: $("settingPhone").value.trim() || null,
    attendance_radius_meters: Number($("settingRadius").value) || 500,
    geofence_enabled: !!$("settingGeofence")?.checked
  };
  const r = await supabaseClient.from("schools").update(patch).eq("id", schoolId);
  if (r.error) return notice("settingsNotice", "Could not save profile: " + r.error.message, "err");
  school = { ...school, ...patch };
  renderSchoolShell();
  notice("settingsNotice", "School profile updated.", "ok");
});
$("selfPasswordReset")?.addEventListener("click", async () => {
  const email = session?.user?.email;
  if (!email) return notice("settingsNotice", "Email unavailable.", "err");
  const r = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  notice("settingsNotice", r.error ? r.error.message : "Password reset link sent to " + email, r.error ? "err" : "ok");
});
$("settingsSignOut")?.addEventListener("click", async () => { await supabaseClient.auth.signOut(); location.replace("./admin-login.html?portal=school"); });

// Appearance Studio controls
document.querySelectorAll("[data-ui-mode]").forEach((b) => b.addEventListener("click", () => saveAppearance({ mode: b.dataset.uiMode })));
document.querySelectorAll("[data-ui-preset]").forEach((b) => b.addEventListener("click", () => saveAppearance({ primary: b.dataset.uiPreset, sidebar: b.dataset.uiSidebar || "#061a38" })));
$("uiSaveAppearanceBtn")?.addEventListener("click", () => {
  saveAppearance({
    primary: $("uiPrimaryColor")?.value || UI_DEFAULTS.primary,
    sidebar: $("uiSidebarColor")?.value || UI_DEFAULTS.sidebar,
    font: $("uiFontFamily")?.value || UI_DEFAULTS.font,
    radius: $("uiRadius")?.value || UI_DEFAULTS.radius,
    brandName: $("uiBrandName")?.value.trim() || UI_DEFAULTS.brandName,
    brandLogo: $("uiBrandLogo")?.value.trim() || UI_DEFAULTS.brandLogo,
    brandSub: $("uiBrandSub")?.value.trim() || UI_DEFAULTS.brandSub,
    welcomeSub: $("uiWelcomeSub")?.value.trim() || UI_DEFAULTS.welcomeSub
  });
  renderSchoolShell();
  toast("School Appearance Studio saved.");
});
$("uiResetAppearanceBtn")?.addEventListener("click", () => {
  localStorage.removeItem("accessug_school_appearance_" + (schoolId || "default"));
  applyAppearance(UI_DEFAULTS);
  renderSchoolShell();
  toast("Appearance reset to default.");
});

// Profile Modal, Editable Display Name & Photo Cropper
(function initProfileManager() {
  const modal = $("profileModal"), trigger = $("profileTrigger"), cropModal = $("profileCropModal"), canvas = $("profileCropCanvas"), stage = $("profileCropStage"), zoom = $("profileZoom");
  if (!modal || !trigger) return;
  const ctx = canvas?.getContext("2d");
  let currentUser = null, cropImage = null, cropScale = 1, cropX = 0, cropY = 0, dragging = false, lastX = 0, lastY = 0;

  const pStatus = (m, t = "") => { const e = $("profileStatus"); if (e) { e.textContent = m || ""; e.className = "profile-status" + (t ? " " + t : ""); } };
  const setAvatarEl = (el, url, name, email) => { if (!el) return; if (url) el.innerHTML = `<img src="${esc(url)}" alt="Avatar">`; else el.textContent = initials(name || email); };

  async function refreshProfile() {
    try {
      const { data } = await supabaseClient.auth.getUser();
      currentUser = data?.user || session?.user;
      if (!currentUser) return;
      const email = currentUser.email || "";
      const name = currentUser.user_metadata?.full_name || school?.name || email.split("@")[0] || "School";
      const avatarUrl = currentUser.user_metadata?.avatar_url || "";
      setAvatarEl($("profilePhoto"), avatarUrl, name, email);
      setAvatarEl($("topAvatar"), avatarUrl, name, email);
      if ($("profileModalName")) $("profileModalName").textContent = name;
      if ($("profileModalEmail")) $("profileModalEmail").textContent = email;
      if ($("profileModalSchool")) $("profileModalSchool").textContent = school?.name || "School Portal";
      if ($("profileReadEmail")) $("profileReadEmail").textContent = email;
      if ($("profileReadSchool")) $("profileReadSchool").textContent = school?.name || "—";
      if ($("profileEditName")) $("profileEditName").value = name;
    } catch {}
  }

  trigger.addEventListener("click", () => { modal.classList.add("show"); pStatus(""); refreshProfile(); });
  $("profileClose")?.addEventListener("click", () => modal.classList.remove("show"));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("show"); });

  $("saveProfileNameBtn")?.addEventListener("click", async () => {
    const newName = $("profileEditName")?.value.trim();
    if (!newName) return pStatus("Enter a valid display name.", "error");
    pStatus("Saving display name…");
    try {
      const u = await supabaseClient.auth.updateUser({ data: { full_name: newName } });
      if (u.error) throw u.error;
      await supabaseClient.from("profiles").update({ full_name: newName }).eq("id", currentUser.id).then(() => {}).catch(() => {});
      await refreshProfile();
      pStatus("Display name updated.", "ok");
    } catch (e) { pStatus(safeError(e), "error"); }
  });

  function drawCrop() {
    if (!ctx || !cropImage) return;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = "#0d1d33"; ctx.fillRect(0, 0, w, h);
    const base = Math.max(w / cropImage.width, h / cropImage.height), s = base * cropScale;
    const dw = cropImage.width * s, dh = cropImage.height * s;
    ctx.drawImage(cropImage, (w - dw) / 2 + cropX, (h - dh) / 2 + cropY, dw, dh);
  }
  $("uploadProfileBtn")?.addEventListener("click", () => $("profileFileInput")?.click());
  $("profileFileInput")?.addEventListener("change", (e) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file || !cropModal) return;
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => { cropImage = img; cropScale = 1; cropX = 0; cropY = 0; if (zoom) zoom.value = 1; drawCrop(); cropModal.classList.add("show"); };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
  zoom?.addEventListener("input", () => { cropScale = parseFloat(zoom.value); drawCrop(); });
  stage?.addEventListener("pointerdown", (e) => { if (!cropImage) return; dragging = true; lastX = e.clientX; lastY = e.clientY; });
  stage?.addEventListener("pointermove", (e) => { if (!dragging) return; cropX += e.clientX - lastX; cropY += e.clientY - lastY; lastX = e.clientX; lastY = e.clientY; drawCrop(); });
  stage?.addEventListener("pointerup", () => { dragging = false; });
  $("profileCropClose")?.addEventListener("click", () => cropModal?.classList.remove("show"));
  $("profileCropCancel")?.addEventListener("click", () => cropModal?.classList.remove("show"));

  $("profileCropSave")?.addEventListener("click", async () => {
    if (!currentUser || !cropImage) return;
    const btn = $("profileCropSave"); btn.disabled = true; btn.textContent = "Saving…";
    try {
      const out = document.createElement("canvas"); out.width = 480; out.height = 480;
      const c = out.getContext("2d"); c.beginPath(); c.arc(240, 240, 240, 0, Math.PI * 2); c.clip();
      const sc = 480 / canvas.width, base = Math.max(canvas.width / cropImage.width, canvas.height / cropImage.height), s = base * cropScale * sc;
      const dw = cropImage.width * s, dh = cropImage.height * s;
      c.drawImage(cropImage, (480 - dw) / 2 + cropX * sc, (480 - dh) / 2 + cropY * sc, dw, dh);
      const blob = await new Promise((res, rej) => out.toBlob((b) => b ? res(b) : rej(new Error("Canvas export failed")), "image/webp", 0.88));
      const path = `${currentUser.id}/avatar-${Date.now()}.webp`;
      const up = await supabaseClient.storage.from("avatars").upload(path, blob, { contentType: "image/webp" });
      let finalUrl = "";
      if (!up.error) finalUrl = supabaseClient.storage.from("avatars").getPublicUrl(path).data?.publicUrl + "?v=" + Date.now();
      else finalUrl = out.toDataURL("image/webp", 0.7);
      const upd = await supabaseClient.auth.updateUser({ data: { avatar_url: finalUrl } });
      if (upd.error) throw upd.error;
      cropModal.classList.remove("show");
      await refreshProfile();
      pStatus("Profile photo updated.", "ok");
    } catch (e) { pStatus("Could not save photo: " + safeError(e), "error"); }
    finally { btn.disabled = false; btn.textContent = "Save photo"; }
  });

  $("removeProfileBtn")?.addEventListener("click", async () => {
    const upd = await supabaseClient.auth.updateUser({ data: { avatar_url: null } });
    if (upd.error) return pStatus(upd.error.message, "error");
    await refreshProfile();
    pStatus("Profile photo removed.", "ok");
  });

  $("changePasswordBtn")?.addEventListener("click", async () => {
    const a = $("newPassword")?.value || "", b = $("confirmPassword")?.value || "";
    if (a.length < 8) return pStatus("Password must be at least 8 characters.", "error");
    if (a !== b) return pStatus("Passwords do not match.", "error");
    const r = await supabaseClient.auth.updateUser({ password: a });
    if (r.error) return pStatus(r.error.message, "error");
    $("newPassword").value = ""; $("confirmPassword").value = "";
    pStatus("Password updated.", "ok");
  });
  window.addEventListener("DOMContentLoaded", () => setTimeout(refreshProfile, 900));
})();

// Load initial governance banner once core finishes booting
window.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => {
    if (schoolId) {
      const localGov = readSchoolJson("accessug_school_governance", {});
      applyGovernanceToUI(localGov);
      supabaseClient.from("school_settings").select("*").eq("school_id", schoolId).maybeSingle()
        .then((r) => { if (!r.error && r.data) applyGovernanceToUI({ ...localGov, ...r.data }); }).catch(() => {});
    }
  }, 1200);
});
