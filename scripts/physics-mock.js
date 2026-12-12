export async function renderPhysicsMock({ number, review, token, container, node, say, localized, diagramUrl, renderTable, statusText }) {
  const url = `/api/original-practice/0625/mocks/${number}`;
  const query = review ? "?review=1" : "";
  const headers = review && token ? { Authorization: `Bearer ${token}` } : {};
  const response = await fetch(url + query, { cache: "no-store", headers });
  if (!response.ok) throw new Error("Mock paper unavailable");
  const { data: paper } = await response.json();
  const title = `Paper ${paper.number} · ${localized(paper.title)}`;
  const storageKey = `expassway.mock.${paper.id}`;
  const emptyAttempt = () => ({ startedAt: 0, finished: false, fields: {}, marks: {} });
  let attempt = emptyAttempt();
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (saved && Number.isFinite(saved.startedAt) && saved.fields && saved.marks) attempt = saved;
  } catch { /* The paper also works in browsers with storage disabled. */ }
  const save = () => {
    try { sessionStorage.setItem(storageKey, JSON.stringify(attempt)); } catch { /* Keep the in-page attempt. */ }
  };

  const clock = node("span", "mock-clock");
  clock.id = "mockClock";
  const score = node("p", "mock-score");
  score.setAttribute("role", "status");
  const toolbar = node("div", "mock-toolbar");
  const start = button(say("Start timed paper", "开始计时"));
  const finish = button(say("Submit paper", "交卷"));
  const print = button(say("Print / Save PDF", "打印／存为 PDF"), "btn-secondary");
  const reset = button(say("Start a new attempt", "重新作答"), "btn-secondary");
  const back = node("a", "btn-secondary", say("All papers and topics", "所有试卷和考点"));
  back.href = `?subject=0625${review ? "&review=1" : ""}`;
  toolbar.append(start, finish, print, reset, back, clock);

  const sheet = node("article", "mock-paper");
  const meta = node("p", "practice-muted", say(`${paper.minutes} minutes · ${paper.marks} marks · ${paper.questionCount} questions`, `${paper.minutes} 分钟 · ${paper.marks} 分 · ${paper.questionCount} 题`));
  const heading = node("header", "mock-cover");
  heading.append(node("h2", "", title), meta);
  heading.append(node("p", "", paper.instructions || (paper.type === "mcq"
    ? "Answer all questions. Choose one answer, A, B, C or D, for each question. Each correct answer scores one mark."
    : "Answer all questions. Show your working and include units where appropriate. The number of marks is shown for each part.")));
  sheet.append(heading);
  const questions = node("div", "mock-questions");
  const fields = [];
  const results = new Map();
  const labels = new Map();
  for (const [index, question] of paper.questions.entries()) {
    const card = node("section", "practice-question mock-question");
    card.id = `mock-q${index + 1}`;
    const caption = paper.type === "mcq" ? `${index + 1}` : `${index + 1} · ${question.marks} marks`;
    card.append(node("h3", "", caption), node("p", "practice-content-text", question.stem.en));
    if (question.figure) {
      const figure = node("figure", "practice-image");
      const image = node("img");
      image.src = diagramUrl(question.figure);
      image.alt = question.figure.alt.en;
      figure.append(image);
      card.append(figure);
    }
    if (question.table) card.append(renderTable({ ...question.table, headersZh: question.table.headers }));
    if (question.type === "mcq") {
      const choices = node("fieldset", "practice-choice-options");
      choices.append(node("legend", "practice-muted", "Choose one answer"));
      for (const [value, option] of question.options.entries()) {
        const label = node("label", "practice-choice-option");
        const radio = node("input");
        radio.type = "radio";
        radio.name = question.id;
        radio.value = String(value);
        radio.checked = attempt.fields[question.id] === value;
        radio.addEventListener("change", () => { attempt.fields[question.id] = value; save(); });
        label.append(radio, `${String.fromCharCode(65 + value)}. ${typeof option === "string" ? option : option.en}`);
        choices.append(label);
        fields.push(radio);
      }
      card.append(choices);
    } else {
      for (const part of question.parts) {
        const key = `${question.id}/${part.id}`;
        const label = node("label", "mock-answer");
        label.append(node("span", "practice-content-text", `(${part.id}) ${part.prompt.en}`), node("strong", "", `[${part.marks}]`));
        const answer = node("textarea");
        answer.rows = Math.min(8, Math.max(2, part.marks));
        answer.maxLength = 3000;
        answer.value = typeof attempt.fields[key] === "string" ? attempt.fields[key] : "";
        answer.placeholder = part.graph ? say("Record axes, units or calculations here", "在此记录坐标轴、单位或计算") : "";
        answer.addEventListener("input", () => { attempt.fields[key] = answer.value; save(); });
        fields.push(answer);
        label.append(answer);
        card.append(label);
        if (part.graph) card.append(makeGraph({ node, button, say, fields, attempt, key, save }));
        labels.set(key, part);
      }
    }
    const marking = node("section", "practice-grade-result mock-marking");
    marking.hidden = true;
    results.set(question.id, marking);
    card.append(marking);
    questions.append(card);
  }
  sheet.append(questions);
  container.replaceChildren(toolbar, score, sheet);
  if (paper.hasSupervisorGuide) {
    const supervisor = node("details", "mock-supervisor");
    const guidance = node("p", "practice-content-text");
    supervisor.append(node("summary", "", say("Teacher setup and safety (includes reference readings)", "教师准备与安全说明（含参考读数）")), guidance);
    supervisor.addEventListener("toggle", async () => {
      if (!supervisor.open || guidance.dataset.loaded || guidance.dataset.loading) return;
      guidance.dataset.loading = "true";
      guidance.textContent = say("Loading teacher setup…", "正在加载教师准备说明…");
      try {
        const setup = await fetch(`${url}/setup${query}`, { cache: "no-store", headers });
        if (!setup.ok) throw new Error("Teacher setup unavailable");
        guidance.textContent = (await setup.json()).data.supervisor;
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
  const deadline = () => attempt.startedAt + paper.minutes * 60_000;
  function renderControls() {
    const active = Boolean(attempt.startedAt);
    start.hidden = active;
    finish.hidden = !active || Boolean(markSheet);
    finishBelow.hidden = finish.hidden;
    finish.disabled = finishBelow.disabled = requesting;
    reset.hidden = !markSheet;
    clock.hidden = !active;
    questions.hidden = !active;
    for (const field of fields) field.disabled = !active || attempt.finished;
  }

  function gradeView(data) {
    const selections = [];
    const refreshScore = () => {
      const marks = data.mode === "automatic" ? data.score : selections.filter(({ checked }) => checked).length;
      score.textContent = `${data.mode === "automatic" ? say("Score", "得分") : say("Self-assessed score", "自评得分")} ${marks} / ${paper.marks}`;
    };
    for (const item of data.marking) {
      const block = results.get(item.id);
      block.hidden = false;
      if (data.mode === "automatic") {
        const verdict = item.earned ? say("Correct", "正确") : say("Correct option", "正确选项");
        block.replaceChildren(node("strong", "", `${verdict} · ${String.fromCharCode(65 + item.correctIndex)}`), node("p", "", item.explanation.en));
        continue;
      }
      block.replaceChildren(node("strong", "", say("Mark your answer against the points below", "逐条核对给分点")));
      for (const part of item.parts) {
        const key = `${item.id}/${part.id}`;
        const fieldset = node("fieldset", "original-rubric");
        fieldset.append(node("legend", "", `(${part.id}) [${labels.get(key).marks}]`), node("p", "practice-content-text", part.answer.en));
        for (const [index, point] of part.criteria.entries()) {
          const markKey = `${key}/${index}`;
          const label = node("label");
          const check = node("input");
          check.type = "checkbox";
          check.checked = attempt.marks[markKey] === true;
          check.addEventListener("change", () => { attempt.marks[markKey] = check.checked; save(); refreshScore(); });
          label.append(check, point.en);
          fieldset.append(label);
          selections.push(check);
        }
        block.append(fieldset);
      }
    }
    refreshScore();
  }

  async function submit() {
    if (requesting || markSheet || !attempt.startedAt) return;
    attempt.finished = true;
    requesting = true;
    save();
    renderControls();
    try {
      const choices = paper.type === "mcq" ? paper.questions.map(({ id }) => attempt.fields[id] ?? null) : [];
      const submission = await fetch(`${url}/submit${query}`, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ choices }) });
      if (!submission.ok) throw new Error("Marking unavailable");
      markSheet = (await submission.json()).data;
      gradeView(markSheet);
      statusText("");
    } catch {
      statusText(say("Could not open marking. Your answers were kept. Select Submit again.", "暂时无法查看评分。答案已保留，请再次交卷。"), true);
    } finally {
      requesting = false;
      renderControls();
    }
  }

  function tick() {
    if (!attempt.startedAt) return;
    if (attempt.finished) { clock.textContent = say("Submitted", "已交卷"); return; }
    const remaining = Math.max(0, Math.ceil((deadline() - Date.now()) / 1000));
    clock.textContent = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`;
    if (!remaining) void submit();
  }

  start.addEventListener("click", () => { attempt.startedAt = Date.now(); save(); renderControls(); tick(); questions.scrollIntoView(); });
  finish.addEventListener("click", submit);
  finishBelow.addEventListener("click", submit);
  print.addEventListener("click", () => window.print());
  reset.addEventListener("click", () => { attempt = emptyAttempt(); save(); location.reload(); });
  renderControls();
  if (attempt.finished) void submit();
  tick();
  window.setInterval(tick, 1000);

  function button(text, className = "btn-primary") {
    const result = node("button", className, text);
    result.type = "button";
    return result;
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
  const strokes = Array.isArray(attempt.fields[index]) ? attempt.fields[index] : [];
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
    return [Math.round((event.clientX - box.left) * canvas.width / box.width), Math.round((event.clientY - box.top) * canvas.height / box.height)];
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
