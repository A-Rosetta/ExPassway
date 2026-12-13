import { subjectHubDefinition } from "../shared/subject-catalogue.js";
import { cambridgeSubjectSyllabus } from "../shared/cambridge-subject-resources.js";
import { IGCSE_PAPER_COMPONENTS } from "../shared/igcse-paper-components.js";
import { originalPracticeSubjects } from "../shared/original-practice-content.js";
import { createThresholdLookup, thresholdSeasons, thresholdYears } from "./china-threshold-lookup.js";
import { mountSubjectLearning } from "./subject-learning.js";

const { getLanguage, setLanguage, t, applyPage } = window.ALevelI18n;
const params = new URLSearchParams(location.search);
const requestedCode = params.get("subject") || "9618";
const subjectCode = /^\d{4}$/.test(requestedCode) ? requestedCode : "9618";
const today = new Date();
// Cambridge's final exam series ends in November.
const nextExamYear = today.getFullYear() + Number(today.getMonth() === 11);
const syllabus = cambridgeSubjectSyllabus(subjectCode, nextExamYear);
const token = localStorage.getItem("alevel.authToken") || "";
const api = window.ALevelApi;
const igcseComponents = IGCSE_PAPER_COMPONENTS[subjectCode];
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
  components: [], status: "", statusVars: {}, failed: false,
  forum: { threads: [], status: "communityLoading" },
};
const hasPracticeBank = Object.hasOwn(originalPracticeSubjects, subjectCode);
let practiceController;
let practiceLoading = false;
const learningControllers = new Map();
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
function renderComponents() {
  const target = el("subjectComponents");
  const components = igcseComponents || state.components;
  if (!components.length) return;
  const heading = make("h2", "", t("subjectComponents"));
  heading.id = "subjectComponentsHeading";
  const grid = make("div", "component-grid");
  for (const component of components) {
    const card = make("article", "component-card");
    const type = {
      "alternative-practical": "subjectWrittenPracticalPaper",
      practical: subjectCode === "9618" ? "subjectProgrammingPaper" : "subjectSupervisedPracticalPaper",
      mcq: "subjectMcqPaper",
    }[component.paperType] || (subjectCode === "9696" ? "subjectWrittenPaper" : "subjectStructuredPaper");
    card.append(
      make("h3", "", `P${component.paperNumber} · ${localized(component)}`),
      make("p", "component-card__marks", `${t("subjectMinutes", { count: component.durationMinutes })} · ${t("subjectMarks", { count: component.totalMarks })}`),
      make("p", "subject-muted", t(type)),
    );
    grid.append(card);
  }
  target.replaceChildren(heading, grid);
  const routeKey = subjectCode === "9618" ? "subjectComputerSciencePaperRoutes"
    : igcseComponents?.length === 6 ? "subjectSciencePaperRoutes" : "";
  if (routeKey) target.append(make("p", "subject-components__route", t(routeKey)));
}
function renderSyllabus() {
  const target = el("syllabusView");
  if (!syllabus.editions.length) return empty(target, "subjectSyllabusEmptyTitle", "subjectSyllabusEmptyBody");

  const firstRender = !target.childElementCount;
  const openEditions = new Set([...target.querySelectorAll("details[open]")].map((edition) => edition.dataset.examYears));
  const editions = syllabus.editions.map(({ years, topics }, index) => {
    const row = make("div", "syllabus-edition");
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
    row.append(edition, download);
    return row;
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
    practiceController.setActive?.(!el("practiceView").hidden);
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
  document.title = `${name} · ${t("subjectHubTitle")}`;
  el("subjectLanguage").textContent = getLanguage() === "en" ? "中文" : "EN";
  renderComponents(); renderSyllabus(); renderForum();
  for (const controller of learningControllers.values()) controller.render();
  status(state.status, state.statusVars, state.failed);
}
function setupTabs() {
  const tabs = [...document.querySelectorAll(".subject-tab")];
  let userId;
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

  function openLearning(mode, topic) {
    let controller = learningControllers.get(mode);
    if (controller) {
      if (topic) controller.setTopic(topic);
      void controller.refresh();
      return;
    }
    const host = el(`${mode}View`);
    controller = mountSubjectLearning({
      host, mode, subjectCode, token, userId,
      onOpenTab: (next, options = {}) => select(next, true, { topic: options.topic }),
      onOpenPractice: (route = {}) => {
        const url = new URL(location.href);
        for (const key of ["topic", "section", "mock", "set", "question"]) {
          if (route[key]) url.searchParams.set(key, route[key]);
          else url.searchParams.delete(key);
        }
        history.replaceState(history.state, "", url);
        select("practice", true);
      },
    });
    learningControllers.set(mode, controller);
    if (topic) controller.setTopic(topic);
  }

  function select(view, updateUrl = false, { topic } = {}) {
    const active = tabs.find((tab) => tab.dataset.view === view) || tabs[0];
    for (const tab of tabs) {
      const selected = tab === active;
      tab.classList.toggle("is-active", selected);
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panels.get(tab).hidden = !selected;
    }
    const activeView = active.dataset.view;
    if (updateUrl || (view && view !== activeView)) {
      const url = new URL(location.href);
      url.searchParams.set("view", activeView);
      if (view === "papers") url.searchParams.delete("paper");
      history.replaceState(history.state, "", url);
    }
    practiceController?.setActive?.(activeView === "practice");
    if (activeView === "practice" && userId) void openPractice();
    if (activeView === "thresholds") updateThresholds();
    if (userId && (activeView === "notebook" || activeView === "analysis")) openLearning(activeView, topic);
  }

  for (const tab of tabs) {
    tab.addEventListener("click", () => select(tab.dataset.view, true));
    tab.addEventListener("keydown", (event) => {
      const index = tabs.indexOf(tab);
      const next = {
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      tabs[next].click();
      tabs[next].focus();
    });
  }
  window.addEventListener("popstate", () => select(new URLSearchParams(location.search).get("view")));
  showPracticeMessage(hasPracticeBank ? "subjectPracticeLoading" : "subjectPracticeUnpublished");
  select(params.get("view"));
  return (id) => {
    userId = id;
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
  return activateAfterAuth;
}
async function init() {
  if (!token) { location.href = "./login.html"; return; }
  const activateAfterAuth = setup();
  status("subjectLoading"); renderAll();
  let user;
  try {
    user = await api.getCurrentUser(token);
    void loadForum();
    const [data, byod] = await Promise.all([
      api.getCatalogSubjectOverview(subjectCode, token),
      api.getByodStatus(token).catch(() => null),
    ]);
    el("subjectByod").hidden = byod?.previewAvailable !== true;
    state.subject = { ...state.subject, ...data.subject };
    state.components = list(data.components);
    status("");
  } catch (error) { if (unauthorized(error)) return; state.failed = true; status("subjectLoadFailed", { message: error.message }, true); }
  renderAll();
  if (user) activateAfterAuth(user.id);
}
init();
