import { loadPublishedOriginalPapers } from "./original-practice-api.js";
import { originalPracticeSubjects } from "../shared/original-practice-content.js";

function assessedQuestions(paper, fields, marks) {
  const isIndividual = Boolean(paper.sectionCode && (!paper.paperType || Object.keys(marks).some((key) => key.startsWith("checked/"))));
  return paper.questions.flatMap((question) => {
    if (isIndividual && marks[`checked/${question.id}`] !== true) return [];
    const topic = question.topic || paper.sectionCode || "";
    if (question.type === "mcq") {
      const selected = fields[question.id];
      if (!Number.isInteger(selected) || selected < 0 || selected >= question.options.length) return [];
      return [{ id: question.id, topic, stem: question.stem, selected, answer: question.correctIndex,
        correct: Number(selected === question.correctIndex), total: 1, selfAssessed: false }];
    }
    return question.parts.flatMap((part) => {
      const id = `${question.id}/${part.id}`;
      const assessed = part.criteria.map((_, index) => marks[`${id}/${index}`]).filter((mark) => typeof mark === "boolean");
      return assessed.length ? [{ id, topic, stem: part.prompt, correct: assessed.filter(Boolean).length,
        total: assessed.length, selfAssessed: true }] : [];
    });
  });
}

export async function readOriginalLearningHistory(env, userId, subjectCode) {
  if (!Object.hasOwn(originalPracticeSubjects, subjectCode) || !env.PRIVATE_IMPORTS_BUCKET) return { sessions: [], notebook: [] };
  const { results } = await env.DB.prepare(`
    WITH submitted AS (
      SELECT paper_id, updated_at, CASE WHEN json_extract(snapshot, '$.attempt.finished') = 1
        THEN json_extract(snapshot, '$.attempt') ELSE json_extract(snapshot, '$.previous') END AS attempt
      FROM original_practice_attempts WHERE user_id = ? AND subject_code = ?
    )
    SELECT paper_id, updated_at,
      (SELECT json_group_object(key, value) FROM json_each(attempt, '$.fields') WHERE type = 'integer') AS choices,
      (SELECT json_group_object(key, json(CASE type WHEN 'true' THEN 'true' ELSE 'false' END))
         FROM json_each(attempt, '$.marks') WHERE type IN ('true', 'false')) AS marks
    FROM submitted WHERE json_extract(attempt, '$.finished') = 1
    ORDER BY updated_at DESC
  `).bind(userId, subjectCode).all();
  if (!results.length) return { sessions: [], notebook: [] };

  const papers = new Map((await loadPublishedOriginalPapers(env.PRIVATE_IMPORTS_BUCKET, subjectCode)).map((paper) => [paper.id, paper]));
  const subject = originalPracticeSubjects[subjectCode];
  const subjectName = `${subject.qualification} ${subject.name.en}`;
  const sessions = [];
  const notebook = [];
  for (const row of results) {
    const paper = papers.get(row.paper_id);
    if (!paper) continue;
    const originalRoute = paper.number ? { mock: paper.number, set: paper.set } : { topic: paper.id };
    const questions = assessedQuestions(paper, JSON.parse(row.choices), JSON.parse(row.marks));
    if (!questions.length) continue;
    const wrongLog = new Map();
    let correct = 0;
    let total = 0;
    let selfAssessed = false;
    for (const question of questions) {
      const wrong = question.total - question.correct;
      correct += question.correct;
      total += question.total;
      selfAssessed ||= question.selfAssessed;
      const topic = question.topic || "Unclassified";
      const existing = wrongLog.get(topic) || { topic, correct: 0, wrong: 0 };
      existing.correct += question.correct;
      existing.wrong += wrong;
      wrongLog.set(topic, existing);
      if (wrong) notebook.push({
        id: `original:${paper.id}:${question.id}`, subjectCode, subject: subjectName, topic, paper: paper.id, paperTitle: paper.title,
        originalPractice: true, selfAssessed: question.selfAssessed, stem: question.stem,
        assessment: { earned: question.correct, total: question.total, selected: question.selected, answer: question.answer },
        wrongCount: 1, lastWrongAt: row.updated_at, mastered: false,
        originalRoute,
      });
    }
    sessions.push({
      paperId: paper.id, selection: { subject: subjectName, subjectCode }, status: "submitted",
      createdAt: row.updated_at, submittedAt: row.updated_at, originalPractice: true, selfAssessed,
      originalRoute, paperTitle: paper.title,
      result: { correct, total, accuracy: (correct / total) * 100 }, wrongLog: [...wrongLog.values()],
    });
  }
  return { sessions, notebook };
}
