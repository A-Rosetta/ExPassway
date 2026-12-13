import "./fixtures/pre-retirement-clock.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Miniflare } from "miniflare";
import { unstable_splitSqlQuery } from "wrangler";
import { handleAuthApiRequest } from "../cloudflare/auth-api.js";
import { handleLearningApiRequest } from "../cloudflare/learning-api.js";

const AUTH_SECRET = "test-only-auth-secret-with-at-least-32-bytes";

async function issueToken(userId) {
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({
    sub: userId,
    email: "admin@example.com",
    role: "admin",
    iat: now,
    exp: now + 3600,
  })).toString("base64url");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(AUTH_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = Buffer.from(await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payload)
  )).toString("base64url");
  return `${payload}.${signature}`;
}

async function api(handler, db, token, path, options = {}, bindings = {}) {
  const headers = new Headers(options.headers || {});
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (options.body) headers.set("Content-Type", "application/json");
  const response = await handler(new Request(`https://expassway.test${path}`, {
    ...options,
    headers,
  }), { DB: db, AUTH_SECRET, ...bindings });
  return {
    response,
    payload: await response.json().catch(() => null),
  };
}

const mf = new Miniflare({
  compatibilityDate: "2026-07-29",
  d1Databases: { DB: "learning-api-test" },
  modules: true,
  script: "export default { fetch() { return new Response('ok'); } };",
});

try {
  const db = await mf.getD1Database("DB");
  for (const file of [
    "../migrations/0001_initial.sql",
    "../migrations/0002_supabase_auth.sql",
    "../migrations/0003_admin_platform.sql",
    "../migrations/0011_saved_papers.sql",
    "../migrations/0019_9618_structured_content.sql",
  ]) {
    const sql = await readFile(new URL(file, import.meta.url), "utf8");
    for (const statement of unstable_splitSqlQuery(sql)) {
      await db.prepare(statement).run();
    }
  }

  const savedPaperColumns = await db.prepare("PRAGMA table_info(saved_papers)").all();
  assert.deepEqual(
    savedPaperColumns.results.map((column) => column.name),
    [
      "id", "user_id", "paper_code", "title", "subject_code",
      "curriculum_version_id", "build_mode", "build_seed", "status",
      "question_count", "total_marks", "settings", "blueprint",
      "parent_paper_id", "created_at", "updated_at",
    ],
  );
  const savedItemColumns = await db.prepare("PRAGMA table_info(saved_paper_items)").all();
  assert.deepEqual(
    savedItemColumns.results.map((column) => column.name),
    ["paper_id", "question_id", "position", "marks", "section_id", "source_group", "created_at"],
  );

  const userId = "11111111-1111-4111-8111-111111111111";
  const otherUserId = "22222222-2222-4222-8222-222222222222";
  await db.batch([
    db.prepare(`
      INSERT INTO users (id, email, display_name, role, supabase_user_id)
      VALUES (?, 'admin@example.com', 'Admin', 'admin', 'supabase-admin')
    `).bind(userId),
    db.prepare(`
      INSERT INTO users (id, email, display_name, role, supabase_user_id)
      VALUES (?, 'other@example.com', 'Other', 'student', 'supabase-other')
    `).bind(otherUserId),
    db.prepare(`
      INSERT INTO exam_subjects (code, name, name_zh, asset_key)
      VALUES ('0610', 'Biology', '生物', 'biology')
    `),
    db.prepare(`
      INSERT INTO exam_papers (
        slug, subject_code, year, season, paper_number, variant,
        duration_minutes, source_question_count, valid_question_count,
        qp_file_name, ms_file_name, status
      ) VALUES (
        '0610_s19_qp_21', '0610', 2019, 's', 2, 1,
        45, 40, 40, '0610_s19_qp_21.pdf', '0610_s19_ms_21.pdf', 'published'
      )
    `),
    db.prepare(`
      INSERT INTO exam_papers (
        slug, subject_code, year, season, paper_number, variant,
        duration_minutes, source_question_count, valid_question_count,
        qp_file_name, ms_file_name, status
      ) VALUES (
        '0610_s23_qp_21', '0610', 2023, 's', 2, 1,
        45, 40, 40, '0610_s23_qp_21.pdf', '0610_s23_ms_21.pdf', 'published'
      )
    `),
    db.prepare(`
      INSERT INTO question_bank (
        id, board, subject, paper, difficulty, topic, year, stem, options,
        answer, mistake_type, skills, hints, images, subject_code, paper_slug,
        question_no, active
      ) VALUES (
        'question-2019', 'CIE', 'IGCSE Biology', 'MCQ', '基础', 'Cells', '2019',
        'Which structure controls the cell?', '["Cell membrane","Nucleus","Cytoplasm","Vacuole"]',
        1, 'concept', '["recall"]', '["Recall the control centre."]', '[{"url":"/assets/test/q01.png"}]',
        '0610', '0610_s19_qp_21', 1, 1
      )
    `),
    db.prepare(`
      INSERT INTO question_bank (
        id, board, subject, paper, difficulty, topic, year, stem, options,
        answer, mistake_type, skills, hints, images, subject_code, paper_slug,
        question_no, active
      ) VALUES (
        'question-2023', 'CIE', 'IGCSE Biology', 'MCQ', '基础', 'Cells', '2023',
        'Which structure contains genetic material?', '["Cell wall","Nucleus","Cytoplasm","Vacuole"]',
        1, 'concept', '["recall"]', '[]', '[{"url":"/assets/test/q02.png"}]',
        '0610', '0610_s23_qp_21', 2, 1
      )
    `),
    db.prepare(`
      INSERT INTO question_bank (
        id, board, subject, paper, difficulty, topic, year, stem, options,
        answer, mistake_type, skills, hints, images, subject_code, paper_slug,
        question_no, active
      ) VALUES (
        'question-2024', 'CIE', 'IGCSE Biology', 'MCQ', '基础', 'Cells', '2024',
        'This question must not enter the chapter pool.', '["A","B","C","D"]',
        0, 'concept', '[]', '[]', '[]', '0610', '0610_s24_qp_21', 1, 0
      )
    `),
  ]);
  const token = await issueToken(userId);
  const otherToken = await issueToken(otherUserId);

  {
    const missing = await api(
      handleLearningApiRequest,
      db,
      "",
      `/api/users/${userId}/practices`
    );
    assert.equal(missing.response.status, 401);
    assert.equal(missing.payload.error.code, "UNAUTHORIZED");

    const forbidden = await api(
      handleLearningApiRequest,
      db,
      token,
      `/api/users/${otherUserId}/practices`
    );
    assert.equal(forbidden.response.status, 403);
    assert.equal(forbidden.payload.error.code, "FORBIDDEN");
  }

  {
    const updated = await api(handleAuthApiRequest, db, token, "/api/auth/me", {
      method: "PATCH",
      body: JSON.stringify({
        displayName: "Agent R",
        grade: "IGCSE",
        targetScore: 90,
        language: "en",
      }),
    });
    assert.equal(updated.response.status, 200);
    assert.equal(updated.payload.data.displayName, "Agent R");
    assert.equal(updated.payload.data.targetScore, 90);

    const pet = await api(handleAuthApiRequest, db, token, "/api/auth/me/pet", {
      method: "PATCH",
      body: JSON.stringify({
        enabled: false,
        skin: "codex-glass",
        position: { x: 0.1, y: 0.2 },
      }),
    });
    assert.equal(pet.response.status, 200);
    assert.deepEqual(pet.payload.data, {
      enabled: false,
      skin: "codex-glass",
      position: { x: 0.1, y: 0.2 },
    });
  }

  let notebookEntryId;
  {
    const submitted = await api(handleLearningApiRequest, db, token, "/api/papers/submit-local", {
      method: "POST",
      body: JSON.stringify({
        userId,
        selection: {
          grade: "IGCSE",
          board: "CIE",
          subject: "IGCSE Biology",
          paper: "MCQ",
        },
        questions: [{ id: "question-2019" }],
        answers: [{ selectedIndex: 0, hintsUsed: 1 }],
        language: "en",
      }),
    });
    assert.equal(submitted.response.status, 200);
    assert.equal(submitted.payload.data.result.wrong, 1);
    assert.equal(submitted.payload.data.result.hintUsedQuestions, 1);
    assert.equal(submitted.payload.data.analysis.hintRate, 100);

    const history = await api(
      handleLearningApiRequest,
      db,
      token,
      `/api/users/${userId}/practices?limit=20`
    );
    assert.equal(history.response.status, 200);
    assert.equal(history.payload.data.length, 1);
    assert.equal(history.payload.data[0].status, "submitted");

    const notebook = await api(
      handleLearningApiRequest,
      db,
      token,
      `/api/users/${userId}/notebook`
    );
    assert.equal(notebook.response.status, 200);
    assert.equal(notebook.payload.data.length, 1);
    assert.equal(notebook.payload.data[0].wrongCount, 1);
    notebookEntryId = notebook.payload.data[0].id;

    const afterCutoff = { CAMBRIDGE_RETIREMENT_AT: "2026-01-01T00:00:00Z" };
    const historyArchive = await api(handleLearningApiRequest, db, token, `/api/users/${userId}/practices`, {}, afterCutoff);
    const row = historyArchive.payload.data.find((item) => item.status === "submitted");
    assert.equal(row.sourceRetired, true);
    assert.equal(row.result.total, 1);
    assert.equal(row.result.wrong, 1);
    assert.equal(row.result.hintUsedQuestions, 1);
    assert.deepEqual(row.questions, []);
    assert.deepEqual(row.result.details, []);
    assert.equal(row.answers, null);
    const notebookArchive = await api(handleLearningApiRequest, db, token, `/api/users/${userId}/notebook`, {}, afterCutoff);
    const entry = notebookArchive.payload.data[0];
    assert.equal(entry.sourceRetired, true);
    assert.equal(entry.wrongCount, 1);
    assert.equal(entry.stem, "");
    assert.equal(entry.answerText, "");
    assert.equal(entry.hasQuestionImage, false);

    const mastered = await api(
      handleLearningApiRequest,
      db,
      token,
      `/api/users/${userId}/notebook/${notebookEntryId}`,
      { method: "PATCH", body: JSON.stringify({ mastered: true }) }
    );
    assert.equal(mastered.response.status, 200);
    assert.equal(mastered.payload.data.mastered, true);
  }

  await db.batch([
    db.prepare(`
      INSERT INTO curriculum_versions (
        id, subject_code, qualification, exam_year_start, exam_year_end, version, active
      ) VALUES ('bio-version', '0610', 'IGCSE', 2026, 2028, '2026-2028', 1)
    `),
    db.prepare(`
      INSERT INTO curriculum_sections (
        id, curriculum_version_id, syllabus_code, title_en, title_zh,
        level, core_level, sort_order
      ) VALUES (
        'syllabus-section', 'bio-version', 'B1.1', 'Cells', '细胞',
        'statement', 'core', 1
      )
    `),
    db.prepare(`
      INSERT INTO coursebook_chapters (
        id, book_key, chapter_no, title_en, title_zh, sort_order
      ) VALUES ('chapter-1', 'biology-4e', 1, 'Cells', '细胞', 1)
    `),
    db.prepare(`
      INSERT INTO coursebook_sections (
        id, coursebook_chapter_id, section_code, title_en, title_zh, sort_order
      ) VALUES ('book-section', 'chapter-1', '1.1', 'Cell structure', '细胞结构', 1)
    `),
    db.prepare(`
      INSERT INTO coursebook_section_mappings (coursebook_section_id, curriculum_section_id)
      VALUES ('book-section', 'syllabus-section')
    `),
    db.prepare(`
      INSERT INTO curriculum_sections (
        id, curriculum_version_id, syllabus_code, title_en, title_zh,
        level, core_level, sort_order
      ) VALUES (
        'syllabus-section-2', 'bio-version', 'B1.2', 'Cell division', '细胞分裂',
        'statement', 'core', 2
      )
    `),
    db.prepare(`
      INSERT INTO coursebook_sections (
        id, coursebook_chapter_id, section_code, title_en, title_zh, sort_order
      ) VALUES ('book-section-2', 'chapter-1', '1.2', 'Cell division', '细胞分裂', 2)
    `),
    db.prepare(`
      INSERT INTO coursebook_section_mappings (coursebook_section_id, curriculum_section_id)
      VALUES ('book-section-2', 'syllabus-section-2')
    `),
    db.prepare(`
      INSERT INTO question_section_mappings (
        question_id, curriculum_section_id, coursebook_section_id,
        is_primary, confidence, status, source, similar_question_group
      ) VALUES (
        'question-2019', 'syllabus-section', 'book-section',
        1, 1, 'reviewed', 'manual', 'cells-control'
      )
    `),
    db.prepare(`
      INSERT INTO question_section_mappings (
        question_id, curriculum_section_id, coursebook_section_id,
        is_primary, confidence, status, source
      ) VALUES ('question-2024', 'syllabus-section', 'book-section', 1, 1, 'reviewed', 'manual')
    `),
    db.prepare(`
      INSERT INTO question_section_mappings (
        question_id, curriculum_section_id, coursebook_section_id,
        is_primary, confidence, status, source, similar_question_group
      ) VALUES (
        'question-2023', 'syllabus-section-2', 'book-section-2',
        1, 1, 'reviewed', 'manual', 'cells-genetic'
      )
    `),
    db.prepare(`
      INSERT INTO question_bank (
        id, board, subject, paper, difficulty, topic, year, stem, options,
        answer, mistake_type, skills, hints, images, subject_code, paper_slug,
        question_no, active
      ) VALUES (
        'question-pending', 'CIE', 'IGCSE Biology', 'MCQ', 'foundation', 'Cells', '2023',
        'This mapping has not been reviewed.', '["A","B","C","D"]',
        0, 'concept', '[]', '[]', '[{"url":"/assets/test/pending.png"}]',
        '0610', '0610_s23_qp_21', 3, 1
      )
    `),
    db.prepare(`
      INSERT INTO question_section_mappings (
        question_id, curriculum_section_id, coursebook_section_id,
        is_primary, confidence, status, source
      ) VALUES ('question-pending', 'syllabus-section', 'book-section', 1, 0.6, 'suggested', 'rule')
    `),
  ]);

  {
    const search = await api(
      handleLearningApiRequest,
      db,
      token,
      "/api/paper-builder/questions?subjectCode=0610&page=1&pageSize=20"
    );
    assert.equal(search.response.status, 200);
    assert.ok(search.payload.data.items.some((item) => item.id === "question-2019"));
    assert.ok(search.payload.data.items.some((item) => item.id === "question-pending"));
    assert.ok(search.payload.data.items.every((item) => item.id !== "question-2024"));
    assert.equal(search.payload.data.page, 1);
    assert.equal(search.payload.data.pageSize, 20);

    const reviewedSection = await api(
      handleLearningApiRequest,
      db,
      token,
      "/api/paper-builder/questions?subjectCode=0610&sectionId=book-section"
    );
    assert.equal(reviewedSection.response.status, 200);
    assert.deepEqual(reviewedSection.payload.data.items.map((item) => item.id), ["question-2019"]);
    assert.equal(reviewedSection.payload.data.items[0].estimatedSeconds, 67.5);
    assert.equal(reviewedSection.payload.data.items[0].mappingStatus, "reviewed");
    assert.equal(reviewedSection.payload.data.items[0].mappingConfidence, 1);
    assert.equal(reviewedSection.payload.data.items[0].mappingSource, "manual");

    const filtered = await api(
      handleLearningApiRequest,
      db,
      token,
      "/api/paper-builder/questions?subjectCode=0610&year=2023&season=s&paperNumber=2&variant=1&questionNo=2"
    );
    assert.deepEqual(filtered.payload.data.items.map((item) => item.id), ["question-2023"]);

    const badPageSize = await api(
      handleLearningApiRequest,
      db,
      token,
      "/api/paper-builder/questions?subjectCode=0610&pageSize=101"
    );
    assert.equal(badPageSize.response.status, 400);
    assert.equal(badPageSize.payload.error.code, "INVALID_INPUT");

    const unauthorizedSearch = await api(
      handleLearningApiRequest,
      db,
      "",
      "/api/paper-builder/questions?subjectCode=0610"
    );
    assert.equal(unauthorizedSearch.response.status, 401);
  }

  let savedPaperId;
  let savedPaperCopyId;
  {
    const created = await api(handleLearningApiRequest, db, token, "/api/paper-builder/papers", {
      method: "POST",
      body: JSON.stringify({
        title: "Cell biology review",
        subjectCode: "0610",
        curriculumVersionId: "bio-version",
        buildMode: "manual",
        status: "draft",
        settings: { targetSections: { "book-section": 1, "book-section-2": 1 } },
        items: [
          { questionId: "question-2019", marks: 2, sectionId: "book-section" },
          { questionId: "question-2023", marks: 1, sectionId: "book-section-2" },
        ],
      }),
    });
    assert.equal(created.response.status, 201);
    assert.match(created.payload.data.paperCode, /^0610-[A-Z0-9]{8}$/);
    assert.equal(created.payload.data.questionCount, 2);
    assert.equal(created.payload.data.totalMarks, 3);
    assert.deepEqual(created.payload.data.items.map((item) => item.position), [0, 1]);
    savedPaperId = created.payload.data.id;

    const reopened = await api(
      handleLearningApiRequest,
      db,
      token,
      `/api/paper-builder/papers/${savedPaperId}`
    );
    assert.equal(reopened.response.status, 200);
    assert.deepEqual(
      reopened.payload.data.items.map((item) => item.questionId),
      ["question-2019", "question-2023"]
    );

    const foreignGet = await api(
      handleLearningApiRequest,
      db,
      otherToken,
      `/api/paper-builder/papers/${savedPaperId}`
    );
    assert.equal(foreignGet.response.status, 404);

    const updated = await api(
      handleLearningApiRequest,
      db,
      token,
      `/api/paper-builder/papers/${savedPaperId}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          title: "Cell biology review updated",
          subjectCode: "0610",
          curriculumVersionId: "bio-version",
          buildMode: "manual",
          status: "final",
          settings: { targetSections: { "book-section": 1, "book-section-2": 1 } },
          items: [
            { questionId: "question-2023", marks: 1, sectionId: "book-section-2" },
            { questionId: "question-2019", marks: 2, sectionId: "book-section" },
          ],
        }),
      }
    );
    assert.equal(updated.response.status, 200);
    assert.equal(updated.payload.data.paperCode, created.payload.data.paperCode);
    assert.equal(updated.payload.data.status, "final");
    assert.deepEqual(
      updated.payload.data.items.map((item) => item.questionId),
      ["question-2023", "question-2019"]
    );
    assert.deepEqual(updated.payload.data.items.map((item) => item.position), [0, 1]);

    const foreignPatch = await api(
      handleLearningApiRequest,
      db,
      otherToken,
      `/api/paper-builder/papers/${savedPaperId}`,
      { method: "PATCH", body: JSON.stringify({ title: "Not allowed", items: [] }) }
    );
    assert.equal(foreignPatch.response.status, 404);

    const copied = await api(handleLearningApiRequest, db, token, "/api/paper-builder/papers", {
      method: "POST",
      body: JSON.stringify({
        title: "Cell biology review copy",
        subjectCode: updated.payload.data.subjectCode,
        curriculumVersionId: updated.payload.data.curriculumVersionId,
        buildMode: "manual",
        status: "draft",
        settings: updated.payload.data.settings,
        items: updated.payload.data.items.map((item) => ({
          questionId: item.questionId,
          marks: item.marks,
          sectionId: item.sectionId,
        })),
      }),
    });
    assert.equal(copied.response.status, 201);
    assert.notEqual(copied.payload.data.paperCode, created.payload.data.paperCode);
    savedPaperCopyId = copied.payload.data.id;

    const listed = await api(handleLearningApiRequest, db, token, "/api/paper-builder/papers");
    assert.equal(listed.response.status, 200);
    assert.deepEqual(
      new Set(listed.payload.data.map((paper) => paper.id)),
      new Set([savedPaperId, savedPaperCopyId])
    );

    const foreignDelete = await api(
      handleLearningApiRequest,
      db,
      otherToken,
      `/api/paper-builder/papers/${savedPaperId}`,
      { method: "DELETE" }
    );
    assert.equal(foreignDelete.response.status, 404);

    const deleted = await api(
      handleLearningApiRequest,
      db,
      token,
      `/api/paper-builder/papers/${savedPaperId}`,
      { method: "DELETE" }
    );
    assert.equal(deleted.response.status, 200);
    assert.equal(deleted.payload.data.deleted, true);

    const missingPaper = await api(
      handleLearningApiRequest,
      db,
      token,
      `/api/paper-builder/papers/${savedPaperId}`
    );
    assert.equal(missingPaper.response.status, 404);
  }

  await db.batch([
    db.prepare(`
      INSERT INTO question_bank (
        id, board, subject, paper, difficulty, topic, year, stem, options,
        answer, mistake_type, skills, hints, images, subject_code, paper_slug,
        question_no, active
      ) VALUES (
        'question-equiv-1', 'CIE', 'IGCSE Biology', 'MCQ', 'foundation', 'Cells', '2023',
        'Equivalent candidate for cell structure.', '["A","B","C","D"]',
        2, 'concept', '[]', '[]', '[{"url":"/assets/test/equivalent-1.png"}]',
        '0610', '0610_s23_qp_21', 4, 1
      )
    `),
    db.prepare(`
      INSERT INTO question_section_mappings (
        question_id, curriculum_section_id, coursebook_section_id,
        is_primary, confidence, status, source, similar_question_group
      ) VALUES (
        'question-equiv-1', 'syllabus-section', 'book-section',
        1, 1, 'reviewed', 'manual', 'cells-control-alternative'
      )
    `),
    db.prepare(`
      INSERT INTO question_bank (
        id, board, subject, paper, difficulty, topic, year, stem, options,
        answer, mistake_type, skills, hints, images, subject_code, paper_slug,
        question_no, active
      ) VALUES (
        'question-equiv-2', 'CIE', 'IGCSE Biology', 'MCQ', 'foundation', 'Cells', '2023',
        'Equivalent candidate for cell division.', '["A","B","C","D"]',
        3, 'concept', '[]', '[]', '[{"url":"/assets/test/equivalent-2.png"}]',
        '0610', '0610_s23_qp_21', 5, 1
      )
    `),
    db.prepare(`
      INSERT INTO question_section_mappings (
        question_id, curriculum_section_id, coursebook_section_id,
        is_primary, confidence, status, source, similar_question_group
      ) VALUES (
        'question-equiv-2', 'syllabus-section-2', 'book-section-2',
        1, 1, 'reviewed', 'manual', 'cells-genetic-alternative'
      )
    `),
    db.prepare(`
      INSERT INTO curriculum_sections (
        id, curriculum_version_id, syllabus_code, title_en, title_zh,
        level, core_level, sort_order
      ) VALUES (
        'syllabus-section-3', 'bio-version', 'B1.3', 'Specialised cells', 'Specialised cells',
        'statement', 'core', 3
      )
    `),
    db.prepare(`
      INSERT INTO coursebook_sections (
        id, coursebook_chapter_id, section_code, title_en, title_zh, sort_order
      ) VALUES (
        'book-section-3', 'chapter-1', '1.3', 'Specialised cells', 'Specialised cells', 3
      )
    `),
    db.prepare(`
      INSERT INTO coursebook_section_mappings (coursebook_section_id, curriculum_section_id)
      VALUES ('book-section-3', 'syllabus-section-3')
    `),
    db.prepare(`
      INSERT INTO question_bank (
        id, board, subject, paper, difficulty, topic, year, stem, options,
        answer, mistake_type, skills, hints, images, subject_code, paper_slug,
        question_no, active
      ) VALUES (
        'question-relax-source', 'CIE', 'IGCSE Biology', 'MCQ', 'foundation', 'Cells', '2023',
        'Source question for relaxed equivalent generation.', '["A","B","C","D"]',
        0, 'concept', '[]', '[]', '[{"url":"/assets/test/relax-source.png"}]',
        '0610', '0610_s23_qp_21', 6, 1
      )
    `),
    db.prepare(`
      INSERT INTO question_section_mappings (
        question_id, curriculum_section_id, coursebook_section_id,
        is_primary, confidence, status, source, similar_question_group
      ) VALUES (
        'question-relax-source', 'syllabus-section-3', 'book-section-3',
        1, 1, 'reviewed', 'manual', 'specialised-cells-shared'
      )
    `),
    db.prepare(`
      INSERT INTO question_bank (
        id, board, subject, paper, difficulty, topic, year, stem, options,
        answer, mistake_type, skills, hints, images, subject_code, paper_slug,
        question_no, active
      ) VALUES (
        'question-relax-candidate', 'CIE', 'IGCSE Biology', 'MCQ', 'foundation', 'Cells', '2023',
        'Only same-group candidate for relaxed equivalent generation.', '["A","B","C","D"]',
        1, 'concept', '[]', '[]', '[{"url":"/assets/test/relax-candidate.png"}]',
        '0610', '0610_s23_qp_21', 7, 1
      )
    `),
    db.prepare(`
      INSERT INTO question_section_mappings (
        question_id, curriculum_section_id, coursebook_section_id,
        is_primary, confidence, status, source, similar_question_group
      ) VALUES (
        'question-relax-candidate', 'syllabus-section-3', 'book-section-3',
        1, 1, 'reviewed', 'manual', 'specialised-cells-shared'
      )
    `),
  ]);

  {
    const source = await api(
      handleLearningApiRequest,
      db,
      token,
      `/api/paper-builder/papers/${savedPaperCopyId}`
    );
    const sourceIds = new Set(source.payload.data.items.map((item) => item.questionId));
    const sourceGroups = new Set(source.payload.data.items.map((item) => item.sourceGroup));
    const equivalent = await api(
      handleLearningApiRequest,
      db,
      token,
      `/api/paper-builder/papers/${savedPaperCopyId}/equivalent`,
      { method: "POST", body: JSON.stringify({}) }
    );
    assert.equal(equivalent.response.status, 201);
    assert.equal(equivalent.payload.data.parentPaperId, savedPaperCopyId);
    assert.equal(equivalent.payload.data.buildMode, "equivalent");
    assert.deepEqual(
      equivalent.payload.data.items.map((item) => item.sectionId),
      ["book-section-2", "book-section"]
    );
    assert.ok(equivalent.payload.data.items.every((item) => !sourceIds.has(item.questionId)));
    assert.ok(equivalent.payload.data.items.every((item) => !sourceGroups.has(item.sourceGroup)));

    const foreignEquivalent = await api(
      handleLearningApiRequest,
      db,
      otherToken,
      `/api/paper-builder/papers/${savedPaperCopyId}/equivalent`,
      { method: "POST", body: JSON.stringify({}) }
    );
    assert.equal(foreignEquivalent.response.status, 404);

    const relaxedSource = await api(handleLearningApiRequest, db, token, "/api/paper-builder/papers", {
      method: "POST",
      body: JSON.stringify({
        title: "Relaxed source",
        subjectCode: "0610",
        curriculumVersionId: "bio-version",
        buildMode: "manual",
        status: "draft",
        settings: {},
        items: [{ questionId: "question-relax-source", marks: 2, sectionId: "book-section-3" }],
      }),
    });
    assert.equal(relaxedSource.response.status, 201);

    const strictShortage = await api(
      handleLearningApiRequest,
      db,
      token,
      `/api/paper-builder/papers/${relaxedSource.payload.data.id}/equivalent`,
      { method: "POST", body: JSON.stringify({}) }
    );
    assert.equal(strictShortage.response.status, 409);
    assert.equal(strictShortage.payload.error.code, "EQUIVALENT_POOL_INSUFFICIENT");
    assert.deepEqual(strictShortage.payload.error.details.sections, [
      { sectionId: "book-section-3", required: 1, available: 0 },
    ]);

    const relaxedEquivalent = await api(
      handleLearningApiRequest,
      db,
      token,
      `/api/paper-builder/papers/${relaxedSource.payload.data.id}/equivalent`,
      { method: "POST", body: JSON.stringify({ allowSimilarGroups: true }) }
    );
    assert.equal(relaxedEquivalent.response.status, 201);
    assert.equal(relaxedEquivalent.payload.data.items[0].questionId, "question-relax-candidate");
    assert.notEqual(relaxedEquivalent.payload.data.items[0].questionId, "question-relax-source");
    assert.equal(relaxedEquivalent.payload.data.items[0].marks, 2);

    await db.prepare(`
      UPDATE question_bank SET active = 0
      WHERE id IN (
        'question-equiv-1', 'question-equiv-2',
        'question-relax-source', 'question-relax-candidate'
      )
    `).run();
  }

  {
    const subjects = await api(handleLearningApiRequest, db, token, "/api/curriculum/subjects");
    assert.equal(subjects.response.status, 200);
    assert.deepEqual(subjects.payload.data.map((subject) => subject.code), ["0610"]);

    const generated = await api(handleLearningApiRequest, db, token, "/api/paper-builder/generate", {
      method: "POST",
      body: JSON.stringify({
        curriculumVersion: "bio-version",
        sections: [
          { coursebookSectionId: "book-section", count: 1 },
          { coursebookSectionId: "book-section-2", count: 1 },
        ],
      }),
    });
    assert.equal(generated.response.status, 201);
    assert.deepEqual(generated.payload.data.groups.map((group) => group.questions[0].id), [
      "question-2019",
      "question-2023",
    ]);
    assert.deepEqual(generated.payload.data.groups.map((group) => group.questions[0].answer), [1, 1]);
    assert.equal(generated.payload.data.groups[0].questions[0].images[0].url, "/assets/test/q01.png");

    const shortage = await api(handleLearningApiRequest, db, token, "/api/paper-builder/generate", {
      method: "POST",
      body: JSON.stringify({
        curriculumVersion: "bio-version",
        sections: [{ coursebookSectionId: "book-section-2", count: 2 }],
      }),
    });
    assert.equal(shortage.response.status, 409);
    assert.equal(shortage.payload.error.code, "INSUFFICIENT_QUESTIONS");

    const unauthorized = await api(handleLearningApiRequest, db, "", "/api/paper-builder/generate", {
      method: "POST",
      body: JSON.stringify({ curriculumVersion: "bio-version", sections: [] }),
    });
    assert.equal(unauthorized.response.status, 401);
  }

  async function createChapterSession() {
    return api(handleLearningApiRequest, db, token, "/api/chapter-practice/sessions", {
      method: "POST",
      body: JSON.stringify({
        curriculumVersion: "bio-version",
        coursebookSectionId: "book-section",
        count: 10,
      }),
    });
  }

  {
    const created = await createChapterSession();
    assert.equal(created.response.status, 201);
    assert.equal(created.payload.data.questions.length, 1);
    assert.equal(created.payload.data.questions[0].id, "question-2019");
    assert.equal("answer" in created.payload.data.questions[0], false);

    const submitted = await api(
      handleLearningApiRequest,
      db,
      token,
      `/api/chapter-practice/sessions/${created.payload.data.sessionId}/submit`,
      {
        method: "POST",
        body: JSON.stringify({
          answers: [{ selectedIndex: 0, elapsedSeconds: 12, hintsUsed: 0 }],
        }),
      }
    );
    assert.equal(submitted.response.status, 200);
    assert.equal(submitted.payload.data.details[0].firstExposure, true);
    assert.equal(submitted.payload.data.details[0].correct, false);

    const replay = await api(
      handleLearningApiRequest,
      db,
      token,
      `/api/chapter-practice/sessions/${created.payload.data.sessionId}/submit`,
      {
        method: "POST",
        body: JSON.stringify({ answers: [{ selectedIndex: 1 }] }),
      }
    );
    assert.equal(replay.response.status, 409);
    assert.equal(replay.payload.error.code, "PRACTICE_ALREADY_SUBMITTED");
  }

  {
    const created = await createChapterSession();
    const submitted = await api(
      handleLearningApiRequest,
      db,
      token,
      `/api/chapter-practice/sessions/${created.payload.data.sessionId}/submit`,
      {
        method: "POST",
        body: JSON.stringify({
          answers: [{ selectedIndex: 1, elapsedSeconds: 8, hintsUsed: 0 }],
        }),
      }
    );
    assert.equal(submitted.response.status, 200);
    assert.equal(submitted.payload.data.details[0].firstExposure, false);
    assert.equal(submitted.payload.data.details[0].correct, true);

    const catalog = await api(
      handleLearningApiRequest,
      db,
      token,
      "/api/curriculum/0610/chapters"
    );
    assert.equal(catalog.response.status, 200);
    const progress = catalog.payload.data.chapters[0].sections[0].progress;
    assert.equal(progress.availableQuestions, 1);
    assert.equal(progress.unseenQuestions, 0);
    assert.equal(progress.firstAttempts, 1);
    assert.equal(progress.firstAccuracy, 0);
    assert.equal(progress.reviewAttempts, 1);
    assert.equal(progress.reviewAccuracy, 100);
    assert.equal(progress.needsReview, 0);
  }

  await db.batch([
    db.prepare(`
      INSERT INTO exam_subjects (code, name, name_zh, asset_key)
      VALUES ('0620', 'Chemistry', '化学', 'chemistry')
    `),
    db.prepare(`
      INSERT INTO question_bank (
        id, board, subject, paper, difficulty, topic, year, stem, options,
        answer, mistake_type, skills, hints, images, subject_code, paper_slug,
        question_no, active
      ) VALUES (
        'chemistry-question', 'CIE', 'IGCSE Chemistry', 'MCQ', 'foundation', 'Atoms', '2023',
        'Which particle is in the nucleus?', '["Electron","Proton","Ion","Molecule"]',
        1, 'concept', '[]', '[]', '[]', '0620', '0620_s23_qp_21', 1, 1
      )
    `),
    db.prepare(`
      INSERT INTO curriculum_versions (
        id, subject_code, qualification, exam_year_start, exam_year_end, version, active
      ) VALUES ('chem-version', '0620', 'IGCSE', 2023, 2025, '2023-2025', 1)
    `),
    db.prepare(`
      INSERT INTO curriculum_sections (
        id, curriculum_version_id, syllabus_code, title_en, title_zh,
        level, core_level, sort_order
      ) VALUES ('chem-syllabus', 'chem-version', '2', 'Atoms', '原子', 'topic', 'core', 1)
    `),
    db.prepare(`
      INSERT INTO coursebook_chapters (
        id, book_key, chapter_no, title_en, title_zh, sort_order
      ) VALUES ('chem-chapter', 'chemistry', 1, 'Atoms', '原子', 1)
    `),
    db.prepare(`
      INSERT INTO coursebook_sections (
        id, coursebook_chapter_id, section_code, title_en, title_zh, sort_order
      ) VALUES ('chem-section', 'chem-chapter', '2', 'Atoms', '原子', 1)
    `),
    db.prepare(`
      INSERT INTO coursebook_section_mappings (coursebook_section_id, curriculum_section_id)
      VALUES ('chem-section', 'chem-syllabus')
    `),
    db.prepare(`
      INSERT INTO question_section_mappings (
        question_id, curriculum_section_id, coursebook_section_id,
        is_primary, confidence, status, source
      ) VALUES ('chemistry-question', 'chem-syllabus', 'chem-section', 1, 1, 'reviewed', 'manual')
    `),
  ]);

  {
    const catalog = await api(handleLearningApiRequest, db, token, "/api/curriculum/0620/chapters");
    assert.equal(catalog.response.status, 200);
    assert.equal(catalog.payload.data.chapters[0].sections[0].progress.availableQuestions, 1);

    const created = await api(handleLearningApiRequest, db, token, "/api/chapter-practice/sessions", {
      method: "POST",
      body: JSON.stringify({ curriculumVersion: "chem-version", coursebookSectionId: "chem-section", count: 10 }),
    });
    assert.equal(created.response.status, 201);
    assert.equal(created.payload.data.questions[0].id, "chemistry-question");
  }

  {
    const cleared = await api(
      handleLearningApiRequest,
      db,
      token,
      `/api/users/${userId}/practices`,
      { method: "DELETE" }
    );
    assert.equal(cleared.response.status, 200);
    assert.equal(cleared.payload.data.deleted, 4);
    assert.equal(cleared.payload.data.deletedNotebook, 1);
    const counts = await db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM practice_sessions WHERE user_id = ?) AS practices,
        (SELECT COUNT(*) FROM wrong_notebook_entries WHERE user_id = ?) AS notebook,
        (SELECT COUNT(*) FROM question_attempts WHERE user_id = ?) AS attempts
    `).bind(userId, userId, userId).first();
    assert.deepEqual(counts, { practices: 0, notebook: 0, attempts: 0 });
  }

  // Structured parent questions work without a curriculum or chapter mapping.
  for (const [paperNumber, questionId, marks] of [[3, "cs-parent-one", 12], [2, "cs-parent-two", 8], [4, "cs-practical", 75]]) {
    const slug = `9618_s26_qp_${paperNumber}1`;
    await db.prepare(`INSERT INTO exam_papers(slug,subject_code,year,season,paper_number,variant,paper_type,duration_minutes,source_question_count,valid_question_count,total_marks,qp_file_name,ms_file_name)
      VALUES (?, '9618',2026,'s',?,1,?,90,1,1,75,'fixture-qp.pdf','fixture-ms.pdf')`).bind(slug, paperNumber, paperNumber === 4 ? "practical" : "structured").run();
    await db.prepare(`INSERT INTO question_bank(id,board,subject,paper,stem,subject_code,paper_slug,question_no,answer,question_type,max_marks,structured_content,mark_scheme)
      VALUES (?, 'CIE','AS & A Level Computer Science','Structured','Fixture only','9618',?,1,NULL,'structured',?,?,?)`)
      .bind(questionId, slug, marks, JSON.stringify({ blocks: [{ type: "code", text: "FOR i <- 1 TO 3\n  OUTPUT i\nNEXT i" }] }), JSON.stringify({ blocks: [{ type: "text", text: "Official fixture criteria" }] })).run();
  }
  const structuredPool = await api(handleLearningApiRequest, db, token, "/api/paper-builder/questions?subjectCode=9618");
  const structuredSubjects = await api(handleLearningApiRequest, db, token, "/api/paper-builder/subjects");
  assert.equal(structuredSubjects.payload.data.find((subject) => subject.code === "9618").qualification, "AS & A Level");
  assert.deepEqual(structuredPool.payload.data.items.map((item) => item.id).sort(), ["cs-parent-one", "cs-parent-two"]);
  assert(structuredPool.payload.data.items.every((item) => item.answer === null && item.mappingStatus === "unmapped" && item.paperType === "structured"));
  const input = { title: "Structured fixture", subjectCode: "9618", buildMode: "manual", status: "final", items: [{ questionId: "cs-parent-two", marks: 8 }, { questionId: "cs-parent-one", marks: 12 }] };
  const structuredSave = await api(handleLearningApiRequest, db, token, "/api/paper-builder/papers", { method: "POST", body: JSON.stringify(input) });
  assert.equal(structuredSave.response.status, 201);
  assert.equal(structuredSave.payload.data.totalMarks, 20);
  assert.equal(structuredSave.payload.data.blueprint.structuredQuestionCount, 2);
  const structuredId = structuredSave.payload.data.id;
  const archivedSaved = await api(handleLearningApiRequest, db, token, `/api/paper-builder/papers/${structuredId}`, {}, { CAMBRIDGE_RETIREMENT_AT: "2026-01-01T00:00:00Z" });
  assert.equal(archivedSaved.payload.data.sourceRetired, true);
  assert.equal(archivedSaved.payload.data.totalMarks, 20);
  assert.deepEqual(archivedSaved.payload.data.items, []);
  const reopenedStructured = await api(handleLearningApiRequest, db, token, `/api/paper-builder/papers/${structuredId}`);
  assert.deepEqual(reopenedStructured.payload.data.items.map((item) => item.questionId), ["cs-parent-two", "cs-parent-one"]);
  const reordered = await api(handleLearningApiRequest, db, token, `/api/paper-builder/papers/${structuredId}`, { method: "PATCH", body: JSON.stringify({ items: [...input.items].reverse() }) });
  assert.equal(reordered.response.status, 200);
  assert.deepEqual(reordered.payload.data.items.map((item) => item.questionId), ["cs-parent-one", "cs-parent-two"]);
  const structuredCopy = await api(handleLearningApiRequest, db, token, "/api/paper-builder/papers", { method: "POST", body: JSON.stringify({ ...input, title: "Structured copy" }) });
  assert.equal(structuredCopy.response.status, 201);
  assert.notEqual(structuredCopy.payload.data.id, structuredId);
  for (const [body, errorCode] of [
    [{ ...input, items: [{ questionId: "cs-parent-one", marks: 1 }] }, "OFFICIAL_MARKS_REQUIRED"],
    [{ ...input, items: [{ questionId: "cs-practical", marks: 75 }] }, "INVALID_QUESTION"],
    [{ ...input, buildMode: "smart" }, "UNSUPPORTED_CAPABILITY"],
  ]) {
    const rejected = await api(handleLearningApiRequest, db, token, "/api/paper-builder/papers", { method: "POST", body: JSON.stringify(body) });
    assert.equal(rejected.payload.error.code, errorCode);
  }
  const equivalentStructured = await api(handleLearningApiRequest, db, token, `/api/paper-builder/papers/${structuredId}/equivalent`, { method: "POST", body: "{}" });
  assert.equal(equivalentStructured.payload.error.code, "UNSUPPORTED_CAPABILITY");
  const structuredSubmit = await api(handleLearningApiRequest, db, token, "/api/papers/submit-local", { method: "POST", body: JSON.stringify({ userId, selection: { grade: "AS & A Level", board: "CIE", subject: "AS & A Level Computer Science", paper: "Structured" }, questions: [{ id: "cs-parent-one" }], answers: [{ selectedIndex: 0 }] }) });
  assert.equal(structuredSubmit.payload.error.code, "UNSUPPORTED_QUESTION_TYPE");
  const foreignKeys = await db.prepare("PRAGMA foreign_key_check").all();
  assert.deepEqual(foreignKeys.results, []);
  const historySubjects = [
    ["0455", "IGCSE", "Economics"], ["0610", "IGCSE", "Biology"], ["0620", "IGCSE", "Chemistry"],
    ["0625", "IGCSE", "Physics"], ["0654", "IGCSE", "Co-ordinated Sciences"],
    ["9618", "AS & A Level", "Computer Science"], ["9696", "AS & A Level", "Geography"], ["9700", "AS & A Level", "Biology"],
    ["9701", "AS & A Level", "Chemistry"], ["9702", "AS & A Level", "Physics"], ["9708", "AS & A Level", "Economics"],
  ];
  const historyToken = await issueToken(otherUserId);
  const scopedEnv = { CAMBRIDGE_PAPERS_HIDDEN: "true" };
  const scopedHistory = (type, code, auth = historyToken) => api(handleLearningApiRequest, db, auth,
    `/api/users/${otherUserId}/${type}?subjectCode=${code}`, {}, scopedEnv);
  const legacyResult = JSON.stringify({ total: 1, correct: 0, accuracy: 0 });
  const legacyLog = JSON.stringify([{ topic: "Test topic", correct: 0, wrong: 1 }]);
  for (const [code, qualification, name] of historySubjects) {
    await db.batch([
      db.prepare(`INSERT OR IGNORE INTO exam_subjects (code, qualification, name, asset_key) VALUES (?, ?, ?, ?)`).bind(code, qualification, name, `history-${code}`),
      db.prepare(`INSERT INTO wrong_notebook_entries (id, user_id, question_key, board, subject, topic, stem, last_selected)
        VALUES (?, ?, ?, 'CIE', ?, ?, 'Protected legacy stem', 1)`)
        .bind(`nb-${code}`, otherUserId, `test-${code}`, `${qualification} ${name}`, `Topic ${code}`),
      db.prepare(`INSERT INTO practice_sessions (id, user_id, board, subject, paper, generated_questions, result, wrong_log, status, submitted_at)
        VALUES (?, ?, 'CIE', ?, 'MCQ', ?, ?, ?, 'submitted', '2025-01-02')`)
        .bind(`pr-${code}`, otherUserId, `${qualification} ${name}`, JSON.stringify([{ subjectCode: code }]), legacyResult, legacyLog),
    ]);
  }
  for (const [code] of historySubjects) {
    const [notebook, analysis] = await Promise.all([scopedHistory("notebook", code), scopedHistory("practices", code)]);
    assert.equal(notebook.response.status, 200);
    assert.deepEqual(notebook.payload.data.map((entry) => entry.id), [`nb-${code}`]);
    assert.equal(notebook.payload.data[0].sourceRetired, true);
    assert.equal(notebook.payload.data[0].stem, "");
    assert.deepEqual(analysis.payload.data.map((entry) => entry.paperId), [`pr-${code}`]);
    assert.deepEqual(analysis.payload.data[0].questions, []);
  }
  const historyAll = await api(handleLearningApiRequest, db, historyToken, `/api/users/${otherUserId}/notebook`, {}, scopedEnv);
  assert.equal(historyAll.payload.data.length, historySubjects.length);
  for (const type of ["notebook", "practices"]) {
    assert.equal((await scopedHistory(type, "0625", "")).response.status, 401);
    assert.equal((await scopedHistory(type, "0625", token)).response.status, 403);
    assert.equal((await scopedHistory(type, "bad")).response.status, 400);
    assert.equal((await scopedHistory(type, "9999")).response.status, 404);
  }

  console.log("Cloudflare D1 learning API smoke checks passed.");
} finally {
  await mf.dispose();
}
