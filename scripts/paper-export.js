import { jsPDF } from "jspdf";
import { normalizeStructuredDocument, orderedImages, pairedMarkScheme, questionPresentationImages, structuredDisplayBlocks } from "../shared/structured-content.js";

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 14;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const PAGE_BOTTOM = PAGE_HEIGHT - MARGIN;
const documentSectionLabels = new WeakMap();

function orderedQuestions(groups) {
  return (groups || []).flatMap((group) => group.questions || []);
}

function sourceQuestionLabel(question) {
  return [question.paperSlug, question.questionNo ? `Q${question.questionNo}` : ""].filter(Boolean).join(" | ");
}

function positiveMarks(value) {
  const marks = Number(value);
  return Number.isInteger(marks) && marks > 0 ? marks : 1;
}

function questionMarks(question) {
  if (!isStructuredQuestion(question)) return positiveMarks(question.marks);
  if (!Number.isInteger(question.maxMarks) || question.maxMarks <= 0) {
    const questionId = String(question.id || question.questionId || "unknown");
    const error = new Error(`Question "${questionId}" requires official maxMarks as a positive integer.`);
    error.code = "STRUCTURED_OFFICIAL_MARKS_REQUIRED";
    error.questionId = questionId;
    throw error;
  }
  return question.maxMarks;
}

function paperMetadata(groups, options, documentTitle) {
  const questions = orderedQuestions(groups);
  const calculatedMarks = questions.reduce((total, question) => total + questionMarks(question), 0);
  const suppliedMarks = Number(options.totalMarks);
  const generatedAt = options.generatedAt || new Date().toISOString();
  return {
    questions,
    paperTitle: String(options.paperTitle || documentTitle),
    paperCode: String(options.paperCode || ""),
    subjectName: String(options.subjectName || ""),
    totalMarks: questions.some(isStructuredQuestion) ? calculatedMarks
      : Number.isFinite(suppliedMarks) && suppliedMarks >= 0 ? suppliedMarks : calculatedMarks,
    generatedAt: String(generatedAt),
  };
}

function sectionTitle(section) {
  const chapter = section.chapterNo ? `Chapter ${section.chapterNo}: ${section.chapterTitleEn || ""}` : section.chapterTitleEn;
  const title = [section.sectionCode, section.titleEn].filter(Boolean).join(" ");
  return [chapter, title].filter(Boolean).join(" - ");
}

function imageUrl(image) {
  if (typeof image === "string") return image;
  return image?.detailUrl || image?.url || image?.thumbnailUrl || "";
}

function optionRows(options) {
  if (Array.isArray(options)) {
    return options.map((value, index) => [String.fromCharCode(65 + index), value]);
  }
  return Object.entries(options || {});
}

export function isStructuredQuestion(question) {
  return String(question?.questionType ?? question?.question_type ?? "mcq").trim().toLowerCase() === "structured";
}

function blockText(block) {
  if (typeof block === "string") return block;
  if (!block || typeof block !== "object") return "";
  if (block.type === "table") {
    return [block.headers, ...(block.rows || [])].filter(Array.isArray).map((row) => row.map(String).join(" | ")).join("\n");
  }
  return String(block.text || "");
}

export function structuredTextBlocks(value = {}) {
  return structuredDisplayBlocks(value).map(blockText).filter((text) => text.trim());
}

function createDocument(title, sectionLabel = "Questions") {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  doc.setProperties({ title, creator: "ExPassway" });
  documentSectionLabels.set(doc, sectionLabel);
  return doc;
}

function textCanvas(doc) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const fontSize = doc.getFontSize() * 96 / 72;
  const family = doc.getFont().fontName === "courier" ? 'Consolas, "Courier New", monospace' : 'Arial, "Microsoft YaHei", sans-serif';
  const font = `${doc.getFont().fontStyle.includes("bold") ? "bold " : ""}${fontSize}px ${family}`;
  context.font = font;
  return { canvas, context, fontSize, font };
}

function textLines(doc, text, maxWidth) {
  const value = String(text || "");
  if (!/[^\u0000-\u00ff]/.test(value)) return doc.splitTextToSize(value, maxWidth);
  const { context } = textCanvas(doc);
  const pixelWidth = maxWidth * 96 / 25.4;
  const lines = [];
  for (const paragraph of value.split("\n")) {
    let line = "";
    for (const character of paragraph) {
      if (line && context.measureText(line + character).width > pixelWidth) {
        lines.push(line);
        line = "";
      }
      line += character;
    }
    lines.push(line);
  }
  return lines;
}

function writeLine(doc, text, x, y) {
  if (!/[^\u0000-\u00ff]/.test(text)) { doc.text(text, x, y); return; }
  const { canvas, context, fontSize, font } = textCanvas(doc);
  const width = Math.ceil(context.measureText(text).width + 2);
  const height = Math.ceil(fontSize * 1.4);
  canvas.width = width * 3;
  canvas.height = height * 3;
  context.scale(3, 3);
  context.font = font;
  context.fillStyle = "#000";
  context.fillText(text, 0, fontSize);
  doc.addImage(canvas.toDataURL("image/png"), "PNG", x, y - fontSize * 25.4 / 96,
    width * 25.4 / 96, height * 25.4 / 96, undefined, "FAST");
}

function writePaperHeader(doc, metadata, label) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  const titleLines = textLines(doc, metadata.paperTitle, CONTENT_WIDTH);
  titleLines.forEach((line, index) => writeLine(doc, line, MARGIN, 16 + index * 7));
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const facts = [
    metadata.subjectName,
    `${metadata.questions.length} questions`,
    `${metadata.totalMarks} marks`,
    `Generated ${metadata.generatedAt.slice(0, 10)}`,
  ].filter(Boolean);
  const factsLines = textLines(doc, `${label} | ${facts.join(" | ")}`, CONTENT_WIDTH);
  const factsY = 16 + titleLines.length * 7;
  factsLines.forEach((line, index) => writeLine(doc, line, MARGIN, factsY + index * 4));
  return factsY + factsLines.length * 4 + 6;
}

function addPageFooters(doc, paperCode) {
  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(90);
    doc.text("ExPassway", MARGIN, PAGE_HEIGHT - 7);
    if (paperCode) doc.text(paperCode, PAGE_WIDTH / 2, PAGE_HEIGHT - 7, { align: "center" });
    doc.text(`${page} / ${pageCount}`, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 7, { align: "right" });
    doc.setTextColor(0);
  }
}

function addPageHeading(doc, section, continued = false) {
  doc.addPage();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  const lines = textLines(doc, `${sectionTitle(section) || documentSectionLabels.get(doc)}${continued ? " (continued)" : ""}`, CONTENT_WIDTH);
  lines.forEach((line, index) => writeLine(doc, line, MARGIN, 17 + index * 5));
  return 20 + lines.length * 5;
}

function nextPageContentY(doc, section) {
  const font = doc.getFont();
  const size = doc.getFontSize();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  const lines = textLines(doc, `${sectionTitle(section) || documentSectionLabels.get(doc)} (continued)`, CONTENT_WIDTH);
  doc.setFont(font.fontName, font.fontStyle);
  doc.setFontSize(size);
  return 20 + lines.length * 5;
}

function structuredHeaderHeight(doc, question, headingHeight) {
  const source = sourceQuestionLabel(question);
  if (!source) return headingHeight;
  const font = doc.getFont();
  const size = doc.getFontSize();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  const lines = textLines(doc, `Source: ${source}`, CONTENT_WIDTH);
  doc.setFont(font.fontName, font.fontStyle);
  doc.setFontSize(size);
  return headingHeight + lines.length * 5.5 + 2;
}

function keepStructuredHeadingWithImage(doc, prepared, y, section, headerHeight) {
  if (!prepared) return y;
  const freshSpace = PAGE_BOTTOM - nextPageContentY(doc, section) - headerHeight;
  fitNearPageImage(prepared, freshSpace);
  if (prepared.height <= freshSpace + 0.01 && prepared.height + headerHeight > PAGE_BOTTOM - y + 0.01) {
    return addPageHeading(doc, section, true);
  }
  return y;
}

function writeTextBlock(doc, text, x, y, maxWidth, section) {
  const lines = textLines(doc, text, maxWidth);
  for (const line of lines) {
    if (y > PAGE_BOTTOM - 7) {
      const font = doc.getFont();
      const size = doc.getFontSize();
      y = addPageHeading(doc, section, true);
      doc.setFont(font.fontName, font.fontStyle);
      doc.setFontSize(size);
    }
    writeLine(doc, line, x, y);
    y += 5.5;
  }
  return y;
}

async function prepareImageFragment(doc, image, loadImage) {
  const source = imageUrl(image);
  if (!source) throw new Error("A question image fragment has no URL.");
  let bytes;
  if (loadImage) bytes = await loadImage(source);
  else {
    const response = await fetch(source);
    if (!response.ok) throw new Error(`Unable to load question image (${response.status}): ${source}`);
    bytes = new Uint8Array(await response.arrayBuffer());
  }
  const dimensions = doc.getImageProperties(bytes);
  if (!(dimensions.width > 0 && dimensions.height > 0)) throw new Error(`Invalid question image: ${source}`);
  const width = Math.min(CONTENT_WIDTH, dimensions.width * 25.4 / 150);
  const height = width * dimensions.height / dimensions.width;
  return { source, bytes, dimensions, width, height };
}

async function prepareLeadingStructuredImage(doc, value, loadImage, fallbackImages = []) {
  const normalized = normalizeStructuredDocument(value?.content ?? value);
  const presentationImages = questionPresentationImages(value);
  const images = presentationImages.length ? presentationImages : fallbackImages;
  const first = images.length ? orderedImages(images)[0]
    : structuredDisplayBlocks(normalized).find((entry) => entry.type === "image");
  if (!first) return null;
  return prepareImageFragment(doc, first, loadImage);
}

// A source page rendered a few millimetres taller than the PDF content area
// should stay intact. Bound this adjustment to 10%; genuinely long fragments
// retain their width and paginate instead of becoming unreadable thumbnails.
function fitNearPageImage(prepared, availableHeight) {
  if (prepared.height <= availableHeight || availableHeight / prepared.height < 0.9) return;
  const scale = availableHeight / prepared.height;
  prepared.width *= scale;
  prepared.height = availableHeight;
}

/** Locate a whitespace seam without treating persistent table rules as text. */
export function findImagePageBreak(pixels, targetRow, minimumRow) {
  const { width, height, data } = pixels;
  const target = Math.min(height - 1, Math.floor(targetRow));
  const minimum = Math.max(0, Math.ceil(minimumRow));
  if (target - minimum < 2) return null;
  const ink = (row, column) => {
    const index = (row * width + column) * 4;
    return data[index + 3] > 20 && Math.min(data[index], data[index + 1], data[index + 2]) < 245;
  };
  const bandHeight = target - minimum + 1;
  const continuous = new Uint8Array(width);
  for (let column = 0; column < width; column += 1) {
    let count = 0;
    for (let row = minimum; row <= target; row += 1) if (ink(row, column)) count += 1;
    if (count >= bandHeight * 0.95) continuous[column] = 1;
  }
  const rules = [];
  const maxRuleWidth = Math.max(2, Math.ceil(width * 0.005));
  for (let column = 0; column < width;) {
    if (!continuous[column]) { column += 1; continue; }
    const start = column;
    while (column < width && continuous[column]) column += 1;
    if (column - start <= maxRuleWidth) rules.push([start, column]);
  }
  const ignored = new Uint8Array(width);
  // A lone stem/edge is not a table grid. Require separated narrow rules, and
  // ignore only their exact persistent columns; diagram/text ink remains ink.
  if (rules.length >= 2 && rules.at(-1)[0] - rules[0][0] >= width * 0.25) {
    for (const [start, end] of rules) ignored.fill(1, start, end);
  }
  let blankRun = 0;
  for (let row = target; row >= minimum; row -= 1) {
    let blank = true;
    for (let column = 0; column < width; column += 1) {
      if (!ignored[column] && ink(row, column)) { blank = false; break; }
    }
    blankRun = blank ? blankRun + 1 : 0;
    if (blankRun >= 3) return row + 1;
  }
  return null;
}

async function writeImageFragment(doc, image, y, section, loadImage, prepared = null) {
  const fragment = prepared?.source === imageUrl(image)
    ? prepared : await prepareImageFragment(doc, image, loadImage);
  const freshSpace = PAGE_BOTTOM - nextPageContentY(doc, section);
  fitNearPageImage(fragment, freshSpace);
  const { bytes, dimensions, width, height } = fragment;
  // Keep page-sized fragments intact. Larger fragments retain their scale.
  if (height <= freshSpace + 0.01 && height > PAGE_BOTTOM - y + 0.01) {
    y = addPageHeading(doc, section, true);
  }
  let pixels = null;
  if (typeof createImageBitmap === "function" && typeof document !== "undefined") {
    const bitmap = await createImageBitmap(new Blob([bytes]));
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    context.drawImage(bitmap, 0, 0);
    pixels = context.getImageData(0, 0, bitmap.width, bitmap.height);
    bitmap.close?.();
  }
  let offset = 0;
  while (offset < height - 0.01) {
    if (PAGE_BOTTOM - y < 12) y = addPageHeading(doc, section, true);
    let slice = Math.min(height - offset, PAGE_BOTTOM - y);
    if (pixels && offset + slice < height) {
      // Search far enough back to keep a diagram or table row together. Width
      // remains constant on every clipped continuation of a long fragment.
      const target = Math.floor((offset + slice) * pixels.height / height);
      const minimum = Math.max(Math.ceil(offset * pixels.height / height) + 1, target - Math.ceil(50 * pixels.height / height));
      const seam = findImagePageBreak(pixels, target, minimum);
      if (seam !== null) slice = seam * height / pixels.height - offset;
    }
    doc.saveGraphicsState();
    doc.rect(MARGIN, y, width, slice, null);
    doc.clip();
    doc.discardPath();
    doc.addImage(bytes, dimensions.fileType || "PNG", MARGIN, y - offset, width, height, undefined, "FAST");
    doc.restoreGraphicsState();
    offset += slice;
    y += slice;
    if (offset < height - 0.01) y = addPageHeading(doc, section, true);
  }
  return y + 6;
}

const AUTHORED_LINE_HEIGHT = 6;
const AUTHORED_GRAPH_WIDTH = 170;
const AUTHORED_GRAPH_HEIGHT = 95;

function authoredPartHeight(doc, entry) {
  return textLines(doc, entry.text, CONTENT_WIDTH - 3).length * 5.5
    + entry.lines * AUTHORED_LINE_HEIGHT + (entry.graph ? AUTHORED_GRAPH_HEIGHT : 0) + 11;
}

function writeAuthoredPart(doc, entry, y, section) {
  const width = CONTENT_WIDTH - 3;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  if (y + authoredPartHeight(doc, entry) > PAGE_BOTTOM) {
    y = addPageHeading(doc, section, true);
    doc.setFont("helvetica", "normal");
  }
  y = writeTextBlock(doc, entry.text, MARGIN + 3, y, width, section);
  doc.saveGraphicsState();
  doc.setDrawColor(165);
  doc.setLineWidth(0.15);
  for (let line = 0; line < entry.lines; line += 1) {
    y += AUTHORED_LINE_HEIGHT;
    doc.line(MARGIN + 3, y, MARGIN + 3 + width, y);
  }
  if (entry.graph) {
    y += 4;
    const left = MARGIN + 3;
    for (let x = 0; x <= AUTHORED_GRAPH_WIDTH; x += 5) {
      doc.setDrawColor(x % 25 === 0 ? 155 : 215);
      doc.line(left + x, y, left + x, y + AUTHORED_GRAPH_HEIGHT);
    }
    for (let row = 0; row <= AUTHORED_GRAPH_HEIGHT; row += 5) {
      doc.setDrawColor(row % 25 === 0 ? 155 : 215);
      doc.line(left, y + row, left + AUTHORED_GRAPH_WIDTH, y + row);
    }
    y += AUTHORED_GRAPH_HEIGHT;
  }
  doc.restoreGraphicsState();
  return y + 4;
}

function authoredQuestionOpening(doc, question) {
  const blocks = question.content?.blocks ?? [];
  const firstPart = blocks.findIndex(({ type }) => type === "authored-part");
  const stem = blocks.slice(0, firstPart);
  if (firstPart < 1 || stem.some(({ type }) => type !== "text")) return 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  return 5 + stem.reduce((height, block) => height + 5.5 * textLines(doc, block.text, CONTENT_WIDTH).length + 2, 0)
    + authoredPartHeight(doc, blocks[firstPart]);
}

async function writeStructuredContent(doc, value, y, section, loadImage, fallbackImages = [], prepared = null, authoredResponseSpace = false) {
  const normalized = normalizeStructuredDocument(value?.content ?? value);
  const presentationImages = authoredResponseSpace ? [] : questionPresentationImages(value);
  const images = presentationImages.length ? presentationImages : fallbackImages;
  const entries = images.length ? [] : structuredDisplayBlocks(normalized);
  if (!images.length && !entries.some((entry) => entry.type === "image" || blockText(entry).trim())) {
    throw new Error("Structured content is missing its text and image fragments.");
  }
  for (const entry of entries) {
    if (authoredResponseSpace && entry.type === "authored-part") {
      y = writeAuthoredPart(doc, entry, y, section);
      continue;
    }
    if (entry.type === "image") {
      y = await writeImageFragment(doc, entry, y, section, loadImage, prepared);
      continue;
    }
    const text = blockText(entry);
    if (!text.trim()) continue;
    doc.setFont(entry.type === "code" || entry.type === "table" ? "courier" : "helvetica", entry.type === "heading" ? "bold" : "normal");
    doc.setFontSize(entry.type === "code" || entry.type === "table" ? 9 : 10);
    const indent = Math.min(5, Math.max(0, Number(entry.depth) || 0)) * 3;
    y = writeTextBlock(doc, text, MARGIN + indent, y, CONTENT_WIDTH - indent, section) + (entry.type === "heading" ? 1 : 2);
  }
  for (const image of orderedImages(images)) y = await writeImageFragment(doc, image, y, section, loadImage, prepared);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  return y;
}

export function answerLetter(answer) {
  const index = Number(answer);
  if (!Number.isInteger(index) || index < 0 || index > 3) {
    throw new Error("Question answer must be an index from 0 to 3.");
  }
  return String.fromCharCode(65 + index);
}

export async function createQuestionPaperPdf(groups, options = {}) {
  const metadata = paperMetadata(groups, options, "ExPassway Question Paper");
  const doc = createDocument(`${metadata.paperTitle} - Question Paper`);
  const loadImage = options.loadImage;
  let y = writePaperHeader(doc, metadata, "Question Paper");
  let currentSection = null;
  let questionNumber = 0;
  const questionIds = [];
  if (options.instructions) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    y = writeTextBlock(doc, options.instructions, MARGIN, y, CONTENT_WIDTH, {}) + 5;
  }

  for (const group of groups || []) {
    const section = group.section || {};
    const title = sectionTitle(section);
    if (group.startPaper) {
      doc.addPage();
      y = 19;
      questionNumber = 0;
    }
    const firstQuestion = group.questions?.[0];
    const startsWithIllustration = options.includeMcqStemWithImages === true
      && !isStructuredQuestion(firstQuestion) && firstQuestion?.images?.length;
    if (startsWithIllustration && y > PAGE_BOTTOM - 72) {
      doc.addPage();
      y = 24;
    } else if (y > PAGE_BOTTOM - 15) {
      y = addPageHeading(doc, section);
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    y = writeTextBlock(doc, title || "Questions", MARGIN, y, CONTENT_WIDTH, section) + 2;
    if (group.instructions) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      y = writeTextBlock(doc, group.instructions, MARGIN, y, CONTENT_WIDTH, section) + 4;
    }
    currentSection = section;

    for (const question of group.questions || []) {
      questionNumber += 1;
      questionIds.push(question.id);
      if (isStructuredQuestion(question)) {
        const opening = options.authoredResponseSpace ? authoredQuestionOpening(doc, question) : 18;
        if (y > PAGE_BOTTOM - opening) y = addPageHeading(doc, currentSection, true);
        const prepared = options.authoredResponseSpace ? null
          : await prepareLeadingStructuredImage(doc, question, loadImage, question.images || []);
        y = keepStructuredHeadingWithImage(doc, prepared, y, currentSection, structuredHeaderHeight(doc, question, 5));
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        const marks = questionMarks(question);
        doc.text(`Question ${questionNumber} [${marks} ${marks === 1 ? "mark" : "marks"}]`, MARGIN, y);
        y += 5;
        const source = sourceQuestionLabel(question);
        if (source) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(8);
          y = writeTextBlock(doc, `Source: ${source}`, MARGIN, y, CONTENT_WIDTH, currentSection) + 2;
        }
        y = await writeStructuredContent(doc, question, y, currentSection, loadImage, question.images || [], prepared, options.authoredResponseSpace);
        y += 4;
        continue;
      }
      const sources = (question.images || []).map(imageUrl).filter(Boolean);
      const images = [];
      for (const source of sources) {
        const bytes = loadImage
          ? await loadImage(source)
          : new Uint8Array(await (await fetch(source)).arrayBuffer());
        const dimensions = doc.getImageProperties(bytes);
        const width = Math.min(CONTENT_WIDTH, dimensions.width * 25.4 / 150);
        images.push({ bytes, width, height: width * dimensions.height / dimensions.width });
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      const includeStem = !sources.length || options.includeMcqStemWithImages === true;
      const neededHeight = images.length ? Math.min(images[0].height + (includeStem ? 16 : 5), PAGE_BOTTOM - 35) : 16;
      if (y + neededHeight > PAGE_BOTTOM) y = addPageHeading(doc, currentSection, true);
      const marks = questionMarks(question);
      doc.text(`Question ${questionNumber} [${marks} ${marks === 1 ? "mark" : "marks"}]`, MARGIN, y);
      y += 5;

      if (includeStem) {
        if (!String(question.stem || "").trim()) {
          throw new Error(`Question ${questionNumber} has no ${sources.length ? "readable text" : "image or readable text"}.`);
        }
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        y = writeTextBlock(doc, question.stem, MARGIN, y, CONTENT_WIDTH, currentSection) + 2;
      }
      if (sources.length) {
        for (const [index, image] of images.entries()) {
          const { bytes, width, height: naturalHeight } = image;
          if (index > 0 && y + naturalHeight > PAGE_BOTTOM) y = addPageHeading(doc, currentSection, true);
          const scale = Math.min(1, (PAGE_BOTTOM - y) / naturalHeight);
          const imageWidth = width * scale;
          const imageHeight = naturalHeight * scale;
          doc.addImage(bytes, "PNG", MARGIN, y, imageWidth, imageHeight, undefined, "FAST");
          y += imageHeight + 6;
        }
      }
      if (includeStem) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        for (const [letter, text] of optionRows(question.options)) {
          y = writeTextBlock(doc, `${letter}. ${text}`, MARGIN + 4, y, CONTENT_WIDTH - 4, currentSection);
        }
        y += 4;
      }
    }
  }

  addPageFooters(doc, metadata.paperCode);

  return {
    bytes: new Uint8Array(doc.output("arraybuffer")),
    questionCount: questionIds.length,
    questionIds,
    totalMarks: metadata.totalMarks,
    paperTitle: metadata.paperTitle,
    paperCode: metadata.paperCode,
    subjectName: metadata.subjectName,
    generatedAt: metadata.generatedAt,
    pageCount: doc.getNumberOfPages(),
  };
}

export async function createAnswerKeyPdf(groups, options = {}) {
  if (orderedQuestions(groups).some(isStructuredQuestion)) return createMarkSchemePdf(groups, options);
  const metadata = paperMetadata(groups, options, "ExPassway Answer Key");
  const doc = createDocument(`${metadata.paperTitle} - Answer Key`);
  let y = writePaperHeader(doc, metadata, "Answer Key");
  let questionNumber = 0;
  const questionIds = [];

  for (const group of groups || []) {
    const section = group.section || {};
    const title = sectionTitle(section);
    if (y > PAGE_BOTTOM - 12) y = addPageHeading(doc, section);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    y = writeTextBlock(doc, title || "Answers", MARGIN, y, CONTENT_WIDTH, section) + 2;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);

    for (const question of group.questions || []) {
      questionNumber += 1;
      questionIds.push(question.id);
      if (y > PAGE_BOTTOM - 12) y = addPageHeading(doc, section, true);
      const source = [
        question.paperSlug || "Source unavailable",
        question.questionNo ? `Q${question.questionNo}` : "",
        sectionTitle(section),
      ].filter(Boolean).join(" | ");
      y = writeTextBlock(
        doc,
        `${questionNumber}. ${answerLetter(question.answer)} - ${source}`,
        MARGIN + 2,
        y,
        CONTENT_WIDTH - 2,
        section
      );
      y += 1;
    }
    y += 3;
  }

  addPageFooters(doc, metadata.paperCode);

  return {
    bytes: new Uint8Array(doc.output("arraybuffer")),
    answerCount: questionNumber,
    questionIds,
    totalMarks: metadata.totalMarks,
    paperTitle: metadata.paperTitle,
    paperCode: metadata.paperCode,
    subjectName: metadata.subjectName,
    generatedAt: metadata.generatedAt,
    pageCount: doc.getNumberOfPages(),
  };
}

export async function createMarkSchemePdf(groups, options = {}) {
  const metadata = paperMetadata(groups, options, "ExPassway Mark Scheme");
  const doc = createDocument(`${metadata.paperTitle} - Mark Scheme`, "Mark Scheme");
  let y = writePaperHeader(doc, metadata, "Mark Scheme");
  let questionNumber = 0;
  const questionIds = [];

  for (const group of groups || []) {
    const section = group.section || {};
    const title = sectionTitle(section);
    if (y > PAGE_BOTTOM - 12) y = addPageHeading(doc, section);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    y = writeTextBlock(doc, title || "Mark Scheme", MARGIN, y, CONTENT_WIDTH, section) + 2;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);

    for (const question of group.questions || []) {
      questionNumber += 1;
      questionIds.push(question.id);
      if (y > PAGE_BOTTOM - 12) y = addPageHeading(doc, section, true);
      const scheme = isStructuredQuestion(question) ? pairedMarkScheme(question.markScheme, question.content) : null;
      const prepared = scheme ? await prepareLeadingStructuredImage(doc, scheme, options.loadImage) : null;
      y = keepStructuredHeadingWithImage(doc, prepared, y, section, structuredHeaderHeight(doc, question, 5.5));
      const marks = questionMarks(question);
      y = writeTextBlock(doc, `${questionNumber}. [${marks} ${marks === 1 ? "mark" : "marks"}]`, MARGIN + 2, y, CONTENT_WIDTH - 2, section);
      if (isStructuredQuestion(question)) {
        const source = sourceQuestionLabel(question);
        if (source) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(8);
          y = writeTextBlock(doc, `Source: ${source}`, MARGIN + 2, y, CONTENT_WIDTH - 2, section) + 2;
        }
        y = await writeStructuredContent(doc, scheme, y, section, options.loadImage, [], prepared);
      } else {
        y = writeTextBlock(doc, `${answerLetter(question.answer)} - ${[
          question.paperSlug || "Source unavailable",
          question.questionNo ? `Q${question.questionNo}` : "",
          sectionTitle(section),
        ].filter(Boolean).join(" | ")}`, MARGIN + 6, y, CONTENT_WIDTH - 6, section);
      }
      y += 2;
    }
    y += 3;
  }

  addPageFooters(doc, metadata.paperCode);

  return {
    bytes: new Uint8Array(doc.output("arraybuffer")),
    answerCount: questionNumber,
    markSchemeCount: questionNumber,
    questionIds,
    totalMarks: metadata.totalMarks,
    paperTitle: metadata.paperTitle,
    paperCode: metadata.paperCode,
    subjectName: metadata.subjectName,
    generatedAt: metadata.generatedAt,
    pageCount: doc.getNumberOfPages(),
    kind: "mark-scheme",
  };
}

export function createStudyNotesPdf({ title, sections, footerLabel = "" }) {
  const doc = createDocument(title, title);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  const titleLines = textLines(doc, title, CONTENT_WIDTH);
  titleLines.forEach((line, index) => writeLine(doc, line, MARGIN, 19 + index * 8));
  let y = 25 + titleLines.length * 8;

  for (const section of sections) {
    const pageHeading = { titleEn: section.title || title };
    if (section.startPage) {
      doc.addPage();
      y = 19;
    }
    if (section.title) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      if (y + textLines(doc, section.title, CONTENT_WIDTH).length * 5.5 + 19 > PAGE_BOTTOM) {
        doc.addPage();
        y = 19;
      }
      y = writeTextBlock(doc, section.title, MARGIN, y, CONTENT_WIDTH, pageHeading) + 3;
    }
    for (const { heading, text } of section.blocks) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      const headingHeight = heading ? textLines(doc, heading, CONTENT_WIDTH).length * 5.5 : 0;
      if (y + headingHeight + 13 > PAGE_BOTTOM) {
        y = addPageHeading(doc, pageHeading);
        doc.setFontSize(11);
      }
      if (heading) y = writeTextBlock(doc, heading, MARGIN, y, CONTENT_WIDTH, pageHeading);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10.5);
      if (text) y = writeTextBlock(doc, text, MARGIN, y, CONTENT_WIDTH, pageHeading);
      y += 4;
    }
    y += 4;
  }
  addPageFooters(doc, footerLabel);
  return new Uint8Array(doc.output("arraybuffer"));
}

export function savePdf(bytes, filename) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function createZip(entries) {
  if (!globalThis.BulkDownload?.createZip) {
    throw new Error("BulkDownload.createZip is required before creating paper archives.");
  }
  return globalThis.BulkDownload.createZip(entries);
}

export function createPaperZip(questionPdf, answerPdf) {
  return createZip([
    { name: "试卷.pdf", data: questionPdf.bytes },
    { name: "答案.pdf", data: answerPdf.bytes },
  ]);
}

export function createEquivalentPaperZip(aQuestionPdf, aAnswerPdf, bQuestionPdf, bAnswerPdf) {
  return createZip([
    { name: "A卷.pdf", data: aQuestionPdf.bytes },
    { name: "A卷答案.pdf", data: aAnswerPdf.bytes },
    { name: "B卷.pdf", data: bQuestionPdf.bytes },
    { name: "B卷答案.pdf", data: bAnswerPdf.bytes },
  ]);
}
