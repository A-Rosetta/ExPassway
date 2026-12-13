(function () {
  const NOTEBOOK_KEY = "alevel.wrongNotebook";
  const USER_ID_KEY = "alevel.userId";
  const PAGE_SIZE = 10;
  const requestedSubject = new URLSearchParams(location.search).get("subjectCode") || "";
  const subjectCode = /^\d{4}$/.test(requestedSubject) ? requestedSubject : "";
  const { t, getLanguage, applyPage } = window.ALevelI18n;
  let subjectContext = null;
  let subjectRows = [];
  let currentPage = 1;
  let legacyAvailable = false;
  const USER_RECORD_KEYS = [
    "alevel.wrongNotebook",
    "alevel.lastResult",
    "alevel.wrongLog",
    "alevel.pendingSubmit",
    "alevel.generatedPaper",
  ];

  function byId(id) {
    return document.getElementById(id);
  }

  function currentUserScope() {
    return localStorage.getItem(USER_ID_KEY) || "guest";
  }

  function scopedKey(base) {
    return `${base}:${currentUserScope()}`;
  }

  async function clearUserRecords() {
    const userId = localStorage.getItem(USER_ID_KEY) || "";
    if (userId && window.ALevelApi?.clearUserPractices) {
      try {
        await window.ALevelApi.clearUserPractices(userId);
      } catch (_err) {
      }
    }
    USER_RECORD_KEYS.forEach((key) => {
      localStorage.removeItem(scopedKey(key));
    });
  }

  function readNotebook() {
    if (subjectCode) return subjectRows;
    try {
      const raw = localStorage.getItem(scopedKey(NOTEBOOK_KEY));
      const rows = raw ? JSON.parse(raw) : [];
      return Array.isArray(rows) ? rows : [];
    } catch (_e) {
      return [];
    }
  }

  function writeNotebook(rows) {
    if (subjectCode) { subjectRows = rows; return; }
    localStorage.setItem(scopedKey(NOTEBOOK_KEY), JSON.stringify(rows || []));
  }

  async function loadNotebookRows() {
    const userId = subjectCode ? subjectContext?.userId : localStorage.getItem(USER_ID_KEY);
    if (userId && window.ALevelApi?.getUserNotebook) {
      try {
        const rows = await window.ALevelApi.getUserNotebook(userId, { subjectCode });
        if (Array.isArray(rows)) {
          writeNotebook(rows);
          return rows;
        }
      } catch (error) {
        if (subjectCode) throw error;
      }
    }
    return readNotebook();
  }

  async function persistPatch(entryId, patch) {
    const userId = subjectCode ? subjectContext?.userId : localStorage.getItem(USER_ID_KEY);
    if (userId && window.ALevelApi?.updateNotebookEntry) {
      try {
        await window.ALevelApi.updateNotebookEntry(userId, entryId, patch);
      } catch (_err) {
      }
    }
    const all = readNotebook();
    const next = all.map((r) => (r.id === entryId ? { ...r, ...patch } : r));
    writeNotebook(next);
  }

  function toTime(v) {
    return new Date(v || 0).getTime() || 0;
  }

  function sortRows(rows, sortBy) {
    const copy = [...rows];
    if (sortBy === "count_desc") {
      copy.sort((a, b) => {
        const c = Number(b.wrongCount || 0) - Number(a.wrongCount || 0);
        if (c !== 0) return c;
        return toTime(b.lastWrongAt) - toTime(a.lastWrongAt);
      });
      return copy;
    }
    copy.sort((a, b) => toTime(b.lastWrongAt) - toTime(a.lastWrongAt));
    return copy;
  }

  function groupLabel(ts) {
    const d = new Date(ts || 0);
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dayMs = 24 * 60 * 60 * 1000;
    if ((d.getTime() || 0) >= startToday) return "today";
    if ((d.getTime() || 0) >= startToday - 7 * dayMs) return "last7Days";
    return "earlier";
  }

  function renderStats(rows) {
    const totalWrongCount = rows.reduce((sum, r) => sum + Number(r.wrongCount || 0), 0);
    const masteredCount = rows.filter((r) => r.mastered).length;
    const starredCount = rows.filter((r) => r.starred).length;
    const latest = rows[0];
    const time = latest?.lastWrongAt
      ? new Date(latest.lastWrongAt).toLocaleString(getLanguage() === "en" ? "en-US" : "zh-CN")
      : "";
    byId("notebookStats").innerHTML = `
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-label">${t("notebookItems")}</div><div class="stat-value">${rows.length}</div></div>
        <div class="stat-card"><div class="stat-label">${t("totalWrongAttempts")}</div><div class="stat-value">${totalWrongCount}</div></div>
        <div class="stat-card"><div class="stat-label">${t("mastered")}</div><div class="stat-value">${masteredCount}</div></div>
        <div class="stat-card"><div class="stat-label">${t("starEntry")}</div><div class="stat-value">${starredCount}</div></div>
      </div>
      <p class="tip">${
        latest
          ? t("latestWrongRecord", {
            subject: latest.subject || "-",
            paper: latest.paper || "-",
            time,
          })
          : t("noWrongRecords")
      }</p>
    `;
  }

  function renderFilter(rows) {
    const subjects = Array.from(new Set(rows.map((r) => r.subject).filter(Boolean)));
    const filter = byId("subjectFilter");
    if (subjectCode) {
      const subject = subjectContext?.subject;
      const name = (getLanguage() === "zh-CN" && subject?.nameZh) || subject?.name || "";
      filter.replaceChildren(new Option([name, subjectCode].filter(Boolean).join(" · "), subjectCode));
      filter.disabled = true;
      return;
    }
    filter.replaceChildren(new Option(t("allSubjects"), ""), ...subjects.map((name) => new Option(name, name)));
  }

  function buildGroups(rows) {
    const groups = { today: [], last7Days: [], earlier: [] };
    rows.forEach((r) => {
      groups[groupLabel(r.lastWrongAt)].push(r);
    });
    return groups;
  }

  function buildCommunityUrl(row) {
    const params = new URLSearchParams();
    const questionKey = row.questionKey || row.id || "";
    if (questionKey) params.set("questionKey", questionKey);
    if (row.board) params.set("board", row.board);
    if (row.subject) params.set("subject", row.subject);
    if (row.paper) params.set("paper", row.paper);
    if (row.topic) params.set("topic", row.topic);
    if (!row.hasQuestionImage && row.stem) params.set("stem", String(row.stem).slice(0, 220));
    return `./community.html?${params.toString()}`;
  }

  function getQuestionNumber(row, fallback) {
    const questionKey = String(row.questionKey || "");
    const legacyId = String(row.id || "");
    const source = questionKey || (/^[0-9a-f-]{36}$/i.test(legacyId) ? "" : legacyId);
    const match = source.match(/-(\d{1,3})$/);
    const number = match ? Number(match[1]) : 0;
    return Number.isInteger(number) && number > 0 ? number : fallback;
  }

  // CIE MCQ papers are ordered by difficulty, and the question number is the
  // trailing segment of question_key. That ordering is the only difficulty
  // signal in the data - question_bank.difficulty holds localized strings, so
  // it is not usable for filtering. Bands here mirror DIFFICULTY_BANDS in
  // cloudflare/learning-api.js.
  function difficultyOf(row) {
    const source = String(row.questionKey || "");
    const match = source.match(/-(\d{1,3})$/);
    const number = match ? Number(match[1]) : 0;
    if (!Number.isInteger(number) || number < 1) return "";
    if (number <= 14) return "basic";
    if (number <= 28) return "medium";
    return "challenge";
  }

  const DIFFICULTY_LABELS = {
    basic: "difficultyBasic",
    medium: "difficultyMedium",
    challenge: "difficultyChallenge",
  };

  function renderDifficultyTag(row) {
    const level = difficultyOf(row);
    if (!level) return "";
    return `<span class="tag notebook-difficulty-tag is-${level}">${t(DIFFICULTY_LABELS[level])}</span>`;
  }

  function isAnswered(row) {
    if (row.originalPractice) return true;
    if (row.sourceRetired) return row.wasAnswered !== false;
    if (row.lastSelected === null || row.lastSelected === "") return false;
    const selected = Number(row.lastSelected);
    return Number.isInteger(selected) && selected >= 0 && selected <= 3;
  }

  function escapeHtml(s) {
    return String(s || "").replace(/[&<>"']/g, (c) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
    ));
  }

  function renderReasonsTags(reasons) {
    if (!Array.isArray(reasons) || reasons.length === 0) return "";
    const tags = reasons.map((r) => `<span class="tag notebook-reason-tag">${escapeHtml(r)}</span>`).join("");
    return `<span class="tag notebook-reason-label">${t("mistakeReasonsLabel")}</span>${tags}`;
  }

  function renderNoteBlock(note) {
    const clean = String(note || "").trim();
    if (!clean) {
      return `<p class="notebook-note-empty tip">${t("noteEmpty")}</p>`;
    }
    return `<p class="notebook-note">${escapeHtml(clean)}</p>`;
  }

  function renderOriginalEntry(row) {
    const { earned, total, selected, answer } = row.assessment;
    const stem = getLanguage() === "zh-CN" ? row.stem.zh : row.stem.en;
    const link = `./subject.html?${new URLSearchParams({ subject: subjectCode, view: "practice", ...row.originalRoute })}`;
    const letter = (choice) => String.fromCharCode(65 + choice);
    const detail = row.selfAssessed
      ? `<p>${t("subjectHistorySelfMarks", { earned, total })}</p>`
      : `<p class="bad">${t("yourAnswer", { answer: letter(selected) })}</p><p class="good">${t("correctAnswer", { answer: letter(answer) })}</p>`;
    const paper = row.paperTitle?.[getLanguage() === "zh-CN" ? "zh" : "en"]
      || t("subjectHistoryMockPaper", { set: row.originalRoute.set, component: row.originalRoute.mock });
    return `<details class="question notebook-question"><summary><span>${escapeHtml(paper)} · ${escapeHtml(row.topic)}</span></summary>
      <div class="notebook-question-content"><p>${escapeHtml(stem)}</p>${detail}
        <div class="actions"><a class="btn-secondary" href="${escapeHtml(link)}">${t("subjectHistoryOpenPractice")}</a></div>
      </div></details>`;
  }

  function renderList(rows, state) {
    const wrap = byId("notebookList");
    let filtered = state.subject ? rows.filter((r) => r.subject === state.subject) : rows;
    if (state.hideMastered) {
      filtered = filtered.filter((r) => !r.mastered);
    }
    if (state.onlyStarred) {
      filtered = filtered.filter((r) => r.starred);
    }
    if (state.difficulty) {
      filtered = filtered.filter((r) => difficultyOf(r) === state.difficulty);
    }
    filtered = sortRows(filtered, state.sortBy);
    const fallbackNumbers = new Map(filtered.map((row, idx) => [row, idx + 1]));

    if (!filtered.length) {
      wrap.innerHTML = `<p class='tip'>${t("noNotebookRecords")}</p>`;
      return;
    }

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    currentPage = Math.min(Math.max(currentPage, 1), totalPages);
    const pageStart = (currentPage - 1) * PAGE_SIZE;
    const pageRows = filtered.slice(pageStart, pageStart + PAGE_SIZE);
    const groups = buildGroups(pageRows);
    const order = ["today", "last7Days", "earlier"];

    const questionGroups = order
      .map((name) => {
        const list = groups[name] || [];
        if (!list.length) return "";
        return `
          <section class="notebook-group">
            <h3 class="notebook-group-title">${t(name)}（${list.length}）</h3>
            ${list
              .map((r, idx) => r.originalPractice ? renderOriginalEntry(r) : `
                <details class="question notebook-question ${r.mastered ? "mastered" : ""} ${r.starred ? "starred" : ""}">
                  <summary>
                    <span>${escapeHtml(r.subject || "-")} / ${escapeHtml(r.paper || "-")}${legacyAvailable && !r.sourceRetired ? ` / ${t("questionNumber", { number: getQuestionNumber(r, fallbackNumbers.get(r) || idx + 1) })}` : ""}</span>
                    ${r.starred ? `<span class="notebook-star-marker" aria-hidden="true">★</span>` : ""}
                  </summary>
                  <div class="notebook-question-content">
                    ${!legacyAvailable || r.sourceRetired || r.hasQuestionImage ? "" : `<p class="chem-text">${r.stem || t("stemMissing")}</p>`}
                    <div class="tag-row">
                      ${renderDifficultyTag(r)}
                      <span class="tag">${r.topic || "-"}</span>
                      <span class="tag">${t("wrongCountLabel")} ${r.wrongCount || 1}</span>
                      <span class="tag">${t("latestLabel")} ${r.lastWrongAt ? new Date(r.lastWrongAt).toLocaleString(getLanguage() === "en" ? "en-US" : "zh-CN") : "-"}</span>
                      ${r.mastered ? `<span class='tag'>${t("mastered")}</span>` : ""}
                      ${r.starred ? `<span class='tag notebook-tag-starred'>${t("starEntry")}</span>` : ""}
                    </div>
                    ${renderReasonsTags(r.mistakeReasons)}
                    ${legacyAvailable && !r.sourceRetired ? `<p class="bad">${t("yourAnswer", { answer: r.lastSelectedText || t("unanswered") })}</p>
                    <p class="good">${t("correctAnswer", { answer: r.answerText || "-" })}</p>` : ""}
                    ${renderNoteBlock(r.note)}
                    <div class="actions">
                      <button class="btn-secondary" data-mastered-id="${r.id}">${r.mastered ? t("unmarkMastered") : t("markMastered")}</button>
                      <button class="btn-secondary notebook-star-btn ${r.starred ? "is-active" : ""}" data-star-id="${r.id}">${r.starred ? t("unstarEntry") : t("starEntry")}</button>
                      <button class="btn-secondary" data-note-id="${r.id}">${t("editNoteLabel")}</button>
                      ${legacyAvailable && !r.sourceRetired ? `<a class="btn-link" href="${buildCommunityUrl(r)}">${t("discussQuestion")}</a>` : ""}
                    </div>
                  </div>
                </details>
              `)
              .join("")}
          </section>
        `;
      })
      .join("");
    wrap.innerHTML = `
      ${questionGroups}
      <div class="actions notebook-pagination" aria-label="${t("reviewPageProgress", { page: currentPage, total: totalPages, size: PAGE_SIZE })}">
        <button id="notebookPrevPage" class="btn-secondary" type="button" ${currentPage === 1 ? "disabled" : ""}>${t("prevPage")}</button>
        <span class="notebook-page-progress">${t("reviewPageProgress", { page: currentPage, total: totalPages, size: PAGE_SIZE })}</span>
        <button id="notebookNextPage" class="btn-secondary" type="button" ${currentPage === totalPages ? "disabled" : ""}>${t("nextPage")}</button>
      </div>
    `;

    const changePage = (nextPage) => {
      currentPage = nextPage;
      renderList(rows, state);
      byId("notebookList").scrollIntoView({ behavior: "smooth", block: "start" });
    };
    byId("notebookPrevPage")?.addEventListener("click", () => changePage(currentPage - 1));
    byId("notebookNextPage")?.addEventListener("click", () => changePage(currentPage + 1));

    wrap.querySelectorAll("[data-mastered-id]").forEach((btn) => {
      btn.addEventListener("click", async function () {
        const id = this.getAttribute("data-mastered-id");
        if (!id) return;
        const all = readNotebook();
        const target = all.find((r) => r.id === id);
        if (!target) return;
        await persistPatch(id, { mastered: !target.mastered });
        await init();
      });
    });

    wrap.querySelectorAll("[data-star-id]").forEach((btn) => {
      btn.addEventListener("click", async function () {
        const id = this.getAttribute("data-star-id");
        if (!id) return;
        const all = readNotebook();
        const target = all.find((r) => r.id === id);
        if (!target) return;
        await persistPatch(id, { starred: !target.starred });
        await init();
      });
    });

    wrap.querySelectorAll("[data-note-id]").forEach((btn) => {
      btn.addEventListener("click", async function () {
        const id = this.getAttribute("data-note-id");
        if (!id) return;
        const all = readNotebook();
        const target = all.find((r) => r.id === id);
        if (!target) return;
        const prev = String(target.note || "");
        const next = window.prompt(t("notePrompt"), prev);
        if (next === null) return;
        await persistPatch(id, { note: next });
        await init();
      });
    });
  }

  async function init() {
    const allRows = await loadNotebookRows();
    const answeredRows = allRows.filter(isAnswered);
    const state = {
      subject: subjectCode ? "" : byId("subjectFilter")?.value || "",
      sortBy: byId("sortBy")?.value || "time_desc",
      hideMastered: Boolean(byId("hideMastered")?.checked),
      onlyStarred: Boolean(byId("onlyStarred")?.checked),
      difficulty: byId("difficultyFilter")?.value || "",
    };

    const sortedForStats = sortRows(answeredRows, "time_desc");
    renderStats(sortedForStats);
    renderFilter(sortedForStats);

    const sf = byId("subjectFilter");
    if (sf && state.subject) sf.value = state.subject;

    renderList(sortedForStats, state);
  }

  byId("subjectFilter").addEventListener("change", () => { currentPage = 1; init(); });
  byId("sortBy").addEventListener("change", () => { currentPage = 1; init(); });
  byId("hideMastered").addEventListener("change", () => { currentPage = 1; init(); });
  byId("onlyStarred")?.addEventListener("change", () => { currentPage = 1; init(); });
  byId("difficultyFilter")?.addEventListener("change", () => { currentPage = 1; init(); });

  byId("clearNotebook").addEventListener("click", async function () {
    await clearUserRecords();
    await init();
  });

  byId("backHome").addEventListener("click", function () {
    location.href = subjectCode ? `./subject.html?subject=${encodeURIComponent(subjectCode)}` : "../index.html";
  });

  byId("goGenerate").addEventListener("click", function () {
    location.href = subjectCode ? `./subject.html?subject=${encodeURIComponent(subjectCode)}&view=practice` : "./generate.html";
  });

  const PRACTICE_KEY = "alevel.notebookPractice";
  const PRACTICE_REASONS = [
    { key: "concept", label: "reasonConcept" },
    { key: "calculation", label: "reasonCalculation" },
    { key: "question_reading", label: "reasonReading" },
    { key: "careless", label: "reasonCareless" },
    { key: "time_pressure", label: "reasonTime" },
  ];

  function renderPracticeReasons() {
    const wrap = byId("practiceReasons");
    if (!wrap || wrap.dataset.built) return;
    wrap.dataset.built = "1";
    wrap.innerHTML = PRACTICE_REASONS
      .map((reason) => `
        <label class="notebook-practice-reason">
          <input type="checkbox" value="${reason.key}" />
          <span>${t(reason.label)}</span>
        </label>
      `)
      .join("");
  }

  function syncPracticeSubjects() {
    const source = byId("subjectFilter");
    const target = byId("practiceSubject");
    if (!source || !target) return;
    target.innerHTML = source.innerHTML;
    target.value = source.value || "";
    target.disabled = Boolean(subjectCode);
  }

  function togglePracticeDialog(open) {
    if (open && !legacyAvailable) return;
    const dialog = byId("notebookPracticeDialog");
    if (!dialog) return;
    if (open) {
      renderPracticeReasons();
      syncPracticeSubjects();
      byId("practiceDialogStatus").textContent = "";
    }
    dialog.hidden = !open;
  }

  byId("openNotebookPractice")?.addEventListener("click", () => togglePracticeDialog(true));
  byId("cancelNotebookPractice")?.addEventListener("click", () => togglePracticeDialog(false));

  byId("startNotebookPractice")?.addEventListener("click", async function () {
    if (!legacyAvailable) return;
    const userId = subjectCode ? subjectContext?.userId : localStorage.getItem(USER_ID_KEY);
    const status = byId("practiceDialogStatus");
    if (!userId || !window.ALevelApi?.createNotebookPractice) {
      status.textContent = t("notebookPracticeFailed");
      return;
    }
    const reasons = Array.from(
      byId("practiceReasons").querySelectorAll('input[type="checkbox"]:checked')
    ).map((input) => input.value);

    this.disabled = true;
    status.textContent = t("notebookPracticeGenerating");
    try {
      const payload = await window.ALevelApi.createNotebookPractice(userId, {
        count: Number(byId("practiceCount").value) || 10,
        ...(subjectCode ? { subjectCode } : { subject: byId("practiceSubject").value || "" }),
        onlyUnmastered: Boolean(byId("practiceOnlyUnmastered").checked),
        onlyStarred: Boolean(byId("practiceOnlyStarred").checked),
        difficulty: byId("practiceDifficulty")?.value || "",
        mistakeReasons: reasons,
      });
      if (!payload?.paperId || !payload.questions?.length) {
        status.textContent = t("notebookPracticeEmpty");
        this.disabled = false;
        return;
      }
      sessionStorage.setItem(scopedKey(PRACTICE_KEY), JSON.stringify({
        paperId: payload.paperId,
        questions: payload.questions,
      }));
      location.href = `./notebook-practice.html${subjectCode ? `?subjectCode=${encodeURIComponent(subjectCode)}` : ""}`;
    } catch (err) {
      status.textContent = err?.payload?.error?.code === "NOTEBOOK_PRACTICE_EMPTY"
        ? t("notebookPracticeEmpty")
        : t("notebookPracticeFailed");
      this.disabled = false;
    }
  });

  applyPage();
  async function start() {
    if (subjectCode) {
      byId("backHome").textContent = t("subjectHistoryBack");
      byId("clearNotebook").hidden = true;
      subjectContext = await window.ALevelApi.getSubjectHistoryContext(subjectCode);
      if (!subjectContext) return;
      const analysis = byId("subjectAnalysisLink");
      analysis.href = `./analysis.html?subjectCode=${encodeURIComponent(subjectCode)}`;
      analysis.hidden = false;
    }
    const available = await window.ALevelCambridgeTransition.start({ preserveHistory: true });
    legacyAvailable = available;
    if (!legacyAvailable) byId("openNotebookPractice")?.remove();
    await init();
  }
  void start().catch(() => {
    byId("notebookList").textContent = t("subjectHistoryUnavailable");
  });
})();
