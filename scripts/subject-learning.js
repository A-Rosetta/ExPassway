const PAGE_SIZE = 8;
const ATTEMPT_LIMIT = 8;

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value != null) node.textContent = String(value);
  return node;
}

function button(label, action, className = "btn-secondary") {
  const node = element("button", className, label);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

function dateLabel(value, language) {
  const date = new Date(value);
  return value && Number.isFinite(date.valueOf()) ? date.toLocaleDateString(language, { dateStyle: "medium" }) : "";
}

function missedTopics(rows, uncategorized) {
  const topics = new Map();
  for (const row of rows) {
    if (row.mastered) continue;
    const topic = row.topic || uncategorized;
    topics.set(topic, (topics.get(topic) || 0) + 1);
  }
  return [...topics].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function mountSubjectLearning({ host, mode, subjectCode, userId, token, onOpenTab, onOpenPractice }) {
  const api = window.ALevelApi;
  const { t, getLanguage } = window.ALevelI18n;
  const requestScope = { subjectCode, token };
  const changes = new Set();
  let rows = null;
  let attempts = [];
  let topic = "";
  let hideMastered = false;
  let onlyStarred = false;
  let page = 1;
  let pending;
  let loadFailed = false;
  let updateFailed = false;
  let destroyed = false;

  const localized = (value) => (getLanguage() === "zh-CN" ? value?.zh : value?.en) || "";
  const topicLabel = (row) => row.topic || t("subjectLearningUnclassified");
  const practiceButton = (key, route = {}, primary = false) => button(t(key), () => onOpenPractice(route), primary ? "btn-primary" : "btn-secondary");

  function paperLabel(record) {
    const authored = record.originalRoute;
    if (authored?.mock) return t("subjectHistoryMockPaper", { set: authored.set, component: authored.mock });
    return localized(record.paperTitle) || record.paper || record.selection?.paper || t("subjectExamPractice");
  }

  function showTopic(next) {
    topic = typeof next === "string" ? next : "";
    page = 1;
    hideMastered = false;
    onlyStarred = false;
    render();
  }

  function filterCheckbox(key, checked, update) {
    const label = element("label", "subject-learning-panel__check");
    const control = element("input");
    control.type = "checkbox";
    control.checked = checked;
    control.dataset.focusKey = key;
    control.addEventListener("change", () => {
      update(control.checked);
      page = 1;
      render();
    });
    label.append(control, element("span", "", t(key)));
    return label;
  }

  function notebookFilters() {
    const filters = element("div", "subject-learning-panel__filters");
    const label = element("label", "subject-learning-panel__topic", t("subjectLearningTopic"));
    const picker = element("select");
    picker.dataset.focusKey = "topic";
    const topics = new Set(rows.map(topicLabel));
    if (topic) topics.add(topic);
    picker.append(new Option(t("subjectLearningAllTopics"), ""), ...[...topics].sort().map((value) => new Option(value, value)));
    picker.value = topic;
    picker.addEventListener("change", () => { topic = picker.value; page = 1; render(); });
    label.append(picker);
    filters.append(label, filterCheckbox("hideMasteredLabel", hideMastered, (value) => { hideMastered = value; }),
      filterCheckbox("onlyStarredLabel", onlyStarred, (value) => { onlyStarred = value; }));
    return filters;
  }

  async function updateEntry(row, patch, control) {
    if (changes.has(row.id)) return;
    changes.add(row.id);
    updateFailed = false;
    control.disabled = true;
    try {
      if (pending) await pending;
      const saved = await api.updateNotebookEntry(userId, row.id, patch, { token });
      rows = rows.map((entry) => entry.id === row.id ? { ...entry, ...patch, ...saved } : entry);
    } catch (_error) {
      updateFailed = true;
    } finally {
      changes.delete(row.id);
      render();
    }
  }

  function notebookEntry(row) {
    const details = element("details", "subject-learning-panel__entry");
    details.dataset.entryId = row.id;
    const description = row.originalPractice ? localized(row.stem) : !row.sourceRetired && !row.hasQuestionImage ? row.stem : "";
    const summary = element("summary", "subject-learning-panel__entry-title");
    summary.append(element("strong", "", topicLabel(row)), element("span", "subject-learning-panel__muted", paperLabel(row)));
    if (row.starred) summary.append(element("span", "", t("starEntry")));
    if (row.mastered) summary.append(element("span", "", t("mastered")));
    const body = element("div", "subject-learning-panel__entry-content");
    const date = dateLabel(row.lastWrongAt, getLanguage());
    if (date) body.append(element("p", "subject-learning-panel__muted", date));
    if (description) body.append(element("p", "subject-learning-panel__stem", description));
    const actions = element("div", "subject-learning-panel__actions");
    if (row.originalPractice) {
      const { earned, total, selected, answer } = row.assessment || {};
      if (row.selfAssessed) body.append(element("p", "", t("subjectHistorySelfMarks", { earned, total })));
      else if (Number.isInteger(selected) && Number.isInteger(answer)) {
        body.append(element("p", "", t("yourAnswer", { answer: String.fromCharCode(65 + selected) })),
          element("p", "", t("correctAnswer", { answer: String.fromCharCode(65 + answer) })));
      }
      if (row.originalRoute) actions.append(practiceButton("subjectHistoryOpenPractice", row.originalRoute));
    } else {
      if (!row.sourceRetired && row.lastSelectedText) body.append(element("p", "", t("yourAnswer", { answer: row.lastSelectedText })));
      if (!row.sourceRetired && row.answerText) body.append(element("p", "", t("correctAnswer", { answer: row.answerText })));
      if (row.note) body.append(element("p", "subject-learning-panel__stem", row.note));
      const state = button(t(row.mastered ? "unmarkMastered" : "markMastered"), (event) => updateEntry(row, { mastered: !row.mastered }, event.currentTarget));
      const star = button(t(row.starred ? "unstarEntry" : "starEntry"), (event) => updateEntry(row, { starred: !row.starred }, event.currentTarget));
      state.disabled = star.disabled = changes.has(row.id);
      state.dataset.focusKey = `mastered:${row.id}`;
      star.dataset.focusKey = `starred:${row.id}`;
      actions.append(state, star);
    }
    body.append(actions);
    details.append(summary, body);
    return details;
  }

  function notebookContent(content) {
    if (!rows.length) {
      content.append(element("p", "subject-learning-panel__muted", t("subjectLearningNoMistakes")), practiceButton("subjectLearningGoPractice", {}, true));
      return;
    }
    content.append(notebookFilters());
    const records = rows.filter((row) => (!topic || topicLabel(row) === topic) && (!hideMastered || !row.mastered) && (!onlyStarred || row.starred));
    if (!records.length) {
      content.append(element("p", "subject-learning-panel__muted", t("subjectLearningNoMatch")));
      return;
    }
    const lastPage = Math.ceil(records.length / PAGE_SIZE);
    page = Math.min(page, lastPage);
    const list = element("div", "subject-learning-panel__list");
    for (const row of records.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)) list.append(notebookEntry(row));
    content.append(list);
    if (lastPage <= 1) return;
    const pages = element("div", "subject-learning-panel__actions subject-learning-panel__pagination");
    const previous = button(t("prevPage"), () => { page -= 1; render(); });
    const next = button(t("nextPage"), () => { page += 1; render(); });
    previous.dataset.focusKey = "prev-page";
    next.dataset.focusKey = "next-page";
    previous.disabled = page === 1;
    next.disabled = page === lastPage;
    pages.append(previous, element("span", "", t("subjectLearningPageCount", { page, total: lastPage })), next);
    content.append(pages);
  }

  function analysisContent(content) {
    const priorities = element("section", "subject-learning-panel__section");
    priorities.append(element("h3", "", t("subjectLearningPriority")));
    const topics = missedTopics(rows, t("subjectLearningUnclassified"));
    if (!topics.length) priorities.append(element("p", "subject-learning-panel__muted", t("subjectLearningNoPriority")));
    else {
      const list = element("ul", "subject-learning-panel__results");
      const max = topics[0][1];
      for (const [name, count] of topics.slice(0, 5)) {
        const row = element("li", "subject-learning-panel__result");
        const detail = element("div", "");
        const countLabel = t("subjectLearningItems", { count });
        const bar = element("meter");
        bar.max = max;
        bar.value = count;
        bar.setAttribute("aria-label", `${name} · ${countLabel}`);
        detail.append(element("strong", "", name), element("span", "subject-learning-panel__muted", countLabel), bar);
        row.append(detail, button(t("subjectLearningReviewTopic", { topic: name }), () => onOpenTab("notebook", { topic: name })));
        list.append(row);
      }
      priorities.append(list);
    }
    const recent = element("section", "subject-learning-panel__section");
    recent.append(element("h3", "", t("subjectLearningRecent")));
    if (!attempts.length) recent.append(element("p", "subject-learning-panel__muted", t("subjectLearningNoAttempts")));
    else {
      const list = element("ul", "subject-learning-panel__results");
      for (const attempt of attempts) {
        const row = element("li", "subject-learning-panel__result");
        const summary = element("div");
        const score = attempt.result?.correct;
        const total = attempt.result?.total;
        const date = dateLabel(attempt.submittedAt, getLanguage());
        const text = Number.isFinite(score) && Number.isFinite(total)
          ? t(attempt.selfAssessed ? "subjectLearningSelfScore" : "subjectLearningAssessedScore", { score, total }) : "";
        summary.append(element("strong", "", paperLabel(attempt)), element("span", "subject-learning-panel__muted", [date, text].filter(Boolean).join(" · ")));
        row.append(summary);
        if (attempt.originalRoute) row.append(practiceButton("subjectHistoryOpenPractice", attempt.originalRoute));
        list.append(row);
      }
      recent.append(list);
    }
    content.append(priorities, recent);
  }

  function render() {
    if (destroyed) return;
    const expanded = new Set([...host.querySelectorAll("details[open]")].map((node) => node.dataset.entryId));
    const focusKey = host.contains(document.activeElement) ? document.activeElement.dataset.focusKey : null;
    const panel = element("div", "subject-learning-panel");
    const notebook = mode === "notebook";
    const header = element("header", "subject-learning-panel__heading");
    header.append(element("h2", "", t(notebook ? "homeNotebook" : "homeAnalysis")));
    const headerActions = element("div", "subject-learning-panel__actions");
    headerActions.append(button(t(notebook ? "homeAnalysis" : "homeNotebook"), () => onOpenTab(notebook ? "analysis" : "notebook")));
    if (rows?.length || attempts.length) headerActions.append(practiceButton("subjectLearningGoPractice"));
    header.append(headerActions);
    panel.append(header);
    const content = element("div", "subject-learning-panel__content");
    if (loadFailed || updateFailed) {
      const status = element("div", "subject-learning-panel__actions");
      const message = element("p", "", t(updateFailed ? "subjectLearningSaveFailed" : "subjectHistoryUnavailable"));
      message.setAttribute("role", "status");
      status.append(message);
      if (loadFailed) status.append(button(t("subjectLearningRetry"), refresh));
      content.append(status);
    }
    if (!rows && !loadFailed) {
      const loading = element("p", "subject-learning-panel__muted", t("subjectLearningLoading"));
      loading.setAttribute("role", "status");
      content.append(loading);
    } else if (rows) {
      if (notebook) notebookContent(content);
      else analysisContent(content);
    }
    panel.append(content);
    host.replaceChildren(panel);
    for (const details of host.querySelectorAll("details")) details.open = expanded.has(details.dataset.entryId);
    if (focusKey) [...host.querySelectorAll("[data-focus-key]")].find((control) => control.dataset.focusKey === focusKey)?.focus({ preventScroll: true });
  }

  function refresh() {
    if (destroyed || pending || changes.size) return pending;
    loadFailed = false;
    const notebook = api.getUserNotebook(userId, requestScope);
    const practices = mode === "analysis" ? api.getUserPractices(userId, { ...requestScope, limit: ATTEMPT_LIMIT }) : Promise.resolve([]);
    pending = Promise.all([notebook, practices]).then(([records, sessions]) => {
      rows = Array.isArray(records) ? records : [];
      attempts = Array.isArray(sessions) ? sessions.filter((session) => session.status === "submitted") : [];
    }).catch(() => { loadFailed = true; }).finally(() => { pending = null; render(); });
    if (!rows) render();
    return pending;
  }

  void refresh();
  return { refresh, render, setTopic: showTopic, destroy() { destroyed = true; host.replaceChildren(); } };
}
