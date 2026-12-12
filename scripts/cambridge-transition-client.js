(function () {
  const params = new URLSearchParams(window.location.search);
  const paper = params.get("paper") || "";
  const endpoint = `/api/meta/cambridge-transition${paper ? `?paper=${encodeURIComponent(paper)}` : ""}`;
  let pendingStatus;
  let retirementConfirmed = false;

  function rewrite(storage, key, update) {
    try {
      const current = JSON.parse(storage.getItem(key));
      if (current != null) storage.setItem(key, JSON.stringify(update(current)));
    } catch (_error) {
      storage.removeItem(key);
    }
  }

  function archivedResult(result) {
    if (!result || typeof result !== "object") return null;
    return {
      total: Number(result.total || 0),
      correct: Number(result.correct || 0),
      wrong: Number(result.wrong || 0),
      accuracy: Number(result.accuracy || 0),
      unanswered: Number(result.unanswered ?? (Array.isArray(result.details)
        ? result.details.filter((detail) => detail?.selectedIndex === -1).length : 0)),
      submittedAt: result.submittedAt || null,
      elapsedSeconds: Number(result.elapsedSeconds || 0),
      hintUsedQuestions: Number(result.hintUsedQuestions || 0),
      totalHintClicks: Number(result.totalHintClicks || 0),
      details: [],
      sourceRetired: true,
    };
  }

  function archiveBrowserData() {
    try {
      const localKeys = Object.keys(localStorage);
      for (const key of localKeys) {
        if (/^alevel\.(?:generatedPaper|pendingSubmit|notebookPractice)(?::|$)/.test(key)) {
          localStorage.removeItem(key);
        } else if (/^alevel\.lastResult(?::|$)/.test(key)) {
          rewrite(localStorage, key, archivedResult);
        } else if (key.startsWith("alevel.paperResult.")) {
          rewrite(localStorage, key, (record) => ({ result: archivedResult(record.result), questions: [], savedAt: record.savedAt }));
        } else if (/^alevel\.wrongNotebook(?::|$)/.test(key)) {
          rewrite(localStorage, key, (rows) => (Array.isArray(rows) ? rows : []).map((row) => ({
            id: row.id,
            subject: row.subject,
            paper: row.paper,
            topic: row.topic,
            year: row.year,
            wrongCount: row.wrongCount,
            firstWrongAt: row.firstWrongAt,
            lastWrongAt: row.lastWrongAt,
            mastered: row.mastered,
            starred: row.starred,
            mistakeType: row.mistakeType,
            mistakeReasons: row.mistakeReasons,
            note: row.note,
            sourceRetired: true,
            wasAnswered: row.wasAnswered ?? (row.lastSelected != null && row.lastSelected >= 0),
          })));
        }
      }
      for (const key of Object.keys(sessionStorage)) {
        if (/^alevel\.notebookPractice(?::|$)/.test(key)) sessionStorage.removeItem(key);
      }
    } catch (_error) {
      // A browser with storage blocked can still use the server-side archive.
    }
  }

  function status() {
    const response = fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    return response.then((res) => res.ok ? res.json() : null)
      .then((json) => json?.data || null).catch(() => null);
  }

  function destination() {
    let subject = params.get("subject") || paper.match(/^\d{4}/)?.[0];
    if (!subject) {
      try { subject = JSON.parse(localStorage.getItem("alevel.selection"))?.subjectCode; } catch (_error) {}
    }
    return /^\d{4}$/.test(subject || "") ? `/pages/subject.html?subject=${subject}` : "/";
  }

  async function start({ paperSpecific = false, preserveHistory = false, beforeClose } = {}) {
    pendingStatus ||= status();
    const current = await pendingStatus;
    const permitted = (state) => (paperSpecific ? state?.legacyPaperPracticeAvailable : state?.legacyPracticeAvailable) === true;
    const close = () => {
      beforeClose?.();
      if (preserveHistory) window.location.reload();
      else window.location.replace(destination());
    };
    if (!permitted(current)) {
      if (current) {
        retirementConfirmed = !current.legacyPapersAvailable;
        archiveBrowserData();
      }
      if (!preserveHistory) close();
      return false;
    }
    const recheck = async () => {
      const checked = await status();
      if (!checked || permitted(checked)) return;
      archiveBrowserData();
      close();
    };
    window.addEventListener("pageshow", (event) => { if (event.persisted) recheck(); });
    window.addEventListener("focus", recheck);
    window.setInterval(recheck, 60_000);
    const delay = Date.parse(current.retirementAt) - Date.now();
    if (delay > 0 && delay <= 2_147_483_647) {
      window.setTimeout(() => {
        archiveBrowserData();
        close();
      }, delay);
    }
    return true;
  }

  function archiveMessage() {
    if (!retirementConfirmed) return window.ALevelI18n?.getLanguage() === "zh-CN"
      ? "暂时无法查看历年试题。你的学习记录仍可查看。"
      : "Past-paper details are currently unavailable. Your learning records are still available.";
    return window.ALevelI18n?.getLanguage() === "zh-CN"
      ? "历年试题已停止提供。你的学习记录仍可查看。"
      : "Past papers have been retired. Your learning records are still available.";
  }

  async function assertExportAvailable() {
    if (!(await status())?.legacyPracticeAvailable) throw new Error(archiveMessage());
  }

  window.ALevelCambridgeTransition = { start, archivedResult, archiveMessage, assertExportAvailable };
})();
