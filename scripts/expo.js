(function () {
  const IDLE_MS = 60000;
  const RESULT_MS = 15000;
  const BANK_URL = "../assets/expo/questions.json?v=20261128-1";
  const get = (id) => document.getElementById(id);
  const decks = new Map();
  let bank;
  let currentQuestion = null;
  let scope = "all";
  let answered = false;
  let lastActivity = Date.now();
  let answeredAt = 0;
  let lastQuestionId = "";

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function reset(focus = true) {
    currentQuestion = null;
    answered = false;
    answeredAt = 0;
    get("expoQuestion").hidden = true;
    get("expoQuestion").removeAttribute("data-question-id");
    get("expoTopics").hidden = false;
    get("expoFeedback").hidden = true;
    get("expoFeedbackTitle").textContent = "";
    get("expoExplanation").textContent = "";
    get("expoPrompt").textContent = "";
    get("expoOptions").replaceChildren();
    get("expoImage").hidden = true;
    get("expoImage").removeAttribute("src");
    get("expoSource").open = false;
    get("expoSourceLink").removeAttribute("href");
    get("expoResetStatus").textContent = "";
    if (focus) get("expoTopicsTitle").focus();
  }

  function drawQuestion(category) {
    let deck = decks.get(category);
    // A question seen in another mode also counts as seen when it is the last card.
    if (deck?.length === 1 && deck[0].id === lastQuestionId) deck.length = 0;
    if (!deck?.length) {
      deck = bank.questions.filter(
        (question) => category === "all" || question.category === category
      );
      for (let i = deck.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      decks.set(category, deck);
    }
    if (deck.length > 1 && deck[deck.length - 1].id === lastQuestionId) {
      [deck[0], deck[deck.length - 1]] = [deck[deck.length - 1], deck[0]];
    }
    const question = deck.pop();
    lastQuestionId = question.id;
    return question;
  }

  function showQuestion(category) {
    scope = category;
    currentQuestion = drawQuestion(category);
    answered = false;
    answeredAt = 0;
    lastActivity = Date.now();
    const topic = bank.categories.find((item) => item.id === currentQuestion.category);
    get("expoTopics").hidden = true;
    get("expoQuestion").hidden = false;
    get("expoQuestion").dataset.questionId = currentQuestion.id;
    get("expoCategoryName").textContent = topic.name;
    get("expoDifficulty").textContent = { easy: "轻松上手", medium: "想一想", tricky: "有点挑战" }[
      currentQuestion.difficulty
    ];
    get("expoPrompt").textContent = currentQuestion.prompt;
    get("expoFeedback").hidden = true;
    get("expoSource").open = false;
    get("expoExplanation").textContent = "";
    get("expoResetStatus").textContent = "";
    get("expoImage").hidden = !currentQuestion.image;
    if (currentQuestion.image) {
      get("expoImage").src = `../assets/expo/images/${currentQuestion.image}`;
      get("expoImage").alt = currentQuestion.imageAlt;
    } else {
      get("expoImage").removeAttribute("src");
    }
    get("expoOptions").replaceChildren(
      ...currentQuestion.options.map((option, index) => {
        const button = element("button", "expo-option");
        button.type = "button";
        button.dataset.answer = String(index);
        button.append(
          element("span", "expo-option__letter", String.fromCharCode(65 + index)),
          element("span", "expo-option__text", option)
        );
        button.addEventListener("click", () => answer(index));
        return button;
      })
    );
    get("expoNext").textContent = category === "all" ? "随便再来一题 ↗" : "这个主题，再来一题 ↗";
    get("expoPrompt").focus();
  }

  function answer(index) {
    if (!currentQuestion || answered) return;
    answered = true;
    answeredAt = Date.now();
    const correct = index === currentQuestion.answer;
    get("expoOptions")
      .querySelectorAll("button")
      .forEach((button, i) => {
        button.disabled = true;
        if (i === currentQuestion.answer) {
          button.classList.add("is-correct");
          button.append(element("span", "expo-option__mark", "✓ 正确"));
        } else if (i === index) {
          button.classList.add("is-wrong");
          button.append(element("span", "expo-option__mark", "× 已选"));
        }
      });
    get("expoFeedback").hidden = false;
    get("expoFeedback").dataset.correct = String(correct);
    get("expoFeedbackTitle").textContent = correct
      ? "答对了！这题没难倒你。"
      : `正确答案是 ${String.fromCharCode(65 + currentQuestion.answer)}，原来如此！`;
    get("expoExplanation").textContent = currentQuestion.explanation;
    const source = currentQuestion.source;
    get("expoSource").hidden = !source?.url;
    if (source?.url) {
      get("expoSourceLink").href = source.url;
      get("expoSourceLink").textContent = source.title;
    }
    updateTimer();
    get("expoFeedbackTitle").focus({ preventScroll: true });
    get("expoFeedback").scrollIntoView({ block: "nearest" });
  }

  function updateTimer() {
    if (!currentQuestion) return;
    const remaining = (answered ? answeredAt + RESULT_MS : lastActivity + IDLE_MS) - Date.now();
    if (remaining <= 0) {
      reset();
    } else if (answered) {
      get("expoResetStatus").textContent =
        `${Math.ceil(remaining / 1000)} 秒后回到主题页，让下一位也来试试。`;
    }
  }

  async function loadBank() {
    get("expoRetry").hidden = true;
    get("expoLoadStatus").hidden = false;
    get("expoLoadStatus").textContent = "正在准备题目……";
    try {
      const response = await fetch(BANK_URL, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error("Question bank unavailable");
      bank = await response.json();
      if (
        !bank.categories?.length ||
        !bank.questions?.length ||
        bank.categories.some(
          (category) => !bank.questions.some((question) => question.category === category.id)
        )
      ) {
        throw new Error("Question bank incomplete");
      }
      get("expoCategoryGrid").replaceChildren(
        ...bank.categories.map((category) => {
          const button = element("button", "expo-topic");
          button.type = "button";
          button.dataset.category = category.id;
          button.dataset.tone = category.tone;
          const icon = element("span", "expo-topic__symbol", category.symbol);
          icon.setAttribute("aria-hidden", "true");
          const text = element("span", "expo-topic__copy");
          text.append(element("strong", "", category.name), element("span", "", category.tagline));
          const arrow = element("span", "expo-topic__arrow", "↗");
          arrow.setAttribute("aria-hidden", "true");
          button.append(icon, text, arrow);
          button.addEventListener("click", () => showQuestion(category.id));
          return button;
        })
      );
      get("expoBankCount").textContent =
        `${bank.categories.length} 个主题 · ${bank.questions.length} 道题`;
      get("expoLoadStatus").hidden = true;
      get("expoRandom").disabled = false;
    } catch {
      get("expoLoadStatus").textContent = "题目暂时没加载出来，检查网络后再试一次。";
      get("expoRetry").hidden = false;
    } finally {
      get("expoCategoryGrid").setAttribute("aria-busy", "false");
    }
  }

  get("expoRandom").addEventListener("click", () => showQuestion("all"));
  get("expoNext").addEventListener("click", () => showQuestion(scope));
  ["expoNextPerson", "expoChangeTopic", "expoResultTopics"].forEach((id) =>
    get(id).addEventListener("click", () => reset())
  );
  get("expoRetry").addEventListener("click", loadBank);
  get("expoTheme").addEventListener("click", () => {
    const dark = document.documentElement.getAttribute("data-theme") !== "dark";
    document.documentElement.toggleAttribute("data-theme", dark);
    if (dark) document.documentElement.setAttribute("data-theme", "dark");
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    try {
      localStorage.setItem("app-theme", dark ? "dark" : "light");
    } catch {
      /* Theme still works when storage is unavailable. */
    }
  });
  document.addEventListener("pointerdown", () => {
    lastActivity = Date.now();
  });
  document.addEventListener("keydown", (event) => {
    lastActivity = Date.now();
    if (event.key === "Escape") reset();
    const index = Number(event.key) - 1;
    if (
      currentQuestion &&
      !answered &&
      /^[123]$/.test(event.key) &&
      index < currentQuestion.options.length &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      answer(index);
    }
  });
  window.setInterval(updateTimer, 1000);
  loadBank();
})();
