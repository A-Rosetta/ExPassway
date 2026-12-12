const CAMBRIDGE = "https://www.cambridgeinternational.org";
const PROGRAMMES = "/programmes-and-qualifications";

// Syllabus editions and May/June threshold PDFs listed on Cambridge International.
// The subject and qualification pages also list updates, other series and textbooks.
const SUBJECTS = {
  "0455": {
    igcseNames: { name: "Economics", nameZh: "经济" },
    slug: "economics",
    syllabuses: ["596945-2023-2025", "697154-2026", "718148-2027-2029"],
    june: ["716096", "741372", "762817"],
  },
  "0610": {
    igcseNames: { name: "Biology", nameZh: "生物" },
    slug: "biology",
    syllabuses: ["595426-2023-2025", "697203-2026-2028", "764324-2029"],
    june: ["716102", "741355", "762855"],
  },
  "0620": {
    igcseNames: { name: "Chemistry", nameZh: "化学" },
    slug: "chemistry",
    syllabuses: ["595428-2023-2025", "697205-2026-2028", "764330-2029"],
    june: ["716105", "741360", "762856"],
  },
  "0625": {
    igcseNames: { name: "Physics", nameZh: "物理" },
    slug: "physics",
    syllabuses: ["595430-2023-2025", "697209-2026-2028", "764332-2029"],
    june: ["716106", "741426", "762857"],
  },
  "0654": {
    igcseNames: { name: "Co-ordinated Sciences", nameZh: "协调科学" },
    slug: "sciences-co-ordinated-double",
    syllabuses: ["664572-2025-2027", "745689-2028-2029"],
    june: ["716111--co-ordinated-sciences-double-award", "741366-co-ordinated-sciences-double-award", "762860-co-ordinated-sciences-double-award"],
  },
  "9618": {
    slug: "computer-science",
    syllabuses: ["636089-2024-2025", "697372-2026", "721397-2027-2029"],
    june: ["716004", "740314", "761508"],
  },
  "9696": {
    slug: "geography",
    syllabuses: ["664556-2025-2026", "718332-2027-2029"],
    june: ["716030", "740327", "761522"],
  },
  "9700": {
    slug: "biology",
    syllabuses: ["664560-2025-2027", "744622-2028-2030"],
    june: ["715949", "740286", "761524"],
  },
  "9701": {
    slug: "chemistry",
    syllabuses: ["664563-2025-2027", "744624-2028-2030"],
    june: ["715952", "740289", "761525"],
  },
  "9702": {
    slug: "physics",
    syllabuses: ["664565-2025-2027", "744626-2028-2030"],
    june: ["715961", "740343", "761526"],
  },
  "9708": {
    slug: "economics",
    syllabuses: ["595463-2023-2025", "697423-2026-2028", "764392-2029"],
    june: ["715953", "740318", "761529"],
  },
};

const JUNE_YEARS = [2024, 2025, 2026];

export function cambridgeSubjectResources(code) {
  const subject = SUBJECTS[code];
  if (!subject) return null;
  const igcse = Boolean(subject.igcseNames);
  const level = igcse ? "igcse" : "international-as-and-a-level";
  const syllabusPage = `${CAMBRIDGE}${PROGRAMMES}/cambridge-${level}-${subject.slug}-${code}/`;
  const qualificationPath = igcse
    ? "cambridge-upper-secondary/cambridge-igcse"
    : "cambridge-advanced/cambridge-international-as-and-a-levels";
  return {
    qualification: igcse ? "IGCSE" : "AS & A Level",
    igcseNames: subject.igcseNames,
    syllabusPage,
    textbooksPage: `${syllabusPage}endorsed-resources/`,
    thresholdPage: `${CAMBRIDGE}${PROGRAMMES}/${qualificationPath}/grade-threshold-tables/`,
    syllabuses: subject.syllabuses.map((file) => {
      const years = file.split("-").slice(1);
      return {
        years: years.join("–"),
        examYearEnd: Number(years.at(-1)),
        url: `${CAMBRIDGE}/Images/${file}-syllabus.pdf`,
      };
    }),
    juneThresholds: subject.june.map((file, index) => {
      const year = JUNE_YEARS[index];
      const prefix = file.includes("-") ? file : `${file}-${subject.slug}`;
      return { year, url: `${CAMBRIDGE}/Images/${prefix}-${code}-june-${year}-grade-threshold-table.pdf` };
    }).reverse(),
  };
}
