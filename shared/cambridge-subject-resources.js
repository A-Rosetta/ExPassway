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
    textbook: {
      title: "Cambridge IGCSE and O Level Economics Student's Book, Third Edition",
      publisher: "Hachette Learning", firstExam: 2027,
      url: "https://www.hachettelearning.com/economics/cambridge-igcse-and-o-level-economics-third-edition",
    },
  },
  "0610": {
    igcseNames: { name: "Biology", nameZh: "生物" },
    slug: "biology",
    syllabuses: ["595426-2023-2025", "697203-2026-2028", "764324-2029"],
    june: ["716102", "741355", "762855"],
    textbook: {
      title: "Cambridge IGCSE Biology Student's Book, Third Edition",
      publisher: "Collins", firstExam: 2023,
      url: "https://collins.co.uk/collections/igcse-biology-2/products/9780008430863",
    },
  },
  "0620": {
    igcseNames: { name: "Chemistry", nameZh: "化学" },
    slug: "chemistry",
    syllabuses: ["595428-2023-2025", "697205-2026-2028", "764330-2029"],
    june: ["716105", "741360", "762856"],
    textbook: {
      title: "Cambridge IGCSE Chemistry Student Book, Third Edition",
      publisher: "Collins", firstExam: 2023,
      url: "https://collins.co.uk/collections/igcse-chemistry-2/products/9780008430887",
    },
  },
  "0625": {
    igcseNames: { name: "Physics", nameZh: "物理" },
    slug: "physics",
    syllabuses: ["595430-2023-2025", "697209-2026-2028", "764332-2029"],
    june: ["716106", "741426", "762857"],
    textbook: {
      title: "Cambridge IGCSE Physics Student's Book, Third Edition",
      publisher: "Collins", firstExam: 2023,
      url: "https://collins.co.uk/collections/igcse-physics-2/products/9780008430900",
    },
  },
  "0654": {
    igcseNames: { name: "Co-ordinated Sciences", nameZh: "协调科学" },
    slug: "sciences-co-ordinated-double",
    syllabuses: ["664572-2025-2027", "745689-2028-2029"],
    june: ["716111--co-ordinated-sciences-double-award", "741366-co-ordinated-sciences-double-award", "762860-co-ordinated-sciences-double-award"],
    textbook: {
      title: "Cambridge IGCSE Co-ordinated Sciences Biology Student's Book, Second Edition",
      publisher: "Collins", firstExam: 2025,
      url: "https://collins.co.uk/products/9780008545925",
    },
  },
  "9618": {
    slug: "computer-science",
    syllabuses: ["636089-2024-2025", "697372-2026", "721397-2027-2029"],
    june: ["716004", "740314", "761508"],
    textbook: {
      title: "Cambridge International AS & A Level Computer Science: Student's Book",
      publisher: "Hachette Learning", firstExam: 2021,
      url: "https://www.hachettelearning.com/cambridge-international-as-a-level-computer-science",
    },
  },
  "9696": {
    slug: "geography",
    syllabuses: ["664556-2025-2026", "718332-2027-2029"],
    june: ["716030", "740327", "761522"],
    textbook: {
      title: "Collins Cambridge International AS & A Level Geography, Second Edition",
      publisher: "Collins", firstExam: 2027,
      url: "https://collins.co.uk/products/9780008703448",
    },
  },
  "9700": {
    slug: "biology",
    syllabuses: ["664560-2025-2027", "744622-2028-2030"],
    june: ["715949", "740286", "761524"],
    textbook: {
      title: "Collins Cambridge International AS & A Level Biology Student's Book",
      publisher: "Collins", firstExam: 2022,
      url: "https://collins.co.uk/collections/caie-sciences/products/9780008322571",
    },
  },
  "9701": {
    slug: "chemistry",
    syllabuses: ["664563-2025-2027", "744624-2028-2030"],
    june: ["715952", "740289", "761525"],
    textbook: {
      title: "Collins Cambridge International AS & A Level Chemistry Student's Book",
      publisher: "Collins", firstExam: 2022,
      url: "https://collins.co.uk/collections/caie-sciences/products/9780008322588",
    },
  },
  "9702": {
    slug: "physics",
    syllabuses: ["664565-2025-2027", "744626-2028-2030"],
    june: ["715961", "740343", "761526"],
    textbook: {
      title: "Collins Cambridge International AS & A Level Physics Student's Book",
      publisher: "Collins", firstExam: 2022,
      url: "https://collins.co.uk/products/9780008322595",
    },
  },
  "9708": {
    slug: "economics",
    syllabuses: ["595463-2023-2025", "697423-2026-2028", "764392-2029"],
    june: ["715953", "740318", "761529"],
    textbook: {
      title: "Cambridge International AS and A Level Economics Student's Book, Second Edition",
      publisher: "Hachette Learning", firstExam: 2023,
      url: "https://www.hachettelearning.com/economics/cambridge-international-as-and-a-level-economics-second-edition",
    },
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
    textbook: subject.textbook,
    thresholdPage: `${CAMBRIDGE}${PROGRAMMES}/${qualificationPath}/grade-threshold-tables/`,
    syllabuses: subject.syllabuses.map((file) => ({
      years: file.split("-").slice(1).join("–"),
      url: `${CAMBRIDGE}/Images/${file}-syllabus.pdf`,
    })),
    juneThresholds: subject.june.map((file, index) => {
      const year = JUNE_YEARS[index];
      const prefix = file.includes("-") ? file : `${file}-${subject.slug}`;
      return { year, url: `${CAMBRIDGE}/Images/${prefix}-${code}-june-${year}-grade-threshold-table.pdf` };
    }).reverse(),
  };
}
