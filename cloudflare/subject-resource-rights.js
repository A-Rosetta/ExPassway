const CONTROLLED_KINDS = new Set(["syllabus", "textbook", "grade-threshold", "grade-thresholds", "gt"]);
const SEASONS = new Map([
  ["February/March", "m"], ["May/June", "s"], ["October/November", "w"],
  ["m", "m"], ["s", "s"], ["w", "w"],
]);

function rights(env) {
  try {
    return JSON.parse(env?.SUBJECT_RESOURCE_RIGHTS || "null") || {};
  } catch {
    return {};
  }
}

function permits(values, value) {
  return Array.isArray(values) && values.includes(value);
}

function kindName(value) {
  return String(value || "").toLowerCase().replaceAll("_", "-");
}

function controlledResource(resource, metadata) {
  return CONTROLLED_KINDS.has(kindName(resource.kind)) || CONTROLLED_KINDS.has(kindName(metadata.resourceType));
}

function parseMetadata(value) {
  try {
    return typeof value === "string" ? JSON.parse(value) || {} : value || {};
  } catch {
    return {};
  }
}

export function approvedExternalResourceUrl(value, env) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password && permits(rights(env).links, url.href)) {
      return url.href;
    }
  } catch {
    return "";
  }
  return "";
}

export function mayDownloadSubjectResource(row, env) {
  const metadata = parseMetadata(row.metadata);
  return !metadata.linkOnly && (!controlledResource(row, metadata) || permits(rights(env).downloads, row.id));
}

export function mayShowChinaThresholds(subjectCode, examYear, season, env) {
  return permits(rights(env).thresholds, `${subjectCode}/${examYear}/${SEASONS.get(season)}`);
}

export function mayShowAllRegionThresholds(subjectCode, examYear, season, env) {
  return permits(rights(env).allRegionThresholds, `${subjectCode}/${examYear}/${SEASONS.get(season)}`);
}

export function applySubjectResourceRights(resource, env, subjectCode) {
  const metadata = parseMetadata(resource.metadata);
  const mayDownload = mayDownloadSubjectResource(resource, env);
  if (!controlledResource(resource, metadata)) return resource;

  const mayShowDirectory = permits(rights(env).directories, resource.id);
  const mayShowThresholds = mayShowChinaThresholds(subjectCode, metadata.year, metadata.season, env);
  const externalLinks = Array.isArray(metadata.externalLinks) ? metadata.externalLinks : [];
  const candidates = [
    ...externalLinks,
    { url: metadata.sourcePage, title: "Publisher resource page", titleZh: "出版方资料页" },
    { url: metadata.sourceUrl, title: "Publisher source", titleZh: "出版方来源" },
  ];
  const links = new Map();
  for (const entry of candidates) {
    const url = approvedExternalResourceUrl(entry?.url, env);
    if (url && !links.has(url)) links.set(url, { title: entry.title, titleZh: entry.titleZh, url });
  }

  return {
    ...resource,
    downloadUrl: mayDownload ? resource.downloadUrl : null,
    metadata: {
      linkOnly: Boolean(metadata.linkOnly),
      resourceType: metadata.resourceType,
      year: metadata.year,
      season: metadata.season,
      authors: metadata.authors,
      isbn: metadata.isbn,
      publisher: metadata.publisher,
      endorsementStatus: metadata.endorsementStatus,
      externalLinks: [...links.values()],
      fileName: mayDownload ? metadata.fileName : undefined,
      directory: mayShowDirectory ? metadata.directory ?? metadata.sections ?? metadata.chapters : undefined,
      chapterMappings: mayShowDirectory ? metadata.chapterMappings : undefined,
      chinaComponentThresholds: mayShowThresholds ? metadata.chinaComponentThresholds : undefined,
      chinaOptionThresholds: mayShowThresholds ? metadata.chinaOptionThresholds : undefined,
    },
  };
}
