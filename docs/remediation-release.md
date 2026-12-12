# Original practice, document assistance, and competition rollout

Use the [Cambridge cutover runbook](cambridge-cutover.md) for the existing archive. These feature releases can move independently of the archive cutoff.

## Course resources

Configure `SUBJECT_RESOURCE_RIGHTS` as a Worker secret containing JSON after the internal reviewer has confirmed each use. Every omitted entry remains an index listing. Use a subject-resource ID for `downloads` and `directories`, and use the exact HTTPS URL for `links`. Use `<subject>/<year>/<season>` for China entries in `thresholds` and for all-region entries in `allRegionThresholds`, with `m`, `s`, or `w` as the season. Each permission is independent.

```json
{
  "downloads": [],
  "directories": [],
  "links": [],
  "thresholds": [],
  "allRegionThresholds": []
}
```

Verify each approved entry through the subject hub after setting the secret. Check at least one index-only entry and its direct download URL with a signed-in student.

## BYOD pilot

Signed-in accounts can open BYOD to preview and select a question locally. This mode works without a processor or an invitation and makes no requests containing document data.

Leave `BYOD_ENABLED` and `BYOD_PROCESSOR_APPROVED` unset until the internal owner approves the actual data processor, its retention and training terms, subprocessors, transfers, and student privacy requirements. For the invited pilot, configure both as `true`, set `BYOD_INVITED_USER_IDS` to a comma-separated list of approved account IDs, and set `BYOD_RESPONSES_URL`, `BYOD_MODEL`, and the secret `BYOD_API_KEY`. Keep account IDs and provider credentials in deployment secrets. Use only approved self-authored or expressly licensed learning material in the pilot.

Local PDF text matching covers recognizable Cambridge identifiers. A scan, screenshot, or unbranded extract can lack those identifiers. Invite and train pilot participants on the supported materials and the required rights confirmation. Add Cambridge materials only after the upload and processing terms have been cleared for the planned flow.

Run `npm run test:remediation` and, after building the site, `npm run test:remediation-browser`. The test provider is local and uses synthetic files.

## Competition discussions

During phase two, set `COMPETITION_COMMUNITY_ENABLED=true`. Populate `COMPETITION_APPROVED_RESOURCES` with a JSON array of objects containing `title`, optional `titleZh`, and an approved HTTPS `url`. The forum exposes these links in its organizer resource directory. Use the existing moderation controls to review reports and hide content. Rehearse creating, replying to, reporting, and hiding a text-only thread with local fixtures first.
