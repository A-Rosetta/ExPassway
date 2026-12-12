export const thresholdYears = [2026, 2025, 2024];
export const thresholdSeasons = ["May/June", "February/March", "October/November"];

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content != null) node.textContent = content;
  return node;
}

function thresholdTable(title, firstColumn, rows, grades, maximumLabel) {
  const section = element("section", "china-component-threshold-group");
  section.appendChild(element("h4", "", title));
  const wrap = element("div", "china-component-table-wrap china-component-threshold-table-wrap");
  wrap.tabIndex = 0;
  wrap.setAttribute("role", "region");
  wrap.setAttribute("aria-label", title);
  const table = element("table", "china-component-table china-component-threshold-table");
  const headings = table.createTHead().insertRow();
  [firstColumn, maximumLabel, ...grades].forEach((label) => {
    const heading = element("th", "", label);
    heading.scope = "col";
    headings.appendChild(heading);
  });
  const body = table.createTBody();
  rows.forEach((row) => {
    const tr = body.insertRow();
    const label = row.component || [row.option, row.components?.join(" + ")].filter(Boolean).join(" · ");
    const heading = element("th", "", label || "—");
    heading.scope = "row";
    tr.appendChild(heading);
    [row.maxMarks, ...grades.map((grade) => row.grades?.[grade])]
      .forEach((value) => tr.insertCell().textContent = value ?? "—");
  });
  wrap.appendChild(table);
  section.appendChild(wrap);
  return section;
}

export function createThresholdLookup(target, { allRegions = false } = {}) {
  const status = element("p", "china-component-threshold-status");
  status.setAttribute("role", "status");
  const tables = element("div", "china-component-threshold-tables");
  const notes = element("div", "china-component-threshold-notes");
  target.append(status, tables, notes);
  const thresholdRequests = new Map();
  let request = 0;

  return async (subject, year, season) => {
    const current = ++request;
    const { getLanguage, t } = window.ALevelI18n;
    tables.replaceChildren();
    notes.replaceChildren();
    tables.setAttribute("aria-busy", "true");
    status.textContent = t("subjectThresholdsLoading");

    try {
      const key = `${subject.code}/${year}/${season}`;
      if (!thresholdRequests.has(key)) {
        const api = window.ALevelApi;
        const getThresholds = allRegions ? api.getGradeThresholds : api.getChinaComponentThresholds;
        const loading = getThresholds.call(api, subject.code, year, season).catch((error) => {
          thresholdRequests.delete(key);
          throw error;
        });
        thresholdRequests.set(key, loading);
      }
      const data = await thresholdRequests.get(key);
      if (current !== request) return;
      const componentRows = data?.componentThresholds || [];
      const optionRows = data?.optionThresholds || [];
      if (!data?.available || (!componentRows.length && !optionRows.length)) {
        status.textContent = t("subjectThresholdsUnpublished");
        return;
      }

      status.textContent = "";
      const grades = subject.qualification === "IGCSE" ? ["A*", "A", "B", "C", "D", "E", "F", "G"] : ["A*", "A", "B", "C", "D", "E"];
      const labels = subject.code === "0654" ? grades.map((grade) => grade.repeat(2)) : grades;
      const maximum = t("subjectThresholdMaximum");
      if (componentRows.length) {
        tables.appendChild(thresholdTable(t("subjectComponentThresholds"), t("subjectThresholdComponent"), componentRows, labels.slice(1), maximum));
      }
      if (optionRows.length) {
        tables.appendChild(thresholdTable(t("subjectOptionThresholds"), t("subjectThresholdCombination"), optionRows, labels, maximum));
      }
      const localizedNotes = getLanguage() === "zh-CN"
        ? [data.displayNote && t("subjectThresholdBasis"), data.carryForwardNote && t("subjectThresholdCarryForward")]
        : [data.displayNote, data.carryForwardNote];
      notes.replaceChildren(...localizedNotes.filter(Boolean).map((note) => element("p", "", note)));
    } catch {
      if (current === request) status.textContent = t("subjectThresholdsFailed");
    } finally {
      if (current === request) tables.setAttribute("aria-busy", "false");
    }
  };
}
