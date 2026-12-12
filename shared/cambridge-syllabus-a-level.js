const AS = "AS";
const A_LEVEL = "A Level";

function topics(stage, entries, paper) {
  return entries.map(([title, titleZh, summary, summaryZh]) => ({
    title, titleZh, summary, summaryZh, stage, ...(paper ? { paper } : {}),
  }));
}

const computerScience = [
  ...topics(AS, [
    ["Digital information", "数字信息表示", "Work with binary and hexadecimal, character encodings, digital images and sound, and the trade-offs of lossy and lossless compression.", "进行二进制和十六进制运算，理解字符编码、图像与声音的数字表示，以及有损和无损压缩的取舍。"],
    ["Computer networks", "计算机网络", "Compare network topologies, transmission media and network devices. Trace how addressing and domain names support communication over the internet.", "比较网络拓扑、传输媒介和网络设备，理解寻址和域名如何支持互联网通信。"],
    ["Computer hardware and logic", "计算机硬件与逻辑", "Match storage, input and output devices to tasks and use truth tables and logic gates to describe circuits.", "根据任务选择存储、输入和输出设备，并用真值表与逻辑门描述电路。"],
    ["How a processor executes instructions", "处理器如何执行指令", "Follow the fetch–decode–execute cycle through registers and buses. Trace assembly instructions, addressing modes and operations that test or change individual bits.", "通过寄存器和总线追踪取指、译码与执行过程，分析汇编指令、寻址方式与位操作。"],
    ["Operating systems and language tools", "操作系统和语言工具", "Distinguish operating-system services and utilities from the roles of compilers, interpreters and assemblers. Recognise common development-environment features.", "区分操作系统服务、工具程序和编译器、解释器、汇编器的职责，并识别开发环境的常用功能。"],
    ["Data security and integrity", "数据安全与完整性", "Match access controls and other protective measures to threats. Distinguish input validation, verification and checks for transmission errors.", "针对不同威胁选择访问控制等防护措施，区分输入有效性检验、数据核验和传输差错检测。"],
    ["Ethics, copyright and software licences", "伦理、版权与软件许可", "Evaluate responsibilities in computing, including the consequences of software use and the permissions granted by different kinds of software licence.", "分析计算机使用中的责任、技术的社会影响，以及各类软件许可赋予的使用权限。"],
    ["Relational databases and SQL", "关系数据库与 SQL", "Build a relational model with keys and relationships, remove redundancy through normalisation, and use SQL to define, query and update tables.", "用键和关系建立关系数据库模型，通过规范化减少冗余，并用 SQL 定义、查询和更新数据表。"],
    ["Designing algorithms", "算法设计", "Break a problem into manageable parts, decide what to abstract, then communicate and trace a solution using pseudocode or a flowchart.", "分解问题并确定需要抽象的细节，再用伪代码或流程图表达和追踪解法。"],
    ["Data structures and files", "数据结构与文件", "Choose suitable types, records and arrays, process text files, and explain the behaviour of basic abstract structures such as stacks, queues and linked lists.", "选择适合的数据类型、记录和数组，处理文本文件，并说明栈、队列、链表等抽象结构的行为。"],
    ["Structured programming", "结构化程序设计", "Use variables, expressions, selection and loops. Organise code into procedures and functions and follow how arguments and return values move through a program.", "运用变量、表达式、分支和循环，将代码组织为过程和函数，并追踪参数和返回值的传递。"],
    ["Developing and testing programs", "程序开发与测试", "Link design choices to the development life cycle. Prepare test data, trace and debug a program, and document it so that others can maintain it.", "联系开发生命周期解释设计决策，准备测试数据、追踪及调试程序，并编写便于维护的文档。"],
  ]),
  ...topics(A_LEVEL, [
    ["Advanced data and file representation", "进阶数据表示与文件组织", "Use custom data types, compare sequential and direct file access, and represent, normalise and manipulate binary floating-point numbers.", "使用自定义数据类型，比较顺序和直接文件访问，并表示、规格化和运算二进制浮点数。"],
    ["Protocols and switching", "协议与交换方式", "Relate protocol layers to the services they provide and compare the delivery of data by circuit switching and packet switching.", "联系协议分层及各层服务，比较电路交换与分组交换的数据传递过程。"],
    ["Processing models and Boolean logic", "处理模型与布尔逻辑", "Compare architectures, work shared across processors and virtual machines. Use Boolean laws and Karnaugh maps to simplify logic circuits.", "比较处理器架构、并行处理与虚拟机，利用布尔代数和卡诺图化简逻辑电路。"],
    ["Advanced systems software", "进阶系统软件", "Explain how an operating system shares memory, processor time and devices, and how source code passes through stages of translation.", "解释操作系统如何分配内存、处理器时间和设备，并理解源代码翻译的各项阶段。"],
    ["Cryptography and authentication", "密码学与认证", "Compare shared-key and public-key encryption and explain the roles of certificates, digital signatures and encryption protocols in trusted communication.", "比较对称加密与公钥加密，解释证书、数字签名和加密协议在可信通信中的作用。"],
    ["Artificial intelligence", "人工智能", "Compare approaches to machine learning and trace graph searches used to find a low-cost path, including Dijkstra’s algorithm and A*.", "比较机器学习方法，追踪图中低代价路径的搜索过程，包括 Dijkstra 算法和 A* 算法。"],
    ["Advanced algorithms and recursion", "进阶算法与递归", "Trace searching, sorting and operations on abstract data structures. Compare their efficiency and follow recursive calls to a base case and back.", "追踪查找、排序和抽象数据结构上的操作，比较算法效率，并从递归终止条件反向理解调用返回。"],
    ["Programming paradigms and robust file handling", "编程范式与稳健的文件处理", "Compare procedural, object-oriented, low-level and declarative styles. Process files and handle exceptions in programs, and prepare executable code and test evidence for the practical paper.", "比较过程式、面向对象、低级和声明式编程，练习文件处理与异常处理，并为上机考试编写可运行程序和测试记录。"],
  ]),
];

const geography = [
  ...topics(AS, [
    ["River catchments and flood risk", "流域与洪涝风险", "Trace water through a drainage basin, read annual and storm hydrographs and explain river landforms. Use examples to evaluate the causes, impacts and management of flooding.", "分析水在流域中的流动，解读年流量图和暴雨流量图，解释河流地貌，并以实例评估洪水的成因、影响与治理。"],
    ["Weather, energy and climate", "天气、能量收支与气候", "Account for energy gains and losses and explain how atmospheric processes produce weather. Evaluate evidence, drivers and physical consequences of global climate change.", "分析能量输入与损失，解释大气过程如何形成天气，并评估全球气候变化的证据、驱动因素和自然影响。"],
    ["Tectonics and slope hazards", "板块构造与斜坡灾害", "Connect plate motion to the processes and landforms at plate margins, and explain how slope material, water and human activity affect mass movements and their management.", "把板块运动与边界地质过程和地貌联系起来，解释坡体物质、水和人类活动对块体运动及其治理的影响。"],
  ], 1),
  ...topics(AS, [
    ["Population and migration", "人口与迁移", "Use population data and age–sex structures to explain demographic change. Compare migration drivers, decisions and impacts at different scales.", "利用人口数据及年龄—性别结构解释人口变化，比较不同尺度下的人口迁移动因、决策与影响。"],
    ["Water supply and management", "水资源供应与管理", "Explain why water availability and demand vary and compare strategies for managing water quantity, quality and access at national or regional scales.", "解释水资源供应与需求的区域差异，并比较国家或区域层面管理水量、水质和供水可及性的措施。"],
    ["Urban change and sustainability", "城市变化与可持续性", "Examine urban growth, land use and changing city structures. Use examples to evaluate management and sustainable development strategies.", "分析城市增长、土地利用和空间结构变迁，并运用实例评估城市管理和可持续发展措施。"],
  ], 2),
  ...topics(A_LEVEL, [
    ["Tropical climates and ecosystems", "热带气候与生态系统", "Paper 3 option, choose two topics. Compare rainforest and savanna climates, weathering and landforms, soils and nutrient cycles, and pressures on tropical ecosystems.", "第 3 卷四选二。比较雨林和稀树草原的气候、风化地貌、土壤与养分循环，并分析热带生态系统面临的压力。"],
    ["Coastal processes and management", "海岸过程与管理", "Paper 3 option, choose two topics. Explain wave action, sediment movement and coastal landforms, then compare reef conditions and strategies for responding to coastal change.", "第 3 卷四选二。解释波浪作用、泥沙输运与海岸地貌，比较珊瑚礁的形成条件及应对海岸变化的管理措施。"],
    ["Multiple natural hazards", "多重自然灾害", "Paper 3 option, choose two topics. Compare earthquakes, volcanic activity, tropical cyclones and wildfires, including vulnerability and the challenges of managing multiple hazards.", "第 3 卷四选二。比较地震、火山活动、热带气旋和野火，分析脆弱性及多灾种环境下的风险管理。"],
    ["Dryland environments", "干旱环境", "Paper 3 option, choose two topics. Account for aridity, desert landforms and soil and vegetation characteristics, and evaluate ways of managing changing land use and water pressures.", "第 3 卷四选二。解释干旱气候、荒漠地貌及土壤和植被特征，评估应对土地利用变化及水资源压力的方法。"],
  ], 3),
  ...topics(A_LEVEL, [
    ["Climate risks and governance", "气候风险与治理", "Paper 4 option, choose two topics. Examine future climate projections and their social and economic impacts. Compare responses from adaptation and mitigation to international governance.", "第 4 卷四选二。解读未来气候预测及其社会经济影响，比较气候适应、减缓和国际治理等应对方式。"],
    ["Energy, pollution and environmental management", "能源、污染与环境管理", "Paper 4 option, choose two topics. Evaluate energy supply choices and management responses to pollution and environmental degradation in rural and urban areas.", "第 4 卷四选二。评估能源供应方案，以及治理乡村和城市污染和环境退化的措施。"],
    ["Trade, development aid and tourism", "贸易、发展援助与旅游", "Paper 4 option, choose two topics. Study changing trade patterns, the institutions involved in trade and aid, and tourism’s impacts and management.", "第 4 卷四选二。分析贸易格局变化、参与贸易与援助的国际组织，以及旅游业的影响与管理。"],
    ["Geography of health and disease", "健康与疾病地理", "Paper 4 option, choose two topics. Interpret the distribution and impacts of disease and compare monitoring and responses across places and income groups.", "第 4 卷四选二。分析疾病的空间分布及影响，比较不同地区和收入群体的监测和应对措施。"],
  ], 4),
];

const biology = [
  ...topics(AS, [
    ["Cells and microscopy", "细胞与显微镜", "Interpret light and electron micrographs, calculate magnification and size, and relate cellular structures to their roles in eukaryotes and prokaryotes.", "解读光学和电子显微图，计算放大倍数与实际尺寸，联系真核和原核细胞的结构与功能。"],
    ["Biological molecules", "生物分子", "Relate the structure of carbohydrates, lipids and proteins to their roles, use tests to identify major biomolecules and explain why water’s properties matter to living cells.", "把糖类、脂质和蛋白质的结构与功能相联系，运用鉴定试验识别主要生物分子，并解释水的性质为何对活细胞重要。"],
    ["Enzyme activity", "酶活性", "Explain how an enzyme’s active site affects specificity and reaction rate. Interpret experiments on factors such as concentration, pH, temperature and inhibitors.", "解释活性位点如何影响酶的专一性与反应速率，解读底物浓度、pH、温度及抑制剂等因素的实验结果。"],
    ["Membranes and cellular transport", "细胞膜与物质运输", "Use the fluid mosaic model to explain membrane structure and distinguish diffusion, osmosis, active transport and movement by vesicles.", "用流动镶嵌模型解释膜结构，区分扩散、渗透、主动运输和囊泡运输。"],
    ["The cell cycle and mitosis", "细胞周期与有丝分裂", "Follow how cells copy DNA, divide and distribute chromosomes. Relate regulated division to growth and repair, and uncontrolled division to cancer.", "追踪细胞复制 DNA、分裂和分配染色体的过程，理解受调控的分裂与生长修复的关系，以及失控分裂与癌症的关系。"],
    ["DNA, RNA and protein synthesis", "DNA、RNA 与蛋白质合成", "Connect DNA and RNA structure to DNA replication, transcription and translation. Explain how a change in DNA can change a protein.", "把 DNA 和 RNA 的结构与 DNA 复制、转录和翻译相联系，并说明 DNA 变异如何影响蛋白质。"],
    ["Transport in plants", "植物体内运输", "Relate xylem and phloem structure to their functions. Explain transpiration, water movement and the translocation of assimilates between sources and sinks.", "联系木质部和韧皮部的结构与功能，解释蒸腾、水分运输以及同化产物在源和库之间的转运。"],
    ["Mammalian circulation", "哺乳动物的循环", "Trace circulation through the heart and vessels, relate structure to the cardiac cycle, and explain how blood transports oxygen and carbon dioxide.", "追踪血液在心脏和血管中的循环，联系心脏结构与心动周期，并解释血液如何运输氧和二氧化碳。"],
    ["Gas exchange in mammals", "哺乳动物的气体交换", "Relate the structure of mammalian airways and alveoli to their functions and explain how ventilation and alveolar blood flow support diffusion.", "联系哺乳动物呼吸道及肺泡的结构与功能，说明通气与肺泡血流如何支持扩散。"],
    ["Infectious disease", "传染病", "Use the prescribed examples to compare disease transmission and public-health control. Explain at a conceptual level why antibacterial treatment and antibiotic resistance matter.", "比较考纲所列病例的传播与公共卫生防控，从原理上理解抗菌治疗和抗生素耐药性的重要性。"],
    ["Immune responses", "免疫应答", "Distinguish phagocytosis and lymphocyte responses, then explain antibody specificity, immune memory, vaccination and active versus passive immunity.", "区分吞噬作用和淋巴细胞应答，解释抗体专一性、免疫记忆和疫苗接种，并比较主动与被动免疫。"],
    ["Biology laboratory skills", "生物实验技能", "Make and record observations and measurements, work with specimens and micrographs, and use graphs and evidence to interpret or evaluate an investigation.", "观察和测量样本，记录实验或显微图结果，并依据图表与证据分析和评价实验。"],
  ]),
  ...topics(A_LEVEL, [
    ["Energy transfer and respiration", "能量传递与细胞呼吸", "Explain the role of ATP and compare aerobic and anaerobic pathways. Relate the stages of aerobic respiration to the production of ATP and interpret respiration data.", "解释 ATP 的作用，比较有氧与无氧途径，联系有氧呼吸各阶段和 ATP 的产生，并解读呼吸数据。"],
    ["Photosynthetic processes", "光合作用过程", "Relate pigments and chloroplast structure to light-dependent reactions and carbon fixation. Interpret evidence for factors limiting photosynthetic rate.", "把色素和叶绿体结构与光依赖反应、碳固定相联系，并解读限制光合速率的因素及其证据。"],
    ["Regulating internal conditions", "内环境调节", "Use feedback to explain mammalian regulation of blood glucose and water balance, including kidney function, and describe how plants regulate stomatal opening.", "用反馈机制解释哺乳动物的血糖和水分调节（含肾脏作用），并说明植物如何调节气孔开合。"],
    ["Nervous and hormonal coordination", "神经与激素协调", "Trace signals through neurones and synapses and relate them to muscle responses. Compare animal coordination with hormonal regulation and responses in plants.", "追踪神经元和突触上的信号传递及其引起的肌肉反应，并比较动物协调与植物的激素调控及反应。"],
    ["Inheritance and gene expression", "遗传与基因表达", "Link meiosis to genetic variation, predict outcomes of crosses including linkage and gene interactions, and explain how gene expression is regulated.", "把减数分裂与遗传变异相联系，预测包括连锁和基因相互作用在内的杂交结果，并说明基因表达如何调控。"],
    ["Variation, selection and evolution", "变异、选择与进化", "Distinguish inherited and environmental sources of variation. Use allele frequencies and evidence to explain selection, breeding and speciation.", "区分遗传和环境造成的变异，用等位基因频率及相关证据解释自然选择、人工选育和物种形成。"],
    ["Classification and conservation", "分类、生物多样性与保护", "Relate biological classification to evolutionary relationships, measure biodiversity, and evaluate approaches to conserving species and habitats.", "联系生物分类与进化关系，衡量生物多样性，并评估物种和栖息地的保护措施。"],
    ["Genetic technology and its applications", "基因技术及其应用", "Understand the purpose of ways to study and compare DNA. Evaluate uses of genetic technology in health and agriculture and the issues those uses raise.", "理解研究和比较 DNA 的技术用途，评价基因技术在医疗和农业领域的应用及相关问题。"],
    ["Investigation design and data evaluation", "研究设计与数据评价", "Plan a controlled study, decide how to sample and present data, and use appropriate statistical reasoning to judge whether the evidence supports a conclusion.", "设计有对照的研究，决定抽样及数据展示方式，并用适合的统计推理判断证据能否支持结论。"],
  ]),
];

const chemistry = [
  ...topics(AS, [
    ["Atomic structure", "原子结构", "Use subatomic particles, isotopes, electronic configurations and ionisation energies to explain the structure of atoms and ions.", "运用亚原子粒子、同位素、电子排布和电离能解释原子与离子的结构。"],
    ["Moles and chemical calculations", "物质的量与化学计算", "Calculate the amounts of substances from formulae and balanced equations, including reacting masses, solution concentrations, gas volumes and yields.", "根据化学式和配平后的方程式，计算反应物质量、溶液浓度、气体体积和产率。"],
    ["Chemical bonds and molecular shape", "化学键与分子构型", "Compare ionic, covalent and metallic bonding. Use electron-pair repulsion, electronegativity and intermolecular forces to predict structure and properties.", "比较离子键、共价键和金属键，利用电子对互斥、电负性和分子间作用力预测结构与性质。"],
    ["Gases and material structure", "气体与物质结构", "Use the ideal gas equation and explain when real gases depart from it. Relate the properties of solids to their particles and bonding.", "运用理想气体状态方程，解释真实气体偏离理想行为的条件，并把固体性质与粒子和成键方式相联系。"],
    ["Enthalpy and energy cycles", "焓变与热化学循环", "Interpret the heat changes associated with chemical processes and use calorimetry or a Hess cycle to calculate an enthalpy change.", "分析化学过程中的热量变化，并通过量热法或盖斯定律循环求焓变。"],
    ["Electron transfer and redox", "电子转移与氧化还原", "Use electron transfer and oxidation numbers to identify what is oxidised and reduced and to balance redox equations.", "利用电子转移和氧化数判断物质发生氧化还是还原，并配平氧化还原方程式。"],
    ["Dynamic equilibria and acids", "动态平衡与酸碱", "Explain the effect of changing conditions on equilibrium, use equilibrium constants, and describe acids and bases in terms of proton transfer.", "解释条件变化对平衡的影响，运用平衡常数，并从质子转移角度描述酸与碱。"],
    ["Rates and catalysts", "反应速率与催化", "Explain rate changes using collision theory and activation energy. Distinguish catalysts in the same phase as the reactants from those in a different phase.", "用碰撞理论和活化能解释速率变化，区分与反应物同相和异相的催化剂。"],
    ["Period 3 trends", "第三周期规律", "Compare how physical properties and the behaviour of elements, oxides and chlorides change across Period 3.", "比较第三周期元素及其氧化物、氯化物的物理性质与化学行为如何随周期变化。"],
    ["Group 2 compounds and trends", "第 2 族化合物与趋势", "From magnesium to barium, compare reactions of the metals and trends in the solubility and thermal stability of their compounds.", "从镁到钡比较金属反应，以及相关化合物的溶解性与热稳定性变化。"],
    ["Halogens and halide ions", "卤素与卤离子", "Compare the physical properties and reactivity of Group 17, use observations to identify halide ions, and explain selected chlorine reactions.", "比较第 17 族元素的物理性质和反应性，用实验现象识别卤离子，并解释氯的典型反应。"],
    ["Nitrogen and sulfur compounds", "氮与硫的化合物", "Explain the stability of nitrogen, the acid–base properties of ammonia and ammonium compounds, and how nitrogen and sulfur oxides affect air quality.", "解释氮气的稳定性、氨和铵化合物的酸碱性质，以及氮氧化物和硫氧化物对空气质量的影响。"],
    ["Organic structures and reactions", "有机结构与反应入门", "Name compounds and identify functional groups, σ and π bonds and types of isomerism. Use basic reaction and mechanism terminology.", "对化合物命名，识别官能团、σ 键和 π 键以及各类同分异构，并使用基本反应和机理术语。"],
    ["Alkanes and alkenes", "烷烃与烯烃", "Use structure to explain differences in reaction type, including radical substitution in alkanes and electrophilic addition in alkenes.", "从结构解释烷烃和烯烃的反应类型差异，包括烷烃的自由基取代与烯烃的亲电加成。"],
    ["Halogenoalkanes", "卤代烷", "Compare nucleophilic substitution and elimination and explain how the carbon–halogen bond influences the behaviour of halogenoalkanes.", "比较亲核取代和消除反应，并解释碳卤键如何影响卤代烷的反应性。"],
    ["Alcohols", "醇类", "Classify alcohols and use their oxidation, substitution, dehydration and ester formation to predict products and identify functional groups.", "对醇进行分类，利用氧化、取代、脱水及生成酯的反应预测产物和识别官能团。"],
    ["Aldehydes and ketones", "醛与酮", "Distinguish aldehydes from ketones using observations and explain the reactions of their carbonyl group, including addition and reduction.", "根据实验现象区分醛与酮，解释羰基的反应，包括加成与还原。"],
    ["Carboxylic acids and esters", "羧酸与酯", "Explain the behaviour of carboxylic acids as weak acids and use ester formation and hydrolysis to connect esters with acids and alcohols.", "解释羧酸作为弱酸的性质，并用成酯和水解反应联系酯、羧酸和醇。"],
    ["Amines and nitriles", "胺与腈", "Recognise primary amines and nitrile groups, understand their reactions at AS level and follow the role of nitriles and hydroxynitriles in synthesis.", "识别伯胺与腈基，理解考纲要求的反应，并分析腈和羟基腈在合成中的作用。"],
    ["Addition polymers", "加聚物", "Connect the structure of an alkene monomer to the repeat unit of an addition polymer, and explain selected impacts of its use and disposal.", "由烯烃单体结构推断加聚物的重复单元，并分析材料使用和处置带来的影响。"],
    ["Organic reaction routes", "有机反应路线", "Select transformations to move between AS-level functional groups and predict structures along a multistep route.", "选择反应实现 AS 阶段官能团的转化，并推断多步合成路线中的结构。"],
    ["Infrared and mass spectra", "红外光谱与质谱", "Use infrared absorption to recognise functional groups and use molecular-ion and fragmentation data to infer the identity of compounds.", "利用红外吸收识别官能团，根据分子离子峰和碎片信息推断化合物身份。"],
    ["Practical chemistry", "化学实验技能", "Collect quantitative and qualitative evidence, including titration results and observations from chemical tests. Present results and evaluate the reliability of conclusions.", "收集滴定等定量结果及化学检验等定性证据，清楚展示数据并评价结论的可靠性。"],
  ]),
  ...topics(A_LEVEL, [
    ["Lattice energy, entropy and feasibility", "晶格能、熵与反应可行性", "Account for ionic compound energetics with lattice, hydration and solution terms. Use entropy and Gibbs energy to assess feasibility.", "利用晶格、水合及溶解的能量变化分析离子化合物，并用熵和吉布斯自由能判断反应可行性。"],
    ["Electrolysis and electrode potentials", "电解与电极电势", "Connect charge passed during electrolysis with the amount produced, and use standard electrode potentials to evaluate electrochemical cells and reaction feasibility.", "把电解时通过的电量与产物的量相联系，并利用标准电极电势分析电化学电池和反应可行性。"],
    ["Acid–base and partition equilibria", "酸碱与分配平衡", "Calculate pH for acids, bases and buffers, and use partition coefficients to describe how a solute is distributed between two immiscible liquids.", "计算酸、碱和缓冲溶液的 pH，并用分配系数描述溶质在两种互不相溶液体中的分布。"],
    ["Rate laws and mechanisms", "速率方程与反应机理", "Infer orders and rate constants from data, relate rate expressions to possible mechanisms, and explain selected catalytic processes.", "依据数据确定反应级数和速率常数，将速率表达式与可能的机理相联系，并解释典型催化过程。"],
    ["Group 2 advanced trends", "第 2 族进阶规律", "Use ionic size and energetics to interpret trends in Group 2 compound solubility and thermal decomposition.", "利用离子大小和能量因素解释第 2 族化合物的溶解性与热分解趋势。"],
    ["Transition-metal complexes", "过渡金属配合物", "Use oxidation states, ligands and coordination geometry to interpret colour, reactions, stereoisomerism and complex stability.", "结合氧化态、配体与配位构型分析颜色、反应、立体异构和配合物稳定性。"],
    ["Aromatic structures and optical isomers", "芳香结构与光学异构", "Use delocalised bonding to describe aromatic structures, and identify stereoisomers that are non-superimposable mirror images.", "用离域成键解释芳香结构，并识别互为镜像且不能重合的立体异构体。"],
    ["Arenes and their reactions", "芳烃及其反应", "Explain how benzene and related compounds undergo electrophilic substitution. Relate substituents to products and reactivity.", "解释苯及其相关化合物的亲电取代反应，并分析取代基如何影响产物及反应性。"],
    ["Halogenated aromatic compounds", "芳香族卤代物", "Compare the substitution behaviour of halogen compounds with the halogen bonded to an aromatic ring or an alkyl carbon.", "比较卤素与芳香环相连或与烷基碳相连时，卤代化合物的取代行为。"],
    ["Alcohols and phenols", "醇与酚", "Compare alcohol and phenol reactions, including differences in acidity and the reactivity of phenol’s aromatic ring.", "比较醇和酚的反应，包括酸性差异和酚的芳香环反应性。"],
    ["Carboxylic acids, esters and acyl chlorides", "羧酸、酯与酰氯", "Compare the reactions of carboxylic acids and their derivatives. Use ester and acyl chloride transformations to predict products in synthesis.", "比较羧酸及其衍生物的反应，利用酯和酰氯的转化预测合成产物。"],
    ["Amines, amides and amino acids", "胺、酰胺与氨基酸", "Compare nitrogen-containing functional groups and their reactions. Explain the behaviour of amino acids and the formation of selected azo compounds.", "比较含氮官能团及其反应，解释氨基酸的性质与典型偶氮化合物的形成。"],
    ["Condensation polymers", "缩聚物", "Infer monomers and repeat units from polymer structures, distinguish addition from condensation polymerisation, and relate bonds to degradability.", "由聚合物结构推断单体和重复单元，区分加聚和缩聚，并把化学键与材料可降解性联系起来。"],
    ["Multistep organic synthesis", "多步有机合成", "Work backwards from a target structure to choose a route and follow how functional groups change at each step.", "从目标结构反推合成路线，并分析各步骤中官能团的转化。"],
    ["Chromatography and NMR", "色谱与核磁共振", "Interpret results from thin-layer and gas–liquid chromatography. Use carbon-13 and proton NMR data to infer molecular structure.", "解读薄层色谱和气液色谱，根据碳-13 和氢核磁共振谱推断分子结构。"],
    ["Designing and evaluating chemical experiments", "化学实验设计与评价", "Plan measurements and controls for an investigation, analyse quantitative data and judge how the method and uncertainty affect the conclusion.", "为研究设计测量和对照，分析定量数据，并判断方法与不确定度对结论的影响。"],
  ]),
];

const physics = [
  ...topics(AS, [
    ["Measurement, units and vectors", "测量、单位与矢量", "Use SI units and check equations dimensionally. Represent scalars and vectors correctly and estimate and combine measurement uncertainties.", "使用国际单位并检查方程量纲，正确表示标量和矢量，并估计与合成测量不确定度。"],
    ["Describing motion", "运动的描述", "Read displacement, velocity and acceleration graphs and solve uniform acceleration problems, including motion under gravity.", "解读位移、速度和加速度图像，求解包含重力作用在内的匀加速运动问题。"],
    ["Forces and momentum", "力与动量", "Apply Newton’s laws to acceleration and changing motion, and use conservation of momentum and energy to analyse collisions.", "应用牛顿定律分析加速及变化的运动，利用动量守恒和能量关系分析碰撞。"],
    ["Moments, fluids and equilibrium", "力矩、流体与平衡", "Use force and moment balance to analyse equilibrium. Relate pressure to force and depth and track how density affects forces in fluids.", "利用力与力矩的平衡分析静力问题，联系压强与受力面积、深度，并判断流体密度对作用力的影响。"],
    ["Work, energy and power", "功、能量与功率", "Apply energy conservation alongside work and power calculations, distinguish kinetic and gravitational potential energy, and calculate efficiency.", "在功和功率计算中应用能量守恒，区分动能与重力势能，并计算效率。"],
    ["Deformation and elasticity", "形变与弹性", "Read force–extension and stress–strain graphs. Use Hooke’s law and Young modulus and distinguish elastic deformation from permanent change.", "解读力—伸长量和应力—应变图，应用胡克定律和杨氏模量，并区分弹性形变和永久形变。"],
    ["Wave behaviour", "波动行为", "Describe travelling waves quantitatively and distinguish transverse and longitudinal waves, including polarisation, the electromagnetic spectrum and the Doppler effect for sound.", "定量描述行波，区分横波与纵波，并理解偏振、电磁波谱及声波的多普勒效应。"],
    ["Interference, diffraction and standing waves", "干涉、衍射与驻波", "Use superposition to explain interference and standing waves, and apply diffraction results including a diffraction grating.", "用叠加原理解释干涉与驻波，并运用衍射规律分析包括衍射光栅在内的实验。"],
    ["Current, potential and resistance", "电流、电势与电阻", "Relate moving charge to current and energy transfer to potential difference. Use resistance, resistivity, electrical power and current–voltage characteristics.", "把电荷的移动与电流、能量传递与电势差相联系，并应用电阻、电阻率、电功率和伏安特性。"],
    ["Direct-current circuits", "直流电路", "Solve series and parallel circuits with Kirchhoff’s laws. Include electromotive force, internal resistance and potential dividers.", "用基尔霍夫定律求解串并联电路，考虑电动势、内阻和分压电路。"],
    ["Nuclei and fundamental particles", "原子核与基本粒子", "Use evidence for the nuclear atom, compare types of radiation and describe fundamental particles and changes in decay using conservation rules.", "理解原子核模型的证据，比较辐射类型，并用守恒规则描述基本粒子和衰变中的变化。"],
    ["Experimental measurements and graphs", "实验测量与图像", "Use apparatus to obtain measurements, record uncertainties, and draw and interpret graphs to evaluate a physical relationship.", "使用仪器测量并记录不确定度，通过作图和读图评价物理量之间的关系。"],
  ]),
  ...topics(A_LEVEL, [
    ["Circular motion", "圆周运动", "Connect angular speed and linear speed to radius, then identify the net force that provides centripetal acceleration.", "联系角速度、线速度与半径，并找出提供向心加速度的合力。"],
    ["Gravitational fields", "引力场", "Use the inverse-square law to calculate gravitational forces and fields, and connect gravitational potential to work, energy and orbits.", "应用平方反比定律计算引力与场强，把引力势与功、能量及轨道相联系。"],
    ["Temperature and heat transfer", "温度与热量传递", "Connect thermal equilibrium with temperature measurement. Calculate energy transfers for heating and changes of state.", "联系热平衡与温度测量，计算升温和物态变化时的能量传递。"],
    ["Ideal gas models", "理想气体模型", "Use the ideal gas equation and explain pressure and temperature through the motion and energy of particles.", "运用理想气体状态方程，并通过粒子的运动与能量解释压强和温度。"],
    ["The first law of thermodynamics", "热力学第一定律", "Track how heating and work change a system’s internal energy and relate that energy to particle motion and interactions.", "分析传热和做功如何改变系统内能，并联系内能与粒子的运动和相互作用。"],
    ["Oscillations and resonance", "振动与共振", "Model simple harmonic motion and its energy changes. Compare free, damped and forced responses and explain resonance.", "建立简谐运动与能量变化的模型，比较自由、阻尼与受迫振动并解释共振。"],
    ["Electric fields and potential", "电场与电势", "Use Coulomb’s law and field models for point charges and uniform fields. Connect electric potential, field strength and energy.", "用库仑定律分析点电荷与匀强电场，联系电势、电场强度和能量。"],
    ["Capacitors and discharge", "电容器与放电", "Calculate charge and energy stored in capacitors, combine capacitances and interpret exponential discharge curves.", "计算电容器储存的电荷与能量、合成电容，并解读指数型放电曲线。"],
    ["Magnetic forces and induction", "磁力与电磁感应", "Predict forces on currents and moving charges, compare fields produced by currents, and use changes in magnetic flux to explain induction.", "预测电流和运动电荷所受的力，比较电流产生的磁场，并用磁通量变化解释电磁感应。"],
    ["Alternating current and rectification", "交流电与整流", "Relate peak and root-mean-square values and interpret how diodes and capacitors rectify and smooth an alternating supply.", "联系峰值和有效值，并解释二极管及电容如何对交流电整流和滤波。"],
    ["Quantum effects and spectra", "量子效应与光谱", "Use photon energy and momentum, the photoelectric effect, matter waves and discrete energy levels to explain experimental observations.", "用光子能量与动量、光电效应、物质波和分立能级解释实验现象。"],
    ["Nuclear energy and decay", "核能与放射性衰变", "Relate mass defect and binding energy to nuclear reactions, and use the decay constant and half-life to model radioactive decay.", "把质量亏损和结合能与核反应相联系，并用衰变常数与半衰期描述放射性衰变。"],
    ["Medical imaging", "医学成像", "Compare how ultrasound, X-rays and positron emission tomography produce images and what governs the signals in each method.", "比较超声、X 射线和正电子发射断层成像的成像方式，并分析各方法的信号来源。"],
    ["Stars and the expanding universe", "恒星与宇宙膨胀", "Use standard candles, stellar radiation and redshift to estimate astronomical properties and explain evidence for cosmic expansion.", "用标准烛光、恒星辐射和红移估算天体性质，并解释宇宙膨胀的证据。"],
    ["Planning and analysis in physics", "物理实验规划与分析", "Design a test of a proposed relationship, transform and graph data, estimate uncertainties, and evaluate possible improvements to the method.", "设计实验检验物理关系，对数据作变换并绘图，估计不确定度，并评价改进方法。"],
  ]),
];

const economics = [
  ...topics(AS, [
    ["Scarcity and allocation", "稀缺性与资源配置", "Use opportunity cost and production possibility curves to explain choices. Compare economic systems, types of goods and the factors used in production.", "用机会成本和生产可能性曲线解释选择，比较经济体制、物品类别与生产要素。"],
    ["Supply, demand and prices", "供求与价格", "Trace how changes in demand or supply affect equilibrium. Use elasticities to predict responses and consumer and producer surplus to describe gains from exchange.", "分析供求变化如何影响市场均衡，用弹性预测市场反应，并用消费者与生产者剩余说明交易收益。"],
    ["Government action in markets", "政府对市场的干预", "Explain why governments intervene and compare the effects of taxes, subsidies and price controls. Analyse income and wealth inequality and ways to address it.", "解释政府干预的原因，比较税收、补贴与价格管制的影响，并分析收入和财富不平等以及相应措施。"],
    ["Macroeconomic performance", "宏观经济表现", "Use national income data, the circular flow of income and aggregate demand and supply to analyse growth, unemployment and changes in the price level.", "利用国民收入数据、收入循环流量及总需求与总供给，分析经济增长、失业与价格水平变化。"],
    ["Macroeconomic policy tools", "宏观经济政策工具", "Distinguish fiscal, monetary and supply-side policies and explain how governments use them to pursue objectives such as growth, employment and price stability.", "区分财政、货币和供给侧政策，说明政府如何用这些政策追求增长、就业和物价稳定等目标。"],
    ["Trade and external balances", "国际贸易与对外收支", "Explain why countries trade and assess protectionist measures. Connect exchange-rate changes to the current account and policies for correcting imbalances.", "解释国际贸易的原因，评价贸易保护措施，并联系汇率变动、经常账户和纠正失衡的政策。"],
  ]),
  ...topics(A_LEVEL, [
    ["Consumers, firms and market structures", "消费者、企业与市场结构", "Model consumer choices with utility, budgets and indifference curves. Analyse externalities, efficiency, production costs, firm objectives and competition across market structures.", "用效用、预算线和无差异曲线分析消费选择，再研究外部性、效率、生产成本、企业目标及不同市场结构下的竞争。"],
    ["Market failure, equity and labour markets", "市场失灵、公平与劳动市场", "Evaluate policies for improving efficiency and redistributing income. Explain wage and employment outcomes and assess how intervention changes them.", "评价提高效率与收入再分配的政策，解释工资与就业结果，并分析政府干预带来的变化。"],
    ["Growth, jobs and the monetary system", "增长、就业与货币体系", "Use an extended circular-flow model to analyse income, connect growth with sustainability and labour-market outcomes, and explain the roles of money and banks.", "用扩展的收入循环模型分析国民收入，联系增长、可持续性和劳动市场结果，并解释货币与银行的作用。"],
    ["Policy conflicts and effectiveness", "政策冲突与成效", "Evaluate policies when domestic prices, jobs, growth and external balances interact. Use trade-offs and the Phillips curve to assess outcomes and possible policy failure.", "在物价、就业、增长和对外收支相互影响时评价政策，利用政策取舍及菲利普斯曲线分析结果与失效可能性。"],
    ["International adjustment and development", "国际经济调整与发展", "Compare exchange-rate arrangements and responses to balance-of-payments problems. Evaluate measures of development, links between economies at different income levels, and globalisation.", "比较汇率制度和应对国际收支问题的政策，评价发展指标、不同收入水平经济体的关系以及全球化的影响。"],
  ]),
];

// Topic scope is shared between edition pairs where the published topic structure agrees.
export const A_LEVEL_SYLLABUS_TOPICS = {
  "9618": { "2027–2029": computerScience },
  "9696": { "2027–2029": geography },
  "9700": { "2025–2027": biology, "2028–2030": biology },
  "9701": { "2025–2027": chemistry, "2028–2030": chemistry },
  "9702": { "2025–2027": physics, "2028–2030": physics },
  "9708": { "2026–2028": economics, "2029": economics },
};
