import assert from "node:assert/strict";
import {
  applySubjectResourceRights,
  approvedExternalResourceUrl,
  mayDownloadSubjectResource,
  mayShowChinaThresholds,
} from "../cloudflare/subject-resource-rights.js";

const approvedLink = "https://publisher.example/physics/grade-thresholds";
const unapprovedLink = "https://publisher.example/physics/grade-thresholds.pdf";
const threshold = {
  id: "0625-2027-s-thresholds",
  kind: "other",
  title: "June 2027 Physics grade thresholds",
  mimeType: "application/pdf",
  downloadUrl: "/api/content/resources/0625-2027-s-thresholds",
  metadata: {
    resourceType: "grade_threshold",
    year: 2027,
    season: "s",
    sourcePage: approvedLink,
    sourceUrl: unapprovedLink,
    chinaComponentThresholds: [{ component: "22", maxMarks: 40 }],
  },
};

const indexOnly = applySubjectResourceRights(threshold, {}, "0625");
assert.equal(indexOnly.title, threshold.title);
assert.equal(indexOnly.metadata.year, 2027);
assert.equal(indexOnly.downloadUrl, null);
assert.deepEqual(indexOnly.metadata.externalLinks, []);
assert.equal(indexOnly.metadata.chinaComponentThresholds, undefined);
assert.equal(mayDownloadSubjectResource({ ...threshold, metadata: JSON.stringify(threshold.metadata) }, {}), false);
assert.equal(mayDownloadSubjectResource({ id: "legacy", kind: "insert" }, {}), true);

const env = { SUBJECT_RESOURCE_RIGHTS: JSON.stringify({
  downloads: [threshold.id, "link-only"],
  links: [approvedLink, "https://user:pass@publisher.example/"],
  thresholds: ["0625/2027/s"],
}) };
const approved = applySubjectResourceRights(threshold, env, "0625");
assert.equal(approved.downloadUrl, threshold.downloadUrl);
assert.deepEqual(approved.metadata.externalLinks.map(({ url }) => url), [approvedLink]);
assert.deepEqual(approved.metadata.chinaComponentThresholds, threshold.metadata.chinaComponentThresholds);
assert.equal(mayShowChinaThresholds("0625", 2027, "May/June", env), true);
assert.equal(mayShowChinaThresholds("0625", 2027, "w", env), false);
assert.equal(mayShowChinaThresholds("9618", 2027, "s", env), false);
assert.equal(approvedExternalResourceUrl("https://user:pass@publisher.example/", env), "");
assert.equal(approvedExternalResourceUrl("javascript:alert(1)", env), "");
assert.equal(mayDownloadSubjectResource({ id: "link-only", kind: "textbook", metadata: { linkOnly: true } }, env), false);

const syllabus = {
  id: "0625-syllabus",
  kind: "syllabus",
  metadata: { sections: [{ title: "Course section" }] },
};
assert.equal(applySubjectResourceRights(syllabus, env, "0625").metadata.directory, undefined);
assert.deepEqual(applySubjectResourceRights(syllabus, {
  SUBJECT_RESOURCE_RIGHTS: JSON.stringify({ directories: [syllabus.id] }),
}, "0625").metadata.directory, syllabus.metadata.sections);
console.log("Subject resource rights smoke checks passed.");
