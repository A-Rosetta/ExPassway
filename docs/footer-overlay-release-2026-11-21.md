# Footer overlay release, 2026-11-21

**Physics 0625 follow-up:** the complete 72-route audit found all 72 QP/MS downloads missing. All 72 PDFs for the 36 published papers have now been [recovered, published and verified](physics-0625-pdf-recovery-2026-11-21.md). The earlier 12 unverified sample requests are resolved. Statements below about those pending requests describe the earlier release state.

Published and verified at 2026-11-21T06:22:54.300Z. Release: `5cede878-0aca-4f5d-a67a-20417cc5fa16`.

The 18 previously pending Geography and Biology PDFs now use the locally processed XtremePapers copies. Their grey website footer is covered by an opaque white rectangle in normal PDF page content. The publication also switches the related practice images to the corresponding source versions. The original 23-file pending publication list is complete: five 9618 GT files were published in the [earlier official-source release](9618-gt-replacement-2026-11-21.md), and these remaining 18 are published here. Twelve separate Physics 0625 PDF requests remain unresolved and unverified.

## Published scope

| Content                                                           | Count |
| ----------------------------------------------------------------- | ----: |
| Geography QP/MS/Insert PDFs                                       |    12 |
| Biology MS PDFs                                                   |     6 |
| PDF pages                                                         |   216 |
| Regenerated practice images (Geography 155, Biology MS 92)        |   247 |
| Identical Biology QP images copied into the new release namespace |   129 |
| Practice questions                                                |    99 |
| Database rows (10 papers, 4 Insert resources, 99 questions)       |   113 |

All 394 objects use new immutable release keys. Original objects remain available for rollback. The 129 copied images are required because image access and grading use the paper's release prefix; their bytes are unchanged. Geography keeps its existing 144dpi clip renderer, and Biology keeps its existing 200dpi full-page crop renderer. Crop coordinates, image sizes/order, question text, official parts, answer choices, marking text, grading limits and student records are preserved.

![Original and processed PDF footer crops](assets/footer-overlay-release-2026-11-21.png)

## Processing and content limits

This is a visual footer overlay. Original PDF bytes are preserved as the prefix of each incrementally saved output, and the underlying site artwork remains in the file. The overlay occupies x=18..120pt and y=page-height-20..page-height-5pt. It avoids visible official content on all pages, with at least 15.4249pt clearance from the nearest official content. Cambridge copyright and page numbering remain visible. These are processed copies, not unmodified Cambridge originals.

Local MuPDF and Poppler validation covers all 216 pages: the original footer area and rectangle interior render white, with no changed pixels outside the rectangle. MuPDF has at most one grey level of edge antialiasing; Poppler renders the full rectangle white. No physical printer test was performed.

Existing copyright omissions remain in Geography IN12 page 2 and IN32 pages 2 and 3. The existing external supplementary links and grading limitations are retained, including one question whose grading is blocked for missing material. The XtremePapers source's two reduced-resolution Geography photographs and Biology MS24 graph pixel differences remain as recorded in the [source audit](past-paper-source-audit-2026-11-21.md). The overlay does not restore those source materials. Other unsampled documents are not certified by this release.

## Verification

Every uploaded object was read back with its exact SHA-256 hash. The production database matches all 113 operation rows and all 131 snapshot rows, including 18 unrelated resource rows. Forward publication, exact rollback, stale-row rejection and missing-row rejection were rehearsed locally. The SQL has 428 exact per-column before-value guards.

All 99 old/new grading contexts load real images with unchanged official parts and marking caps. Correct answers score full marks on all 40 MCQs; wrong and blank answers score zero. No external grading provider calls or student submissions were created. The content API and AS/A Level practice smoke checks pass.

Production readback verifies 14 public QP/MS downloads and all 376 image URLs with HTTP 200 and exact hashes. All 10 catalog paper responses, 10 question lists and 99 individual question-reference responses match the expected data. Four Insert routes retain anonymous HTTP 401; their protected content is verified by exact D1 pointers and R2 hash readback. A final database read confirms the release state after the public checks.

## PDFs

| File                 | Pages | Subject   |
| -------------------- | ----: | --------- |
| `9696_s26_in_12.pdf` |     4 | Geography |
| `9696_s26_in_22.pdf` |     4 | Geography |
| `9696_s26_in_32.pdf` |     8 | Geography |
| `9696_s26_in_42.pdf` |     8 | Geography |
| `9696_s26_ms_12.pdf` |    18 | Geography |
| `9696_s26_ms_22.pdf` |    21 | Geography |
| `9696_s26_ms_32.pdf` |    26 | Geography |
| `9696_s26_ms_42.pdf` |    23 | Geography |
| `9696_s26_qp_12.pdf` |     4 | Geography |
| `9696_s26_qp_22.pdf` |     4 | Geography |
| `9696_s26_qp_32.pdf` |     4 | Geography |
| `9696_s26_qp_42.pdf` |     4 | Geography |
| `9700_s26_ms_14.pdf` |     3 | Biology   |
| `9700_s26_ms_24.pdf` |    25 | Biology   |
| `9700_s26_ms_37.pdf` |    10 | Biology   |
| `9700_s26_ms_38.pdf` |    10 | Biology   |
| `9700_s26_ms_44.pdf` |    22 | Biology   |
| `9700_s26_ms_54.pdf` |    18 | Biology   |

The [machine-readable release report](footer-overlay-release-2026-11-21.json) records source/output hashes, original and new storage keys, processing details, production checks and remaining limitations. Local publication SQL, inverse rollback SQL, snapshots, image audits and verification receipts are retained in `D:/Project/EXPW/deployment-footer-overlay-20261121`.
