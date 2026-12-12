const bilingual = (en, zh) => ({ en, zh });
const step = (titleEn, titleZh, descriptionEn, descriptionZh) => ({
  title: bilingual(titleEn, titleZh),
  description: bilingual(descriptionEn, descriptionZh),
});
const source = (url, en, zh) => ({ label: bilingual(en, zh), url });

export const ADMISSIONS_DESTINATIONS = [
  {
    id: "us",
    label: bilingual("United States", "美国"),
    overview: bilingual("Check whether each college accepts Common App or uses its own application. Each college sets its own deadlines and policies on testing, essays, and recommendations.", "先确认每所学校是否接受 Common App，或是否使用独立申请系统。截止日期、标化考试、文书和推荐信要求由学校分别制定。"),
    steps: [
      step("Find each college's application route", "确认各校申请入口", "Find the first-year admissions page for each college. Record its application rounds and check whether you can use Common App.", "打开各校的新生招生页面，记录申请轮次，并确认能否使用 Common App。"),
      step("Prepare school records and writing", "准备学校材料和文书", "Give your school time to send the required transcripts and school report. Match your activity list, essays, and supplements to the college's requirements.", "给学校预留提交成绩单和学校报告的时间。按各校要求准备活动列表、主文书及补充文书。"),
      step("Track requirements after submission", "跟进提交后的要求", "Use the college's applicant portal to check outstanding documents, any testing requirements, and interview instructions where applicable.", "通过学校申请人门户查看待补材料、适用的考试要求及面试通知。"),
    ],
    materials: [bilingual("School transcript and current courses", "学校成绩单及在读课程"), bilingual("Activities, work, responsibilities, and honors", "活动、工作、承担的职责及荣誉"), bilingual("Essays and college-specific supplements", "主文书及各校补充文书"), bilingual("School reports, recommendations, and test scores as required", "按要求提交学校报告、推荐信及考试成绩")],
    sources: [source("https://www.commonapp.org/apply/first-year-students/", "Common App first-year guide", "Common App 新生申请指南")],
  },
  {
    id: "uk",
    label: bilingual("United Kingdom", "英国"),
    overview: bilingual("Most undergraduate courses use UCAS. Check published subject requirements and application dates for your course and entry year. Some courses have earlier deadlines or extra assessment.", "大多数本科课程通过 UCAS 申请。按专业和入学年份核对科目要求及申请日期。部分课程的截止日期更早，或有额外考核。"),
    steps: [
      step("Compare courses and entry requirements", "比较课程及入学要求", "Check accepted qualifications, required subjects, English language evidence, and whether the course requires a test, interview, or portfolio.", "核查认可的资历、必修科目、英语证明，以及课程是否需要笔试、面试或作品集。"),
      step("Complete the UCAS application", "填写 UCAS 申请", "Enter completed and pending qualifications, work with your referee on references and any predicted grades, and prepare the current UCAS personal statement responses.", "填写已完成和仍在读的资历，和推荐人协调推荐信及适用的预估成绩，并按当年 UCAS 个人陈述题目准备回答。"),
      step("Review your offers", "核对录取通知和条件", "Track decisions and the reply deadline in UCAS. Read any offer conditions and confirm how to provide final results.", "在 UCAS 中查看录取结果及回复期限，阅读录取条件，并确认如何提交最终成绩。"),
    ],
    materials: [bilingual("Completed and pending qualifications", "已完成及在读资历"), bilingual("Reference and predicted grades where applicable", "推荐信及适用的预估成绩"), bilingual("UCAS personal statement responses", "UCAS 个人陈述题目的作答"), bilingual("Course-specific tests, interviews, or portfolio where required", "按课程要求准备考试、面试或作品集")],
    sources: [source("https://www.ucas.com/applying/applying-to-university/filling-in-your-ucas-application", "UCAS undergraduate application", "UCAS 本科申请填写指南"), source("https://www.ucas.com/applying/applying-to-university/dates-and-deadlines-for-uni-applications", "UCAS application dates", "UCAS 申请日期")],
  },
  {
    id: "ca",
    label: bilingual("Canada", "加拿大"),
    overview: bilingual("The application route depends on the province and university. Ontario's OUAC serves Ontario universities. Check each institution's instructions for other provinces and any supplemental forms.", "申请渠道取决于省份和学校。安大略省大学可通过 OUAC 申请。其他省份及补充表格的安排以各校说明为准。"),
    steps: [
      step("Identify the required application platform", "确认所需申请平台", "Use the institution's first-year admissions page to find its application platform and check requirements for your curriculum and intended degree.", "从学校的新生招生页面找到申请入口，按所读课程体系及拟申请专业查询要求。"),
      step("Arrange academic records", "安排提交成绩材料", "Ask the school or exam authority how to send official records in the format each university requests. Check requirements for interim and final results.", "向学校或考试机构确认如何按大学指定方式提交正式材料，并核对阶段成绩和最终成绩要求。"),
      step("Complete program supplements", "完成专业补充材料", "Track deadlines for language results, supplemental applications, interviews, or portfolios where required. Confirm receipt in the applicant portal.", "按要求跟踪语言成绩、补充申请、面试或作品集的截止日期，并通过申请人门户确认材料已收齐。"),
    ],
    materials: [bilingual("Transcript and final school-leaving results", "成绩单和最终毕业考试成绩"), bilingual("Evidence of required subjects and language proficiency", "先修科目与语言能力证明"), bilingual("Supplemental forms or portfolio if required", "按要求提交补充表格或作品集")],
    sources: [source("https://www.educanada.ca/study-plan-etudes/before-avant/apply-school_canada_demande-ecole.aspx?lang=eng", "EduCanada application guidance", "EduCanada 官方申请指南"), source("https://www.ouac.on.ca/guide/undergrad-how-to-apply/", "OUAC Ontario undergraduate guide", "OUAC 安大略省本科申请指南")],
  },
  {
    id: "au",
    label: bilingual("Australia", "澳大利亚"),
    overview: bilingual("Begin with your chosen education provider. The institution's applicant instructions indicate whether to apply directly or through an admissions centre for your qualification and applicant category.", "从目标院校的官网开始查询。按院校对你的资历和申请人类别的说明，确认应直接申请还是通过招生中心申请。"),
    steps: [
      step("Choose the course and intake", "确定课程和入学批次", "Check the available starting terms, accepted international qualifications, subject prerequisites, and English requirements for the exact program.", "按具体课程核对开放的入学批次、认可的国际资历、先修科目及英语要求。"),
      step("Submit through the stated route", "通过指定渠道提交", "Follow the provider's documentation instructions. Prepare current or final results and any required translations or certified copies.", "按照院校的文件说明准备在读或最终成绩，并按要求准备译文或认证副本。"),
      step("Check offer and enrolment steps", "核对录取及入学手续", "Read the offer conditions, required final evidence, and acceptance instructions from the provider.", "阅读院校的录取条件、最终材料要求及接受录取的说明。"),
    ],
    materials: [bilingual("Academic transcripts and certificates", "成绩单和证书"), bilingual("English language evidence where required", "按要求提交英语能力证明"), bilingual("Translations, certification, and program supplements as specified", "按说明提交译文、认证件和专业补充材料")],
    sources: [source("https://www.studyaustralia.gov.au/en/plan-your-studies/how-to-apply-to-study", "Study Australia application guide", "Study Australia 官方申请指南"), source("https://uac.edu.au/future-applicants/international-year-12-students", "UAC international Year 12 guidance", "UAC 国际十二年级申请说明")],
  },
  {
    id: "sg",
    label: bilingual("Singapore", "新加坡"),
    overview: bilingual("Apply through each university's undergraduate portal under the category for your qualification. Cambridge International A Levels and Singapore-Cambridge GCE A-Level have separate qualification guidance at universities such as NUS.", "在各院校的本科申请门户按自己的资历类别申请。以 NUS 为例，Cambridge International A Level 与 Singapore-Cambridge GCE A-Level 适用各自的资历说明。"),
    steps: [
      step("Choose the qualification category", "选择资历类别", "Check the university's accepted qualification list and the programme's required subjects, grade evidence, and English requirements.", "查阅学校认可的资历类别，核对申请专业的必修科目、成绩材料及英语要求。"),
      step("Check your exam timetable", "核对放榜与申请时间", "Confirm whether the institution accepts pending results or requires final grades for your exam session, and when those results must be submitted.", "确认学校是否接受你所在考试季的待考成绩、是否必须提供最终成绩，以及提交期限。"),
      step("Apply and monitor the university portal", "提交申请并跟进院校门户", "Upload documents required by each university, track requests for more information, and prepare for any course-specific assessment.", "上传各校要求的材料，关注补件通知，并准备适用的专业考核。"),
    ],
    materials: [bilingual("Academic transcripts and examination results", "成绩单及考试成绩"), bilingual("Programme prerequisite evidence", "专业先修科目证明"), bilingual("Language evidence or additional assessments as specified", "按学校说明准备语言证明或额外考核")],
    sources: [source("https://nus.edu.sg/oam/admissions/international-qualifications-for-foreigners/international-qualifications/international-a-level", "NUS International A-Level", "NUS 国际 A Level 申请说明"), source("https://www.ntu.edu.sg/admissions/undergraduate/admissions/general-admission-requirements", "NTU qualification requirements", "NTU 资历要求")],
  },
  {
    id: "hk",
    label: bilingual("Hong Kong", "中国香港"),
    overview: bilingual("For international qualifications, start on the institution's own admissions page and select the route it specifies. HKU publishes a separate International Qualifications route.", "持国际资历申请时，先进入目标院校的招生网页，选择院校指定的通道。香港大学设有独立的国际资历申请入口。"),
    steps: [
      step("Confirm the application category", "确认申请类别", "Read the institution's definitions for qualification and applicant status. Find the programme's academic and language requirements and its application window.", "按院校定义确认自己的资历类别和申请人身份，再查询专业的学术要求、语言要求及申请时段。"),
      step("Prepare records and written materials", "准备成绩材料和文书", "Collect school transcripts, completed exam results, and acceptable predicted results where applicable. Check for an institution-specific statement or supporting reference.", "准备学校成绩单、已出的考试成绩及院校认可的预估成绩，并确认是否要求个人陈述或推荐材料。"),
      step("Follow programme-specific instructions", "跟进专业要求", "Use the institution's portal to check for interviews or document updates, and read the conditions of any offer.", "在院校门户查看面试或补件通知，并核对录取条件。"),
    ],
    materials: [bilingual("School transcripts and qualification results", "学校成绩单及资历成绩"), bilingual("Language proficiency or exemption evidence", "语言能力或豁免证明"), bilingual("Statement, references, or assessment where required", "按要求准备个人陈述、推荐信或考核")],
    sources: [source("https://www.studyinhongkong.edu.hk/en/apply-to-study/how-to-apply.php", "Study in Hong Kong application guide", "Study in Hong Kong 官方申请指南"), source("https://admissions.hku.hk/apply/international-qualifications", "HKU International Qualifications", "香港大学国际资历申请入口")],
  },
  {
    id: "nl",
    label: bilingual("Netherlands", "荷兰"),
    overview: bilingual("Most Dutch programmes use Studielink for initial registration. Confirm the process on the institution's programme page, including any separate portal or selection for a numerus fixus (limited-enrolment) programme.", "荷兰大多数课程通过 Studielink 初步登记。请在院校的课程页面确认具体流程，包括是否需要使用院校门户，以及限额课程是否有选拔。"),
    steps: [
      step("Verify diploma and subject requirements", "核对学历及科目要求", "Check the institution's accepted diplomas, required subjects, and language requirements for the specific programme.", "按具体课程查询院校认可的学历、必修科目和语言要求。"),
      step("Register and submit supporting documents", "登记并递交支持材料", "Confirm whether you must register through Studielink and complete a separate institution workflow. Submit each document to the specified portal.", "确认是否须通过 Studielink 登记及另行完成院校流程，并按指定入口递交每项材料。"),
      step("Track selection and admission", "跟进选拔及录取", "Check the entry year's application deadline for any numerus fixus programme and follow its published selection and place acceptance instructions.", "核对限额课程对应入学年份的申请期限、选拔流程及接受名额的说明。"),
    ],
    materials: [bilingual("School diploma and transcripts", "毕业证书及成绩单"), bilingual("Required subjects and language evidence", "先修科目及语言证明"), bilingual("Programme-specific materials or selection tasks where required", "按要求提交专业材料或完成选拔任务")],
    sources: [source("https://www.studyinnl.org/plan-your-stay/how-to-apply", "Study in NL application guide", "Study in NL 官方申请指南"), source("https://www.studyinnl.org/plan-your-stay/checking-your-diploma", "Study in NL diploma guidance", "Study in NL 学历核查说明")],
  },
  {
    id: "de",
    label: bilingual("Germany", "德国"),
    overview: bilingual("The application route depends on the university, programme, and qualification. Check the institution and DAAD for foreign school-leaving qualification recognition, language requirements, and whether to use uni-assist or a separate portal.", "申请渠道取决于院校、专业及所持资历。通过院校和 DAAD 核查境外中学毕业资历是否获认可、语言要求，以及是否需通过 uni-assist 或其他入口申请。"),
    steps: [
      step("Check access to higher education", "核查高等教育入学资历", "Check whether your qualification and subject combination allow direct entry or whether you need a preparatory route such as Studienkolleg.", "确认你的资历和科目组合能否直接入学，或是否需要通过 Studienkolleg 等预科途径。"),
      step("Confirm the assessment and submission route", "确认资历评估与提交渠道", "Find out whether the university requires a direct application, a uni-assist application, or a uni-assist preliminary review (VPD) followed by university submission.", "确认学校要求直接申请、通过 uni-assist 申请，还是先取得 uni-assist 的预评估文件（VPD），再向学校提交。"),
      step("Collect certified records if required", "按要求准备认证材料", "Review the university's language, translation, and certification requirements. Allow time for the credential assessment route specified by the institution.", "核查学校的语言、翻译及认证要求，并为指定的资历评估流程预留时间。"),
    ],
    materials: [bilingual("School-leaving qualifications and exam records", "中学毕业资历及考试成绩"), bilingual("Translations and certified copies as specified", "按要求提供译文及认证副本"), bilingual("German or English language evidence for the programme", "课程要求的德语或英语证明"), bilingual("VPD or other qualification assessment if required", "按要求提供 VPD 或其他资历评估材料")],
    sources: [source("https://www.daad.de/en/studying-in-germany/requirements/application-process/", "DAAD application process", "DAAD 申请流程"), source("https://www.uni-assist.de/en/how-to-apply/", "uni-assist application guide", "uni-assist 申请指南")],
  },
];
