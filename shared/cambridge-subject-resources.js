import { IGCSE_SYLLABUS_TOPICS } from "./cambridge-syllabus-igcse.js";
import { A_LEVEL_SYLLABUS_TOPICS } from "./cambridge-syllabus-a-level.js";

const IGCSE_NAMES = {
  "0455": { name: "Economics", nameZh: "经济学" },
  "0610": { name: "Biology", nameZh: "生物" },
  "0620": { name: "Chemistry", nameZh: "化学" },
  "0625": { name: "Physics", nameZh: "物理" },
  "0654": { name: "Co-ordinated Sciences", nameZh: "协调科学" },
};

const sciencePaperRoute = {
  en: "Core candidates take Papers 1 and 3. Extended candidates take Papers 2 and 4. Both routes choose either Paper 5 or Paper 6. Paper 5 requires a supervised laboratory.",
  zh: "核心路线考 Paper 1 和 3，扩展路线考 Paper 2 和 4。两条路线都须在 Paper 5 和 6 中选一卷。Paper 5 须在实验室监考下完成。",
};

export const CAMBRIDGE_PAPER_ROUTES = Object.freeze({
  "0610": sciencePaperRoute,
  "0620": sciencePaperRoute,
  "0625": sciencePaperRoute,
  "0654": sciencePaperRoute,
  "9618": {
    en: "AS Level candidates take Papers 1 and 2. The full A Level covers all four papers, including the staged route where eligible. Paper 4 is a supervised programming exam on an exam-centre computer.",
    zh: "AS Level 考 Paper 1 和 2。完整 A Level 涵盖全部四卷，也可按规定分两阶段报考。Paper 4 是在考点电脑上完成的监考编程考试。",
  },
});

export function cambridgeSubjectSyllabus(code, examYear) {
  const source = IGCSE_SYLLABUS_TOPICS[code] || A_LEVEL_SYLLABUS_TOPICS[code] || {};
  const editions = Object.entries(source)
    .filter(([years]) => Number(years.split("–").at(-1)) >= examYear)
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([years, topics]) => ({ years, topics }));
  const igcse = IGCSE_NAMES[code];
  return { qualification: igcse ? "IGCSE" : "AS & A Level", igcse, editions };
}
