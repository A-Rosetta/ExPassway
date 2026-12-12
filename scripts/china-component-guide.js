import {
  CHINA_COMPONENT_SOURCES,
  chinaSubjects,
  getChinaComponentSession,
  groupChinaRows,
} from "./china-components.js";
import { cambridgeSubjectResources } from "../shared/cambridge-subject-resources.js";

const subjects = chinaSubjects();
const isZh = () => window.ALevelI18n?.getLanguage?.() === "zh-CN";
const text = (en, zh) => isZh() ? zh : en;
const query = new URLSearchParams(window.location.search);
const pageSubject = query.get("subject");
const knownSubject = subjects.some((subject) => subject.code === pageSubject) ? pageSubject : "";
const state = { code: knownSubject, year: 2026, season: "May/June", thresholdRequest: 0 };
const publishedThresholdIndexes = {
  "February/March": { month: "march", years: [2024, 2025, 2026] },
  "October/November": { month: "november", years: [2024, 2025] },
};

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
  [2026, 2025, 2024].forEach((year) => {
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
  ["May/June", "February/March", "October/November"].forEach((season) => {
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
  const sources = create("div", "china-component-sources");
  sources.id = "chinaComponentSources";
  const thresholdShortcut = create("button", "btn-secondary china-component-threshold-shortcut");
  thresholdShortcut.type = "button";
  thresholdShortcut.id = "jumpToChinaThresholds";
  thresholdShortcut.setAttribute("aria-controls", "chinaComponentThresholds");
  const thresholds = create("section", "china-component-thresholds");
  thresholds.id = "chinaComponentThresholds";
  thresholds.setAttribute("aria-labelledby", "chinaComponentThresholdsTitle");
  const thresholdHeading = create("h3");
  thresholdHeading.id = "chinaComponentThresholdsTitle";
  thresholdHeading.tabIndex = -1;
  thresholdShortcut.addEventListener("click", () => {
    thresholdHeading.focus({ preventScroll: true });
    thresholdHeading.scrollIntoView({ block: "start" });
  });
  const thresholdIntro = create("p", "china-component-threshold-intro");
  thresholdIntro.id = "chinaComponentThresholdIntro";
  const thresholdStatus = create("p", "china-component-threshold-status");
  thresholdStatus.id = "chinaComponentThresholdStatus";
  thresholdStatus.setAttribute("role", "status");
  thresholdStatus.setAttribute("aria-live", "polite");
  const thresholdTables = create("div", "china-component-threshold-tables");
  thresholdTables.id = "chinaComponentThresholdTables";
  thresholdTables.setAttribute("aria-busy", "false");
  const thresholdNotes = create("div", "china-component-threshold-notes");
  thresholdNotes.id = "chinaComponentThresholdNotes";
  const thresholdSources = create("div", "china-component-threshold-sources");
  thresholdSources.id = "chinaComponentThresholdSources";
  thresholds.append(thresholdHeading, thresholdIntro, thresholdSources, thresholdStatus, thresholdTables, thresholdNotes);
  shell.append(header, intro, controls, thresholdShortcut, status, tableWrap, note, thresholds, sources);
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

function renderThresholdTable(title, firstColumn, rows, grades) {
  const section = create("section", "china-component-threshold-group");
  section.appendChild(create("h4", "", title));
  const wrap = create("div", "china-component-table-wrap china-component-threshold-table-wrap");
  wrap.tabIndex = 0;
  wrap.setAttribute("role", "region");
  wrap.setAttribute("aria-label", title);
  const table = document.createElement("table");
  table.className = "china-component-table china-component-threshold-table";
  const head = document.createElement("thead");
  const headerRow = document.createElement("tr");
  [
    firstColumn,
    text("Maximum", "满分"),
    ...grades,
  ].forEach((label) => headerRow.appendChild(create("th", "", label)));
  head.appendChild(headerRow);
  table.appendChild(head);
  const body = document.createElement("tbody");
  rows.forEach((row) => {
    const tr = document.createElement("tr");
    const label = row.component || `${row.option ? `${row.option} · ` : ""}${Array.isArray(row.components) ? row.components.join(" + ") : ""}`;
    [label || "—", row.maxMarks ?? "—", ...grades.map((grade) => row.grades?.[grade] ?? "—")]
      .forEach((value) => tr.appendChild(create("td", "", String(value))));
    body.appendChild(tr);
  });
  table.appendChild(body);
  wrap.appendChild(table);
  section.appendChild(wrap);
  return section;
}

function renderThresholdSources(data) {
  const target = document.getElementById("chinaComponentThresholdSources");
  target.replaceChildren();
  const sources = [
    data.sourceUrl && { label: text("Official grade threshold PDF", "官方等级分数线 PDF"), url: data.sourceUrl },
    data.sourcePage && { label: text("Official grade threshold tables", "官方等级分数线目录"), url: data.sourcePage },
  ];
  const seen = new Set();
  sources.filter(Boolean).forEach((source) => {
    let url;
    try { url = new URL(source.url); } catch { return; }
    if (url.protocol !== "https:" || seen.has(url.href)) return;
    seen.add(url.href);
    const link = create("a", "btn-secondary", source.label);
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    target.appendChild(link);
  });
}

function renderThresholdData(data, subject) {
  const status = document.getElementById("chinaComponentThresholdStatus");
  const tables = document.getElementById("chinaComponentThresholdTables");
  const notes = document.getElementById("chinaComponentThresholdNotes");
  tables.replaceChildren();
  notes.replaceChildren();

  if (!data?.available) {
    status.textContent = text(
      "No inline table is available for this selection. Check the official Cambridge source above.",
      "此选择暂无站内分数线表格，可打开上方的剑桥官方资料查询。",
    );
    return;
  }

  const componentRows = Array.isArray(data.componentThresholds) ? data.componentThresholds : [];
  const optionRows = Array.isArray(data.optionThresholds) ? data.optionThresholds : [];
  if (!componentRows.length && !optionRows.length) {
    status.textContent = text(
      "No threshold rows are available for this examination series.",
      "该考试季暂无可显示的分数线表格。",
    );
    return;
  }

  const grades = ["A*", "A", "B", "C", "D", "E"];
  if (subject.qualification === "IGCSE") grades.push("F", "G");
  const labels = subject.code === "0654" ? grades.map((grade) => grade + grade) : grades;
  status.textContent = `${data.year} ${data.season} · ${text("verified threshold data", "已核实的分数线数据")}`;
  if (componentRows.length) {
    tables.appendChild(renderThresholdTable(text("Individual components (raw marks)", "单个组件（原始分）"), text("Component", "组件"), componentRows, labels.slice(1)));
  }
  if (optionRows.length) {
    tables.appendChild(renderThresholdTable(text("Examination combinations (weighted marks)", "考试组合（加权分）"), text("Option / components", "选项 / 组件"), optionRows, labels));
  }
  const localizedNotes = isZh()
    ? [
      data.displayNote && "单个组件分数线按原始分计；考纲组合按加权分计。单个组件和 AS Level 不设 A*。请核对具体组件和评估路线，不应推导通用分数线。",
      data.carryForwardNote && "分阶段组合保留原有 carry-forward 组件代码。没有考生报名选项或 carry-forward 记录支持时，不会自动将其认定为中国大陆组合。",
    ]
    : [data.displayNote, data.carryForwardNote];
  localizedNotes.filter(Boolean).forEach((note) => {
    notes.appendChild(create("p", "", note));
  });
}

async function loadThresholds(subject, year, season) {
  const request = ++state.thresholdRequest;
  const target = document.getElementById("chinaComponentThresholdTables");
  const status = document.getElementById("chinaComponentThresholdStatus");
  const notes = document.getElementById("chinaComponentThresholdNotes");
  target.replaceChildren();
  target.setAttribute("aria-busy", "true");
  notes.replaceChildren();
  const references = cambridgeSubjectResources(subject.code);
  const seriesIndex = publishedThresholdIndexes[season];
  const seriesPath = seriesIndex?.years.includes(year) ? `${seriesIndex.month}-${year}/` : "";
  const officialSource = {
    sourceUrl: season === "May/June" ? references?.juneThresholds.find((entry) => entry.year === year)?.url : undefined,
    sourcePage: references ? `${references.thresholdPage}${seriesPath}` : undefined,
  };
  renderThresholdSources(officialSource);
  status.textContent = text("Loading verified threshold data…", "正在加载已核实的分数线数据…");
  try {
    const data = await window.ALevelApi?.getChinaComponentThresholds?.(subject.code, year, season);
    if (request !== state.thresholdRequest) return;
    renderThresholdSources({
      sourceUrl: officialSource.sourceUrl || data?.sourceUrl,
      sourcePage: officialSource.sourcePage || data?.sourcePage,
    });
    renderThresholdData(data, subject);
  } catch {
    if (request !== state.thresholdRequest) return;
    status.textContent = text(
      "The inline table could not be loaded. Check the official Cambridge source above.",
      "站内分数线表格加载失败，可打开上方的剑桥官方资料查询。",
    );
  } finally {
    if (request === state.thresholdRequest) target.setAttribute("aria-busy", "false");
  }
}

function renderSources() {
  const target = document.getElementById("chinaComponentSources");
  target.replaceChildren(create("h3", "", text("Sources", "来源")));
  const list = create("ul", "china-component-source-list");
  CHINA_COMPONENT_SOURCES.forEach((source) => {
    const item = create("li");
    const link = create("a", "", isZh() ? source.labelZh : source.label);
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    item.appendChild(link);
    item.appendChild(create("span", "china-component-source-note", isZh() ? source.noteZh : source.note));
    list.appendChild(item);
  });
  target.appendChild(list);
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
  renderSources();
  loadThresholds(subject, state.year, state.season);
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
      render();
      dialog.showModal();
    });
  });
  window.addEventListener("alevel:languagechange", () => { if (dialog.open) render(); });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup, { once: true });
else setup();
