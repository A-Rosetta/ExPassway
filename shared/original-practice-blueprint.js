import { PHYSICS_MOCK_COMPONENTS } from "./physics-0625-blueprint.js";

export const COMPUTING_MOCK_COMPONENTS = Object.freeze({
  1: { number: 1, tier: "as", type: "structured", minutes: 90, marks: 75, title: { en: "Theory Fundamentals", zh: "理论基础" } },
  2: { number: 2, tier: "as", type: "structured", minutes: 120, marks: 75, title: { en: "Problem-solving and Programming Skills", zh: "问题求解与编程技能" } },
  3: { number: 3, tier: "a-level", type: "structured", minutes: 90, marks: 75, title: { en: "Advanced Theory", zh: "高级理论" } },
  4: { number: 4, tier: "practical", type: "structured", minutes: 150, marks: 75, title: { en: "Practical Programming", zh: "上机编程" } },
});

const components = { "0625": PHYSICS_MOCK_COMPONENTS, "9618": COMPUTING_MOCK_COMPONENTS };

export function originalMockComponents(code) {
  return Object.hasOwn(components, code) ? components[code] : {};
}
