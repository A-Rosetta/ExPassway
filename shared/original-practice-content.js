import { originalQuestionMarks } from "./physics-0625-blueprint.js";
import { originalMockComponents } from "./original-practice-blueprint.js";

export const originalPracticeSubjects = Object.freeze({
  "0625": {
    code: "0625", qualification: "IGCSE", name: { en: "Physics", zh: "物理" },
    examYears: [2026, 2027, 2028], version: "2026-2028-v1",
  },
  "9618": {
    code: "9618", qualification: "AS & A Level", name: { en: "Computer Science", zh: "计算机科学" },
    examYears: [2027, 2028, 2029], version: "2027-2029-v1",
  },
});

export const ORIGINAL_PRACTICE_MAX_BYTES = 512 * 1024;

export function originalPracticeBankMaxBytes(code) {
  return Object.hasOwn(originalPracticeSubjects, code) ? 2 * 1024 * 1024 : ORIGINAL_PRACTICE_MAX_BYTES;
}

const SVG_TAGS = new Set(["svg", "g", "rect", "path", "circle", "line", "polyline", "polygon", "text", "title", "desc"]);

function invalid(path) {
  throw new Error(`Invalid original practice field: ${path}`);
}

function object(value, path) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) invalid(path);
  return value;
}

function string(value, path, max = 4000) {
  if (typeof value !== "string" || !value.trim() || value.length > max) invalid(path);
  return value;
}

function localized(value, path) {
  const { en, zh } = object(value, path);
  return { en: string(en, `${path}.en`), zh: string(zh, `${path}.zh`) };
}

function list(value, path, limit, map, min = 0) {
  if (!Array.isArray(value) || value.length < min || value.length > limit) invalid(path);
  return value.map((entry, index) => map(entry, `${path}[${index}]`));
}

function id(value, path, used) {
  if (typeof value !== "string" || !/^[a-z0-9][a-z0-9-]{0,95}$/.test(value) || used.has(value)) invalid(path);
  used.add(value);
  return value;
}

function publication({ approved, source }, path) {
  if (typeof approved !== "boolean") invalid(`${path}.approved`);
  return { approved, source: localized(source, `${path}.source`) };
}

function note(value, path) {
  const entry = object(value, path);
  return {
    ...publication(entry, path),
    concept: localized(entry.concept, `${path}.concept`),
    example: localized(entry.example, `${path}.example`),
    pitfall: localized(entry.pitfall, `${path}.pitfall`),
  };
}

function figure(value, path) {
  const { svg, alt } = object(value, path);
  const markup = string(svg, `${path}.svg`, 24000).trim();
  const tags = [...markup.matchAll(/<\/?([a-z][\w:-]*)\b/gi)];
  if (!markup.startsWith("<svg ") || !markup.endsWith("</svg>")
    || tags.some(([, tag]) => !SVG_TAGS.has(tag))
    || /<!|<\?|\b(?:on[\w-]+|href|style)\s*=|url\s*\(/i.test(markup)) {
    invalid(`${path}.svg`);
  }
  return { svg: markup, alt: localized(alt, `${path}.alt`) };
}

function table(value, path) {
  const table = object(value, path);
  const headers = list(table.headers, `${path}.headers`, 12, string, 1);
  const headersZh = list(table.headersZh, `${path}.headersZh`, headers.length, string, headers.length);
  const rows = list(table.rows, `${path}.rows`, 60, (row, rowPath) =>
    list(row, rowPath, headers.length, string, headers.length), 1);
  return { headers, headersZh, rows };
}

function question(value, path, subject, questionIds) {
  const entry = object(value, path);
  const questionId = id(entry.id, `${path}.id`, questionIds);
  if (!questionId.startsWith(`original-${subject}-`)) invalid(`${path}.id`);
  if (!["introductory", "intermediate", "advanced"].includes(entry.difficulty)) invalid(`${path}.difficulty`);
  const common = {
    id: questionId,
    ...publication(entry, path),
    difficulty: entry.difficulty,
    stem: localized(entry.stem, `${path}.stem`),
    ...(entry.figure != null ? { figure: figure(entry.figure, `${path}.figure`) } : {}),
  };
  if (entry.type === "mcq") {
    if (entry.marks !== 1 || !Number.isInteger(entry.correctIndex) || entry.correctIndex < 0 || entry.correctIndex > 3) invalid(path);
    return {
      ...common,
      type: "mcq",
      marks: 1,
      options: list(entry.options, `${path}.options`, 4, (value, optionPath) =>
        typeof value === "string" ? string(value, optionPath) : localized(value, optionPath), 4),
      correctIndex: entry.correctIndex,
      explanation: localized(entry.explanation, `${path}.explanation`),
    };
  }
  if (entry.type !== "structured") invalid(`${path}.type`);
  const partIds = new Set();
  const parts = list(entry.parts, `${path}.parts`, 20, (part, partPath) => {
    const fields = object(part, partPath);
    const language = fields.language;
    if (language !== undefined && !["sql", "pseudocode", "python"].includes(language)) invalid(`${partPath}.language`);
    return {
      id: id(fields.id, `${partPath}.id`, partIds),
      prompt: localized(fields.prompt, `${partPath}.prompt`),
      answer: localized(fields.answer, `${partPath}.answer`),
      criteria: list(fields.criteria, `${partPath}.criteria`, 20, localized, 1),
      ...(language ? { language } : {}),
      ...(fields.graph === true ? { graph: true } : {}),
    };
  }, 1);
  return {
    ...common,
    type: "structured",
    parts,
    ...(entry.table != null ? { table: table(entry.table, `${path}.table`) } : {}),
    ...(entry.code != null ? { code: string(entry.code, `${path}.code`) } : {}),
  };
}

function mockPaper(value, path, subjectCode, questionIds) {
  const entry = object(value, path);
  const component = originalMockComponents(subjectCode)[entry.number];
  const set = entry.set ?? 1;
  if (![1, 2, 3].includes(set)) invalid(`${path}.set`);
  if (!Number.isInteger(entry.number) || !component) invalid(`${path}.number`);
  const questions = list(entry.questions, `${path}.questions`, 40, (value, questionPath) => {
    const item = question(value, questionPath, subjectCode, questionIds);
    const topic = string(value.topic, `${questionPath}.topic`, 28);
    if (item.type !== component.type || !validMockTopic(subjectCode, entry.number, topic)) invalid(questionPath);
    return { ...item, topic };
  }, 1);
  if ((component.type === "mcq" && questions.length !== 40)
    || questions.reduce((marks, item) => marks + originalQuestionMarks(item), 0) !== component.marks) invalid(`${path}.marks`);
  return {
    set,
    number: entry.number,
    id: id(entry.id, `${path}.id`, new Set()),
    ...publication(entry, path),
    questions,
    ...(entry.instructions ? { instructions: typeof entry.instructions === "string"
      ? string(entry.instructions, `${path}.instructions`) : localized(entry.instructions, `${path}.instructions`) } : {}),
    ...(entry.supervisor ? { supervisor: string(entry.supervisor, `${path}.supervisor`, 9000) } : {}),
  };
}

function validMockTopic(subjectCode, number, topic) {
  if (subjectCode === "0625") return /^(?:[1-6](?:\.\d+)*|lab-[a-z]+)$/.test(topic);
  if (!/^(?:[1-9]|1\d|20)(?:\.\d+)*$/.test(topic)) return false;
  const chapter = Number(topic.split(".")[0]);
  const minimum = [1, 9, 13, 19][number - 1];
  const maximum = [8, 12, 20, 20][number - 1];
  return chapter >= minimum && chapter <= maximum;
}

export function normalizeOriginalPracticeBank(raw, subjectCode) {
  const subject = Object.hasOwn(originalPracticeSubjects, subjectCode) ? originalPracticeSubjects[subjectCode] : null;
  const bank = object(raw, "bank");
  if (!subject || bank.schemaVersion !== 1 || bank.code !== subject.code || bank.version !== subject.version) {
    invalid("bank subject or version");
  }
  const topicIds = new Set();
  const questionIds = new Set();
  const topics = list(bank.topics, "topics", 100, (entry, path) => {
    const topic = object(entry, path);
    const sectionCode = string(topic.sectionCode, `${path}.sectionCode`, 18);
    if (!/^\d+(?:\.\d+)*$/.test(sectionCode)) invalid(`${path}.sectionCode`);
    const revision = topic.note == null ? null : note(topic.note, `${path}.note`);
    const questions = list(topic.questions, `${path}.questions`, 100, (value, questionPath) =>
      question(value, questionPath, subjectCode, questionIds));
    const paperType = topic.paperType;
    if (paperType !== undefined) {
      if (!["theory", "practical"].includes(paperType) || !revision) invalid(`${path}.paperType`);
      const choiceCount = questions.filter(({ type }) => type === "mcq").length;
      const writtenCount = questions.length - choiceCount;
      const validCount = subjectCode === "9618" ? choiceCount === 0 && writtenCount === 10 : paperType === "theory"
        ? (choiceCount === 40 && writtenCount === 5) || (choiceCount === 50 && writtenCount === 10)
        : choiceCount === 0 && [5, 10].includes(writtenCount);
      if (!validCount) invalid(`${path}.questions`);
    }
    return {
      id: id(topic.id, `${path}.id`, topicIds),
      sectionCode,
      title: localized(topic.title, `${path}.title`),
      note: revision,
      questions,
      ...(paperType && { paperType }),
    };
  });
  if (bank.mockPapers == null) return { schemaVersion: 1, code: subject.code, version: subject.version, topics };
  const maxPapers = Object.keys(originalMockComponents(subjectCode)).length * 3;
  const mockPapers = list(bank.mockPapers, "mockPapers", maxPapers, (entry, path) => mockPaper(entry, path, subjectCode, questionIds));
  if (new Set(mockPapers.map(({ number, set }) => `${set}/${number}`)).size !== mockPapers.length
    || new Set(mockPapers.map(({ id }) => id)).size !== mockPapers.length) invalid("mockPapers identities");
  const normalizeStem = (text) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const practiceStems = new Set(topics.filter((topic) => topic.paperType)
    .flatMap((topic) => topic.questions.flatMap(({ stem }) => [normalizeStem(stem.en), normalizeStem(stem.zh)])));
  for (const { questions } of mockPapers) {
    if (questions.some(({ stem }) => [normalizeStem(stem.en), normalizeStem(stem.zh)].some((text) => text && practiceStems.has(text)))) {
      invalid("mockPapers reuses a topic paper question");
    }
  }
  return { schemaVersion: 1, code: subject.code, version: subject.version, topics, mockPapers };
}
