import { IGCSE_SYLLABUS_TOPICS } from "./cambridge-syllabus-igcse.js";
import { A_LEVEL_SYLLABUS_TOPICS } from "./cambridge-syllabus-a-level.js";

const IGCSE_NAMES = {
  "0455": { name: "Economics", nameZh: "经济学" },
  "0610": { name: "Biology", nameZh: "生物" },
  "0620": { name: "Chemistry", nameZh: "化学" },
  "0625": { name: "Physics", nameZh: "物理" },
  "0654": { name: "Co-ordinated Sciences", nameZh: "协调科学" },
};

export function cambridgeSubjectSyllabus(code, examYear) {
  const source = IGCSE_SYLLABUS_TOPICS[code] || A_LEVEL_SYLLABUS_TOPICS[code] || {};
  const editions = Object.entries(source)
    .filter(([years]) => Number(years.split("–").at(-1)) >= examYear)
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([years, topics]) => ({ years, topics }));
  const igcse = IGCSE_NAMES[code];
  return { qualification: igcse ? "IGCSE" : "AS & A Level", igcse, editions };
}
