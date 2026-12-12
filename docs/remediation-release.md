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

## Study my document AI assistant

Signed-in accounts preview their documents and select a question locally. After the user confirms their rights, the assistant sends the selected JPEG with its metadata removed to Cloudflare Workers AI. The original file and account identifiers stay out of the model request. The app does not store the crop or the answer. Synchronous Workers AI inference uses the service's [data usage terms](https://developers.cloudflare.com/workers-ai/platform/data-usage/) and has no AI Gateway or batch features configured.

Production uses `BYOD_ENABLED=true`, `BYOD_PROCESSOR_APPROVED=true`, `BYOD_PROVIDER=workers-ai`, and `BYOD_ACCESS=authenticated` with the `BYOD_AI` binding. To roll back to local preview, set `BYOD_ENABLED=false`. For an invited rollout, use `BYOD_ACCESS=invited` and set `BYOD_INVITED_USER_IDS` to a comma-separated list of approved account IDs. To use a separately approved Responses processor, set `BYOD_PROVIDER=responses`, `BYOD_RESPONSES_URL`, `BYOD_MODEL`, and the secret `BYOD_API_KEY`. Keep account IDs and provider credentials in deployment secrets.

Use only self-authored material or material explicitly licensed for AI processing. Local PDF text matching covers recognizable Cambridge identifiers. Scans, screenshots, and unbranded extracts can lack those identifiers, so the rights confirmation also applies to them. Add Cambridge materials only after the upload and processing terms have been cleared for the planned flow.

Run `npm run test:remediation` and, after building the site, `npm run test:remediation-browser`. The test provider is local and uses synthetic files.

## Competition discussions

During phase two, set `COMPETITION_COMMUNITY_ENABLED=true`. Populate `COMPETITION_APPROVED_RESOURCES` with a JSON array of objects containing `title`, optional `titleZh`, and an approved HTTPS `url`. The forum exposes these links in its organizer resource directory. Use the existing moderation controls to review reports and hide content. Rehearse creating, replying to, reporting, and hiding a text-only thread with local fixtures first.
