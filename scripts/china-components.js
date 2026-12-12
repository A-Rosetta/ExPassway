/**
 * Cambridge China mainland (administrative Zone 5) component reference.
 *
 * This is intentionally separate from the paper catalogue: it describes the
 * component numbers used when making an entry, while the catalogue describes
 * the files that are available for practice.
 */
const IGCSE_SCIENCE_PAPERS = Object.freeze({
  1: ["Multiple Choice", "选择题"],
  2: ["Multiple Choice", "选择题"],
  3: ["Theory", "理论题"],
  4: ["Theory", "理论题"],
  5: ["Practical Test", "实验考试"],
  6: ["Alternative to Practical", "实验替代笔试"],
});

const SUBJECTS = Object.freeze({
  "9700": {
    name: "Biology", nameZh: "生物", slug: "biology-9700", type: "science",
    paperNames: {
      1: ["Multiple Choice", "选择题"], 2: ["AS Structured Questions", "AS 结构化题"],
      3: ["Advanced Practical Skills", "高级实践技能"], 4: ["A2 Structured Questions", "A2 结构化题"],
      5: ["Planning, Analysis and Evaluation", "实验设计、分析与评价"],
    },
  },
  "9701": {
    name: "Chemistry", nameZh: "化学", slug: "chemistry-9701", type: "science",
    paperNames: {
      1: ["Multiple Choice", "选择题"], 2: ["AS Structured Questions", "AS 结构化题"],
      3: ["Advanced Practical Skills", "高级实践技能"], 4: ["A2 Structured Questions", "A2 结构化题"],
      5: ["Planning, Analysis and Evaluation", "实验设计、分析与评价"],
    },
  },
  "9702": {
    name: "Physics", nameZh: "物理", slug: "physics-9702", type: "science",
    paperNames: {
      1: ["Multiple Choice", "选择题"], 2: ["AS Structured Questions", "AS 结构化题"],
      3: ["Advanced Practical Skills", "高级实践技能"], 4: ["A2 Structured Questions", "A2 结构化题"],
      5: ["Planning, Analysis and Evaluation", "实验设计、分析与评价"],
    },
  },
  "9708": {
    name: "Economics", nameZh: "经济学", slug: "economics-9708", type: "economics",
    paperNames: {
      1: ["Multiple Choice", "选择题"], 2: ["AS Data Response", "AS 数据响应题"],
      3: ["A2 Multiple Choice", "A2 选择题"], 4: ["A2 Data Response", "A2 数据响应题"],
    },
  },
  "9696": {
    name: "Geography", nameZh: "地理", slug: "geography-9696", type: "geography",
    paperNames: {
      1: ["Core Physical Geography", "核心自然地理"], 2: ["Core Human Geography", "核心人文地理"],
      3: ["Advanced Physical Geography", "高级自然地理"], 4: ["Advanced Human Geography", "高级人文地理"],
    },
  },
  "9618": {
    name: "Computer Science", nameZh: "计算机科学", slug: "computer-science-9618", type: "computer",
    paperNames: {
      1: ["Theory Fundamentals", "理论基础"], 2: ["Fundamental Problem-solving and Programming", "基础问题解决与编程"],
      3: ["Advanced Theory", "高级理论"], 4: ["Advanced Problem-solving and Programming", "高级问题解决与编程"],
    },
  },
  "0610": {
    name: "Biology", nameZh: "生物", slug: "biology-0610", type: "igcse-science",
    paperNames: IGCSE_SCIENCE_PAPERS,
  },
  "0620": {
    name: "Chemistry", nameZh: "化学", slug: "chemistry-0620", type: "igcse-science",
    paperNames: IGCSE_SCIENCE_PAPERS,
  },
  "0625": {
    name: "Physics", nameZh: "物理", slug: "physics-0625", type: "igcse-science",
    paperNames: IGCSE_SCIENCE_PAPERS,
  },
  "0654": {
    name: "Co-ordinated Sciences", nameZh: "协调科学", slug: "coordinated-sciences-0654", type: "igcse-science",
    paperNames: IGCSE_SCIENCE_PAPERS,
  },
  "0455": {
    name: "Economics", nameZh: "经济", slug: "economics-0455", type: "igcse-economics",
    paperNames: { 1: ["Multiple Choice", "选择题"], 2: ["Structured Questions", "结构化题"] },
  },
});

const IGCSE_SCIENCE_COMPONENTS = ["12", "22", "32", "42", "52", "62"];

const COMPONENTS = Object.freeze({
  "9700": { 2024: ["12", "22", "33", "34", "42", "52"], 2025: ["14", "24", "37", "38", "44", "54"], 2026: ["14", "24", "37", "38", "44", "54"] },
  "9701": { 2024: ["12", "22", "33", "34", "42", "52"], 2025: ["14", "24", "37", "38", "44", "54"], 2026: ["14", "24", "37", "38", "44", "54"] },
  "9702": { 2024: ["12", "22", "33", "34", "42", "52"], 2025: ["14", "24", "37", "38", "44", "54"], 2026: ["14", "24", "37", "38", "44", "54"] },
  "9708": { 2024: ["12", "22", "32", "42"], 2025: ["14", "24", "34", "44"], 2026: ["14", "24", "34", "44"] },
  "9696": { 2024: ["12", "22", "32", "42"], 2025: ["12", "22", "32", "42"], 2026: ["12", "22", "32", "42"] },
  "9618": { 2024: ["13", "23", "33", "43"], 2025: ["13", "23", "33", "43"], 2026: ["13", "23", "33", "43"] },
  "0610": { 2024: IGCSE_SCIENCE_COMPONENTS, 2025: IGCSE_SCIENCE_COMPONENTS, 2026: IGCSE_SCIENCE_COMPONENTS },
  "0620": { 2024: IGCSE_SCIENCE_COMPONENTS, 2025: IGCSE_SCIENCE_COMPONENTS, 2026: IGCSE_SCIENCE_COMPONENTS },
  "0625": { 2024: IGCSE_SCIENCE_COMPONENTS, 2025: IGCSE_SCIENCE_COMPONENTS, 2026: IGCSE_SCIENCE_COMPONENTS },
  "0654": { 2024: IGCSE_SCIENCE_COMPONENTS, 2025: IGCSE_SCIENCE_COMPONENTS, 2026: IGCSE_SCIENCE_COMPONENTS },
  "0455": { 2024: ["12", "22"], 2025: ["12", "22"], 2026: ["12", "22"] },
});

function paperNumber(component) {
  return Number.parseInt(String(component).slice(0, 1), 10);
}

function qualification(subject) {
  return subject.type.startsWith("igcse-") ? "IGCSE" : "AS & A Level";
}

function levelForPaper(subject, paper) {
  if (subject.type === "igcse-science") {
    if (paper >= 5) return ["Core / Extended", "核心 / 拓展"];
    return paper % 2 === 1 ? ["Core", "核心"] : ["Extended", "拓展"];
  }
  if (subject.type === "igcse-economics") return ["IGCSE", "IGCSE"];
  const level = paper <= (subject.type === "science" ? 3 : 2) ? "AS" : "A2";
  return [level, level];
}

function sessionNotice(subject) {
  if (subject.type === "science") {
    return [
      "Paper 3 has alternative components (33/34 in 2024, 37/38 in 2025–2026). Take the component assigned by your exam centre.",
      "第 3 卷有替代组件（2024 年为 33/34，2025–2026 年为 37/38）。请按考点分配参加其中一套。",
    ];
  }
  if (subject.type === "igcse-science") {
    return [
      "The Core route uses Papers 1 and 3. The Extended route uses Papers 2 and 4. Both routes use either Paper 5 or Paper 6, according to your entry option.",
      "核心路线使用第 1 和第 3 卷，拓展路线使用第 2 和第 4 卷。两条路线均按报名选项参加第 5 或第 6 卷。",
    ];
  }
  return [
    "Check your entry option to see which of these components you will take.",
    "请查看报名选项，确认需要参加哪些组件。",
  ];
}

export function chinaSubjects() {
  return Object.entries(SUBJECTS).map(([code, subject]) => ({ code, ...subject, qualification: qualification(subject) }));
}

export function getChinaComponentSession(code, year, season = "May/June") {
  const subject = SUBJECTS[String(code)];
  const numericYear = Number(year);
  const components = season === "May/June" ? COMPONENTS[String(code)]?.[numericYear] : null;
  if (!subject || !components) return null;
  const rows = components.map((component) => {
    const paper = paperNumber(component);
    const [level, levelZh] = levelForPaper(subject, paper);
    return {
      component,
      paper,
      level,
      levelZh,
      title: subject.paperNames[paper]?.[0] || `Paper ${paper}`,
      titleZh: subject.paperNames[paper]?.[1] || `试卷 ${paper}`,
      alternative: (subject.type === "science" && paper === 3) || (subject.type === "igcse-science" && paper >= 5),
    };
  });
  const [notice, noticeZh] = sessionNotice(subject);
  const subjectQualification = qualification(subject);
  return {
    code: String(code),
    year: numericYear,
    season,
    name: subject.name,
    nameZh: subject.nameZh,
    slug: subject.slug,
    qualification: subjectQualification,
    rows,
    zone: "China mainland · administrative Zone 5",
    notice,
    noticeZh,
  };
}

export function groupChinaRows(session) {
  if (!session) return [];
  const groups = new Map();
  session.rows.forEach((row) => {
    const current = groups.get(row.paper) || { ...row, components: [] };
    current.components.push(row.component);
    current.alternative = current.alternative || row.alternative;
    groups.set(row.paper, current);
  });
  return [...groups.values()].map((row) => ({ ...row, component: row.components.join(" / ") }));
}
