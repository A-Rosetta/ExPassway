import {
  chinaSubjects,
  getChinaComponentSession,
  groupChinaRows,
} from "./china-components.js";
import { createChinaThresholdLookup, thresholdSeasons, thresholdYears } from "./china-threshold-lookup.js";

const subjects = chinaSubjects();
const isZh = () => window.ALevelI18n?.getLanguage?.() === "zh-CN";
const text = (en, zh) => isZh() ? zh : en;
const query = new URLSearchParams(window.location.search);
const pageSubject = query.get("subject");
const knownSubject = subjects.some((subject) => subject.code === pageSubject) ? pageSubject : "";
const state = { code: knownSubject, year: thresholdYears[0], season: thresholdSeasons[0] };
let loadThresholds;

function create(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content != null) node.textContent = content;
  return node;
}

function makeDialog() {
  const dialog = create("dialog", "china-component-dialog");
  dialog.id = "chinaComponentDialog";
  dialog.setAttribute("aria-labelledby", "chinaComponentDialogTitle");
  const shell = create("div", "china-component-dialog__shell");
  const header = create("header", "china-component-dialog__header");
  const heading = create("h2");
  heading.id = "chinaComponentDialogTitle";
  const close = create("button", "profile-dialog__close", "×");
  close.type = "button";
  close.id = "closeChinaComponentGuide";
  close.addEventListener("click", () => dialog.close());
  header.append(heading, close);

  const intro = create("p", "china-component-dialog__intro");
  intro.id = "chinaComponentDialogIntro";

  const controls = create("div", "china-component-controls");
  const subjectLabel = create("label");
  const subjectLabelText = create("span", "china-component-control-label");
  subjectLabel.appendChild(subjectLabelText);
  const subjectSelect = document.createElement("select");
  subjectSelect.id = "chinaComponentSubject";
  subjectSelect.addEventListener("change", () => { state.code = subjectSelect.value; render(); });
  subjectLabel.appendChild(subjectSelect);

  const yearLabel = create("label");
  const yearLabelText = create("span", "china-component-control-label");
  yearLabel.appendChild(yearLabelText);
  const yearSelect = document.createElement("select");
  yearSelect.id = "chinaComponentYear";
  thresholdYears.forEach((year) => {
    const option = create("option", "", String(year));
    option.value = String(year);
    yearSelect.appendChild(option);
  });
  yearSelect.addEventListener("change", () => { state.year = Number(yearSelect.value); render(); });
  yearLabel.appendChild(yearSelect);

  const seasonLabel = create("label");
  const seasonLabelText = create("span", "china-component-control-label");
  seasonLabel.appendChild(seasonLabelText);
  const seasonSelect = document.createElement("select");
  seasonSelect.id = "chinaComponentSeason";
  thresholdSeasons.forEach((season) => {
    const option = create("option", "", season);
    option.value = season;
    seasonSelect.appendChild(option);
  });
  seasonSelect.addEventListener("change", () => { state.season = seasonSelect.value; render(); });
  seasonLabel.appendChild(seasonSelect);
  controls.append(subjectLabel, yearLabel, seasonLabel);

  const status = create("p", "china-component-status");
  status.id = "chinaComponentStatus";
  status.setAttribute("role", "status");
  const tableWrap = create("div", "china-component-table-wrap");
  tableWrap.id = "chinaComponentTableWrap";
  const note = create("p", "china-component-note");
  note.id = "chinaComponentNote";
  const thresholdShortcut = create("button", "btn-secondary china-component-threshold-shortcut");
  thresholdShortcut.type = "button";
  thresholdShortcut.id = "jumpToChinaThresholds";
  thresholdShortcut.setAttribute("aria-controls", "chinaComponentThresholds");
  const thresholds = create("details", "china-component-thresholds");
  thresholds.id = "chinaComponentThresholds";
  thresholds.setAttribute("aria-labelledby", "chinaComponentThresholdsTitle");
  const thresholdSummary = create("summary", "china-component-threshold-summary");
  const thresholdHeading = create("h3");
  thresholdHeading.id = "chinaComponentThresholdsTitle";
  thresholdSummary.appendChild(thresholdHeading);
  thresholdShortcut.addEventListener("click", () => {
    thresholds.open = true;
    thresholdSummary.focus({ preventScroll: true });
    thresholdSummary.scrollIntoView({ block: "start" });
  });
  const thresholdIntro = create("p", "china-component-threshold-intro");
  thresholdIntro.id = "chinaComponentThresholdIntro";
  thresholds.append(thresholdSummary, thresholdIntro);
  loadThresholds = createChinaThresholdLookup(thresholds);
  thresholds.addEventListener("toggle", updateThresholds);
  shell.append(header, intro, controls, thresholdShortcut, status, tableWrap, note, thresholds);
  dialog.appendChild(shell);
  document.body.appendChild(dialog);

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("cancel", (event) => { event.preventDefault(); dialog.close(); });
  return dialog;
}

function renderTable(session) {
  const target = document.getElementById("chinaComponentTableWrap");
  target.replaceChildren();
  if (!session) {
    target.appendChild(create("div", "china-component-empty", text(
      "No verified China component mapping is available for this season in this reference.",
      "此季节暂无已核实的中国卷别映射。",
    )));
    return;
  }
  const table = document.createElement("table");
  table.className = "china-component-table";
  const head = document.createElement("thead");
  const headerRow = document.createElement("tr");
  [text("Paper", "试卷"), text("Level", "阶段"), text("Component", "组件"), text("Paper title", "试卷名称")]
    .forEach((label) => headerRow.appendChild(create("th", "", label)));
  head.appendChild(headerRow);
  table.appendChild(head);
  const body = document.createElement("tbody");
  groupChinaRows(session).forEach((row) => {
    const tr = document.createElement("tr");
    [
      `Paper ${row.paper}`,
      isZh() ? row.levelZh || row.level : row.level,
      row.component,
      isZh() ? row.titleZh : row.title,
    ].forEach((value) => tr.appendChild(create("td", "", value)));
    body.appendChild(tr);
  });
  table.appendChild(body);
  target.appendChild(table);
}

function updateThresholds() {
  const thresholds = document.getElementById("chinaComponentThresholds");
  if (!thresholds.open) return;
  const subject = subjects.find((entry) => entry.code === state.code) || subjects[0];
  loadThresholds(subject, state.year, state.season);
}

function render() {
  const subjectSelect = document.getElementById("chinaComponentSubject");
  const yearSelect = document.getElementById("chinaComponentYear");
  const seasonSelect = document.getElementById("chinaComponentSeason");
  subjectSelect.replaceChildren(...subjects.map((subject) => {
    const option = create("option", "", `${subject.code} · ${isZh() ? subject.nameZh : subject.name} · ${subject.qualification}`);
    option.value = subject.code;
    return option;
  }));
  if (state.code) subjectSelect.value = state.code;
  state.code = subjectSelect.value;
  yearSelect.value = String(state.year);
  const seriesLabels = ["subjectSeasonJune", "subjectSeasonMarch", "subjectSeasonNovember"];
  [...seasonSelect.options].forEach((option, index) => { option.textContent = window.ALevelI18n.t(seriesLabels[index]); });
  seasonSelect.value = state.season;

  const subject = subjects.find((entry) => entry.code === state.code) || subjects[0];
  const session = getChinaComponentSession(state.code, state.year, state.season);
  document.getElementById("chinaComponentDialogTitle").textContent = text("China component quick lookup", "中国卷别快查");
  document.getElementById("closeChinaComponentGuide").setAttribute("aria-label", text("Close component lookup", "关闭卷别快查"));
  document.getElementById("chinaComponentDialogIntro").textContent = text(
    "Mainland China entry components for Cambridge IGCSE and Cambridge International AS & A Level. Confirm your components with your exam centre before registering.",
    "查询剑桥 IGCSE 和国际 AS & A Level 的中国大陆卷别。正式报名之前，请向考点确认所报组件。",
  );
  document.querySelector("#chinaComponentSubject").previousElementSibling.textContent = text("Subject", "科目");
  document.querySelector("#chinaComponentYear").previousElementSibling.textContent = text("Year", "年份");
  document.querySelector("#chinaComponentSeason").previousElementSibling.textContent = text("Series", "季节");
  document.getElementById("jumpToChinaThresholds").textContent = text("Grade threshold quick lookup", "分数线快查");
  document.getElementById("chinaComponentThresholdIntro").textContent = text(
    "Thresholds are grouped by subject, year and examination series. Raw component marks and weighted examination combinations use separate scales.",
    "分数线按科目、年份和考试季查询。单个组件原始分与考试组合加权分使用不同分数尺度。",
  );
  document.getElementById("chinaComponentThresholdsTitle").textContent = text(
    "China component grade thresholds",
    "中国组件等级分数线",
  );
  document.getElementById("chinaComponentStatus").textContent = [
    subject.code, isZh() ? subject.nameZh : subject.name, `${state.year} ${state.season}`, session?.zone,
  ].filter(Boolean).join(" · ");
  renderTable(session);
  document.getElementById("chinaComponentNote").textContent = session
    ? (isZh() ? session.noticeZh : session.notice)
    : "";
  updateThresholds();
}

function setup() {
  const buttons = [...document.querySelectorAll("#openChinaComponentGuide")];
  if (!buttons.length) return;
  const dialog = makeDialog();
  buttons.forEach((button) => {
    button.setAttribute("aria-haspopup", "dialog");
    button.addEventListener("click", () => {
      const code = button.dataset.subjectCode || knownSubject;
      if (code && subjects.some((subject) => subject.code === code)) state.code = code;
      document.getElementById("chinaComponentThresholds").open = false;
      render();
      dialog.showModal();
    });
  });
  window.addEventListener("alevel:languagechange", () => { if (dialog.open) render(); });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup, { once: true });
else setup();
