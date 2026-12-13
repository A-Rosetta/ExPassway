(function () {
  const PDF_ASSETS = "/assets/vendor/byod-pdfjs/6.5.438/";
  const MAX_EDGE = 2048;
  const AUTH_TOKEN = "alevel.authToken";
  const i18n = window.ALevelI18n;
  const messages = {
    "zh-CN": {
      title: "私有文档辅导",
      intro: "打开资料并框选一道题。原始文件留在你的浏览器中。",
      signIn: "登录", selectHeading: "选择题目", fileLabel: "PDF、PNG 或 JPEG",
      fileHelp: "PDF 最大 24 MB，PNG 或 JPEG 最大 12 MB。选区中请勿包含个人信息。",
      pageLabel: "PDF 页码", cropHelp: "拖动框选一道题，或使用裁切设置。请包含题图及解题所需的全部信息。",
      cropControls: "按百分比调整选区", left: "左边界", top: "上边界", right: "右边界", bottom: "下边界",
      applyCrop: "应用选区", full: "选择整张预览", assistHeading: "获取辅导", rightsLabel: "材料使用权限",
      localHeading: "本地预览", localMode: "你的账号暂未开通 AI 辅导。你仍可在浏览器里预览资料和框选题目。",
      chooseRights: "请选择", ownWork: "材料由我本人创作", approvedWork: "我获得了明确许可，允许本站及其供应商使用 AI 处理材料",
      rightsHelp: "仅可提交符合上述条件的自编或获准材料。Cambridge 试卷、评分细则及其摘录不适用。提交时仅发送选区内的题图。",
      workersAiDisclosure: "提交时，选区内的题图由 Cloudflare Workers AI 处理。原始文件留在浏览器中。",
      rayinLunaDisclosure: "提交时，选区内的题图由 RayinAI 使用 GPT-5.6 Luna 处理。原始文件留在浏览器中。",
      submit: "获取提示", clear: "清除文档和结果", hint: "提示", steps: "查看分步解析", answer: "查看 AI 参考答案",
      checking: "正在检查访问权限…", loginRequired: "登录后即可打开文档预览。", unavailable: "暂时无法验证你的登录状态，请重新登录后再试。",
      loading: "正在本地预览…", fileType: "请选择 PDF、PNG 或 JPEG 文件。", fileSize: "文件过大，请选择较小的文档。",
      unreadableFile: "无法预览。请尝试未加密的 PDF 或清晰的图片。", invalidCrop: "请选择包含完整题目的有效区域。",
      restrictedPdf: "本地检查识别到 Cambridge 考试资料。请选择自编或明确获准用于 AI 的其他材料。",
      working: "正在生成提示…", failed: "暂时无法生成辅导内容，请稍后再试。", finished: "提示已生成。",
      providerUnavailable: "AI 辅导服务暂时不可用。选区已保留，请稍后再试。",
      timeout: "AI 辅导请求超时。选区已保留，可以重试。",
      rate: "请等待 {seconds} 秒后再试。", cleared: "本页的文档和结果已清除。", session: "登录状态已改变，请重新打开此页。",
    },
    en: {
      checking: "Checking access…", loginRequired: "Sign in to preview your document.", unavailable: "Your sign-in could not be verified. Sign in again to preview your document.",
      loading: "Preparing a local preview…", fileType: "Choose a PDF, PNG or JPEG file.", fileSize: "The file is too large. Choose a smaller document.",
      unreadableFile: "This file could not be previewed. Try an unencrypted PDF or a clear image.", invalidCrop: "Select a valid area containing the complete question.",
      restrictedPdf: "The local check found Cambridge exam material. Choose other material you created or have explicit permission to process with AI.",
      working: "Preparing a hint…", failed: "Study assistance is temporarily unavailable. Try again shortly.", finished: "Your hint is ready.",
      providerUnavailable: "The AI study service is temporarily unavailable. Your selection is ready to retry.",
      timeout: "The AI request timed out. Your selection is ready to retry.",
      rate: "Wait {seconds} seconds before trying again.", cleared: "The document and result have been cleared from this page.", session: "Your sign-in changed. Reopen this page to continue.",
      workersAiDisclosure: "Cloudflare Workers AI processes the selected image when you submit. The original file stays in your browser.",
      rayinLunaDisclosure: "RayinAI processes the selected image with GPT-5.6 Luna when you submit. The original file stays in your browser.",
    },
  };

  const byId = (name) => document.getElementById(`byod${name}`);
  const form = byId("Form");
  const fileInput = byId("File");
  const rights = byId("Rights");
  const canvas = byId("Canvas");
  const canvasWrap = byId("CanvasWrap");
  const pagePicker = byId("Page");
  const cropBox = byId("CropBox");
  const cropInputs = ["Left", "Top", "Right", "Bottom"].map(byId);
  const englishLabels = new Map(Array.from(document.querySelectorAll("[data-byod]"), (node) => [node, node.textContent]));
  let accessToken = "";
  let canAssist = false;
  let processorDisclosure = "";
  let pdfTask = null;
  let pdfDocument = null;
  let renderTask = null;
  let assistance = null;
  let selection = null;
  let drag = null;
  let documentId = 0;
  let pageRevision = 0;
  let documentReady = false;
  let currentStatus = {};

  function localize(key, values = {}) {
    const text = messages[i18n.getLanguage()]?.[key] || messages.en[key] || "";
    return text.replace(/\{(\w+)\}/g, (_match, name) => String(values[name] ?? ""));
  }

  function translatePage() {
    const lang = i18n.getLanguage();
    for (const [node, english] of englishLabels) node.textContent = messages[lang]?.[node.dataset.byod] || english;
    byId("Processor").textContent = localize(processorDisclosure);
    document.title = `${byId("Title").textContent} · ExpAssWay`;
    renderStatus();
  }

  function renderStatus() {
    byId("Status").textContent = currentStatus.text || localize(currentStatus.key, currentStatus.values);
    byId("Status").dataset.error = String(Boolean(currentStatus.error));
  }

  function setStatus(key, options = {}) {
    currentStatus = { key, ...options };
    renderStatus();
  }

  function token() { return localStorage.getItem(AUTH_TOKEN) || ""; }

  function updateSubmit() {
    byId("Submit").disabled = !canAssist || !documentReady || !selection || !rights.value || Boolean(assistance);
  }

  function setAssistAccess(available, processor = "") {
    canAssist = available;
    byId("LocalHeading").hidden = available;
    byId("LocalMode").hidden = available;
    for (const id of ["AssistHeading", "RightsField", "RightsHelp", "Submit"]) byId(id).hidden = !available;
    processorDisclosure = { "cloudflare-workers-ai": "workersAiDisclosure", "rayin-luna": "rayinLunaDisclosure" }[processor] || "";
    byId("Processor").hidden = !available || !processorDisclosure;
    byId("Processor").textContent = localize(processorDisclosure);
    rights.required = available;
    rights.disabled = !available;
    updateSubmit();
  }

  function clearAssistance() {
    assistance?.abort();
    assistance = null;
    byId("Result").hidden = true;
    byId("Hint").textContent = "";
    byId("Steps").replaceChildren();
    byId("Answer").textContent = "";
    byId("StepsBox").open = false;
    byId("AnswerBox").open = false;
  }

  function displayCrop(box) {
    cropBox.hidden = !box;
    if (!box) return;
    cropBox.style.left = `${box.left * 100}%`;
    cropBox.style.top = `${box.top * 100}%`;
    cropBox.style.width = `${(box.right - box.left) * 100}%`;
    cropBox.style.height = `${(box.bottom - box.top) * 100}%`;
  }

  function setSelection(box) {
    const valid = box && (box.right - box.left) * canvas.width >= 17 && (box.bottom - box.top) * canvas.height >= 17;
    selection = valid ? box : null;
    const bounds = selection ? [selection.left, selection.top, selection.right, selection.bottom] : [0, 0, 1, 1];
    cropInputs.forEach((input, index) => { input.value = (bounds[index] * 100).toFixed(1); });
    clearAssistance();
    displayCrop(selection);
    setStatus(valid || !box ? "" : "invalidCrop", { error: !valid && Boolean(box) });
    updateSubmit();
  }

  function clearDocument(keepFile = false) {
    documentId += 1;
    pageRevision += 1;
    documentReady = false;
    renderTask?.cancel();
    renderTask = null;
    if (pdfTask) void pdfTask.destroy().catch(() => {});
    pdfTask = pdfDocument = null;
    drag = null;
    canvas.width = canvas.height = 1;
    setSelection(null);
    byId("Preview").hidden = true;
    byId("PageField").hidden = true;
    pagePicker.replaceChildren();
    rights.value = "";
    if (!keepFile) fileInput.value = "";
  }

  async function checkAccess() {
    const candidate = token();
    form.hidden = true;
    accessToken = "";
    setAssistAccess(false);
    byId("SignIn").hidden = Boolean(candidate);
    if (!candidate) {
      setStatus("loginRequired");
      return;
    }
    setStatus("checking");
    let status;
    try {
      const response = await fetch("/api/byod/status", {
        cache: "no-store", headers: { Authorization: `Bearer ${candidate}` }, signal: AbortSignal.timeout(8000),
      });
      if (response.ok) status = (await response.json())?.data;
    } catch (_error) { /* Keep the form hidden if sign-in cannot be confirmed. */ }
    if (candidate !== token()) return;
    const canPreview = status?.previewAvailable === true;
    accessToken = canPreview ? candidate : "";
    setAssistAccess(canPreview && status?.available === true, status?.processor);
    form.hidden = !canPreview;
    byId("SignIn").hidden = canPreview;
    setStatus(canPreview ? "" : "unavailable");
  }

  function verifySession() {
    if (accessToken && accessToken === token()) return true;
    clearDocument();
    accessToken = "";
    setAssistAccess(false);
    form.hidden = true;
    byId("SignIn").hidden = Boolean(token());
    setStatus("session");
    return false;
  }

  async function recognisableCambridgeExam(page) {
    // Search the PDF text layer locally. Scans may have no searchable text,
    // so this only catches visible identifiers when the source exposes them.
    try {
      const content = await page.getTextContent();
      const text = content.items.map((item) => item.str || "").join(" ").replace(/\s+/g, " ");
      const copyright = /(?:©\s*|\bcopyright\s+)UCLES\s+20\d{2}\b/i;
      const component = /\b\d{4}\s*\/\s*\d{2}\s*\/\s*(?:F\s*\/\s*M|M\s*\/\s*J|O\s*\/\s*N)\s*\/\s*\d{2}\b/i;
      const brand = /\b(?:Cambridge (?:Assessment International|International|University Press)|UCLES)\b/i;
      const exam = /\b(?:mark scheme|question paper|specimen paper|candidate number|maximum mark|for examiners['’]? use)\b/i;
      return copyright.test(text) || component.test(text) || (brand.test(text) && exam.test(text));
    } catch (_error) {
      return false;
    }
  }

  async function renderPdfPage(pageNumber) {
    const revision = ++pageRevision;
    const expectedDocument = pdfDocument;
    const oldRender = renderTask;
    oldRender?.cancel();
    documentReady = false;
    byId("Preview").hidden = true;
    setSelection(null);
    setStatus("loading");
    if (oldRender) await oldRender.promise.catch(() => {});
    let page;
    try {
      page = await expectedDocument.getPage(pageNumber);
      if (revision !== pageRevision) return;
      const restricted = await recognisableCambridgeExam(page);
      if (revision !== pageRevision) return;
      if (restricted) {
        canvas.width = canvas.height = 1;
        if (pageNumber === 1) clearDocument();
        else {
          byId("Preview").hidden = false;
          byId("SelectionPanel").hidden = true;
        }
        setStatus("restrictedPdf", { error: true });
        return;
      }
      const natural = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(3, MAX_EDGE / Math.max(natural.width, natural.height)) });
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      renderTask = page.render({ canvas, viewport, annotationMode: 0, background: "white" });
      await renderTask.promise;
      if (revision !== pageRevision) return;
      documentReady = true;
      byId("SelectionPanel").hidden = false;
      byId("Preview").hidden = false;
      setStatus("");
    } catch (_error) {
      if (revision === pageRevision) {
        byId("Preview").hidden = false;
        byId("SelectionPanel").hidden = true;
        canvas.width = canvas.height = 1;
        setStatus("unreadableFile", { error: true });
      }
    } finally {
      if (revision === pageRevision) renderTask = null;
      page?.cleanup();
    }
  }

  async function openPdf(file, expectedDocumentId) {
    const pdfjs = await import(`${PDF_ASSETS}pdf.min.mjs`);
    const data = new Uint8Array(await file.arrayBuffer());
    if (expectedDocumentId !== documentId) return;
    pdfjs.GlobalWorkerOptions.workerSrc = `${PDF_ASSETS}pdf.worker.min.mjs`;
    pdfTask = pdfjs.getDocument({
      data, enableXfa: false, maxImageSize: 24_000_000,
      cMapUrl: `${PDF_ASSETS}cmaps/`, cMapPacked: true,
      iccUrl: `${PDF_ASSETS}iccs/`, standardFontDataUrl: `${PDF_ASSETS}standard_fonts/`, wasmUrl: `${PDF_ASSETS}wasm/`,
    });
    const opened = await pdfTask.promise;
    if (expectedDocumentId !== documentId) return;
    pdfDocument = opened;
    for (let page = 1; page <= Math.min(opened.numPages, 500); page += 1) pagePicker.add(new Option(String(page), String(page)));
    byId("PageField").hidden = opened.numPages < 2;
    await renderPdfPage(1);
  }

  async function openImage(file, expectedDocumentId) {
    const bitmap = await createImageBitmap(file);
    try {
      if (expectedDocumentId !== documentId) return;
      const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.floor(bitmap.width * scale));
      canvas.height = Math.max(1, Math.floor(bitmap.height * scale));
      const canvasContext = canvas.getContext("2d", { alpha: false });
      canvasContext.fillStyle = "white";
      canvasContext.fillRect(0, 0, canvas.width, canvas.height);
      canvasContext.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      documentReady = true;
      byId("SelectionPanel").hidden = false;
      byId("Preview").hidden = false;
      setStatus("");
    } finally { bitmap.close(); }
  }

  async function openFile(file) {
    if (!verifySession()) return;
    clearDocument(true);
    if (!file) return;
    if (file.size > 24 * 1024 * 1024) return setStatus("fileSize", { error: true });
    const expectedDocumentId = documentId;
    setStatus("loading");
    try {
      const bytes = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
      if (expectedDocumentId !== documentId) return;
      const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte);
      const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
      const pdf = !png && !jpeg && new TextDecoder("latin1").decode(bytes).includes("%PDF-");
      if (pdf) await openPdf(file, expectedDocumentId);
      else if (png || jpeg) {
        if (file.size > 12 * 1024 * 1024) return setStatus("fileSize", { error: true });
        await openImage(file, expectedDocumentId);
      } else setStatus("fileType", { error: true });
    } catch (_error) {
      if (expectedDocumentId !== documentId) return;
      clearDocument();
      setStatus("unreadableFile", { error: true });
    }
  }

  function position(event) {
    const rect = canvas.getBoundingClientRect();
    const clamp = (value) => Math.max(0, Math.min(1, value));
    return { x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height) };
  }

  function dragBounds(start, end) {
    return { left: Math.min(start.x, end.x), top: Math.min(start.y, end.y), right: Math.max(start.x, end.x), bottom: Math.max(start.y, end.y) };
  }

  async function createCrop(box) {
    const x = Math.floor(box.left * canvas.width);
    const y = Math.floor(box.top * canvas.height);
    const width = Math.ceil(box.right * canvas.width) - x;
    const height = Math.ceil(box.bottom * canvas.height) - y;
    const cropped = document.createElement("canvas");
    cropped.width = width;
    cropped.height = height;
    cropped.getContext("2d", { alpha: false }).drawImage(canvas, x, y, width, height, 0, 0, width, height);
    try { return await new Promise((resolve) => cropped.toBlob(resolve, "image/jpeg", 0.88)); }
    finally { cropped.width = cropped.height = 1; }
  }

  function displayResult(result) {
    if (result.kind === "unclear") {
      setStatus("", { text: result.message, error: true });
      return;
    }
    byId("Hint").textContent = result.hint;
    byId("Steps").replaceChildren(...result.steps.map((step) => {
      const item = document.createElement("li");
      item.textContent = step;
      return item;
    }));
    byId("Answer").textContent = result.answer;
    byId("Result").hidden = false;
    setStatus("finished");
  }

  async function submit(event) {
    event.preventDefault();
    if (!verifySession() || !canAssist || !documentReady || !selection || !rights.value || assistance) return;
    clearAssistance();
    const controller = new AbortController();
    assistance = controller;
    const selectedRights = rights.value;
    updateSubmit();
    setStatus("working");
    try {
      const crop = await createCrop(selection);
      if (controller.signal.aborted || !verifySession()) return;
      if (!crop || crop.size > 3 * 1024 * 1024) return setStatus("invalidCrop", { error: true });
      const response = await fetch("/api/byod/assist", {
        method: "POST", cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(65000)]),
        headers: {
          Authorization: `Bearer ${accessToken}`, "Content-Type": "image/jpeg",
          "X-BYOD-Rights": selectedRights, "X-BYOD-Language": i18n.getLanguage(),
        }, body: crop,
      });
      const payload = await response.json();
      if (controller.signal.aborted || !verifySession()) return;
      if (response.ok) displayResult(payload.data);
      else if (response.status === 429) setStatus("rate", { error: true, values: { seconds: payload.error?.details?.retryAfterSeconds || 30 } });
      else if (response.status === 401 || response.status === 403) {
        clearDocument();
        await checkAccess();
      } else if (response.status === 503) {
        setStatus("providerUnavailable", { error: true });
      } else if (response.status === 504) {
        setStatus("timeout", { error: true });
      } else if (response.status === 413 || response.status === 422) setStatus("invalidCrop", { error: true });
      else setStatus("failed", { error: true });
    } catch (error) {
      if (!controller.signal.aborted) setStatus(error?.name === "TimeoutError" ? "timeout" : "failed", { error: true });
    } finally {
      if (assistance === controller) assistance = null;
      updateSubmit();
    }
  }

  canvasWrap.addEventListener("pointerdown", (event) => {
    if (!documentReady || !event.isPrimary || event.button !== 0) return;
    drag = { pointer: event.pointerId, start: position(event) };
    canvasWrap.setPointerCapture(event.pointerId);
    displayCrop(null);
  });
  canvasWrap.addEventListener("pointermove", (event) => {
    if (drag?.pointer === event.pointerId) displayCrop(dragBounds(drag.start, position(event)));
  });
  canvasWrap.addEventListener("pointerup", (event) => {
    if (drag?.pointer !== event.pointerId) return;
    setSelection(dragBounds(drag.start, position(event)));
    drag = null;
  });
  canvasWrap.addEventListener("pointercancel", () => { drag = null; displayCrop(selection); });
  byId("Full").addEventListener("click", () => setSelection({ left: 0, top: 0, right: 1, bottom: 1 }));
  byId("ApplyCrop").addEventListener("click", () => {
    const [left, top, right, bottom] = cropInputs.map((input) => input.valueAsNumber / 100);
    if ([left, top, right, bottom].some((value) => !Number.isFinite(value) || value < 0 || value > 1)) {
      setStatus("invalidCrop", { error: true });
      return;
    }
    setSelection({ left, top, right, bottom });
  });
  fileInput.addEventListener("change", () => { void openFile(fileInput.files[0]); });
  pagePicker.addEventListener("change", () => { if (pdfDocument) void renderPdfPage(Number(pagePicker.value)); });
  rights.addEventListener("change", () => { clearAssistance(); setStatus(""); updateSubmit(); });
  byId("Clear").addEventListener("click", () => { clearDocument(); setStatus("cleared"); });
  form.addEventListener("submit", submit);
  window.addEventListener("alevel:languagechange", translatePage);
  window.addEventListener("storage", (event) => {
    if (event.key === AUTH_TOKEN || event.key === null) {
      clearDocument();
      accessToken = "";
      void checkAccess();
    }
  });
  window.addEventListener("pagehide", () => clearDocument());
  window.addEventListener("pageshow", (event) => { if (event.persisted) void checkAccess(); });
  translatePage();
  void checkAccess();
})();
