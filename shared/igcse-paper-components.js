import { PHYSICS_MOCK_COMPONENTS } from "./physics-0625-blueprint.js";

const science = Object.values(PHYSICS_MOCK_COMPONENTS).map(({ number, title, minutes, marks, type }) => ({
  paperNumber: number,
  name: title.en,
  nameZh: title.zh,
  durationMinutes: minutes,
  totalMarks: marks,
  questionType: type,
  paperType: number === 5 ? "practical" : number === 6 ? "alternative-practical" : type,
}));

// The 0654 2025–2027 and 2028–2029 editions share this assessment structure.
const coordinatedSciences = science.map((paper) => {
  if (paper.paperNumber < 3) return paper;
  return {
    ...paper,
    durationMinutes: paper.paperNumber === 6 ? 90 : 120,
    totalMarks: paper.paperNumber <= 4 ? 120 : 60,
  };
});

const economics = [
  { paperNumber: 1, name: "Multiple Choice", nameZh: "选择题", durationMinutes: 60, totalMarks: 40, paperType: "mcq" },
  { paperNumber: 2, name: "Structured Questions", nameZh: "结构题", durationMinutes: 120, totalMarks: 80, paperType: "structured" },
];

export const IGCSE_PAPER_COMPONENTS = Object.freeze({
  "0455": economics,
  "0610": science,
  "0620": science,
  "0625": science,
  "0654": coordinatedSciences,
});
