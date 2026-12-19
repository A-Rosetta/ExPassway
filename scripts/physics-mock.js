import { emptyPaperAttempt, openPaperAttempt, paperSavePanel } from "./original-paper-attempts.js";

export function originalMockRequest({ code, number, set, review, token, signal }) {
  const url = `/api/original-practice/${code}/mocks/${number}`;
  const query = new URLSearchParams();
  if (set !== "1") query.set("set", set);
  if (review) query.set("review", "1");
  const suffix = query.size ? `?${query}` : "";
  const headers = review && token ? { Authorization: `Bearer ${token}` } : {};
  return async function request(path = "", options = {}) {
    const response = await fetch(url + path + suffix, {
      cache: "no-store", signal, ...options, headers: { ...headers, ...options.headers },
    });
    if (!response.ok) throw new Error("Mock paper unavailable");
    return (await response.json()).data;
  };
}

export function paperInstructions(paper, say) {
  if (paper.instructions) return typeof paper.instructions === "string" ? paper.instructions
    : say(paper.instructions.en, paper.instructions.zh);
  if (paper.questions?.some((question) => question.parts?.some((part) => part.language === "python"))) {
    return say("Enter your Python code in the answer fields. The marks for each part are shown beside the question.", "请在答题框内填写 Python 代码。各小问的分值标在题目旁。");
  }
  return paper.type === "mcq"
    ? say("Answer all questions. Choose one answer, A, B, C or D, for each question. Each correct answer scores one mark.", "回答所有问题。每道选择题选出 A、B、C、D 中的一项，答对得一分。")
    : say("Answer all questions. Show your working and include units where appropriate. The number of marks is shown for each part.", "回答所有问题。请写出过程，并在适当处注明单位。各小问标有分值。");
}

export async function renderOriginalMock({ code, number, set = "1", review, token, signal, ...view }) {
  const request = originalMockRequest({ code, number, set, review, token, signal });
  const paper = await request();
  if (signal?.aborted) return;
  const title = `Paper ${paper.number} · ${view.localized(paper.title)}`;
  return renderOriginalPaper({
    ...view, paper, signal, title: set === "1" ? title : view.say(`Mock ${set} · ${title}`, `第 ${set} 套模拟卷 · ${title}`),
    fileId: `mock-${set}-paper-${paper.number}`,
    renderAiControls: (question, options) => view.renderAiControls(question, {
      ...options, mock: { mock: Number(number), set: Number(set) },
    }),
    questionText: code === "0625" ? (value) => typeof value === "string" ? value : value.en : view.localized,
    renderTable: code === "0625" ? (table) => view.renderTable({ ...table, headersZh: table.headers }) : view.renderTable,
    submitPaper: (choices) => request("/submit", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ choices }),
    }),
    loadAnswers: () => request("/answers"),
    loadSetup: paper.hasSupervisorGuide ? async () => (await request("/setup")).supervisor : null,
  });
}

export async function renderOriginalPaper({
  paper, title, fileId = paper.id, backHref, studyNote, submitPaper, loadSetup, loadAnswers, resetView, signal,
  pdfControl, saveQuestionsPdf, saveAnswersPdf, container, node, say, questionText, diagramUrl, renderTable, statusText, renderAiControls,
  persistence, replay, noteDownload, practiceActivity, renderPaperAiGrading, migrateLegacyMarks,
}) {
  const timed = paper.minutes > 0;
  const store = await openPaperAttempt({ ...persistence, paperId: paper.id, timed, signal });
  if (!store || signal.aborted) return;
  if (migrateLegacyMarks) {
    const attempt = store.attempt;
    const checked = Object.keys(attempt.marks).filter((key) => key.startsWith("checked/"));
    if (checked.length) {
      // Keep the earlier self-assessments available while reopening the expanded paper as a draft.
      const previous = store.previous ?? (attempt.finished ? structuredClone(attempt) : null);
      for (const key of checked) delete attempt.marks[key];
      attempt.finished = false;
      store.save(attempt, previous);
    }
  }
  const viewingPrevious = Boolean(replay && store.previous);
  const attempt = viewingPrevious ? structuredClone(store.previous) : store.attempt;
  const durationMs = paper.minutes * 60_000;
  let elapsedMs = timed && attempt.startedAt
    ? Math.max(0, Math.min(durationMs, attempt.elapsedMs ?? Date.now() - attempt.startedAt))
    : 0;
  let runningSince = null;
  function currentElapsed() {
    const currentSegment = runningSince === null ? 0 : Math.max(0, performance.now() - runningSince);
    return Math.min(durationMs, Math.round(elapsedMs + currentSegment));
  }
  function save({ deferSync = false } = {}) {
    if (viewingPrevious || store.attempt !== attempt) return;
    if (timed && attempt.startedAt) attempt.elapsedMs = currentElapsed();
    store.save(attempt, undefined, { deferSync });
  }

  const clock = node("span", "mock-clock");
  clock.id = "mockClock";
  const score = node("p", "mock-score");
  score.setAttribute("role", "status");
  const grading = renderPaperAiGrading(paper, attempt);
  grading.action.classList.replace("btn-secondary", "btn-primary");
  const scores = node("div", "mock-score-row");
  scores.append(score, grading.score);
  const toolbar = node("div", "mock-toolbar");
  const start = button(timed ? say("Start timed paper", "开始计时") : say("Start paper", "开始作答"));
  const finish = button(say("Submit paper", "交卷"));
  const reset = button(say("Start a new attempt", "重新作答"), "btn-secondary");
  const previous = button(viewingPrevious ? say("Return to current attempt", "返回当前答卷") : say("Review previous submission", "查看上一次交卷"), "btn-secondary");
  const back = node("a", "btn-secondary", say("All papers and topics", "所有试卷和考点"));
  back.href = backHref;
  back.dataset.practiceRoute = "";
  const actions = node("div", "mock-toolbar-actions");
  actions.append(grading.action, back);
  const trailing = node("div", "mock-toolbar-trailing");
  trailing.append(reset, clock);
  toolbar.append(start, finish, actions, previous, trailing);

  const sheet = node("article", "mock-paper");
  const meta = node("p", "practice-muted", [
    timed ? say(`${paper.minutes} minutes`, `${paper.minutes} 分钟`) : "",
    say(`${paper.marks} marks`, `${paper.marks} 分`), say(`${paper.questionCount} questions`, `${paper.questionCount} 题`),
  ].filter(Boolean).join(" · "));
  const heading = node("header", "mock-cover");
  heading.append(node("h2", "", title), meta);
  if (viewingPrevious) heading.append(node("p", "", say("Previous submission", "上一次交卷")));
  const instructions = paperInstructions(paper, say);
  heading.append(node("p", "", instructions));
  const downloads = node("div", "original-pdf-actions mock-pdf-actions");
  const scope = { title, fileId };
  let markingRequest;
  function readMarking() {
    if (markSheet) return markSheet;
    if (!markingRequest) {
      markingRequest = Promise.resolve().then(loadAnswers).then((result) => {
        if (!Array.isArray(result?.marking)) throw new Error("The marking sheet is unavailable.");
        return result;
      }).catch((error) => {
        markingRequest = undefined;
        throw error;
      });
    }
    return markingRequest;
  }
  downloads.append(
    pdfControl(say("Save question PDF", "保存试题 PDF"), () => saveQuestionsPdf(scope, paper, instructions, questionText, timed)),
    pdfControl(say("Save answers PDF", "保存答案 PDF"), async () => {
      const result = await readMarking();
      if (!signal?.aborted) saveAnswersPdf(scope, paper, result, questionText);
    }),
  );
  if (noteDownload) downloads.append(noteDownload);
  heading.append(downloads);
  const markingPreview = node("details", "mock-marking-preview");
  const previewBody = node("div", "mock-preview-body");
  const previewStatus = node("p", "practice-muted");
  previewStatus.setAttribute("role", "status");
  const retry = button(say("Retry loading marking", "重新加载评分标准"), "btn-secondary");
  retry.hidden = true;
  markingPreview.append(node("summary", "", say("View marking", "查看评分标准")), previewStatus, retry, previewBody);
  let previewLoading = false;
  async function showMarking() {
    if (!markingPreview.open || previewLoading || previewBody.childElementCount) return;
    previewLoading = true;
    previewStatus.textContent = say("Loading marking…", "正在加载评分标准…");
    try {
      const { marking } = await readMarking();
      if (signal?.aborted) return;
      renderMarkingPreview(marking);
      previewStatus.textContent = "";
      if (document.activeElement === retry) markingPreview.querySelector("summary").focus();
      retry.hidden = true;
    } catch {
      if (signal?.aborted) return;
      previewStatus.textContent = say("Could not load marking.", "无法加载评分标准。");
      retry.hidden = false;
    } finally {
      previewLoading = false;
    }
  }
  markingPreview.addEventListener("toggle", showMarking);
  retry.addEventListener("click", showMarking);
  heading.append(markingPreview);
  sheet.append(heading);
  if (studyNote) sheet.append(studyNote);
  const questions = node("div", "mock-questions");
  const fields = [];
  const results = new Map();
  const labels = new Map();
  let previousType;
  for (const [index, question] of paper.questions.entries()) {
    if (paper.type === "mixed" && question.type !== previousType) {
      questions.append(node("h3", "mock-section-heading", question.type === "mcq"
        ? say("Section A · Multiple choice", "A 部分 · 选择题") : say("Section B · Structured questions", "B 部分 · 结构题")));
      previousType = question.type;
    }
    const card = node("section", "practice-question mock-question");
    card.id = `mock-q${index + 1}`;
    const caption = question.type === "mcq" ? `${index + 1}` : say(`${index + 1} · ${question.marks} marks`, `${index + 1} · ${question.marks} 分`);
    card.append(node("h3", "", caption), node("p", "practice-content-text", questionText(question.stem)));
    if (question.figure) {
      const figure = node("figure", "practice-image");
      const image = node("img");
      image.src = diagramUrl(question.figure);
      image.alt = questionText(question.figure.alt);
      figure.append(image);
      card.append(figure);
    }
    if (question.table) card.append(renderTable(question.table));
    if (question.code) card.append(node("pre", "practice-content-code", questionText(question.code)));
    const answerFields = [];
    if (question.type === "mcq") {
      const choices = node("fieldset", "practice-choice-options");
      choices.append(node("legend", "practice-muted", say("Choose one answer", "选择一项答案")));
      for (const [value, option] of question.options.entries()) {
        const label = node("label", "practice-choice-option");
        const radio = node("input");
        radio.type = "radio";
        radio.name = question.id;
        radio.value = String(value);
        radio.checked = attempt.fields[question.id] === value;
        radio.addEventListener("change", () => { attempt.fields[question.id] = value; save(); });
        label.append(radio, `${String.fromCharCode(65 + value)}. ${questionText(option)}`);
        choices.append(label);
        fields.push(radio);
      }
      card.append(choices);
    } else {
      for (const part of question.parts) {
        const key = `${question.id}/${part.id}`;
        const label = node("label", "mock-answer");
        label.append(node("span", "practice-content-text", `(${part.id}) ${questionText(part.prompt)}`), node("strong", "", `[${part.marks}]`));
        const answer = node("textarea");
        answer.rows = part.language ? Math.min(15, Math.max(6, part.marks)) : Math.min(8, Math.max(2, part.marks));
        answer.maxLength = 3000;
        if (part.language) {
          answer.className = "original-paper-code-answer";
          answer.spellcheck = false;
          answer.autocapitalize = "off";
          answer.setAttribute("autocomplete", "off");
        }
        answer.value = typeof attempt.fields[key] === "string" ? attempt.fields[key] : "";
        answer.placeholder = part.graph ? say("Record axes, units or calculations here", "在此记录坐标轴、单位或计算") : "";
        answer.addEventListener("input", () => { attempt.fields[key] = answer.value; save(); });
        fields.push(answer);
        answerFields.push({ partId: part.id, input: answer, graph: part.graph });
        label.append(answer);
        card.append(label);
        if (part.graph) card.append(makeGraph({ node, button, say, fields, attempt, key, save }));
        labels.set(key, part);
      }
    }
    const marking = node("section", "practice-grade-result mock-marking");
    marking.hidden = true;
    results.set(question.id, marking);
    card.append(renderAiControls(question, { answerFields }), marking);
    questions.append(card);
  }
  sheet.append(questions);
  const syncPanel = paperSavePanel({ store, node, say, signal, reload: resetView });
  container.replaceChildren(toolbar, syncPanel, scores, grading.panel, sheet);
  if (loadSetup) {
    const supervisor = node("details", "mock-supervisor");
    const guidance = node("p", "practice-content-text");
    supervisor.append(node("summary", "", say("Teacher setup and safety (includes reference readings)", "教师准备与安全说明（含参考读数）")), guidance);
    supervisor.addEventListener("toggle", async () => {
      if (!supervisor.open || guidance.dataset.loaded || guidance.dataset.loading) return;
      guidance.dataset.loading = "true";
      guidance.textContent = say("Loading teacher setup…", "正在加载教师准备说明…");
      try {
        guidance.textContent = await loadSetup();
        guidance.dataset.loaded = "true";
      } catch {
        guidance.textContent = say("Could not load teacher setup. Reopen this section to retry.", "无法加载教师准备说明，请关闭后重新打开。");
      } finally { delete guidance.dataset.loading; }
    });
    container.insertBefore(supervisor, sheet);
  }
  const footer = node("div", "mock-toolbar mock-footer");
  const finishBelow = button(say("Submit paper", "交卷"));
  footer.append(finishBelow);
  container.append(footer);

  let requesting = false;
  let markSheet;
  let pageHidden = false;
  function renderControls() {
    const active = Boolean(attempt.startedAt);
    start.hidden = active;
    finish.hidden = viewingPrevious || !active || Boolean(markSheet);
    finishBelow.hidden = finish.hidden;
    finish.disabled = finishBelow.disabled = requesting;
    reset.hidden = viewingPrevious || !markSheet;
    grading.action.hidden = !attempt.finished;
    previous.hidden = !store.previous;
    toolbar.classList.toggle("mock-toolbar--active", active && !attempt.finished);
    clock.hidden = !active || (!timed && !attempt.finished);
    trailing.hidden = reset.hidden && clock.hidden;
    if (attempt.finished) clock.textContent = say("Submitted", "已交卷");
    questions.hidden = !active;
    for (const field of fields) field.disabled = !active || attempt.finished;
  }

  function renderMarkingPreview(marking) {
    const answers = new Map(marking.map((item) => [item.id, item]));
    const cards = paper.questions.map((question, index) => {
      const item = answers.get(question.id);
      if (!item) throw new Error("The marking sheet is incomplete.");
      const card = node("section", "mock-preview-question");
      card.append(node("h3", "", say(`Question ${index + 1}`, `第 ${index + 1} 题`)));
      if (Number.isInteger(item.correctIndex)) {
        const option = String.fromCharCode(65 + item.correctIndex);
        const answer = questionText(question.options[item.correctIndex]);
        card.append(node("strong", "", say(`Correct answer · ${option}. ${answer}`, `正确答案 · ${option}. ${answer}`)),
          node("p", "practice-content-text", questionText(item.explanation)));
      } else {
        for (const part of item.parts) {
          const markingPoints = node("ul");
          markingPoints.append(...part.criteria.map((point) => node("li", "", questionText(point))));
          const { marks, language } = labels.get(`${item.id}/${part.id}`);
          card.append(node("h4", "", `(${part.id}) [${marks}]`),
            markingAnswer(part, language), markingPoints);
        }
      }
      return card;
    });
    previewBody.append(...cards);
  }

  function gradeView(data) {
    const selections = [];
    const refreshScore = () => {
      const marks = (data.score || 0) + selections.filter(({ checked }) => checked).length;
      score.textContent = `${data.mode === "automatic" ? say("Score", "得分") : say("Self-assessed score", "自评得分")} ${marks} / ${paper.marks}`;
    };
    for (const item of data.marking) {
      const block = results.get(item.id);
      block.hidden = false;
      if (Number.isInteger(item.correctIndex)) {
        const verdict = item.earned ? say("Correct", "正确") : say("Correct option", "正确选项");
        block.replaceChildren(node("strong", "", `${verdict} · ${String.fromCharCode(65 + item.correctIndex)}`), node("p", "", questionText(item.explanation)));
        continue;
      }
      block.replaceChildren(node("strong", "", say("Mark your answer against the points below", "逐条核对给分点")));
      for (const part of item.parts) {
        const key = `${item.id}/${part.id}`;
        const fieldset = node("fieldset", "original-rubric");
        const { marks, language } = labels.get(key);
        fieldset.append(node("legend", "", `(${part.id}) [${marks}]`), markingAnswer(part, language));
        for (const [index, point] of part.criteria.entries()) {
          const markKey = `${key}/${index}`;
          const label = node("label");
          const check = node("input");
          check.type = "checkbox";
          check.checked = attempt.marks[markKey] === true;
          check.disabled = viewingPrevious;
          check.addEventListener("change", () => { attempt.marks[markKey] = check.checked; save(); refreshScore(); });
          label.append(check, node("span", "", questionText(point)));
          fieldset.append(label);
          selections.push(check);
        }
        block.append(fieldset);
      }
    }
    refreshScore();
  }

  async function submit(restoring = false) {
    if (requesting || markSheet || !attempt.startedAt) return;
    attempt.finished = true;
    requesting = true;
    if (!restoring) {
      if (timed) elapsedMs = currentElapsed();
      runningSince = null;
      save();
      void store.flush();
    }
    renderControls();
    try {
      const choices = paper.questions.filter(({ type }) => type === "mcq").map(({ id }) => attempt.fields[id] ?? null);
      let result;
      if (restoring && timed) {
        const { marking } = await loadAnswers();
        const earned = marking.map((item, index) => ({ ...item, earned: Number(item.correctIndex === choices[index]) }));
        result = choices.length
          ? { mode: "automatic", score: earned.reduce((sum, item) => sum + item.earned, 0), marking: earned }
          : { mode: "self-assessment", marking };
      } else {
        result = await submitPaper(choices);
      }
      if (signal?.aborted) return;
      markSheet = result;
      gradeView(markSheet);
      statusText("");
    } catch {
      if (!signal?.aborted) statusText(say("Could not open marking. Your answers were kept. Select Submit again.", "暂时无法查看评分。答案已保留，请再次交卷。"), true);
    } finally {
      requesting = false;
      renderControls();
    }
  }

  function tick() {
    if (runningSince === null) return;
    const elapsed = currentElapsed();
    const remaining = Math.ceil((durationMs - elapsed) / 1000);
    clock.textContent = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`;
    if (!remaining) void submit();
    else if (elapsed - (attempt.elapsedMs ?? 0) >= 10_000) save({ deferSync: true });
  }

  function updateTimer() {
    if (!timed || !attempt.startedAt || attempt.finished) return;
    const isActive = practiceActivity.active && !document.hidden && !pageHidden && !signal.aborted;
    if (isActive && runningSince === null) {
      runningSince = performance.now();
      tick();
    } else if (!isActive && runningSince !== null) {
      elapsedMs = currentElapsed();
      runningSince = null;
      save();
      void store.flush();
    }
  }

  start.addEventListener("click", () => {
    attempt.startedAt = Date.now();
    save();
    renderControls();
    updateTimer();
    questions.scrollIntoView();
  });
  finish.addEventListener("click", () => { void submit(attempt.finished); });
  finishBelow.addEventListener("click", () => { void submit(attempt.finished); });
  reset.addEventListener("click", () => { store.save(emptyPaperAttempt(), attempt); resetView(); });
  previous.addEventListener("click", () => resetView(!viewingPrevious));
  renderControls();
  if (attempt.finished) void submit(true);
  if (timed) {
    practiceActivity.addEventListener("change", updateTimer, { signal });
    document.addEventListener("visibilitychange", updateTimer, { signal, capture: true });
    window.addEventListener("pagehide", () => { pageHidden = true; updateTimer(); }, { signal, capture: true });
    window.addEventListener("pageshow", () => { pageHidden = false; updateTimer(); }, { signal });
    const interval = window.setInterval(tick, 1000);
    signal.addEventListener("abort", () => {
      updateTimer();
      window.clearInterval(interval);
    }, { once: true });
    if (attempt.startedAt && !attempt.finished && attempt.elapsedMs === undefined) save();
    updateTimer();
  }

  function button(text, className = "btn-primary") {
    const result = node("button", className, text);
    result.type = "button";
    return result;
  }

  function markingAnswer(part, language) {
    return language
      ? node("pre", "practice-content-code", questionText(part.answer))
      : node("p", "practice-content-text", questionText(part.answer));
  }
}

function makeGraph({ node, button, say, fields, attempt, key, save }) {
  const plot = node("div", "mock-plot");
  const canvas = node("canvas");
  canvas.width = 640;
  canvas.height = 360;
  canvas.setAttribute("aria-label", say("Plotting grid", "作图网格"));
  const ctx = canvas.getContext("2d");
  const index = `${key}/graph`;
  const clip = (value, limit) => Math.min(limit, Math.max(0, Math.round(value)));
  const strokes = Array.isArray(attempt.fields[index])
    ? attempt.fields[index].map((points) => points.map(([x, y]) => [clip(x, canvas.width), clip(y, canvas.height)])) : [];
  if (strokes.length) attempt.fields[index] = strokes;
  let line;
  const draw = () => {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#d4dce6";
    ctx.beginPath();
    for (let x = 0; x <= canvas.width; x += 20) { ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); }
    for (let y = 0; y <= canvas.height; y += 20) { ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); }
    ctx.stroke();
    ctx.strokeStyle = "#0b4076";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    for (const points of strokes) {
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      if (points.length === 1) ctx.lineTo(points[0][0] + 0.1, points[0][1]);
      for (const point of points.slice(1)) ctx.lineTo(...point);
      ctx.stroke();
    }
  };
  const position = (event) => {
    const box = canvas.getBoundingClientRect();
    return [clip((event.clientX - box.left) * canvas.width / box.width, canvas.width), clip((event.clientY - box.top) * canvas.height / box.height, canvas.height)];
  };
  const clear = button(say("Clear graph", "清空图线"), "btn-secondary");
  fields.push(clear);
  canvas.addEventListener("pointerdown", (event) => {
    if (clear.disabled || strokes.length >= 100) return;
    canvas.setPointerCapture(event.pointerId);
    line = [position(event)];
    strokes.push(line);
    draw();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!line || clear.disabled || line.length >= 500) return;
    line.push(position(event));
    draw();
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(event, () => { if (line) { line = null; attempt.fields[index] = strokes; save(); } });
  }
  clear.addEventListener("click", () => { strokes.length = 0; attempt.fields[index] = strokes; save(); draw(); });
  plot.append(canvas, clear);
  draw();
  return plot;
}
