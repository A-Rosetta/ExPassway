import { subjectHubDefinition } from "../shared/subject-catalogue.js";
import { cambridgeSubjectSyllabus } from "../shared/cambridge-subject-resources.js";
import { originalPracticeSubjects } from "../shared/original-practice-content.js";
import { createThresholdLookup, thresholdSeasons, thresholdYears } from "./china-threshold-lookup.js";

const { getLanguage, setLanguage, t, applyPage } = window.ALevelI18n;
const params = new URLSearchParams(location.search);
const requestedCode = params.get("subject") || "9618";
const requestedView = params.get("view");
const requestedPaper = params.get("paper") || "";
const subjectCode = /^\d{4}$/.test(requestedCode) ? requestedCode : "9618";
const today = new Date();
// Cambridge's final exam series ends in November.
const nextExamYear = today.getFullYear() + Number(today.getMonth() === 11);
const syllabus = cambridgeSubjectSyllabus(subjectCode, nextExamYear);
const token = localStorage.getItem("alevel.authToken") || "";
const api = window.ALevelApi;
const el = (id) => document.getElementById(id);
const list = (value) => Array.isArray(value) ? value : [];
const make = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
};
const state = {
  subject: {
    code: subjectCode,
    board: "CIE",
    qualification: syllabus.qualification,
    ...(subjectHubDefinition(subjectCode) || syllabus.igcse || { name: "Subject", nameZh: "科目" }),
  },
  components: [], resources: [], papers: [], questions: [], counts: {}, readiness: {},
  filters: { year: "", season: "", paperNumber: "" }, status: "", statusVars: {}, failed: false,
  legacyPapersAvailable: true,
  openSessions: new Set(),
  forum: { threads: [], status: "communityLoading" },
};
const hasPracticeBank = Object.hasOwn(originalPracticeSubjects, subjectCode);
let practiceController;
let practiceLoading = false;
const localized = (item, fallback = "") => getLanguage() === "zh-CN"
  ? item?.titleZh || item?.nameZh || item?.title || item?.name || fallback
  : item?.title || item?.name || fallback;

function status(key, vars = {}, bad = false) {
  state.status = key; state.statusVars = vars;
  el("subjectStatus").textContent = key ? t(key, vars) : "";
  el("subjectStatus").classList.toggle("bad", bad);
}
function unauthorized(error) {
  if (![401, 403].includes(error?.status)) return false;
  window.ALevelChatSession?.clear();
  localStorage.removeItem("alevel.authToken"); location.href = "./login.html"; return true;
}
function empty(target, title, body) {
  const box = make("div", "subject-empty");
  box.append(make("h2", "", t(title)), make("p", "", t(body))); target.replaceChildren(box);
}
async function resourceDownload(resource, button, preview = false) {
  const label = button.textContent; button.disabled = true; button.textContent = t("subjectDownloading");
  try {
    const blob = await api.downloadResource(token, resource.id); const blobUrl = URL.createObjectURL(blob); const anchor = make("a");
    if (preview) {
      const dialog = el("questionDialog"); const frame = make("iframe", "resource-preview"); frame.src = blobUrl; frame.title = localized(resource);
      el("questionDialogTitle").textContent = localized(resource); el("questionDialogBody").replaceChildren(frame); dialog.showModal();
      dialog.addEventListener("close", () => URL.revokeObjectURL(blobUrl), { once: true });
    } else {
      anchor.href = blobUrl; anchor.download = resource.metadata?.fileName || `${resource.title || resource.id}${resource.mimeType === "application/pdf" ? ".pdf" : ""}`; anchor.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    }
    status("");
  } catch (error) { if (!unauthorized(error)) status("subjectDownloadFailed", { message: error.message }, true); }
  finally { button.disabled = false; button.textContent = label; }
}
function renderComponents() {
  const target = el("subjectComponents"); target.replaceChildren(); if (!state.components.length) return;
  target.appendChild(make("h2", "", t("subjectComponents"))); const grid = make("div", "component-grid");
  state.components.forEach((component) => {
    const card = make("article", "component-card"); card.appendChild(make("h3", "", `P${component.paperNumber} · ${localized(component)}`));
    card.appendChild(make("p", "", `${t("subjectMinutes", { count: component.durationMinutes })} · ${t("subjectMarks", { count: component.totalMarks })}`));
    if (component.capabilities?.manualPaperBuilder) card.appendChild(make("p", "subject-muted", t("subjectManualPaperBuilder")));
    card.appendChild(make("p", "subject-muted", t(component.paperType === "practical" ? "subjectPracticalMaterials" : component.questionType === "mcq" ? "subjectMcqPaper" : "subjectStructuredPaper"))); grid.appendChild(card);
  }); target.appendChild(grid);
}
function renderPaperCount() {
  const target = el("subjectReadiness");
  target.hidden = !state.legacyPapersAvailable;
  if (target.hidden) {
    target.replaceChildren();
    return;
  }
  const count = Number(state.counts.papers ?? state.papers.length) || 0;
  const item = make("div", `readiness-item${count ? " is-ready" : ""}`);
  item.append(make("strong", "", count), make("span", "", t("subjectPapers")));
  target.replaceChildren(item);
}
function examSeason(value) {
  const normalized = String(value || "").toLowerCase().trim().replace(/[\s/_-]+/g, "");
  if (["m", "march", "februarymarch", "febmarch"].includes(normalized)) return "m";
  if (["s", "summer", "june", "mayjune"].includes(normalized)) return "s";
  if (["w", "winter", "november", "octobernovember", "octnov"].includes(normalized)) return "w";
  return normalized;
}
function seasonLabel(season) {
  return t({ m: "subjectSeasonMarch", s: "subjectSeasonJune", w: "subjectSeasonNovember" }[season] || "subjectSeasonOther", { season });
}
function resourceCategory(resource) {
  const type = String(resource.metadata?.resourceType || resource.kind || "").toLowerCase().replace(/_/g, "-");
  const fileName = resource.metadata?.fileName || resource.id || resource.storageKey || "";
  if (["examiner-report", "er"].includes(type) || /_er(?:\.|$)/i.test(fileName)) return "er";
  if (["grade-threshold", "grade-thresholds", "gt"].includes(type) || /_gt(?:\.|$)/i.test(fileName)) return "gt";
  if (["insert", "in"].includes(type)) return "in";
  if (["source", "source-files"].includes(type)) return "source";
  if (["qp", "ms"].includes(type)) return type;
  return "other";
}
function resourceSession(resource) {
  const paper = state.papers.find((item) => item.slug === resource.paperSlug);
  if (paper) return { year: Number(paper.year), season: examSeason(paper.season) };
  const category = resourceCategory(resource);
  if (category === "other") return null;
  const metadata = resource.metadata || {};
  const match = [metadata.fileName, resource.paperSlug, resource.id, resource.storageKey].map((value) => /(?:^|[/_])(?:\d{4})_([msw])(\d{2})_/i.exec(String(value || ""))).find(Boolean);
  const year = Number(metadata.year || metadata.examYear || (resource.examYearStart === resource.examYearEnd ? resource.examYearStart : 0) || (match ? 2000 + Number(match[2]) : 0));
  const season = examSeason(metadata.season || metadata.examSeason || resource.season || match?.[1]);
  return year > 0 && season ? { year, season } : null;
}
function examSessions() {
  const sessions = new Map(); const additional = [];
  const get = ({ year, season }) => {
    const key = `${year}-${season}`;
    if (!sessions.has(key)) sessions.set(key, { key, year, season, papers: [], resources: [] });
    return sessions.get(key);
  };
  state.papers.forEach((paper) => get({ year: Number(paper.year), season: examSeason(paper.season) }).papers.push(paper));
  state.resources.filter((resource) => !["syllabus", "textbook"].includes(resource.kind)).forEach((resource) => {
    const session = resourceSession(resource);
    if (session) get(session).resources.push(resource); else additional.push(resource);
  });
  const order = { w: 0, s: 1, m: 2 };
  return { sessions: [...sessions.values()].sort((a, b) => b.year - a.year || (order[a.season] ?? 3) - (order[b.season] ?? 3) || a.season.localeCompare(b.season)), additional };
}
function paperHasFile(paper, type) {
  return Boolean(paper[`${type}FileName`] || paper.metadata?.[`${type}StorageKey`]);
}
function resourceBadge(type) {
  const label = { qp: "QP", ms: "MS", er: "ER", gt: "GT", in: "IN", source: "SRC", other: "PDF" }[type] || "PDF";
  const badge = make("span", `session-file-badge session-file-badge--${type}`, label);
  badge.title = t({ qp: "subjectQuestionPaper", ms: "subjectOfficialMarkScheme", er: "subjectExaminerReport", gt: "subjectGradeThreshold", in: "subjectInsert", source: "subjectSourceFiles", other: "subjectResource" }[type] || "subjectResource");
  badge.setAttribute("aria-label", badge.title); return badge;
}
function renderPapers() {
  const target = el("papersView"); target.replaceChildren(); const { sessions } = examSessions();
  const heading = make("div", "paper-archive-heading"); heading.append(make("h2", "", t("subjectExamArchive")), make("p", "subject-muted", t("subjectExamArchiveHelp"))); target.appendChild(heading);
  const years = [...new Set(sessions.map((session) => session.year))];
  if (years.length) {
    const navigation = make("nav", "paper-year-navigation"); navigation.setAttribute("aria-label", t("subjectYear"));
    [["", t("subjectAllYears")], ...years.map((year) => [String(year), String(year)])].forEach(([year, label]) => {
      const button = make("button", "paper-year-chip", label); button.type = "button"; button.dataset.year = year;
      button.addEventListener("click", () => { state.filters.year = year; renderPaperList(); }); navigation.appendChild(button);
    }); target.appendChild(navigation);
  }
  const toolbar = make("div", "paper-toolbar");
  const paperNumbers = [...new Set([...state.components, ...state.papers].map((item) => Number(item.paperNumber)).filter((number) => Number.isInteger(number) && number > 0))].sort((a, b) => a - b);
  [["season", "subjectSeason", [...new Set(sessions.map((session) => session.season))]], ["paperNumber", "subjectPaperNumber", paperNumbers]].forEach(([key, labelKey, values]) => {
    const label = make("label"); label.appendChild(make("span", "", t(labelKey))); const select = make("select"); select.id = `subjectFilter${key}`;
    select.appendChild(new Option(t("subjectAll"), "")); values.forEach((value) => select.appendChild(new Option(key === "paperNumber" ? t("subjectPaperLabel", { number: value }) : seasonLabel(value), String(value)))); select.value = state.filters[key];
    select.addEventListener("change", () => { state.filters[key] = select.value; renderPaperList(); }); label.appendChild(select); toolbar.appendChild(label);
  }); const container = make("div", "paper-year-list"); container.id = "subjectPaperList"; target.append(toolbar, container); renderPaperList();
}
function renderPaperList() {
  document.querySelectorAll(".paper-year-chip").forEach((button) => { const selected = button.dataset.year === state.filters.year; button.classList.toggle("is-active", selected); button.setAttribute("aria-pressed", String(selected)); });
  const target = el("subjectPaperList"); const { sessions: allSessions } = examSessions();
  const sessions = allSessions.filter((session) => (!state.filters.year || String(session.year) === state.filters.year) && (!state.filters.season || session.season === state.filters.season)).map((session) => {
    if (!state.filters.paperNumber) return session;
    const papers = session.papers.filter((paper) => String(paper.paperNumber) === state.filters.paperNumber);
    return { ...session, papers, resources: session.resources.filter((resource) => !resource.paperSlug || papers.some((paper) => paper.slug === resource.paperSlug)) };
  }).filter((session) => session.papers.length || session.resources.length);
  if (!sessions.length) return empty(target, "subjectPapersEmptyTitle", allSessions.length ? "subjectNoMatchingPapers" : "subjectPapersEmptyBody");
  const years = [...new Set(sessions.map((session) => session.year))];
  target.replaceChildren(...years.map((year) => {
    const section = make("section", "paper-year-group"); const title = make("h2", "paper-year-heading", year); title.id = `subjectPaperYear${year}`; section.setAttribute("aria-labelledby", title.id);
    const grid = make("div", "paper-session-grid"); grid.append(...sessions.filter((session) => session.year === year).map(sessionCard)); section.append(title, grid); return section;
  }));
}
function sessionCard(session) {
  const card = make("details", "paper-session-card"); card.dataset.session = session.key; card.open = state.openSessions.has(session.key);
  card.addEventListener("toggle", () => { if (card.open) state.openSessions.add(session.key); else state.openSessions.delete(session.key); });
  const summary = make("summary", "paper-session-summary"); const mark = make("span", "session-calendar", t({ m: "subjectMonthMarch", s: "subjectMonthJune", w: "subjectMonthNovember" }[session.season] || "subjectSeason")); mark.setAttribute("aria-hidden", "true");
  const text = make("span", "session-summary-text"); text.appendChild(make("span", "session-title", `${seasonLabel(session.season)} ${session.year}`));
  text.appendChild(make("span", "session-count", t(session.papers.length ? "subjectSessionPaperCount" : "subjectSessionResourcesOnly", { papers: session.papers.length, resources: session.resources.length })));
  const badges = make("span", "session-file-badges"); const categories = new Set();
  ["qp", "ms"].forEach((type) => { if (session.papers.some((paper) => paperHasFile(paper, type))) categories.add(type); });
  session.resources.forEach((resource) => categories.add(resourceCategory(resource))); badges.append(...[...categories].map(resourceBadge)); text.appendChild(badges);
  const arrow = make("span", "session-expand"); arrow.setAttribute("aria-hidden", "true"); summary.append(mark, text, arrow); card.appendChild(summary);
  const body = make("div", "paper-session-body");
  const shared = session.resources.filter((resource) => !session.papers.some((paper) => paper.slug === resource.paperSlug));
  if (shared.length) {
    const materials = make("div", "session-materials"); shared.forEach((resource) => {
      const row = make("article", "session-resource-row"); const info = make("div", "session-resource-info"); info.append(resourceBadge(resourceCategory(resource)), make("h4", "", localized(resource))); row.appendChild(info);
      const actions = make("div", "paper-actions"); addResourceActions(actions, resource); row.appendChild(actions); materials.appendChild(row);
      if (resourceCategory(resource) === "gt") renderThresholds(row, resource);
    }); body.appendChild(materials);
  }
  session.papers.sort((a, b) => Number(a.paperNumber) - Number(b.paperNumber) || Number(a.variant) - Number(b.variant)).forEach((paper) => body.appendChild(paperRow(paper)));
  card.appendChild(body); return card;
}
function addResourceActions(target, resource) {
  if (resourceCategory(resource) === "gt") return;
  list(resource.metadata?.externalLinks).forEach((source) => {
    let url;
    try { url = new URL(source.url); if (url.protocol !== "https:") return; } catch { return; }
    const link = make("a", "btn-secondary", localized(source, t("subjectTextbookPublisher")));
    link.href = url.href; link.target = "_blank"; link.rel = "noopener noreferrer"; target.appendChild(link);
  });
  if (!resource.downloadUrl) {
    if (!list(resource.metadata?.externalLinks).length) {
      target.appendChild(make("p", "subject-muted", t("subjectResourceReferenceOnly")));
    }
    return;
  }
  const mimeType = resource.mimeType || resource.contentType;
  if (mimeType === "application/pdf" || mimeType?.startsWith("image/") || mimeType === "text/plain") {
    const open = make("button", "btn-secondary", t("subjectOpenResource")); open.type = "button"; open.addEventListener("click", () => resourceDownload(resource, open, true)); target.appendChild(open);
  }
  const download = make("button", "btn-secondary", t("subjectDownloadResource")); download.type = "button"; download.addEventListener("click", () => resourceDownload(resource, download)); target.appendChild(download);
}
function renderThresholds(target, resource) {
  const groups = [["subjectComponentThresholds", resource.metadata?.chinaComponentThresholds], ["subjectOptionThresholds", resource.metadata?.chinaOptionThresholds]];
  if (!groups.some(([, rows]) => list(rows).length)) return;
  const details = make("details", "subject-thresholds"); details.appendChild(make("summary", "", t("subjectChinaThresholds")));
  details.appendChild(make("p", "subject-muted", t("subjectThresholdBasis")));
  for (const [titleKey, rows] of groups) {
    if (!list(rows).length) continue;
    details.appendChild(make("h4", "", t(titleKey)));
    const wrap = make("div", "subject-threshold-scroll"); const table = make("table", "subject-threshold-table");
    const head = make("thead"); const headings = make("tr");
    [t("subjectThresholdCombination"), t("subjectThresholdMaximum"), "A*", "A", "B", "C", "D", "E"].forEach((label) => headings.appendChild(make("th", "", label))); head.appendChild(headings); table.appendChild(head);
    const body = make("tbody");
    rows.forEach((row) => {
      const tr = make("tr"); const label = row.component || `${row.option ? `${row.option} · ` : ""}${list(row.components).join(" + ")}`;
      [label, row.maxMarks, ...["A*", "A", "B", "C", "D", "E"].map((grade) => row.grades?.[grade] ?? "—")].forEach((value) => tr.appendChild(make("td", "", value ?? "—")));
      body.appendChild(tr);
    }); table.appendChild(body); wrap.appendChild(table); details.appendChild(wrap);
  }
  target.appendChild(details);
}
function paperRow(paper) {
  const card = make("article", "paper-card paper-card--session"); card.dataset.paperSlug = paper.slug; card.appendChild(make("h4", "", `${t("subjectPaperLabel", { number: paper.paperNumber })} · ${t("subjectVariant", { value: paper.variant })}`));
  card.appendChild(make("p", "paper-source-code", paper.slug));
  const metadata = [paper.durationMinutes ? t("subjectMinutes", { count: paper.durationMinutes }) : "", paper.totalMarks ? t("subjectMarks", { count: paper.totalMarks }) : ""].filter(Boolean); if (metadata.length) card.appendChild(make("p", "paper-meta", metadata.join(" · ")));
  const practical = paper.paperType === "practical"; if (practical) card.appendChild(make("p", "subject-muted", t("subjectPracticalMaterials")));
  const actions = make("div", "paper-actions"); ["qp", "ms"].forEach((type) => {
    if (!paperHasFile(paper, type)) return;
    const hash = type === "qp" ? paper.metadata?.sha256 : paper.metadata?.msSha256;
    const version = /^[a-f0-9]{64}$/i.test(hash || "") ? `?v=${hash.slice(0, 16)}` : "";
    const href = `${api.getBaseUrl?.() || ""}/api/catalog/papers/${encodeURIComponent(paper.slug)}/download/${type}${version}`;
    const read = make("a", "btn-secondary", t("subjectOpenFile", { type: type.toUpperCase() })); read.href = `${href}${version ? "&" : "?"}inline=1`; read.target = "_blank"; read.rel = "noopener";
    const link = make("a", "btn-secondary", t("subjectDownloadFile", { type: type.toUpperCase() })); link.href = href; link.target = "_blank"; link.rel = "noopener"; actions.append(read, link);
  });
  const hasQuestions = Number(paper.validQuestionCount) > 0 || state.questions.some((question) => question.paperSlug === paper.slug && question.questionType === "structured");
  card.appendChild(actions);
  state.resources.filter((resource) => resource.paperSlug === paper.slug && !["syllabus", "textbook"].includes(resource.kind)).forEach((resource) => {
    const row = make("div", "paper-attachment"); row.appendChild(make("p", "", localized(resource))); const resourceActions = make("div", "paper-actions"); addResourceActions(resourceActions, resource); row.appendChild(resourceActions); card.appendChild(row);
  });
  if (state.subject.capabilities?.onlinePractice && hasQuestions) {
    const practice = make("div", "paper-practice-entry");
    const link = make("a", "btn-primary", t("subjectPracticeThisPaper"));
    link.href = `./structured-practice.html?paper=${encodeURIComponent(paper.slug)}`;
    practice.append(link, make("p", "", t("subjectPracticePaperHelp"))); card.appendChild(practice);
  }
  return card;
}
function renderSyllabus() {
  const target = el("syllabusView");
  if (!syllabus.editions.length) return empty(target, "subjectSyllabusEmptyTitle", "subjectSyllabusEmptyBody");

  const firstRender = !target.childElementCount;
  const openEditions = new Set([...target.querySelectorAll("details[open]")].map((edition) => edition.dataset.examYears));
  const editions = syllabus.editions.map(({ years, topics }, index) => {
    const edition = make("details", "subject-resource-section");
    edition.dataset.examYears = years;
    edition.open = firstRender ? index === 0 : openEditions.has(years);
    const summary = make("summary", "subject-resource-summary");
    const editionLabel = t("subjectSyllabusExamYears", { years });
    summary.appendChild(make("h2", "", editionLabel));
    const content = make("div", "subject-resource-content");
    const download = make("div", "syllabus-download");
    const button = make("button", "btn-secondary", t("subjectSaveSyllabusPdf"));
    button.type = "button";
    const downloadStatus = make("p", "subject-muted");
    downloadStatus.setAttribute("role", "status");
    download.append(button, downloadStatus);
    content.appendChild(download);
    const groups = new Map();
    topics.forEach((topic) => {
      const group = groups.get(topic.stage) || [];
      group.push(topic);
      groups.set(topic.stage, group);
    });
    const pdfSections = [{ blocks: [{ text: t("subjectSyllabusScope") }] }];
    for (const [stage, entries] of groups) {
      const stageLabel = stage ? t(stage === "AS" ? "subjectSyllabusAsTopics" : "subjectSyllabusA2Topics") : "";
      if (stageLabel) content.appendChild(make("h3", "syllabus-stage", stageLabel));
      const topicList = make("ul", "syllabus-topics");
      const blocks = entries.map((topic) => {
        const heading = localized(topic);
        const text = getLanguage() === "zh-CN" ? topic.summaryZh : topic.summary;
        const item = make("li", "syllabus-topic");
        item.append(make(stage ? "h4" : "h3", "", heading), make("p", "", text));
        topicList.appendChild(item);
        return { heading, text };
      });
      pdfSections.push({ title: stageLabel, blocks });
      content.appendChild(topicList);
    }
    button.addEventListener("click", async () => {
      button.disabled = true;
      downloadStatus.textContent = t("subjectDownloading");
      try {
        const { createStudyNotesPdf, savePdf } = await import("./paper-export.js");
        const title = `${subjectCode} ${localized(state.subject)} · ${t("subjectSyllabus")} · ${editionLabel}`;
        const bytes = createStudyNotesPdf({ title, sections: pdfSections, footerLabel: subjectCode });
        savePdf(bytes, `${subjectCode}-syllabus-${years.replace(/[^\d]+/g, "-")}-${getLanguage()}.pdf`);
        downloadStatus.textContent = "";
      } catch {
        downloadStatus.textContent = t("subjectPdfFailed");
      } finally {
        button.disabled = false;
      }
    });
    edition.append(summary, content);
    return edition;
  });
  target.replaceChildren(make("p", "syllabus-note", t("subjectSyllabusScope")), ...editions);
}

function setupThresholdDirectory() {
  const directory = el("subjectThresholdDirectory");
  const target = el("subjectThresholdResults");
  const load = createThresholdLookup(target, { allRegions: true });
  const year = el("subjectThresholdYear");
  const season = el("subjectThresholdSeason");
  year.append(...thresholdYears.map((value) => new Option(value, value)));
  season.append(...thresholdSeasons.map((value) => new Option(value, value)));
  const updateLabels = () => {
    const labels = ["subjectSeasonJune", "subjectSeasonMarch", "subjectSeasonNovember"];
    [...season.options].forEach((option, index) => { option.textContent = t(labels[index]); });
  };
  const update = () => {
    if (directory.open && !el("thresholdsView").hidden) load(state.subject, Number(year.value), season.value);
  };
  year.addEventListener("change", update);
  season.addEventListener("change", update);
  directory.addEventListener("toggle", update);
  window.addEventListener("alevel:languagechange", () => {
    updateLabels();
    update();
  });
  updateLabels();
  return update;
}
function showPracticeMessage(key) {
  const message = make("p", "subject-practice-message", t(key));
  message.dataset.i18n = key;
  message.setAttribute("role", "status");
  el("subjectPracticeHost").replaceChildren(message);
}
async function openPractice() {
  if (practiceController) {
    practiceController.refreshRoute();
    return;
  }
  if (practiceLoading || !hasPracticeBank) return;
  practiceLoading = true;
  try {
    const { mountOriginalPractice } = await import("./original-practice.js");
    if (el("practiceView").hidden) return;
    const host = el("subjectPracticeHost");
    host.replaceChildren();
    practiceController = mountOriginalPractice(host, { subjectCode });
  } catch {
    showPracticeMessage("subjectPracticeLoadFailed");
  } finally {
    practiceLoading = false;
  }
}
function forumLink(threadId) {
  const params = new URLSearchParams({ subjectCode });
  if (threadId) params.set("thread", threadId);
  return `./community.html?${params}`;
}
function renderForum() {
  const target = el("subjectForumList");
  const { threads, status } = state.forum;
  if (status || !threads.length) {
    target.replaceChildren(make("p", "", t(status || "communityNoThreads")));
    return;
  }
  const items = make("ul", "subject-forum__threads");
  const formatter = new Intl.DateTimeFormat(getLanguage(), { dateStyle: "medium" });
  for (const thread of threads) {
    const item = make("li", "subject-forum__thread");
    const link = make("a", "", thread.title);
    link.href = forumLink(thread.id);
    const date = new Date(thread.lastPostAt);
    const meta = [
      thread.authorName,
      t("subjectForumPosts", { count: Number(thread.postCount) || 0 }),
      thread.lastPostAt && Number.isFinite(date.valueOf()) ? formatter.format(date) : "",
    ].filter(Boolean).join(" · ");
    item.append(link, make("p", "", meta));
    items.appendChild(item);
  }
  target.replaceChildren(items);
}
async function loadForum() {
  try {
    const threads = await api.getDiscussions(token, { syllabus: subjectCode, sort: "latest", limit: 4 });
    state.forum = { threads: list(threads), status: "" };
  } catch {
    state.forum.status = "subjectForumUnavailable";
  }
  renderForum();
}
function renderAll() {
  applyPage(); const name = localized(state.subject); el("subjectTitle").textContent = name;
  el("subjectEyebrow").textContent = `${state.subject.board} · ${state.subject.qualification} · ${subjectCode}`;
  const subtitle = state.legacyPapersAvailable
    ? (state.subject.capabilities?.onlinePractice ? "subjectHubSubtitle" : "subjectArchiveSubtitle")
    : "subjectStudySubtitle";
  el("subjectSubtitle").textContent = t(subtitle, { subject: name, code: subjectCode }); document.title = `${name} · ${t("subjectHubTitle")}`;
  const builderReady = state.readiness.manualPaperBuilder === true && state.questions.some((question) => !/_qp_4[1-9]$/.test(question.paperSlug || ""));
  const builder = el("subjectBuilder"); builder.classList.toggle("is-disabled", !builderReady); builder.setAttribute("aria-disabled", String(!builderReady));
  builder.hidden = !state.legacyPapersAvailable || state.subject.capabilities?.manualPaperBuilder === false;
  if (builderReady) builder.href = `./paper-builder.html?subject=${encodeURIComponent(subjectCode)}`; else builder.removeAttribute("href");
  builder.title = t(builderReady ? "subjectBuilder" : "subjectBuilderPending"); el("subjectLanguage").textContent = getLanguage() === "en" ? "中文" : "EN";
  el("papersTab").hidden = !state.legacyPapersAvailable;
  renderPaperCount(); renderComponents(); renderSyllabus(); renderForum();
  if (state.legacyPapersAvailable) renderPapers();
  else el("papersView").replaceChildren();
  status(state.status, state.statusVars, state.failed);
}
function setupTabs() {
  const tabs = [...document.querySelectorAll(".subject-tab")];
  let authenticated = false;
  const panels = new Map();
  for (const tab of tabs) {
    const view = tab.dataset.view;
    const panel = el(`${view}View`);
    panels.set(tab, panel);
    tab.type = "button";
    tab.id = `${view}Tab`;
    tab.setAttribute("aria-controls", panel.id);
    panel.setAttribute("aria-labelledby", tab.id);
  }
  const updateThresholds = setupThresholdDirectory();

  function select(view, updateUrl = false) {
    const active = tabs.find((tab) => tab.dataset.view === view && !tab.hidden) || tabs[0];
    for (const tab of tabs) {
      const selected = tab === active;
      tab.classList.toggle("is-active", selected);
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panels.get(tab).hidden = !selected;
    }
    const activeView = active.dataset.view;
    if (updateUrl || (authenticated && view && view !== activeView)) {
      const url = new URL(location.href);
      url.searchParams.set("view", activeView);
      history.replaceState(history.state, "", url);
    }
    if (activeView === "practice" && authenticated) void openPractice();
    if (activeView === "thresholds") updateThresholds();
  }

  for (const tab of tabs) {
    tab.addEventListener("click", () => select(tab.dataset.view, true));
    tab.addEventListener("keydown", (event) => {
      const visible = tabs.filter((item) => !item.hidden);
      const index = visible.indexOf(tab);
      const next = {
        ArrowLeft: (index + visible.length - 1) % visible.length,
        ArrowRight: (index + 1) % visible.length,
        Home: 0,
        End: visible.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      visible[next].click();
      visible[next].focus();
    });
  }
  window.addEventListener("popstate", () => select(new URLSearchParams(location.search).get("view")));
  showPracticeMessage(hasPracticeBank ? "subjectPracticeLoading" : "subjectPracticeUnpublished");
  select(requestedView === "papers" ? "practice" : requestedView);
  return () => {
    authenticated = true;
    select(new URLSearchParams(location.search).get("view"));
  };
}
function setup() {
  const activateAfterAuth = setupTabs();
  el("subjectForumOpen").href = forumLink();
  el("openChinaComponentGuide").dataset.subjectCode = subjectCode;
  el("subjectLanguage").addEventListener("click", () => {
    setLanguage(getLanguage() === "en" ? "zh-CN" : "en");
    renderAll();
  });
  el("closeQuestion").addEventListener("click", () => el("questionDialog").close()); el("questionDialog").addEventListener("click", (event) => { if (event.target === event.currentTarget) event.currentTarget.close(); });
  return activateAfterAuth;
}
async function init() {
  if (!token) { location.href = "./login.html"; return; }
  const activateAfterAuth = setup();
  status("subjectLoading"); renderAll();
  try {
    await api.getCurrentUser(token);
    void loadForum();
    const [data, transition, byod] = await Promise.all([
      api.getCatalogSubjectOverview(subjectCode, token),
      api.getCambridgeTransition().catch(() => null),
      api.getByodStatus(token).catch(() => null),
    ]);
    state.legacyPapersAvailable = transition?.legacyPapersAvailable !== false;
    el("subjectByod").hidden = byod?.previewAvailable !== true;
    state.subject = { ...state.subject, ...data.subject };
    state.components = list(data.components); state.resources = list(data.resources); state.readiness = data.readiness || {};
    state.questions = list(data.questions); state.counts = data.counts || {}; state.papers = list(data.papers); if (state.legacyPapersAvailable && !state.papers.length) state.papers = list(await api.getCatalogPapers(subjectCode)); status("");
    if (!state.legacyPapersAvailable && requestedView === "papers") status("subjectRetiredPapers");
    if (requestedView === "papers") {
      const paper = state.papers.find((item) => item.slug === requestedPaper);
      if (paper) { state.filters.year = String(paper.year); state.openSessions.add(`${paper.year}-${examSeason(paper.season)}`); }
    }
  } catch (error) { if (unauthorized(error)) return; state.failed = true; status("subjectLoadFailed", { message: error.message }, true); }
  renderAll();
  activateAfterAuth();
  if (state.legacyPapersAvailable && requestedView === "papers" && new URLSearchParams(location.search).get("view") === "papers") {
    const sourceCard = [...document.querySelectorAll(".paper-card")].find((card) => card.dataset.paperSlug === requestedPaper);
    sourceCard?.scrollIntoView({ block: "center" });
  }
}
init();
