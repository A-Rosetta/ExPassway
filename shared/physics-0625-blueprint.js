export const PHYSICS_TOPIC_GROUPS = Object.freeze([
  { code: "1", title: { en: "Motion, forces and energy", zh: "运动、力与能量" } },
  { code: "2", title: { en: "Thermal physics", zh: "热学" } },
  { code: "3", title: { en: "Waves", zh: "波" } },
  { code: "4", title: { en: "Electricity and magnetism", zh: "电与磁" } },
  { code: "5", title: { en: "Nuclear physics", zh: "核物理" } },
  { code: "6", title: { en: "Space physics", zh: "空间物理" } },
]);

export const PHYSICS_MOCK_COMPONENTS = Object.freeze({
  1: { number: 1, tier: "core", type: "mcq", minutes: 45, marks: 40, title: { en: "Multiple Choice (Core)", zh: "选择题（核心）" } },
  2: { number: 2, tier: "extended", type: "mcq", minutes: 45, marks: 40, title: { en: "Multiple Choice (Extended)", zh: "选择题（扩展）" } },
  3: { number: 3, tier: "core", type: "structured", minutes: 75, marks: 80, title: { en: "Theory (Core)", zh: "理论卷（核心）" } },
  4: { number: 4, tier: "extended", type: "structured", minutes: 75, marks: 80, title: { en: "Theory (Extended)", zh: "理论卷（扩展）" } },
  5: { number: 5, tier: "practical", type: "structured", minutes: 75, marks: 40, title: { en: "Practical Test", zh: "实验操作卷" } },
  6: { number: 6, tier: "practical", type: "structured", minutes: 60, marks: 40, title: { en: "Alternative to Practical", zh: "实验替代卷" } },
});

export function originalQuestionMarks(question) {
  return question.type === "mcq" ? question.marks : question.parts.reduce((total, part) => total + part.criteria.length, 0);
}
