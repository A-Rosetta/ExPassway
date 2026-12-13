import { createQuestionPaperPdf, createStudyNotesPdf, savePdf } from "./paper-export.js";
import { PHYSICS_TOPIC_GROUPS } from "../shared/physics-0625-blueprint.js";
import { originalMockComponents } from "../shared/original-practice-blueprint.js";
import { originalMockRequest, paperInstructions, renderOriginalMock, renderOriginalPaper } from "./physics-mock.js";
import { openPaperAttempt, paperSavePanel } from "./original-paper-attempts.js";

const AUTH_TOKEN_KEY = "alevel.authToken";
const paperAiResults = new WeakMap();

function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

function originalPracticeToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch (_error) {
    return null;
  }
}

export function mountOriginalPractice(root, { subjectCode: code, standalone = false } = {}) {
  const i18n = window.ALevelI18n;
  const review = new URLSearchParams(location.search).get("review") === "1";
  let chinese = i18n?.getLanguage() === "zh-CN";
  const practicePanel = root.closest('[role="tabpanel"]');
  const practiceActivity = new EventTarget();
  practiceActivity.active = !practicePanel?.hidden;
  function setActive(active) {
    if (practiceActivity.active === active) return;
    practiceActivity.active = active;
    practiceActivity.dispatchEvent(new Event("change"));
  }
  if (practicePanel) {
    new MutationObserver(() => setActive(!practicePanel.hidden))
      .observe(practicePanel, { attributes: true, attributeFilter: ["hidden"] });
  }
  const say = (en, zh) => chinese ? zh : en;
  const localized = (value) => typeof value === "string" ? value : say(value.en, value.zh);
  const element = (id) => root.querySelector(`#${CSS.escape(id)}`);
  root.classList.add("original-shell");
  if (!standalone) root.classList.add("original-shell--inline");

  const title = node(standalone ? "h1" : "h2");
  title.id = "originalTitle";
  title.tabIndex = -1;
  const meta = node("p", "practice-muted");
  meta.id = "originalMeta";
  const disclosure = node("p", "practice-intro");
  disclosure.id = "originalDisclosure";
  const copy = node("div");
  copy.append(title, meta, disclosure);
  const downloads = node("div", "original-pdf-actions");
  downloads.id = "originalDownloads";
  downloads.hidden = true;
  const heading = node("section", "original-heading");
  heading.setAttribute("aria-labelledby", title.id);
  heading.append(copy);
  if (!standalone) heading.classList.add("original-heading--screen-reader");
  const status = node("p", "practice-status");
  status.id = "originalStatus";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const reviewLink = node("a", "btn-secondary");
  reviewLink.id = "originalReviewLink";
  reviewLink.hidden = true;
  const mockList = node("section", "original-mock-papers");
  mockList.id = "originalMockPapers";
  mockList.hidden = true;
  const topicsNav = node("nav", "original-topic-index");
  topicsNav.id = "originalTopics";
  topicsNav.setAttribute("aria-label", "Topics");
  topicsNav.hidden = true;
  const content = node("div");
  content.id = "originalContent";
  root.replaceChildren(heading, status, reviewLink, mockList, topicsNav, content);

  function statusText(text, error = false) {
    status.textContent = text;
    status.classList.toggle("is-error", error);
    status.hidden = !text;
  }

  function routeHref({ mock = "", set = "", topic = "", hash = "" } = {}) {
    const url = new URL(location.href);
    url.searchParams.set("subject", code);
    if (!standalone) url.searchParams.set("view", "practice");
    for (const [key, value] of Object.entries({ mock, set, topic })) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    url.hash = hash;
    return url.pathname + url.search + url.hash;
  }

  async function offerEditorialPreview(signal) {
    const token = originalPracticeToken();
    if (!token) return;
    try {
      const response = await fetch("/api/auth/me", {
        signal,
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!response.ok) return;
      const { data } = await response.json();
      if (signal.aborted || data?.role !== "admin" || originalPracticeToken() !== token) return;
      const url = new URL(location.href);
      url.searchParams.set("review", "1");
      const link = element("originalReviewLink");
      link.href = url.href;
      link.textContent = say("Open editorial preview", "打开教研预览");
      link.hidden = false;
      window.addEventListener("storage", (event) => {
        if ((event.key === AUTH_TOKEN_KEY || event.key === null) && originalPracticeToken() !== token) {
          link.hidden = true;
          link.removeAttribute("href");
        }
      }, { signal });
    } catch (_error) {
      // An unverified session cannot show the preview link.
    }
  }

  function markLabel(marks) {
    return say(`${marks} ${marks === 1 ? "mark" : "marks"}`, `${marks} 分`);
  }

  function totalMarks(question) {
    return question.type === "mcq"
      ? question.marks
      : question.marks ?? question.parts.reduce((sum, part) => sum + (part.criteria?.length ?? part.marks ?? 0), 0);
  }

  function diagramUrl(figure) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(figure.svg)}`;
  }

  function tableHeaders(table) {
    return chinese ? table.headersZh : table.headers;
  }

  function renderTable(table) {
    const wrapper = node("div", "practice-table-wrap");
    const grid = node("table", "practice-table");
    const heading = grid.createTHead().insertRow();
    for (const title of tableHeaders(table)) {
      const cell = node("th", "", title);
      cell.scope = "col";
      heading.append(cell);
    }
    const body = grid.createTBody();
    for (const values of table.rows) {
      const row = body.insertRow();
      for (const text of values) row.insertCell().textContent = text;
    }
    wrapper.append(grid);
    return wrapper;
  }

  function renderNote(topic) {
    const panel = node("section", "original-note");
    panel.id = `note-${topic.id}`;
    const noteTitle = node("h3", "", say("Revision notes", "复习笔记"));
    noteTitle.id = `note-title-${topic.id}`;
    panel.setAttribute("aria-labelledby", noteTitle.id);
    panel.append(noteTitle, node("p", "", localized(topic.note.concept)));
    for (const [title, paragraph] of [
      [say("Worked example", "例题"), topic.note.example],
      [say("Watch for", "易错点"), topic.note.pitfall],
    ]) {
      const item = node("p");
      item.append(node("strong", "", title), " · ", localized(paragraph));
      panel.append(item);
    }
    if (review) {
      panel.append(node("p", "original-review-meta", editorialLabel(topic.note)));
    }
    return panel;
  }

  function editorialLabel(item) {
    const label = item.approved ? say("Approved", "已审核") : say("Draft", "草稿");
    return `${label} · ${localized(item.source)}`;
  }

  function renderMcq(form, question, reveal, progress) {
    const choices = node("fieldset", "practice-choice-options");
    choices.append(node("legend", "", say("Select one answer", "选择一个答案")));
    for (const [index, option] of question.options.entries()) {
      const item = node("label", "practice-choice-option");
      const input = node("input");
      input.type = "radio";
      input.name = "choice";
      input.value = index;
      input.required = true;
      input.checked = progress.attempt.fields[question.id] === index;
      input.addEventListener("change", () => {
        progress.attempt.fields[question.id] = index;
        progress.clearMarking();
      });
      item.append(input, `${String.fromCharCode(65 + index)}. ${localized(option)}`);
      choices.append(item);
    }
    form.append(choices);
    function showScore() {
      const selected = Number(new FormData(form).get("choice"));
      const correct = selected === question.correctIndex;
      const answer = localized(question.options[question.correctIndex]);
      const result = correct
        ? say("Correct · 1 / 1", "正确 · 1 / 1")
        : say(`Correct answer: ${answer} · 0 / 1`, `正确答案为 ${answer} · 0 / 1`);
      renderMcqMarking(reveal, question, result);
      reveal.hidden = false;
    }
    if (progress.checked) showScore();
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      progress.check();
      showScore();
    });
  }

  function renderMcqMarking(target, question, result) {
    target.replaceChildren(node("h4", "", result), node("p", "practice-grade-feedback", localized(question.explanation)));
  }

  function renderStructured(form, question, reveal, progress) {
    const answerFields = question.parts.map((part) => {
      const label = node("label", "practice-answer-part");
      label.append(node("strong", "practice-answer-label", `(${part.id}) ${markLabel(part.criteria.length)}`));
      label.append(node("span", "practice-content-text original-prompt", localized(part.prompt)));
      const answer = node("textarea");
      answer.required = true;
      answer.rows = part.language ? 5 : 3;
      answer.maxLength = 3000;
      const key = `${question.id}/${part.id}`;
      answer.value = progress.attempt.fields[key] ?? "";
      answer.addEventListener("input", () => {
        progress.attempt.fields[key] = answer.value;
        progress.clearMarking();
      });
      label.append(answer);
      form.append(label);
      return { partId: part.id, input: answer, graph: part.graph };
    });
    function showScore() {
      reveal.replaceChildren();
      const heading = node("h4", "", say("Compare your answers", "对照参考答案"));
      const summary = node("p", "practice-grade-feedback", say("Select each point your answer earns.", "勾选你的作答符合的给分点。"));
      const score = node("p", "practice-grade-feedback");
      score.setAttribute("aria-live", "polite");
      reveal.append(heading, summary, score);
      const markInputs = [];
      const updateScore = () => {
        const earned = markInputs.filter((input) => input.checked).length;
        score.textContent = say(`Self-assessed score: ${earned} / ${totalMarks(question)}`, `自评得分 ${earned} / ${totalMarks(question)}`);
      };
      renderStructuredMarking(reveal, question, (point, index, part) => {
        const label = node("label");
        const checkbox = node("input");
        checkbox.type = "checkbox";
        const markKey = `${question.id}/${part.id}/${index}`;
        checkbox.checked = progress.attempt.marks[markKey] === true;
        checkbox.addEventListener("change", () => {
          progress.attempt.marks[markKey] = checkbox.checked;
          progress.save();
          updateScore();
        });
        markInputs.push(checkbox);
        label.append(checkbox, node("span", "", point));
        return label;
      });
      updateScore();
      reveal.hidden = false;
    }
    if (progress.checked) showScore();
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      progress.check();
      showScore();
    });
    return answerFields;
  }

  function renderStructuredMarking(target, question, makeCheckbox) {
    for (const part of question.parts) {
      const section = node("section", "practice-part-feedback");
      section.append(node("h4", "", `(${part.id}) ${markLabel(part.criteria.length)}`));
      const answer = localized(part.answer);
      section.append(part.language
        ? node("pre", "practice-content-code", answer)
        : node("p", "practice-grade-feedback", answer));
      const points = part.criteria.map(localized);
      if (makeCheckbox) {
        const fields = node("fieldset", "original-rubric");
        fields.append(node("legend", "", say("Marking points", "给分点")),
          ...points.map((point, index) => makeCheckbox(point, index, part)));
        section.append(fields);
      } else {
        const list = node("ul");
        list.append(...points.map((point) => node("li", "", point)));
        section.append(node("h5", "", say("Marking points", "给分点")), list);
      }
      target.append(section);
    }
  }

  function aiFailureMessage(response, payload) {
    const { status } = response;
    if (status === 429) {
      const seconds = Number(response.headers.get("Retry-After") ?? payload?.error?.details?.retryAfterSeconds);
      return seconds > 0
        ? say(`Please wait ${Math.ceil(seconds)} seconds before another AI request.`, `请等待 ${Math.ceil(seconds)} 秒后再使用 AI。`)
        : say("Please wait before another AI request.", "请稍候再使用 AI。");
    }
    if (payload?.error?.code === "ORIGINAL_PAPER_NO_ANSWERS") {
      return say("Answer at least one question before requesting AI grading.", "请至少作答一题，再请求 AI 批改。");
    }
    if (status === 400) return say("The AI request is invalid. Check your answers and try again.", "AI 请求无效，请检查作答后重试。");
    if (status === 413) return say("The answers are too long to send for AI grading.", "作答内容过长，无法发送给 AI 批改。");
    if (status === 404) return say("This practice content is unavailable for AI feedback. Refresh the page and try again.", "这份练习暂无法使用 AI 反馈，请刷新页面后重试。");
    if (status === 502) return say("AI could not return usable feedback. Please try again.", "AI 返回的反馈无法使用，请重试。");
    if (status === 504) return say("The AI request timed out. Please try again.", "AI 请求超时，请重试。");
    if (status >= 500) return say("The AI service is busy or unavailable. Please try again shortly.", "AI 服务繁忙或暂不可用，请稍后重试。");
    return say("AI feedback could not be loaded. Please try again.", "未能加载 AI 反馈，请重试。");
  }

  function aiInvalidFeedback() {
    return say("AI returned incomplete feedback. Please try again.", "AI 返回的反馈不完整，请重试。");
  }

  function renderAiControls(question, { answerFields = [], mock } = {}) {
    const signal = routeController.signal;
    const gradableFields = answerFields.filter(({ graph }) => !graph);
    const hasGraph = gradableFields.length < answerFields.length;
    const panel = node("div", "original-ai");
    const actions = node("div", "practice-answer-actions");
    const hint = node("button", "btn-secondary", say("AI hint", "AI 提示"));
    hint.type = "button";
    const grade = gradableFields.length ? node("button", "btn-secondary", say("AI grading", "AI 批改")) : null;
    if (grade) grade.type = "button";
    actions.append(hint);
    if (grade) actions.append(grade);
    const status = node("p", "original-ai-status practice-muted");
    status.setAttribute("role", "status");
    const hintResult = node("div", "practice-grade-result original-ai-result");
    const gradeResult = node("div", "practice-grade-result original-ai-result");
    panel.append(actions, status, hintResult, gradeResult);
    const signIn = node("a", "", say("Sign in to use AI feedback.", "登录后可使用 AI 提示和批改。"));
    signIn.href = "./login.html";
    let pending = "";
    let answerRevision = 0;

    for (const { input } of gradableFields) {
      input.addEventListener("input", () => {
        answerRevision += 1;
        if (!gradeResult.childElementCount && pending !== "grade") return;
        gradeResult.replaceChildren();
        status.textContent = say("Answer changed. Request AI grading again for the updated answer.", "答案已修改。请重新请求 AI 批改。");
      });
    }

    async function requestAi(action) {
      if (pending || signal.aborted) return;
      const token = originalPracticeToken();
      if (!token) {
        status.replaceChildren(signIn);
        return;
      }
      const answers = gradableFields.map(({ partId, input }) => ({ partId, text: input.value.trim() })).filter(({ text }) => text);
      const grading = action === "grade";
      if (grading && answers.length === 0) {
        status.textContent = say("Write at least one answer before requesting AI grading.", "请至少填写一项答案，再请求 AI 批改。");
        return;
      }
      const submittedRevision = answerRevision;
      pending = action;
      hint.disabled = true;
      if (grade) grade.disabled = true;
      status.textContent = grading ? say("Grading your answer…", "正在批改答案…") : say("Loading AI hint…", "正在生成 AI 提示…");
      try {
        const response = await fetch(`/api/original-practice/${encodeURIComponent(code)}/ai/${action}`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          cache: "no-store",
          signal: AbortSignal.any([signal, AbortSignal.timeout(75_000)]),
          body: JSON.stringify({
            questionId: question.id, language: say("en", "zh-CN"), ...mock, ...(grading && { answers }),
          }),
        });
        const payload = await response.json().catch(() => null);
        if (signal.aborted || (grading && submittedRevision !== answerRevision)) return;
        if (originalPracticeToken() !== token || [401, 403].includes(response.status)) {
          status.replaceChildren(signIn);
          return;
        }
        if (!response.ok) {
          status.textContent = aiFailureMessage(response, payload);
          return;
        }
        const result = payload?.data;
        if (grading) {
          if (!Number.isInteger(result?.earnedMarks) || !Number.isInteger(result.maxMarks) || !Array.isArray(result.parts)) {
            status.textContent = aiInvalidFeedback();
            return;
          }
          gradeResult.replaceChildren(
            node("h4", "", say(`AI grading · ${result.earnedMarks} / ${result.maxMarks}`, `AI 批改 · ${result.earnedMarks} / ${result.maxMarks}`)),
            ...(hasGraph ? [node("p", "practice-muted", say("Use the marking points to self-assess graphs.", "图表题请对照给分点自评。"))] : []),
            node("p", "practice-grade-feedback", result.feedback),
            ...result.parts.map((part) => {
              const section = node("section", "practice-part-feedback");
              section.append(node("h5", "", `(${part.partId}) ${part.earnedMarks} / ${part.maxMarks}`),
                node("p", "practice-grade-feedback", part.feedback));
              return section;
            }),
          );
        } else {
          if (typeof result?.hint !== "string" || !result.hint.trim()) {
            status.textContent = aiInvalidFeedback();
            return;
          }
          const studyGuide = result.source === "study-guide";
          hintResult.replaceChildren(node("h4", "", studyGuide ? say("Study tip", "解题提示") : say("AI hint", "AI 提示")),
            node("p", "practice-grade-feedback", result.hint));
          if (studyGuide) {
            status.textContent = say("AI is currently unavailable. A general study tip is shown.", "AI 暂时不可用，已显示通用解题提示。");
            return;
          }
        }
        status.textContent = grading ? say("AI grading is ready.", "AI 批改已完成。") : say("AI hint is ready.", "AI 提示已生成。");
      } catch (error) {
        if (!signal.aborted && (!grading || submittedRevision === answerRevision)) {
          status.textContent = error?.name === "TimeoutError"
            ? say("The AI request timed out. Please try again.", "AI 请求超时，请重试。")
            : say("AI feedback could not be loaded. Please try again.", "未能加载 AI 反馈，请重试。");
        }
      } finally {
        pending = "";
        hint.disabled = false;
        if (grade) grade.disabled = false;
      }
    }
    hint.addEventListener("click", () => { void requestAi("hint"); });
    grade?.addEventListener("click", () => { void requestAi("grade"); });
    return panel;
  }

  function renderPaperAiGrading(paper, attempt, { topic = false, questionStart = 0 } = {}) {
    const signal = routeController.signal;
    const language = say("en", "zh-CN");
    const action = node("button", "btn-secondary", topic
      ? say("AI grade this topic", "AI 批改本专题")
      : say("AI grade this paper", "AI 批改整卷"));
    action.type = "button";
    const score = node("p", "mock-score mock-score--ai");
    score.setAttribute("role", "status");
    const feedback = node("div", "original-paper-ai-feedback");
    const status = node("p", "practice-muted original-ai-status");
    status.setAttribute("role", "status");
    const panel = node("div", "original-paper-ai");
    panel.append(status, feedback);

    function readAnswers() {
      const fields = {};
      for (const question of paper.questions) {
        if (question.type === "mcq") {
          const choice = attempt.fields[question.id];
          if (Number.isInteger(choice)) fields[question.id] = choice;
        } else {
          for (const part of question.parts) {
            const key = `${question.id}/${part.id}`;
            const answer = attempt.fields[key];
            if (!part.graph && typeof answer === "string" && answer.trim()) fields[key] = answer;
          }
        }
      }
      return fields;
    }

    let pending = false;
    let gradedAnswers = "";
    let requestedAnswers = "";
    function answersChanged() {
      const current = JSON.stringify(readAnswers());
      if ((requestedAnswers && requestedAnswers !== current) || (gradedAnswers && gradedAnswers !== current)) {
        gradedAnswers = "";
        paperAiResults.delete(attempt);
        score.textContent = "";
        feedback.replaceChildren();
        status.textContent = say("Answers changed. Grade the updated answers again.", "答案已更改，请重新批改。");
      }
    }
    function showFeedback(result) {
      score.textContent = say(`AI grading score ${result.earnedMarks} / ${result.maxMarks}`, `AI 批改得分 ${result.earnedMarks} / ${result.maxMarks}`);
      const detail = node("details", "mock-marking-preview");
      detail.append(node("summary", "", say("View AI feedback", "查看 AI 批改反馈")));
      if (result.excludedMarks > 0) {
        detail.append(node("p", "practice-muted", say(
          `${result.excludedMarks} marks for graphs are assessed separately.`,
          `其中 ${result.excludedMarks} 分为作图题，请另外对照给分点自评。`,
        )));
      }
      const entries = new Map(paper.questions.map((question, index) => [question.id, questionStart + index + 1]));
      for (const item of result.items) {
        if (item.status !== "graded") continue;
        const questionNumber = entries.get(item.questionId);
        if (!questionNumber) continue;
        const label = `${questionNumber}${item.partId ? `(${item.partId})` : ""}`;
        const section = node("section", "mock-preview-question");
        section.append(node("h4", "", say(
          `Question ${label} · ${item.earnedMarks} / ${item.maxMarks}`,
          `第 ${label} 题 · ${item.earnedMarks} / ${item.maxMarks}`,
        )));
        if (item.feedback) section.append(node("p", "practice-content-text", item.feedback));
        detail.append(section);
      }
      feedback.replaceChildren(detail);
    }
    function showSignIn() {
      const link = node("a", "", say("Sign in to use AI feedback.", "登录后可使用 AI 提示和批改。"));
      link.href = "./login.html";
      status.replaceChildren(link);
    }

    action.addEventListener("click", async () => {
      if (pending || signal.aborted) return;
      const token = originalPracticeToken();
      if (!token) { showSignIn(); return; }
      const fields = readAnswers();
      if (!Object.keys(fields).length) {
        status.textContent = say("Answer at least one question before requesting AI grading.", "请至少作答一题，再请求 AI 批改。");
        return;
      }
      requestedAnswers = JSON.stringify(fields);
      pending = action.disabled = true;
      status.textContent = say("Grading your answers…", "正在批改答卷…");
      try {
        const response = await fetch(`/api/original-practice/${encodeURIComponent(code)}/ai/grade-paper`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          cache: "no-store",
          signal: AbortSignal.any([signal, AbortSignal.timeout(100_000)]),
          body: JSON.stringify({ paperId: paper.id, language, fields }),
        });
        const payload = await response.json().catch(() => null);
        if (signal.aborted || requestedAnswers !== JSON.stringify(readAnswers())) return;
        if (originalPracticeToken() !== token || [401, 403].includes(response.status)) {
          showSignIn();
          return;
        }
        if (!response.ok) {
          status.textContent = aiFailureMessage(response, payload);
          return;
        }
        const result = payload?.data;
        if (!Number.isInteger(result?.earnedMarks) || !Number.isInteger(result.maxMarks) || !Array.isArray(result.items)) {
          status.textContent = aiInvalidFeedback();
          return;
        }
        showFeedback(result);
        gradedAnswers = requestedAnswers;
        paperAiResults.set(attempt, { answers: gradedAnswers, language, result });
        status.textContent = "";
      } catch (error) {
        if (!signal.aborted && requestedAnswers === JSON.stringify(readAnswers())) {
          status.textContent = error?.name === "TimeoutError"
            ? say("The AI request timed out. Please try again.", "AI 请求超时，请重试。")
            : say("AI grading could not be loaded. Check your connection and try again.", "未能加载 AI 批改，请检查网络连接后重试。");
        }
      } finally {
        pending = action.disabled = false;
        requestedAnswers = "";
      }
    });
    const saved = paperAiResults.get(attempt);
    if (saved?.language === language && saved.answers === JSON.stringify(readAnswers())) {
      gradedAnswers = saved.answers;
      showFeedback(saved.result);
    }
    return { action, score, panel, answersChanged };
  }

  function renderQuestion(question, index, topic, store, onProgress) {
    const item = node("article", "practice-question original-question");
    const heading = say(`Question ${index + 1} · ${markLabel(totalMarks(question))}`, `第 ${index + 1} 题 · ${markLabel(totalMarks(question))}`);
    item.id = question.id;
    item.append(node("h3", "", heading), node("p", "practice-content-text", localized(question.stem)));
    if (question.figure) {
      const figure = node("figure", "practice-image");
      const image = node("img");
      image.src = diagramUrl(question.figure);
      image.alt = localized(question.figure.alt);
      figure.append(image);
      item.append(figure);
    }
    if (question.table) item.append(renderTable(question.table));
    if (question.code) item.append(node("pre", "practice-content-code", localized(question.code)));
    const form = node("form");
    const reveal = node("div", "practice-grade-result");
    reveal.hidden = true;
    reveal.setAttribute("aria-live", "polite");
    const attempt = store.attempt;
    const checkedKey = `checked/${question.id}`;
    function save() {
      attempt.startedAt ||= Date.now();
      store.save(attempt);
      onProgress();
    }
    const progress = {
      attempt, save, checked: attempt.marks[checkedKey] === true,
      check() {
        attempt.finished = true;
        attempt.marks[checkedKey] = true;
        save();
      },
      clearMarking() {
        reveal.hidden = true;
        delete attempt.marks[checkedKey];
        for (const key of Object.keys(attempt.marks)) {
          if (key.startsWith(`${question.id}/`)) delete attempt.marks[key];
        }
        save();
      },
    };
    let answerFields;
    if (question.type === "mcq") renderMcq(form, question, reveal, progress);
    else answerFields = renderStructured(form, question, reveal, progress);
    const actions = node("div", "practice-answer-actions");
    const submit = node("button", "btn-primary", question.type === "mcq"
      ? say("Check answer", "检查答案") : say("Show answer and marks", "查看答案和给分点"));
    submit.type = "submit";
    const preview = node("div", "practice-grade-result");
    preview.id = `marking-${question.id}`;
    preview.hidden = true;
    const viewMarking = node("button", "btn-secondary", say("View marking", "查看评分标准"));
    viewMarking.type = "button";
    viewMarking.setAttribute("aria-controls", preview.id);
    function showPreview(show) {
      preview.hidden = !show;
      viewMarking.setAttribute("aria-expanded", String(show));
      if (!show || preview.childElementCount) return;
      if (question.type === "mcq") {
        const letter = String.fromCharCode(65 + question.correctIndex);
        const answer = `${letter}. ${localized(question.options[question.correctIndex])}`;
        renderMcqMarking(preview, question, say(`Correct answer: ${answer}`, `正确答案为 ${answer}`));
      } else {
        preview.append(node("h4", "", say("Model answers", "参考答案")));
        renderStructuredMarking(preview, question);
      }
    }
    showPreview(false);
    viewMarking.addEventListener("click", () => showPreview(preview.hidden));
    form.addEventListener("submit", () => showPreview(false));
    actions.append(submit, viewMarking);
    if (topic.note) {
      const note = node("a", "btn-secondary", say("Review notes", "查看复习笔记"));
      note.href = `#note-${topic.id}`;
      actions.append(note);
    }
    if (review) {
      const difficultyZh = { introductory: "入门", intermediate: "中等" };
      const difficulty = say(question.difficulty, difficultyZh[question.difficulty] || question.difficulty);
      item.append(node("p", "original-review-meta", `${question.id} · ${difficulty} · ${editorialLabel(question)}`));
    }
    form.append(actions);
    item.append(form, renderAiControls(question, { answerFields }), preview, reveal);
    return item;
  }

  function renderTopic(topic, index, view) {
    const article = node("article", "original-topic");
    article.id = topic.id;
    const title = node("h2", "", localized(topic.title));
    const subheading = node("header", "original-topic-header");
    subheading.append(title, node("span", "practice-muted", say(`Curriculum ${topic.sectionCode}`, `考点 ${topic.sectionCode}`)));
    article.append(subheading);
    const actions = view.topicPdfActions(topic);
    if (actions.childElementCount) article.append(actions);
    if (topic.note) article.append(renderNote(topic));
    async function loadQuestions() {
      if (!topic.questions.length) return;
      const { persistence, signal, resetView } = view;
      const store = await openPaperAttempt({ ...persistence, paperId: topic.id, timed: false, signal });
      if (!store || signal.aborted) return;
      const attempt = store.attempt;
      const grading = renderPaperAiGrading(topic, attempt, { topic: true, questionStart: index });
      const selfScore = node("p", "mock-score");
      selfScore.setAttribute("role", "status");
      const scores = node("div", "mock-score-row");
      scores.append(selfScore, grading.score, grading.action);
      const maximum = topic.questions.reduce((sum, question) => sum + totalMarks(question), 0);
      function onProgress() {
        grading.answersChanged();
        if (!attempt.finished) return;
        const earned = topic.questions.reduce((sum, question) => {
          if (attempt.marks[`checked/${question.id}`] !== true) return sum;
          if (question.type === "mcq") return sum + Number(attempt.fields[question.id] === question.correctIndex);
          return sum + question.parts.reduce((total, part) => total + part.criteria.filter((_, index) =>
            attempt.marks[`${question.id}/${part.id}/${index}`] === true).length, 0);
        }, 0);
        selfScore.textContent = say(`Topic self-assessed score ${earned} / ${maximum}`, `专题自评得分 ${earned} / ${maximum}`);
      }
      onProgress();
      article.append(paperSavePanel({ store, node, say, signal, reload: resetView }), scores, grading.panel,
        ...topic.questions.map((question, offset) => renderQuestion(question, index + offset, topic, store, onProgress)));
    }
    void loadQuestions().catch(() => {
      if (!view.signal.aborted) article.append(node("p", "practice-muted", say("Could not load these questions. Refresh to try again.", "无法加载本组题目，请刷新重试。")));
    });
    return article;
  }

  function renderMockSuites(mockPapers, view) {
    if (!mockPapers.length) return;
    const suite = element("originalMockPapers");
    suite.hidden = false;
    suite.setAttribute("aria-label", say("Mock papers", "模拟卷"));
    if (standalone && code === "0625") {
      suite.append(node("p", "practice-muted", say(
        "Core: Papers 1 and 3. Extended: Papers 2 and 4. Both routes take either Paper 5 or Paper 6. Paper 5 requires a supervised laboratory.",
        "核心路线做 Paper 1、3，扩展路线做 Paper 2、4。两条路线都从 Paper 5 和 6 中选一卷。Paper 5 需在教师监督下使用实验室。",
      )));
    }
    const sets = [...new Set(mockPapers.map((paper) => paper.set ?? 1))].sort((left, right) => left - right);
    const componentNumbers = Object.keys(originalMockComponents(code)).map(Number);
    for (const set of sets) {
      const setPapers = mockPapers.filter((paper) => (paper.set ?? 1) === set).sort((a, b) => a.number - b.number);
      const paperList = node("div", "mock-paper-grid");
      for (const paper of setPapers) {
        const link = node("a", "mock-paper-card");
        link.href = routeHref({ mock: paper.number, set: set === 1 ? "" : set });
        link.dataset.practiceRoute = "";
        link.append(node("strong", "", `Paper ${paper.number} · ${localized(paper.title)}`),
          node("span", "practice-muted", say(`${paper.minutes} min · ${paper.marks} marks`, `${paper.minutes} 分钟 · ${paper.marks} 分`)));
        paperList.append(link);
      }
      const setTitle = say(`Mock ${set}`, `第 ${set} 套模拟卷`);
      const setActions = node("div", "original-pdf-actions");
      if (setPapers.length === componentNumbers.length && setPapers.every((paper, index) => paper.number === componentNumbers[index])) {
        const scope = { title: setTitle, fileId: `mock-${set}-full` };
        const requests = setPapers.map((paper) =>
          originalMockRequest({ code, number: paper.number, set: String(set), review, token, signal: view.signal }));
        setActions.append(
          view.pdfControl(say("Full papers PDF", "全套试题 PDF"),
            async () => view.saveMockSetPdf(scope, await Promise.all(requests.map((request) => request()))), setTitle),
          view.pdfControl(say("Full answers PDF", "全套答案 PDF"), async () => {
            const [papers, results] = await Promise.all([
              Promise.all(requests.map((request) => request())),
              Promise.all(requests.map((request) => request("/answers"))),
            ]);
            view.saveMockSetPdf(scope, papers, results);
          }, setTitle),
        );
      }
      suite.append(makePracticeGroup(`mock-set-${set}`, setTitle, setActions, paperList,
        { open: set === sets[0], className: "mock-set" }));
    }
  }

  function makePracticeGroup(id, label, downloads, content, { open = true, className }) {
    const section = node("section", `mock-topic-group ${className}`);
    section.id = id;
    content.id = `${id}Content`;
    content.hidden = !open;
    const header = node("header", "original-topic-directory-header");
    const toggle = node("button", "original-topic-directory-toggle", label);
    toggle.type = "button";
    toggle.setAttribute("aria-label", label);
    toggle.setAttribute("aria-controls", content.id);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.addEventListener("click", () => {
      content.hidden = !content.hidden;
      toggle.setAttribute("aria-expanded", String(!content.hidden));
    });
    header.append(toggle, downloads);
    section.append(header, content);
    return section;
  }

  function renderTopicPaperCard(topic) {
    const card = node("a", "mock-paper-card");
    const choiceCount = topic.questions.filter((question) => question.type === "mcq").length;
    const writtenCount = topic.questions.length - choiceCount;
    let summary = say(`${writtenCount} structured questions`, `${writtenCount} 道结构题`);
    if (topic.paperType === "practical") summary = code === "9618"
      ? say(`${writtenCount} programming tasks`, `${writtenCount} 道编程题`)
      : say(`${writtenCount} practical questions`, `${writtenCount} 道实验题`);
    if (choiceCount) summary = say(`${choiceCount} multiple choice · ${summary}`, `${choiceCount} 道选择题 · ${summary}`);
    card.href = routeHref({ topic: topic.id });
    card.dataset.practiceRoute = "";
    card.append(node("strong", "", localized(topic.title)), node("span", "practice-muted", summary));
    return card;
  }

  function renderPhysicsTopics(legacyTopics, container, topicId, view) {
    const index = element("originalTopics");
    index.hidden = false;
    index.setAttribute("aria-label", say("Syllabus topics", "考纲主题"));
    container.append(index);
    for (const group of PHYSICS_TOPIC_GROUPS) {
      const entries = legacyTopics.filter((topic) => topic.sectionCode.split(".")[0] === group.code);
      if (!entries.length) continue;
      const count = entries.reduce((total, entry) => total + entry.questions.length, 0);
      const label = `${group.code}. ${localized(group.title)}`;
      const list = node("details", "mock-topic-group");
      list.id = `syllabus-${group.code}`;
      const title = node("summary");
      title.append(node("strong", "", label), node("span", "practice-muted", say(`${count} questions`, `${count} 道题`)));
      list.append(title);
      const link = node("a", "btn-secondary", label);
      link.href = `#${list.id}`;
      link.addEventListener("click", () => { list.open = true; });
      index.append(link);
      let questionIndex = 0;
      for (const entry of entries) {
        list.append(renderTopic(entry, questionIndex, view));
        questionIndex += entry.questions.length;
      }
      list.open = topicId === list.id || entries.some((entry) => entry.id === topicId);
      container.append(list);
    }
  }

  function renderTopicDirectory(topics, topicId, view) {
    const directory = node("div", "original-topic-directory-content");
    const section = makePracticeGroup("practiceByTopic", say("Practice by topic", "分主题练习"), downloads, directory,
      { className: "original-topic-directory" });
    const paperTopics = topics.filter((topic) => topic.paperType);
    if (paperTopics.length) {
      const grid = node("div", "mock-paper-grid");
      grid.append(...paperTopics.map(renderTopicPaperCard));
      directory.append(grid);
    }
    const legacyTopics = topics.filter((topic) => !topic.paperType);
    if (legacyTopics.length && code === "0625") {
      renderPhysicsTopics(legacyTopics, directory, topicId, view);
    } else if (legacyTopics.length) {
      const index = element("originalTopics");
      index.hidden = false;
      index.setAttribute("aria-label", say("Topics", "考点"));
      directory.append(index);
      let questionIndex = 0;
      for (const topic of legacyTopics) {
        const link = node("a", "btn-secondary", localized(topic.title));
        link.href = `#${topic.id}`;
        index.append(link);
        directory.append(renderTopic(topic, questionIndex, view));
        questionIndex += topic.questions.length;
      }
    }
    element("originalContent").append(section);
    if (topicId) element(topicId)?.scrollIntoView();
  }

  function orderedTopicQuestions(topic) {
    return topic.paperType === "theory"
      ? topic.questions.slice().sort((left, right) => Number(left.type !== "mcq") - Number(right.type !== "mcq"))
      : topic.questions;
  }

  function runTopicPaper(topic, view, onSaveNote) {
    const questions = orderedTopicQuestions(topic)
      .map((question) => question.type === "mcq" ? question : {
        ...question, marks: totalMarks(question), parts: question.parts.map((part) => ({ ...part, marks: part.criteria.length })),
      });
    function topicMarking() {
      return questions.map(({ id, type, correctIndex, explanation, parts }) => type === "mcq"
        ? { id, correctIndex, explanation }
        : { id, parts });
    }
    function submitPaper(choices) {
      let index = 0;
      const marking = topicMarking().map((entry) => Number.isInteger(entry.correctIndex)
        ? { ...entry, earned: choices[index++] === entry.correctIndex ? 1 : 0 }
        : entry);
      return { mode: "self-assessment", score: marking.reduce((marks, row) => marks + (row.earned ?? 0), 0), marking };
    }
    return renderOriginalPaper({
      ...view, questionText: localized, submitPaper, title: localized(topic.title),
      loadAnswers: () => ({ marking: topicMarking() }),
      paper: { id: topic.id, type: questions.some((question) => question.type === "mcq") ? "mixed" : "structured", questions,
        marks: questions.reduce((total, question) => total + question.marks, 0), questionCount: questions.length },
      studyNote: topic.note && renderNote(topic),
      noteDownload: topic.note && onSaveNote(topic),
      backHref: routeHref({ hash: "practiceByTopic" }),
      migrateLegacyMarks: code === "9618",
    });
  }

  function findTopicPaper(topics, topicId) {
    const exact = topics.find((topic) => topic.paperType && topic.id === topicId);
    if (exact || code !== "0625") return exact;
    const oldSections = { motion: "1", density: "1", circuits: "4" };
    const section = oldSections[topicId] || /^(?:practice|syllabus)-([1-6])(?:-|$)/.exec(topicId)?.[1];
    return topics.find((topic) => topic.paperType && topic.sectionCode === section);
  }

  function toPdfQuestion(question, questionText = localized, timed = false) {
    const stem = questionText(question.stem);
    const figure = question.figure ? diagramUrl(question.figure) : "";
    if (question.type === "mcq") {
      return {
        id: question.id, stem, marks: question.marks, options: question.options.map(questionText),
        images: figure ? [figure] : [],
      };
    }
    const blocks = [{ type: "text", text: stem }];
    if (figure) blocks.push({ type: "image", url: figure });
    if (question.table) blocks.push({ type: "table", headers: timed && code === "0625" ? question.table.headers : tableHeaders(question.table), rows: question.table.rows });
    if (question.code) blocks.push({ type: "code", text: questionText(question.code) });
    for (const part of question.parts) {
      const marks = part.marks ?? part.criteria.length;
      blocks.push({
        type: "authored-part", text: `(${part.id}) ${questionText(part.prompt)} [${marks}]`,
        graph: part.graph, lines: part.graph ? 2 : Math.min(8, Math.max(2, marks)),
      });
    }
    return {
      id: question.id,
      questionType: "structured",
      maxMarks: totalMarks(question),
      content: { blocks },
    };
  }

  async function svgAsPng(source) {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d").drawImage(image, 0, 0);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Could not render original figure.");
    return new Uint8Array(await blob.arrayBuffer());
  }

  function answerSection(title, questions, start, questionText = localized, marking) {
    const results = marking && new Map(marking.map((entry) => [entry.id, entry]));
    const blocks = questions.map((question, index) => {
      const result = results ? results.get(question.id) : question;
      if (!result) throw new Error("The marking sheet is incomplete.");
      const number = start + index + 1;
      if (question.type === "mcq") {
        if (!Number.isInteger(result.correctIndex)) throw new Error("The answer key is incomplete.");
        const letter = String.fromCharCode(65 + result.correctIndex);
        return {
          heading: `${number}. ${letter}. ${questionText(question.options[result.correctIndex])}`,
          text: questionText(result.explanation),
        };
      }
      const text = question.parts.map((part) => {
        const answer = result.parts.find((candidate) => candidate.id === part.id);
        if (!answer) throw new Error("The marking sheet is incomplete.");
        return [`(${part.id}) [${part.marks ?? answer.criteria.length}] ${questionText(answer.answer)}`,
          ...answer.criteria.map((point, index) => `${index + 1}. ${questionText(point)}`)].join("\n");
      }).join("\n\n");
      return { heading: `${number}. ${markLabel(totalMarks(question))}`, text };
    });
    return { title, blocks };
  }

  function practiceDownloads(subject, topics) {
    const title = say("Exam Practice", "考试练习");
    const footerLabel = `${subject.code} | ${subject.examYears[0]}-${subject.examYears.at(-1)}`;
    const draft = review ? say(" · Editorial draft", " · 教研草稿") : "";
    const studyTopics = topics.filter((topic) => topic.note);
    const practiceTopics = topics.filter((topic) => topic.questions.length);
    const all = { title: localized(subject.name) };
    const questionsLabel = say("Question paper", "试题卷");
    const answersLabel = say("Answers and marking points", "答案与给分点");
    const notesLabel = say("Revision notes", "复习笔记");

    function filename({ fileId }, kind) {
      return ["expassway-exam-practice", subject.code, fileId, kind, review && "editorial-draft"].filter(Boolean).join("-") + ".pdf";
    }

    function notesPdf(scope, selection) {
      const sections = selection.map((topic) => ({
        title: localized(topic.title),
        blocks: [
          { heading: notesLabel, text: localized(topic.note.concept) },
          { heading: say("Worked example", "例题"), text: localized(topic.note.example) },
          { heading: say("Watch for", "易错点"), text: localized(topic.note.pitfall) },
        ],
      }));
      const bytes = createStudyNotesPdf({ title: `${scope.title} · ${notesLabel}${draft}`, sections, footerLabel });
      savePdf(bytes, filename(scope, "revision-notes"));
    }

    async function questionsPdf(scope, groups, instructions) {
      const { bytes } = await createQuestionPaperPdf(groups, {
        paperTitle: `${scope.title} · ${title}${draft}`,
        paperCode: footerLabel,
        subjectName: localized(subject.name),
        instructions,
        authoredResponseSpace: true,
        includeMcqStemWithImages: true,
        loadImage: svgAsPng,
      });
      savePdf(bytes, filename(scope, scope.fileId ? "questions" : ""));
    }

    function answersPdf(scope, sections) {
      const bytes = createStudyNotesPdf({ title: `${scope.title} · ${answersLabel}${draft}`, sections, footerLabel });
      savePdf(bytes, filename(scope, "answers"));
    }

    function bindPdf(button, exportFile) {
      button.addEventListener("click", async () => {
        if (button.disabled || button.closest("[hidden]")) return;
        button.disabled = true;
        statusText(say("Preparing PDF…", "正在生成 PDF…"));
        try {
          await exportFile();
          statusText("");
        } catch {
          statusText(say("Could not create the PDF. Please try again.", "无法生成 PDF，请重试。"), true);
        } finally {
          button.disabled = false;
        }
      });
    }

    function pdfControl(label, exportFile, scopeTitle = "") {
      const entry = node("div", "original-pdf-action");
      const button = node("button", "btn-secondary", label);
      button.type = "button";
      if (scopeTitle) button.setAttribute("aria-label", `${label} · ${scopeTitle}`);
      bindPdf(button, exportFile);
      entry.append(button);
      return entry;
    }

    function questionGroup(title, questions, questionText, timed) {
      return { section: { titleEn: title }, questions: questions.map((question) => toPdfQuestion(question, questionText, timed)) };
    }

    function showIndex() {
      const actions = element("originalDownloads");
      if (practiceTopics.length) {
        actions.append(
          pdfControl(say("All practice questions PDF", "全部练习题 PDF"), () =>
            questionsPdf(all, practiceTopics.map((topic) => questionGroup(localized(topic.title), orderedTopicQuestions(topic))))),
          pdfControl(say("All practice answers PDF", "全部练习答案 PDF"), () => {
            let start = 0;
            const sections = practiceTopics.map((topic) => {
              const section = answerSection(localized(topic.title), orderedTopicQuestions(topic), start);
              start += topic.questions.length;
              return section;
            });
            answersPdf(all, sections);
          }),
        );
      }
      if (studyTopics.length) {
        actions.append(pdfControl(say("All revision notes PDF", "全部复习笔记 PDF"), () => notesPdf(all, studyTopics)));
      }
      actions.hidden = !actions.childElementCount;
    }

    function renderNoteDownload(topic, scopeTitle) {
      return pdfControl(say("Save revision notes PDF", "保存复习笔记 PDF"),
        () => notesPdf({ title: localized(topic.title), fileId: topic.id }, [topic]), scopeTitle);
    }

    return {
      showIndex,
      pdfControl,
      renderNoteDownload,
      topicPdfActions(topic) {
        const actions = node("div", "original-pdf-actions");
        const scope = { title: localized(topic.title), fileId: topic.id };
        if (topic.questions.length) {
          const questions = orderedTopicQuestions(topic);
          actions.append(
            pdfControl(say("Save question PDF", "保存试题 PDF"), () => questionsPdf(scope, [questionGroup(scope.title, questions)]), scope.title),
            pdfControl(say("Save answers PDF", "保存答案 PDF"), () => answersPdf(scope, [answerSection("", questions, 0)]), scope.title),
          );
        }
        if (topic.note) actions.append(renderNoteDownload(topic, scope.title));
        return actions;
      },
      saveMockSetPdf(scope, papers, results) {
        const text = code === "0625" ? (value) => typeof value === "string" ? value : value.en : localized;
        const label = (paper) => `Paper ${paper.number} · ${text(paper.title)}`;
        if (results) {
          answersPdf(scope, papers.map((paper, index) => ({
            ...answerSection(label(paper), paper.questions, 0, text, results[index].marking),
            startPage: index > 0,
          })));
          return;
        }
        return questionsPdf(scope, papers.map((paper, index) => ({
          ...questionGroup(label(paper), paper.questions, text, true),
          instructions: `${paper.minutes} min · ${paper.marks} marks\n${paperInstructions(paper, say)}`,
          startPaper: index > 0,
        })));
      },
      saveQuestionsPdf: (scope, paper, instructions, questionText, timed) => {
        const groups = paper.type === "mixed" ? [
          questionGroup(say("Section A · Multiple choice", "A 部分 · 选择题"), paper.questions.filter(({ type }) => type === "mcq"), questionText, timed),
          questionGroup(say("Section B · Structured questions", "B 部分 · 结构题"), paper.questions.filter(({ type }) => type !== "mcq"), questionText, timed),
        ] : [questionGroup(questionsLabel, paper.questions, questionText, timed)];
        const cover = timed ? `${paper.minutes} min\n${instructions}` : instructions;
        return questionsPdf(scope, groups, cover);
      },
      saveAnswersPdf: (scope, paper, result, questionText) => {
        if (paper.minutes && !Array.isArray(result?.marking)) throw new Error("The marking sheet is unavailable.");
        answersPdf(scope, [answerSection("", paper.questions, 0, questionText, result?.marking)]);
      },
    };
  }

  function localizeHeading(subject) {
    const label = i18n.t("subjectExamPractice");
    title.textContent = subject && standalone ? `${localized(subject.name)} · ${label}` : label;
    disclosure.textContent = say(
      "Independent practice questions, marking points and notes written by ExPassWay.",
      "由 ExPassWay 独立编写的练习题、给分点和复习笔记。",
    );
    if (subject) meta.textContent = `${subject.qualification} ${subject.code} · ${subject.examYears[0]}–${subject.examYears.at(-1)}`;
    if (!standalone) return;
    document.title = `${title.textContent} | ExPassWay`;
    if (!subject) return;
    const back = document.getElementById("originalBack");
    back.href = `subject.html?subject=${encodeURIComponent(subject.code)}`;
    back.removeAttribute("data-i18n");
    back.textContent = say("Back to subject", "返回科目页");
  }

  if (standalone) {
    const languageToggle = document.querySelector("[data-language-toggle]");
    languageToggle.textContent = say("中文", "EN");
    languageToggle.setAttribute("aria-label", say("Switch to Chinese", "切换到英文"));
    languageToggle.addEventListener("click", () => {
      i18n.setLanguage(say("zh-CN", "en"));
      location.reload();
    });
  }

  let routeKey = "";
  let routeController;
  const token = review ? originalPracticeToken() : null;
  const bank = fetch(`/api/original-practice/${encodeURIComponent(code)}${review ? "?review=1" : ""}`, {
    headers: review && token ? { Authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  }).then(async (response) => ({
    status: response.status,
    data: response.ok ? (await response.json()).data : null,
  })).catch(() => ({ status: 0, data: null }));

  async function refreshRoute({ focus = false, force = false, replay = false } = {}) {
    const params = new URLSearchParams(location.search);
    const viewName = params.get("view");
    if (!standalone && viewName && viewName !== "practice") return;
    const mock = params.get("mock");
    const set = params.get("set") || "1";
    const target = location.hash.slice(1);
    const topicId = params.get("topic") || (standalone ? target : "");
    const currentKey = JSON.stringify([mock, set, topicId, chinese]);
    if (!force && routeKey === currentKey) return;
    routeKey = currentKey;
    routeController?.abort();
    routeController = new AbortController();
    const { signal } = routeController;
    downloads.replaceChildren();
    downloads.hidden = true;
    mockList.replaceChildren();
    mockList.hidden = true;
    topicsNav.replaceChildren();
    topicsNav.hidden = true;
    root.append(topicsNav);
    content.replaceChildren();
    root.append(content);
    reviewLink.hidden = true;
    localizeHeading();
    if (focus) title.focus();
    statusText(say("Loading practice…", "正在加载练习…"));
    try {
      const response = await bank;
      if (signal.aborted) return;
      if (response.status === 401 || response.status === 403) {
        statusText(say("Sign in as an administrator to view draft material.", "请以管理员身份登录以查看草稿。"), true);
        return;
      }
      if (response.status === 404) {
        statusText(say("Exam practice is unavailable for this subject.", "此科目暂未提供考试练习。"));
        return;
      }
      if (!response.data) throw new Error("Practice request failed.");
      const { subject, topics, status: bankStatus, mockPapers = [] } = response.data;
      localizeHeading(subject);
      const { showIndex, renderNoteDownload, ...paperDownloads } = practiceDownloads(subject, topics);
      const view = {
        container: content, node, say, localized, diagramUrl, renderTable, statusText, signal, ...paperDownloads,
        renderAiControls, renderPaperAiGrading,
        replay, practiceActivity, persistence: { subject: code, getToken: originalPracticeToken, cloudEnabled: !review },
        backHref: routeHref(), resetView: (previous = false) => { void refreshRoute({ force: true, focus: true, replay: previous }); },
      };
      if (mock) {
        if (!mockPapers.some((paper) => String(paper.number) === mock && String(paper.set ?? 1) === set)) {
          statusText(say("This mock paper is unavailable.", "这份模拟卷暂不可用。"), true);
          return;
        }
        await renderOriginalMock({ ...view, code, number: mock, set, review, token });
        if (!signal.aborted) statusText("");
        return;
      }
      const paperTopic = findTopicPaper(topics, topicId || target);
      if (!paperTopic) renderMockSuites(mockPapers, view);
      if (topics.length === 0) {
        if (mockPapers.length) { statusText(""); return; }
        if (review) {
          statusText(bankStatus === "missingBank"
            ? say("Upload this subject’s draft bank to private storage, then refresh this page.", "请将该科目题库草稿上传至私有存储，然后刷新此页。")
            : say("This subject’s editorial bank has no draft material.", "该科目的教研题库暂无草稿。"));
        } else {
          statusText(say("No practice material has been published for this subject yet.", "该科目暂未发布考试练习。"));
          void offerEditorialPreview(signal);
        }
        return;
      }
      statusText(review ? say("Editorial preview. Draft material is visible only to administrators.", "教研预览。草稿仅对管理员可见。") : "");
      if (paperTopic) {
        await runTopicPaper(paperTopic, view, renderNoteDownload);
        return;
      }
      renderTopicDirectory(topics, topicId || target, view);
      showIndex();
    } catch (_error) {
      if (!signal.aborted) statusText(say("Could not load practice. Refresh the page to try again.", "无法加载练习，请刷新页面重试。"), true);
    }
  }

  if (!standalone) {
    root.addEventListener("click", (event) => {
      const link = event.target.closest("a[data-practice-route]");
      if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      history.pushState(null, "", link.href);
      void refreshRoute({ focus: true });
    });
    window.addEventListener("popstate", () => { void refreshRoute(); });
    window.addEventListener("alevel:languagechange", () => {
      chinese = i18n.getLanguage() === "zh-CN";
      void refreshRoute();
    });
  }
  window.addEventListener("storage", (event) => {
    if ((event.key === AUTH_TOKEN_KEY || event.key === null) && !review) void refreshRoute({ force: true });
  });
  void refreshRoute();
  return { refreshRoute, setActive };
}

const standaloneRoot = document.querySelector("[data-original-practice-page]");
if (standaloneRoot) {
  const subjectCode = new URLSearchParams(location.search).get("subject") || "0625";
  mountOriginalPractice(standaloneRoot, { subjectCode, standalone: true });
}
