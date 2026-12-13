(() => {
  const { getLanguage, setLanguage } = window.ALevelI18n;
  const form = document.getElementById("admissionsForm");
  const optionsHost = document.getElementById("admissionsDestinationOptions");
  const guidesHost = document.getElementById("admissionsGuides");
  const result = document.getElementById("admissionsResult");
  const status = document.getElementById("admissionsPlanStatus");
  const guideStatus = document.getElementById("admissionsGuideStatus");
  const retryGuides = document.getElementById("admissionsRetryGuides");
  const generate = document.getElementById("admissionsGenerate");
  const signIn = document.getElementById("admissionsSignIn");
  const destinationNotice = document.getElementById("admissionsDestinationNotice");
  const toggle = document.querySelector("[data-language-toggle]");
  const yearInput = form.elements.namedItem("intakeYear");
  const monthInput = form.elements.namedItem("submissionMonth");
  const currentYear = Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Singapore", year: "numeric" }).format(new Date()));
  yearInput.min = String(currentYear);
  yearInput.max = String(currentYear + 10);
  yearInput.placeholder = String(currentYear + 2);
  let destinations = [];
  let statusMessage;
  let currentGuideStatus;

  const copy = (value) => value[getLanguage() === "zh-CN" ? "zh" : "en"];
  function textNode(tag, value) {
    const node = document.createElement(tag);
    node.textContent = value;
    return node;
  }

  const messages = {
    en: {
      system: "Application system", materials: "Common materials", sources: "Official sources",
      load: "Loading official destination guides…", loadFailed: "Official guides could not be loaded.",
      select: "Select at least one destination.", max: "Four destinations selected.", planLoading: "Building your plan…",
      loginRequired: "Sign in to generate an AI plan.", unavailable: "AI planning is temporarily unavailable. You can still use the official guides.", failed: "AI planning failed. Review the official guides and try again later.",
      timeout: "The AI request timed out. Your profile is ready to retry.",
      invalid: "Check the intake year, submission month, and profile fields. Remove any identifying or contact details.",
      cooldown: "Wait {seconds} seconds before trying again.",
    },
    "zh-CN": {
      title: "升学规划", siteControls: "网站设置", intro: "结合升学方向、当前学习情况和入学时间，规划本科申请。",
      profileHeading: "申请资料", destinations: "申请目的地", destinationsHelp: "最多选四个目的地。",
      stage: "课程阶段", stagePlaceholder: "请选择课程阶段", stageOther: "其他课程",
      currentGrade: "目前年级", gradeExample: "例如 12 年级", field: "意向专业或方向", fieldExample: "例如 工程学",
      intakeYear: "计划入学年份", submissionMonth: "计划提交申请的月份", backgroundHeading: "学业与活动经历",
      optional: "选填。已完成和已计划的经历都可以填写。", academicResults: "已获成绩和预估成绩", resultsExample: "例如 AS 数学获得 A",
      tests: "标化及语言考试", testsExample: "例如 计划 7 月考雅思", research: "科研与项目", competitions: "竞赛与奖项",
      winterActivities: "寒假活动", summerActivities: "暑假活动", interests: "兴趣", extracurricular: "课外活动",
      privacy: "生成规划时，表单内容会发送至 Cloudflare Workers AI。请勿填写姓名、联系方式或其他身份信息。",
      generate: "生成 AI 规划", signIn: "登录", guideHeading: "官方申请指南", guideIntro: "查找各目的地的申请系统、常见材料与官方来源。",
      retryGuides: "重试加载指南", resultHeading: "你的申请规划", milestones: "建议里程碑", checks: "需核实的事项",
      system: "申请系统", materials: "常见材料", sources: "官方来源",
      load: "正在加载各目的地官方指南…", loadFailed: "官方指南加载失败。",
      select: "请至少选择一个目的地。", max: "已选择四个目的地。", planLoading: "正在生成规划…",
      loginRequired: "登录后才能生成 AI 规划。", unavailable: "AI 规划暂时不可用，官方指南仍可查看。", failed: "AI 规划生成失败。请查看官方指南，或稍后重试。",
      timeout: "AI 规划请求超时。已保留填写的资料，可以重试。",
      invalid: "请检查入学年份、提交月份和表单，并移除身份信息或联系方式。", cooldown: "请等待 {seconds} 秒后重试。",
    },
  };
  const msg = (key) => messages[getLanguage()]?.[key] || messages.en[key] || "";

  function showMessage(element, message) {
    const text = message ? msg(message.key).replace("{seconds}", String(message.seconds || "")) : "";
    element.textContent = text;
    element.hidden = !text;
    element.dataset.error = String(message?.error === true);
  }

  function showPlanStatus(key, error = false, seconds) {
    statusMessage = { key, error, seconds };
    showMessage(status, statusMessage);
    signIn.hidden = key !== "loginRequired";
  }

  function showGuideStatus(key, error = false) {
    currentGuideStatus = { key, error };
    showMessage(guideStatus, currentGuideStatus);
    retryGuides.hidden = !error;
  }

  function updateDestinationLimit() {
    const checked = optionsHost.querySelectorAll("input:checked");
    const atLimit = checked.length >= 4;
    for (const checkbox of optionsHost.querySelectorAll("input:not(:checked)")) checkbox.disabled = atLimit;
    showMessage(destinationNotice, atLimit ? { key: "max" } : null);
    if (checked.length && statusMessage?.key === "select") showPlanStatus("");
  }

  function renderDestinations() {
    const selected = new Set(new FormData(form).getAll("destinationIds"));
    optionsHost.replaceChildren();
    for (const destination of destinations) {
      const label = document.createElement("label");
      label.className = "admissions-choice";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.name = "destinationIds";
      input.value = destination.id;
      input.checked = selected.has(destination.id);
      label.append(input, copy(destination.label));
      optionsHost.append(label);
    }
    updateDestinationLimit();
  }

  function renderGuides() {
    const open = new Set([...guidesHost.querySelectorAll("details[open]")].map((guide) => guide.dataset.destination));
    guidesHost.replaceChildren();
    for (const destination of destinations) {
      const details = document.createElement("details");
      details.dataset.destination = destination.id;
      details.open = open.has(destination.id);
      details.append(textNode("summary", copy(destination.label)), textNode("p", copy(destination.overview)));
      const steps = document.createElement("ol");
      for (const step of destination.steps) {
        const item = document.createElement("li");
        item.append(textNode("strong", copy(step.title)), document.createElement("br"), copy(step.description));
        steps.append(item);
      }
      const materials = document.createElement("ul");
      materials.append(...destination.materials.map((item) => textNode("li", copy(item))));
      const sources = document.createElement("ul");
      for (const source of destination.sources) {
        const link = textNode("a", copy(source.label));
        link.href = source.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        const item = document.createElement("li");
        item.append(link);
        sources.append(item);
      }
      details.append(textNode("h3", msg("system")), steps, textNode("h3", msg("materials")), materials, textNode("h3", msg("sources")), sources);
      guidesHost.append(details);
    }
  }

  async function loadGuides() {
    generate.disabled = true;
    showGuideStatus("load");
    try {
      const response = await fetch("/api/admissions/destinations", { signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error("Guide request failed");
      const guides = (await response.json()).data.destinations;
      if (!guides.length) throw new Error("Guide request returned an empty catalogue");
      destinations = guides;
      renderDestinations();
      renderGuides();
      showGuideStatus("");
      generate.disabled = false;
    } catch (_error) {
      showGuideStatus("loadFailed", true);
    }
  }

  function profileFromForm() {
    const data = new FormData(form);
    const profile = {};
    for (const key of ["currentGrade", "academicResults", "tests", "research", "winterActivities", "summerActivities", "competitions", "interests", "extracurricular"]) {
      const value = String(data.get(key) || "").trim();
      if (value) profile[key] = value;
    }
    return {
      destinationIds: data.getAll("destinationIds"),
      stage: data.get("stage"),
      intakeYear: Number(data.get("intakeYear")),
      submissionMonth: data.get("submissionMonth") || undefined,
      field: String(data.get("field") || "").trim() || undefined,
      profile,
      language: getLanguage(),
    };
  }

  function renderPlan(plan) {
    document.getElementById("admissionsSummary").textContent = plan.summary;
    const actions = plan.actions.map((action) => {
      const item = document.createElement("li");
      item.append(textNode("strong", action.title), textNode("p", action.description));
      return item;
    });
    document.getElementById("admissionsMilestones").replaceChildren(...actions);
    document.getElementById("admissionsChecks").replaceChildren(...plan.checks.map((item) => textNode("li", item)));
    result.hidden = false;
    document.getElementById("admissionsResultHeading").focus();
  }

  async function submit(event) {
    event.preventDefault();
    if (generate.disabled) return;
    const token = localStorage.getItem("alevel.authToken");
    if (!token) { showPlanStatus("loginRequired"); return; }
    const payload = profileFromForm();
    if (!payload.destinationIds.length) {
      showPlanStatus("select", true);
      optionsHost.querySelector("input")?.focus();
      return;
    }
    generate.disabled = true;
    showPlanStatus("planLoading");
    try {
      const response = await fetch("/api/admissions/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
        cache: "no-store",
        signal: AbortSignal.timeout(75000),
      });
      const body = await response.json();
      if (response.ok) {
        showPlanStatus("");
        renderPlan(body.data.plan);
        return;
      }
      if (response.status === 429) {
        const seconds = Number(body.error?.details?.retryAfterSeconds || response.headers.get("Retry-After")) || 30;
        showPlanStatus("cooldown", true, seconds);
        return;
      }
      const key = { 400: "invalid", 401: "loginRequired", 403: "loginRequired", 413: "invalid", 503: "unavailable", 504: "timeout" }[response.status] || "failed";
      showPlanStatus(key, true);
    } catch (error) {
      showPlanStatus(error?.name === "TimeoutError" ? "timeout" : "failed", true);
    } finally {
      generate.disabled = false;
    }
  }

  function addTranslation(selector, datasetKey, attribute) {
    for (const element of document.querySelectorAll(selector)) {
      element.dataset.admissionOriginal = attribute ? element.getAttribute(attribute) : element.textContent;
      const apply = () => {
        const translation = msg(element.dataset[datasetKey]) || element.dataset.admissionOriginal;
        if (attribute) element.setAttribute(attribute, translation);
        else element.textContent = translation;
      };
      window.addEventListener("alevel:languagechange", apply);
      apply();
    }
  }

  function syncLanguage() {
    const chinese = getLanguage() === "zh-CN";
    window.ALevelI18n.applyPage();
    toggle.textContent = chinese ? "EN" : "中文";
    toggle.setAttribute("aria-label", chinese ? "切换到英文" : "Switch to Chinese");
    document.title = `${document.querySelector("h1").textContent} · ExPassWay`;
    renderDestinations();
    renderGuides();
    showMessage(status, statusMessage);
    showMessage(guideStatus, currentGuideStatus);
  }

  addTranslation("[data-admission]", "admission");
  addTranslation("[data-admission-aria]", "admissionAria", "aria-label");
  addTranslation("[data-admission-placeholder]", "admissionPlaceholder", "placeholder");
  form.addEventListener("submit", submit);
  optionsHost.addEventListener("change", updateDestinationLimit);
  yearInput.addEventListener("input", () => { monthInput.max = yearInput.validity.valid ? `${yearInput.value}-12` : ""; });
  retryGuides.addEventListener("click", loadGuides);
  toggle.addEventListener("click", () => setLanguage(getLanguage() === "en" ? "zh-CN" : "en"));
  window.addEventListener("alevel:languagechange", syncLanguage);
  syncLanguage();
  loadGuides();
})();
