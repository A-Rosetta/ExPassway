# Physics 0625 PDF recovery, 2026-11-21

Published and verified at 2026-11-21T08:55:31.101Z. Release: `2e9f4580-c9fd-4971-aa6b-46017c5b02b7`.

All 72 QP/MS download routes for the 36 published Physics 0625 papers returned HTTP 404 with `PDF_NOT_FOUND` before this release. This completes the full check requested after the earlier 12 failed sample requests. The old static import published question images and data, but did not publish or associate the original PDFs. The catalog and practice questions already worked.

All 72 downloads now return their verified PDFs. The release uploads 72 unmodified CIEBuddy files, totaling 700 pages and 18,791,502 bytes, and updates only `metadata` and `updated_at` on 36 `exam_papers` rows. Explicit QP/MS R2 keys, file hashes, source URLs and page counts use a new immutable release namespace. The existing static asset metadata and data URLs remain intact; no `contentPrefix` is introduced. There are no question-bank or static-practice-file changes.

## Source and content verification

Seventy-one PDFs exactly match the SHA-256 values in the original static-import manifest. The remaining `0625_s25_ms_22.pdf` has a different hash; its identity, complete three-page marking table and all 40 answers were independently checked against the original data and current question bank. Historical original PDF bytes were unavailable, so the cause of the container hash difference remains unexplained.

All 36 QPs reproduce all 1,440 original question crops with identical RGB pixels at the original renderer settings. Page indexes and extracted question text also match. All 1,440 official MS entries match the original data; all 1,439 active question answers match production. The remaining entry is the existing officially discounted `0625_s24_qp_21` Question 14, which remains excluded.

Every PDF was checked for known third-party text and object marks, decoded content strings, metadata, optional-content/printing layers, annotations and page rendering. No known website watermark was accepted. These checks address the reported marks and do not certify absence of every possible unknown watermark. No footer overlays, rasterization, annotation removal or PDF byte edits were applied. No physical printer test was performed.

One source contains an existing sticky-note annotation on `0625_w24_qp_11.pdf` page 13, reading “X and Y are used on the previous facing page.” Its print flag is set. It is retained from the original import file and is recorded separately from third-party website marks.

## Production verification

- All 72 uploaded objects were read back with exact size and SHA-256.
- All 72 canonical download URLs and all 72 hash-versioned URLs return HTTP 200, `application/pdf` and exact published bytes: 144 public PDF checks.
- All 36 paper detail responses and 36 question lists match expected metadata and all 1,439 question references, content and answers.
- All 1,475 snapshot rows match the expected final state, including every field of all 1,439 unchanged question rows; a final database read repeats this check after public downloads.
- All 36 static data JSON files and each paper's first question PNG match their pre-publication byte/hash baselines.
- Forward SQL, inverse rollback, stale-row rejection and missing-row rejection were independently rehearsed. Content and catalog API smoke checks passed.

The new objects are retained for the release; the inverse SQL restores the prior metadata exactly. The publication does not affect student submissions or scoring records and makes no AI requests.

## File inventory

| File                 | Pages | Original-import comparison |
| -------------------- | ----: | -------------------------- |
| `0625_m23_qp_12.pdf` |    16 | Exact original hash        |
| `0625_m23_ms_12.pdf` |     3 | Exact original hash        |
| `0625_m23_qp_22.pdf` |    16 | Exact original hash        |
| `0625_m23_ms_22.pdf` |     3 | Exact original hash        |
| `0625_m24_qp_12.pdf` |    16 | Exact original hash        |
| `0625_m24_ms_12.pdf` |     3 | Exact original hash        |
| `0625_m24_qp_22.pdf` |    16 | Exact original hash        |
| `0625_m24_ms_22.pdf` |     3 | Exact original hash        |
| `0625_m25_qp_12.pdf` |    16 | Exact original hash        |
| `0625_m25_ms_12.pdf` |     3 | Exact original hash        |
| `0625_m25_qp_22.pdf` |    16 | Exact original hash        |
| `0625_m25_ms_22.pdf` |     3 | Exact original hash        |
| `0625_s23_qp_11.pdf` |    16 | Exact original hash        |
| `0625_s23_ms_11.pdf` |     3 | Exact original hash        |
| `0625_s23_qp_12.pdf` |    16 | Exact original hash        |
| `0625_s23_ms_12.pdf` |     3 | Exact original hash        |
| `0625_s23_qp_13.pdf` |    16 | Exact original hash        |
| `0625_s23_ms_13.pdf` |     3 | Exact original hash        |
| `0625_s23_qp_21.pdf` |    16 | Exact original hash        |
| `0625_s23_ms_21.pdf` |     3 | Exact original hash        |
| `0625_s23_qp_22.pdf` |    16 | Exact original hash        |
| `0625_s23_ms_22.pdf` |     3 | Exact original hash        |
| `0625_s23_qp_23.pdf` |    16 | Exact original hash        |
| `0625_s23_ms_23.pdf` |     3 | Exact original hash        |
| `0625_s24_qp_11.pdf` |    16 | Exact original hash        |
| `0625_s24_ms_11.pdf` |     3 | Exact original hash        |
| `0625_s24_qp_12.pdf` |    16 | Exact original hash        |
| `0625_s24_ms_12.pdf` |     3 | Exact original hash        |
| `0625_s24_qp_13.pdf` |    16 | Exact original hash        |
| `0625_s24_ms_13.pdf` |     3 | Exact original hash        |
| `0625_s24_qp_21.pdf` |    16 | Exact original hash        |
| `0625_s24_ms_21.pdf` |     3 | Exact original hash        |
| `0625_s24_qp_22.pdf` |    16 | Exact original hash        |
| `0625_s24_ms_22.pdf` |     3 | Exact original hash        |
| `0625_s24_qp_23.pdf` |    16 | Exact original hash        |
| `0625_s24_ms_23.pdf` |     3 | Exact original hash        |
| `0625_s25_qp_11.pdf` |    16 | Exact original hash        |
| `0625_s25_ms_11.pdf` |     3 | Exact original hash        |
| `0625_s25_qp_12.pdf` |    16 | Exact original hash        |
| `0625_s25_ms_12.pdf` |     3 | Exact original hash        |
| `0625_s25_qp_13.pdf` |    16 | Exact original hash        |
| `0625_s25_ms_13.pdf` |     3 | Exact original hash        |
| `0625_s25_qp_21.pdf` |    16 | Exact original hash        |
| `0625_s25_ms_21.pdf` |     3 | Exact original hash        |
| `0625_s25_qp_22.pdf` |    16 | Exact original hash        |
| `0625_s25_ms_22.pdf` |     3 | Reviewed MS replacement    |
| `0625_s25_qp_23.pdf` |    16 | Exact original hash        |
| `0625_s25_ms_23.pdf` |     3 | Exact original hash        |
| `0625_w23_qp_11.pdf` |    16 | Exact original hash        |
| `0625_w23_ms_11.pdf` |     3 | Exact original hash        |
| `0625_w23_qp_12.pdf` |    16 | Exact original hash        |
| `0625_w23_ms_12.pdf` |     3 | Exact original hash        |
| `0625_w23_qp_13.pdf` |    16 | Exact original hash        |
| `0625_w23_ms_13.pdf` |     3 | Exact original hash        |
| `0625_w23_qp_21.pdf` |    16 | Exact original hash        |
| `0625_w23_ms_21.pdf` |     3 | Exact original hash        |
| `0625_w23_qp_22.pdf` |    16 | Exact original hash        |
| `0625_w23_ms_22.pdf` |     3 | Exact original hash        |
| `0625_w23_qp_23.pdf` |    20 | Exact original hash        |
| `0625_w23_ms_23.pdf` |     3 | Exact original hash        |
| `0625_w24_qp_11.pdf` |    16 | Exact original hash        |
| `0625_w24_ms_11.pdf` |     3 | Exact original hash        |
| `0625_w24_qp_12.pdf` |    16 | Exact original hash        |
| `0625_w24_ms_12.pdf` |     3 | Exact original hash        |
| `0625_w24_qp_13.pdf` |    16 | Exact original hash        |
| `0625_w24_ms_13.pdf` |     3 | Exact original hash        |
| `0625_w24_qp_21.pdf` |    20 | Exact original hash        |
| `0625_w24_ms_21.pdf` |     3 | Exact original hash        |
| `0625_w24_qp_22.pdf` |    20 | Exact original hash        |
| `0625_w24_ms_22.pdf` |     3 | Exact original hash        |
| `0625_w24_qp_23.pdf` |    20 | Exact original hash        |
| `0625_w24_ms_23.pdf` |     3 | Exact original hash        |

The [machine-readable report](physics-0625-pdf-recovery-2026-11-21.json) records all source URLs, hashes, storage keys, download URLs, remaining limits and evidence fingerprints. The audit, snapshots, full source checks, exact publication/rollback SQL and production receipts are retained in `D:/Project/EXPW/deployment-0625-pdf-recovery-20261121`.
