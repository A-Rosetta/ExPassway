# XtremePapers and AZ Past Papers PDF audit, 2026-11-21

**Publication follow-up:** the 18 XtremePapers candidates were subsequently processed with opaque footer overlays and [published with their practice images](footer-overlay-release-2026-11-21.md). The source-audit findings below describe the unmodified downloaded candidates; the source websites themselves still supplied marked PDFs.

Neither source supplies an unmarked replacement for the 18 outstanding files in this check. All 36 candidate PDFs were downloaded and inspected. No production resource, storage object or database row was changed; the remaining original-file count stays at 18.

This is the completed PDF follow-up to [source discovery](past-paper-alternative-sources-2026-11-21.md). The scope is Geography 9696 May/June 2026 QP/MS/Insert components 12, 22, 32 and 42, plus Biology 9700 May/June 2026 MS components 14, 24, 37, 38, 44 and 54. Results apply to the exact files and hashes below, not every paper on either website.

## Results

| Source         | Actual downloads | Pages | Result                                                                                                                                                   |
| -------------- | ---------------: | ----: | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AZ Past Papers |            18/18 |   216 | All 18 are byte-for-byte identical to the retained deployed originals. Every page still contains PapaCambridge branding.                                 |
| XtremePapers   |            18/18 |   216 | The PapaCambridge marks are absent from the observed rendering, but all 216 pages carry a grey `https://xtremepape.rs/` footer drawn as vector outlines. |

AZ is not a useful replacement for this watermark problem. XtremePapers is a candidate only if a visible website footer is acceptable; it must not be labelled watermark-free. No candidate was accepted under the requirement to avoid third-party page marks.

![Enlarged footer crops from unmodified downloaded PDFs](assets/past-paper-source-audit-2026-11-21.png)

## Content and image findings

Page counts and dimensions match the retained originals (dimension tolerance 0.1pt). Extracted official word inventories match in all 18 XtremePapers files; archive text is excluded from that comparison. Differences in font metrics and vector representation were investigated rather than treated automatically as lost subject content. No new content omission was identified in the inspected comparisons; full official vector equivalence is not asserted.

Three existing Geography Insert pages have copyright-related missing figures in the retained originals and both candidate sources:

- `9696_s26_in_12.pdf`, page 2: Figure 1.1 for Question 1.
- `9696_s26_in_32.pdf`, page 2: Figure 1.1 for Question 1.
- `9696_s26_in_32.pdf`, page 3: Figure 1.2 for Question 1.

The notice on IN32 page 2 uses outlined glyphs and was missed by text extraction. All 24 XtremePapers Insert pages were rendered for visual review. Matching the old omissions does not restore the missing figures or establish complete original examination material.

XtremePapers also reduces the resolution of two Geography photographs: IN22 page 4 changes from 2837 x 1600 to 1418 x 800 pixels; IN32 page 6 changes from 2835 x 1884 to 1417 x 942 pixels. Their placements and subject images remain, but the candidates have less image detail. Biology MS24 page 10 retains its 560 x 335 image dimensions and placement, with different decoded pixels; the compared graph still has its axes, ticks and curve. MS54 page 16 retains the formula characters and character origins; a font-bounding-box discrepancy is not a missing formula.

## Why a text-only watermark check would be wrong

Recursive PDF page/Form scanning, metadata scanning and MuPDF text extraction found no known archive string in the XtremePapers files, and none has `/OCProperties`. Its grey footer is vector artwork rather than extractable text. Every page footer was rendered, grouped by exact pixel hash, and each distinct group was visually identified. That covers all 128 Geography pages and 88 Biology pages. The known-string scan therefore cannot be used as the acceptance decision.

No physical print test was performed. These checks establish existing page marks in the files; they do not reproduce a particular browser/printer combination.

## Per-file outcome

| File                 | Pages in each source | AZ Past Papers            | XtremePapers                   |
| -------------------- | -------------------: | ------------------------- | ------------------------------ |
| `9696_s26_in_12.pdf` |                    4 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9696_s26_in_22.pdf` |                    4 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9696_s26_in_32.pdf` |                    8 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9696_s26_in_42.pdf` |                    8 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9696_s26_ms_12.pdf` |                   18 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9696_s26_ms_22.pdf` |                   21 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9696_s26_ms_32.pdf` |                   26 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9696_s26_ms_42.pdf` |                   23 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9696_s26_qp_12.pdf` |                    4 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9696_s26_qp_22.pdf` |                    4 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9696_s26_qp_32.pdf` |                    4 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9696_s26_qp_42.pdf` |                    4 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9700_s26_ms_14.pdf` |                    3 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9700_s26_ms_24.pdf` |                   25 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9700_s26_ms_37.pdf` |                   10 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9700_s26_ms_38.pdf` |                   10 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9700_s26_ms_44.pdf` |                   22 | Same bytes; PapaCambridge | XtremePapers URL on every page |
| `9700_s26_ms_54.pdf` |                   18 | Same bytes; PapaCambridge | XtremePapers URL on every page |

## Sources and evidence

Public source pages: [XtremePapers Geography](https://papers.xtremepape.rs/index.php?dirpath=.%2FCAIE%2FAS+and+A+Level%2FGeography+%289696%29%2F&order=0), [XtremePapers Biology](https://papers.xtremepape.rs/index.php?dirpath=.%2FCAIE%2FAS+and+A+Level%2FBiology+%289700%29%2F&order=0), [AZ Geography 2026](https://azpastpapers.com/past-papers/cie/asa-level/geography-9696/2026/), [AZ Biology 2026](https://azpastpapers.com/past-papers/cie/asa-level/biology-9700/2026/).

The [machine-readable manifest](past-paper-source-audit-2026-11-21.json) records all 36 actual PDF URLs, byte lengths, SHA-256 hashes, original-file hashes, page counts, visible-footer hash groups, decisions and limitations. AZ responses do not redirect to a public upstream host; the server's upstream source cannot be inferred from that alone. Byte equality with the retained originals is directly verified.

Local receipts, unchanged PDFs, comparison scripts, page renders and detailed audits are retained in `D:/Project/EXPW/source-audit-20261121`. Evidence-file hashes are recorded in the manifest. PDFs and large intermediate comparison records are not added to the repository.
