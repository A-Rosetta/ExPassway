# Original practice editorial workflow

The public repository contains the practice interface, format validation and subject authoring rules. Keep editorial modules, unpublished questions, notes and PDF previews in the internal workspace outside this checkout. The private R2 object key is `editorial/original-practice/<subject>.json` in the `PRIVATE_IMPORTS_BUCKET` binding. The supported subjects are 0625 and 9618.

An editorial input ES module exports one object with `code`, `version` and `topics`. The object uses the data fields checked by [the practice content validator](../../shared/original-practice-content.js). Mark each new note and question with `approved: false`. Keep localized titles, prompts, answer text and provenance in `{ en, zh }` pairs.

Run the following locally using the paths from the internal editorial workspace. The exporter performs no network operations.

```powershell
node tools/export-original-practice.mjs --dry-run $editorialModule
node tools/export-original-practice.mjs $editorialModule $editorialOutputDirectory
```

The second command writes `<subject>.json` to an existing directory outside the public checkout. The authorized release owner puts that file at the matching key in the private bucket for the target environment. Keep the bucket private, with public access and public custom domains disabled. Verify the administrator preview at `/pages/original-practice.html?subject=0625&review=1` or the corresponding 9618 URL. The public view returns individually approved notes and questions. A missing object leaves the public subject page in its review-pending state.

Record the subject editor's approval internally, set `approved: true` only for accepted entries, then validate and export the replacement object. Upload the new version at the same key and verify the public view with an anonymous session. To withdraw an entry, set it back to `false` and replace the object through the same workflow.
