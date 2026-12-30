# Curriculum register

<!-- Written by app/frontend/scripts/build-learn.ts from data/source/learn/. Do not edit: change the source and run it again. -->

Everything the Learning Center teaches (content 1.6.0): the domains with their subjects and lessons, then the
learning paths. Written from the content source by `node scripts/build-learn.ts`; its `--check`, part of every test run, fails when this
file is behind. Rules for the structure: [`EDUCATIONAL_CONTENT_SPEC.md`](EDUCATIONAL_CONTENT_SPEC.md). A lesson opens at `#/learn?l=<id>`,
a path at `#/paths?p=<id>`.

| Domain | Subjects | Lessons | Worked examples in lessons | Questions | Concepts | Terms | Formulas |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Mathematics · الرياضيات | 7 | 38 | 262 | 138 | 69 | 113 | 64 |
| Computer Science · علوم الحاسوب | 9 | 29 | 215 | 118 | 59 | 119 | 22 |
| Data · البيانات | 5 | 18 | 123 | 70 | 27 | 45 | 2 |
| Artificial Intelligence · الذكاء الاصطناعي | 3 | 17 | 114 | 70 | 23 | 50 | 13 |
| Research and Statistics · البحث والإحصاء | 2 | 12 | 80 | 50 | 19 | 47 | 10 |
| Professional Technology · التقنية المهنية | 8 | 26 | 170 | 102 | 31 | 76 | 4 |
| Puzzle Academy · أكاديمية الألغاز | 3 | 23 | 146 | 81 | 31 | 45 | 1 |
| **All** | 37 | 163 | 1110 | 629 | 259 | 495 | 116 |

## Mathematics · الرياضيات

From first-degree equations to linear algebra, calculus, statistics and discrete mathematics.

### Algebra · الجبر

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| First-degree equations · معادلات الدرجة الأولى | `les-linear-equation` | beginner | 15 | C04 |
| Equations with fractions · معادلات فيها كسور | `les-linear-equation-fractions` | beginner | 20 | C05 |
| Equations with nested brackets · معادلات فيها أقواس متداخلة | `les-linear-equation-brackets` | beginner | 20 | C06 |
| Quadratic equations · المعادلات التربيعية | `les-quadratic-equation` | intermediate | 35 | C21 |
| Complex numbers · الأعداد المركبة | `les-complex-numbers` | intermediate | 30 | C22 |
| Exponents and logarithms · الأسس واللوغاريتمات | `les-exponents-logarithms` | intermediate | 40 | C25 |
| Sequences and series · المتتاليات والمتسلسلات | `les-sequences-series` | intermediate | 45 | C26 |

### Linear algebra · الجبر الخطي

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Systems of two linear equations · أنظمة من معادلتين خطيتين | `les-linear-system` | beginner | 20 | C03 |
| Reading and writing matrices · قراءة المصفوفات وكتابتها | `les-matrix-notation` | beginner | 12 | C14 |
| Equal matrices, sums and multiples · تساوي المصفوفات وجمعها وضربها في عدد | `les-matrix-equality` | beginner | 20 | C14 |
| The 2×2 determinant · محدد المصفوفة 2×2 | `les-det-2x2` | beginner | 15 | C01-A |
| Cramer's rule · قاعدة كرامر | `les-cramer` | intermediate | 15 | C02 |
| The 3×3 determinant · محدد المصفوفة 3×3 | `les-det-3x3` | intermediate | 25 | C01-B |
| Gaussian elimination · حذف غاوس | `les-gaussian-elimination` | intermediate | 30 | C08 |
| Gauss-Jordan elimination · حذف غاوس-جوردان | `les-gauss-jordan` | intermediate | 30 | C07 |
| Cofactor matrix, adjugate and inverse · مصفوفة العوامل المرافقة والمصفوفة المرافقة والمعكوس | `les-cofactor-matrix` | intermediate | 25 | C10 |
| Solving matrix equations · حل المعادلات المصفوفية | `les-matrix-equation` | intermediate | 30 | C13 |
| Products and polynomials of matrices · ضرب المصفوفات وكثيرات حدودها | `les-matrix-polynomial` | intermediate | 25 | C09 |
| Eigenvalues of a matrix · القيم الذاتية للمصفوفة | `les-eigenvalues` | intermediate | 25 | C19 |
| Dot product, cross product and triple product · الضرب القياسي والضرب الاتجاهي والضرب الثلاثي | `les-vector-triple-product` | intermediate | 25 | C11 |
| Rank, bases, eigenvectors and projections · الرتبة والقاعدة والمتجهات الذاتية والإسقاط | `les-rank-basis-orthogonality` | advanced | 35 | C36 |

### Number theory · نظرية الأعداد

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Number bases · أنظمة العد | `les-number-bases` | beginner | 24 | C15 |
| Euclid's algorithm, gcd and lcm · خوارزمية إقليدس والقاسم المشترك الأكبر والمضاعف المشترك الأصغر | `les-euclid-gcd-lcm` | beginner | 25 | C17 |
| Modular arithmetic · الحساب المعياري | `les-modular-arithmetic` | intermediate | 35 | C16 |

### Discrete mathematics · الرياضيات المتقطعة

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Propositional logic · منطق القضايا | `les-propositional-logic` | beginner | 20 | C32 |
| Boolean algebra · الجبر البولياني | `les-boolean-algebra` | intermediate | 40 | C33 |
| Set operations · العمليات على المجموعات | `les-set-operations` | beginner | 30 | C34 |
| Inclusion–exclusion · الاحتواء والاستبعاد | `les-inclusion-exclusion` | intermediate | 25 | C20 |
| Counting: permutations and combinations · العد: التباديل والتوافيق | `les-combinatorics` | intermediate | 35 | C18 |
| Graph theory · نظرية المخططات | `les-graph-theory` | intermediate | 45 | C35 |

### Calculus and trigonometry · حساب التفاضل والتكامل والمثلثات

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Trigonometry: from the triangle to the circle · حساب المثلثات: من المثلث إلى الدائرة | `les-trigonometry` | intermediate | 40 | C29 |
| The derivative and its rules · المشتقة وقواعدها | `les-derivative` | intermediate | 45 | C27 |
| The definite integral, area and substitution · التكامل المحدد والمساحة والتعويض | `les-integral` | intermediate | 40 | C28 |

### Probability and statistics · الاحتمالات والإحصاء

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Probability: events, conditions, repeated trials · الاحتمالات: الأحداث والشروط والتجارب المكررة | `les-probability` | beginner | 45 | C23 |
| Describing data: centre and spread · وصف البيانات: المركز والتشتت | `les-descriptive-statistics` | beginner | 35 | C24 |

### Numerical methods and optimisation · الطرق العددية والأمثلية

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Solving a system step by step: Gauss-Seidel · حل نظام بالتقريب المتتابع: غاوس-سايدل | `les-gauss-seidel` | intermediate | 25 | C12 |
| Numerical methods for zeros and integrals · الطرق العددية لإيجاد الأصفار والتكاملات | `les-numerical-methods` | intermediate | 35 | C31 |
| Extreme values and linear programming · القيم القصوى والبرمجة الخطية | `les-linear-programming` | intermediate | 45 | C30 |

## Computer Science · علوم الحاسوب

How data is represented, stored, processed, transmitted and tested.

### Computer architecture · معمارية الحاسوب

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Binary arithmetic with fixed length · الحساب الثنائي بطول ثابت | `les-binary-arithmetic` | beginner | 20 | CS01 |
| Logic gates and circuits · البوابات والدوائر المنطقية | `les-logic-circuits` | beginner | 30 | CS02 |

### Databases · قواعد البيانات

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Asking a database: SQL queries · سؤال قاعدة البيانات: استعلامات SQL | `les-sql-select` | beginner | 25 | CS03 |
| From a question to a query · من السؤال إلى الاستعلام | `les-sql-writing-queries` | intermediate | 40 | CS19 |
| Advanced SQL: named steps and window functions · SQL المتقدم: خطوات مسماة ودوال النافذة | `les-sql-advanced` | advanced | 45 | CS10 |
| From the real world to tables: the ER model · من الواقع إلى الجداول: نموذج الكيانات والارتباطات | `les-er-model` | beginner | 40 | CS17 |
| Functional dependencies and splitting tables · الاعتماديات الوظيفية وتفكيك الجداول | `les-functional-dependencies` | intermediate | 45 | CS18 |
| Candidate keys and normal forms · المفاتيح المرشحة والصيغ المعيارية | `les-normalisation` | intermediate | 45 | CS12 |

### Algorithms and data structures · الخوارزميات وهياكل البيانات

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Searching and sorting · البحث والفرز | `les-sorting-searching` | beginner | 35 | CS04 |
| Stack, queue, search tree and heap · المكدس والطابور وشجرة البحث والكومة | `les-data-structures` | beginner | 45 | CS05 |
| Complexity and big-O · التعقيد ورمز O الكبير | `les-complexity` | intermediate | 45 | CS11 |
| Graph algorithms · خوارزميات المخططات | `les-graph-algorithms` | intermediate | 45 | CS20 |

### Operating systems · أنظمة التشغيل

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| CPU scheduling · جدولة المعالج | `les-cpu-scheduling` | beginner | 25 | CS06 |
| Memory management · إدارة الذاكرة | `les-memory-management` | intermediate | 30 | CS13 |
| Processes and threads · العمليات والخيوط | `les-processes-threads` | intermediate | 30 | CS21 |
| Synchronisation and deadlock · التزامن والاستعصاء | `les-synchronisation-deadlock` | intermediate | 35 | CS22 |

### Computer networks · شبكات الحاسوب

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| IP addresses and subnets · عناوين IP والشبكات الفرعية | `les-subnetting` | beginner | 35 | CS07 |
| Finding and correcting transmission errors · اكتشاف أخطاء الإرسال وتصحيحها | `les-error-detection` | intermediate | 45 | CS15 |
| How routers find the way · كيف تجد الموجِّهات الطريق | `les-routing` | intermediate | 35 | CS23 |
| From a name to a page: network protocols · من الاسم إلى الصفحة: بروتوكولات الشبكات | `les-network-protocols` | intermediate | 45 | CS24 |

### Cryptography · التشفير

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Cryptographic mathematics · رياضيات التشفير | `les-cryptographic-mathematics` | intermediate | 35 | CS14 |

### Theory of computation · نظرية الحوسبة

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Finite automata: deciding with a fixed memory · الأوتوماتا المنتهي: الحكم بذاكرة ثابتة | `les-finite-automata` | beginner | 30 | CS08 |
| Guessing, stacks and tapes: from automata to Turing machines · التخمين والمكدس والشريط: من الأوتوماتا المنتهي إلى آلات تورنغ | `les-pushdown-turing` | advanced | 45 | CS25 |
| Formal languages: patterns and rules · اللغات الصورية: الأنماط والقواعد | `les-formal-languages` | intermediate | 45 | CS26 |

### Programming · البرمجة

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Programming fundamentals: values, names, functions · أساسيات البرمجة: القيم والأسماء والدوال | `les-programming-fundamentals` | beginner | 35 | CS27 |
| Tracing loops with a table · تتبع الحلقات بجدول | `les-code-tracing` | beginner | 25 | CS09 |

### Software engineering · هندسة البرمجيات

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Debugging and control flow · تصحيح الأخطاء وتدفق التحكم | `les-debugging` | intermediate | 35 | CS16 |
| Design principles: what a change costs · مبادئ التصميم: كم يكلّف التغيير | `les-design-principles` | intermediate | 40 | CS28 |
| Software testing: few tests, well chosen · اختبار البرمجيات: اختبارات قليلة حسنة الاختيار | `les-software-testing` | intermediate | 35 | CS29 |

## Data · البيانات

How data is described, governed, checked, moved and turned into answers.

### Data management · إدارة البيانات

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| The life of a data record · دورة حياة البيانات | `les-data-lifecycle` | beginner | 30 | — |
| Data architecture: where data lives and how it flows · معمارية البيانات: أين تُحفظ وكيف تنتقل | `les-data-architecture` | intermediate | 35 | — |
| Metadata: data about data · البيانات الوصفية: بيانات عن البيانات | `les-metadata` | beginner | 25 | — |
| Master data and reference data · البيانات الرئيسية والبيانات المرجعية | `les-master-reference-data` | intermediate | 40 | — |

### Data governance · حوكمة البيانات

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Who decides about data: governance models · من يقرر بشأن البيانات: نماذج الحوكمة | `les-governance-models` | intermediate | 35 | — |
| Ownership, stewardship, policies and the catalog · الملكية والإشراف والسياسات ودليل البيانات | `les-data-stewardship` | intermediate | 35 | — |

### Data quality · جودة البيانات

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| What good data means: quality dimensions · متى تكون البيانات جيدة: أبعاد الجودة | `les-quality-dimensions` | beginner | 30 | — |
| Profiling data and writing validation rules · فحص خصائص البيانات وكتابة قواعد التحقق | `les-data-profiling-rules` | intermediate | 40 | — |
| Measuring quality over time: metrics and observability · قياس الجودة مع الزمن: المقاييس وقابلية الملاحظة | `les-quality-metrics-observability` | intermediate | 35 | — |
| From symptom to cause: root-cause analysis · من العَرَض إلى السبب: تحليل السبب الجذري | `les-root-cause-analysis` | intermediate | 35 | — |

### Data engineering · هندسة البيانات

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| ETL and ELT · ETL وELT: ترتيب التحويل والتحميل | `les-etl-elt` | intermediate | 30 | — |
| Pipelines that can be repeated · خطوط بيانات يمكن إعادة تشغيلها | `les-data-pipelines` | intermediate | 40 | — |
| Facts and dimensions: the star schema · الحقائق والأبعاد: المخطط النجمي | `les-dimensional-modelling` | intermediate | 35 | — |
| The data warehouse and changing dimensions · مستودع البيانات والأبعاد المتغيرة | `les-data-warehouse` | advanced | 45 | — |
| Integrating sources and tracing lineage · تكامل المصادر وتتبع نسب البيانات | `les-integration-lineage` | intermediate | 40 | — |

### Data analytics · تحليلات البيانات

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| From a question to a measure · من سؤال إلى مقياس | `les-analytics-questions` | beginner | 30 | — |
| Exploring data before explaining it · استكشاف البيانات قبل تفسيرها | `les-exploratory-analysis` | intermediate | 40 | — |
| Choosing a chart and telling the truth with it · اختيار الرسم وعرض النتيجة بأمانة | `les-chart-communication` | beginner | 30 | — |

## Artificial Intelligence · الذكاء الاصطناعي

Search, learning from examples and neural networks, with every number worked out.

### Foundations of artificial intelligence · أسس الذكاء الاصطناعي

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| What artificial intelligence is and is not · ما الذكاء الاصطناعي وما ليس منه | `les-ai-foundations` | beginner | 25 | — |
| Solving problems by search · حل المسائل بالبحث | `les-state-space-search` | intermediate | 35 | — |
| Searching with an estimate: A* · البحث بتقدير: خوارزمية A*‎ | `les-heuristic-search` | intermediate | 45 | — |
| Limits, risks and responsibility · الحدود والمخاطر والمسؤولية | `les-ai-limits-ethics` | intermediate | 40 | — |

### Machine learning · تعلم الآلة

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Learning from examples · التعلم من الأمثلة | `les-supervised-learning` | beginner | 30 | — |
| Preparing data and building features · تحضير البيانات وبناء السمات | `les-preprocessing-features` | intermediate | 35 | — |
| Regression: predicting a number · الانحدار: التنبؤ بعدد | `les-regression-models` | intermediate | 35 | — |
| Classification: predicting a class · التصنيف: التنبؤ بفئة | `les-classification-models` | intermediate | 40 | — |
| Clustering: groups without labels · التجميع العنقودي: مجموعات بلا تسميات | `les-clustering` | intermediate | 30 | — |
| Training, validation and test · التدريب والتحقق والاختبار | `les-training-validation` | intermediate | 40 | — |
| The confusion matrix and its measures · مصفوفة الالتباس ومقاييسها | `les-classification-metrics` | intermediate | 40 | — |
| Thresholds, ROC curve and AUC · حد القرار ومنحنى ROC والمساحة AUC | `les-roc-auc` | advanced | 40 | — |
| Explaining models and the limits of an evaluation · تفسير النماذج وحدود التقييم | `les-explainability-evaluation` | advanced | 45 | — |

### Deep learning · التعلم العميق

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Neurons, layers and activation functions · العصبونات والطبقات ودوال التنشيط | `les-neural-networks` | intermediate | 40 | — |
| Gradient descent · الانحدار التدريجي | `les-gradient-descent` | intermediate | 35 | — |
| Backpropagation: the chain rule from the end · الانتشار العكسي: قاعدة السلسلة من النهاية | `les-backpropagation` | advanced | 40 | — |
| Training networks: batches, vanishing gradients, regularisation · تدريب الشبكات: الدفعات وتلاشي التدرج والتنظيم | `les-training-networks` | advanced | 45 | — |

## Research and Statistics · البحث والإحصاء

Ask a question that can be answered, collect evidence, and judge what it shows.

### Research methodology · منهجية البحث

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| From a problem to a question and a hypothesis · من مشكلة إلى سؤال وفرضية | `les-research-questions` | beginner | 30 | — |
| Reviewing literature and finding the gap · مراجعة الأدبيات وتحديد الفجوة | `les-literature-review` | beginner | 25 | — |
| Quantitative, qualitative and mixed designs · التصاميم الكمية والنوعية والمختلطة | `les-research-designs` | intermediate | 35 | — |
| Sampling · المعاينة | `les-sampling-methods` | intermediate | 30 | — |
| Validity, reliability and reproducibility · الصدق والثبات وقابلية إعادة الإنتاج | `les-validity-reliability` | intermediate | 35 | — |
| Evaluating a course, a product or a system · تقييم دورة أو منتج أو نظام | `les-evaluation-methods` | intermediate | 40 | — |
| Research ethics and scientific writing · أخلاقيات البحث والكتابة العلمية | `les-research-ethics-writing` | intermediate | 30 | — |

### Applied statistics · الإحصاء التطبيقي

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| How much a sample mean varies · كم يتغير متوسط العينة | `les-sampling-distribution` | intermediate | 45 | — |
| Confidence intervals · فترات الثقة | `les-confidence-intervals` | intermediate | 40 | — |
| Testing a hypothesis · اختبار الفرضيات | `les-hypothesis-testing` | intermediate | 45 | — |
| Correlation and the regression line · الارتباط الخطي وخط الانحدار | `les-correlation-regression` | intermediate | 45 | — |
| Interpreting results: effect size, power, many tests · تفسير النتائج: حجم الأثر وقوة الاختبار وتعدد الاختبارات | `les-interpreting-results` | advanced | 45 | — |

## Professional Technology · التقنية المهنية

Security, privacy, cloud, delivery, architecture and database operation.

### Cybersecurity · الأمن السيبراني

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Protecting what matters: goals, threats, risk · حماية ما يهم: الأهداف والتهديدات والمخاطر | `les-security-foundations` | beginner | 35 | — |
| Authentication: proving who you are · المصادقة: إثبات الهوية | `les-authentication` | intermediate | 40 | — |
| Authorisation and access control · التخويل والتحكم في الوصول | `les-access-control` | intermediate | 35 | — |
| Using cryptography: hashes, signatures, TLS · استعمال التشفير: التجزئة والتوقيع وTLS | `les-applied-cryptography` | intermediate | 45 | — |

### Data privacy · خصوصية البيانات

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Principles of data privacy · مبادئ خصوصية البيانات | `les-privacy-principles` | beginner | 30 | — |
| Anonymisation and its limits · إخفاء الهوية وحدوده | `les-anonymisation` | intermediate | 40 | — |
| Privacy law: reading the source · قانون الخصوصية: قراءة المصدر | `les-privacy-law` | intermediate | 45 | — |

### Cloud computing · الحوسبة السحابية

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Service and deployment models · نماذج الخدمة والنشر السحابي | `les-cloud-models` | beginner | 25 | — |
| Reliability: availability and redundancy · الموثوقية: التوافر والتكرار الاحتياطي | `les-cloud-reliability` | intermediate | 35 | — |
| Scaling and reasoning about cost · التوسع وحساب التكلفة | `les-cloud-cost-scaling` | intermediate | 35 | — |

### DevOps · ديف أوبس

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Version control and continuous integration · إدارة الإصدارات والتكامل المستمر | `les-version-control-ci` | beginner | 35 | — |
| Containers and images · الحاويات والصور | `les-containers` | intermediate | 30 | — |
| Delivery: releasing in small steps · التسليم المستمر: الإصدار بخطوات صغيرة | `les-continuous-delivery` | intermediate | 38 | — |
| Monitoring, percentiles and error budgets · المراقبة والمئينات وميزانية الخطأ | `les-monitoring-slo` | intermediate | 35 | — |

### Software architecture · معمارية البرمجيات

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Quality attributes and scenarios · سمات الجودة وسيناريوهاتها | `les-architecture-qualities` | intermediate | 35 | — |
| Architectural styles · الأنماط المعمارية | `les-architecture-styles` | intermediate | 45 | — |
| Decisions and trade-offs · القرارات والمفاضلات | `les-architecture-decisions` | intermediate | 40 | — |

### Design patterns · أنماط التصميم

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Patterns for creating objects · أنماط إنشاء الكائنات | `les-creational-patterns` | intermediate | 40 | — |
| Patterns for combining objects · أنماط تركيب الكائنات | `les-structural-patterns` | intermediate | 40 | — |
| Patterns for behaviour · أنماط السلوك | `les-behavioural-patterns` | intermediate | 45 | — |

### Database administration · إدارة قواعد البيانات

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Indexes: finding rows without reading all of them · الفهارس: إيجاد الصفوف دون قراءتها كلها | `les-indexing` | intermediate | 35 | — |
| Transactions and isolation · المعاملات والعزل | `les-transactions` | intermediate | 45 | — |
| Permissions, backup and recovery · الصلاحيات والنسخ الاحتياطي والاستعادة | `les-database-security-backup` | intermediate | 45 | — |
| Reading a query plan · قراءة خطة الاستعلام | `les-query-tuning` | advanced | 45 | — |

### Advanced SQL in practice · SQL المتقدم في التطبيق

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Recursive queries for hierarchies · الاستعلامات التعاودية للتسلسلات الهرمية | `les-sql-recursive` | advanced | 45 | — |
| Patterns: gaps, streaks, top-n, pivots · قوالب: الفجوات والسلاسل وأعلى n والجداول المحورية | `les-sql-analytics-patterns` | advanced | 45 | — |

## Puzzle Academy · أكاديمية الألغاز

Rules, strategies and worked examples for every puzzle type.

### Number puzzles · ألغاز الأعداد

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Sudoku · سودوكو | `les-puzzle-sudoku` | beginner | 40 | sudoku |
| Advanced Sudoku strategies · استراتيجيات السودوكو المتقدمة | `les-puzzle-sudoku-advanced` | advanced | 45 | sudoku |
| Sum grid · شبكة المجاميع | `les-puzzle-kakuro` | beginner | 25 | kakuro |
| Arithmetic cages · الأقفاص الحسابية | `les-puzzle-cages` | beginner | 25 | cages |
| Inequality grid · شبكة المتباينات | `les-puzzle-futoshiki` | beginner | 15 | futoshiki |
| Magic square · المربع السحري | `les-puzzle-magic` | beginner | 20 | magic |
| Arithmetic crossword · المعادلات المتقاطعة | `les-puzzle-arithcross` | beginner | 25 | arithcross |
| Mental arithmetic · الحساب الذهني | `les-puzzle-mental` | beginner | 25 | mental |
| Letter sums · جمع الحروف | `les-puzzle-cryptarithm` | intermediate | 25 | cryptarithm |
| Number path with diagonals · مسار الأعداد مع الأقطار | `les-puzzle-numberpath` | beginner | 20 | numberpath |
| Number path along the sides · مسار الأعداد بالأضلاع فقط | `les-puzzle-consecutive` | beginner | 20 | consecutive |
| Number search · البحث عن الأعداد | `les-puzzle-numsearch` | beginner | 15 | numsearch |

### Word puzzles · ألغاز الكلمات

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Crossword · الكلمات المتقاطعة | `les-puzzle-crossword` | beginner | 20 | crossword |
| Word search · البحث عن الكلمات | `les-puzzle-wordsearch` | beginner | 20 | wordsearch |
| Cryptograms · النصوص المشفرة | `les-puzzle-cryptogram` | intermediate | 30 | cryptogram |
| Anagrams · ترتيب الحروف | `les-puzzle-anagram` | beginner | 25 | anagram |

### Logic puzzles · ألغاز المنطق

| Lesson | Identifier | Level | Minutes | Exercises or puzzle |
| --- | --- | --- | --- | --- |
| Picture logic · الصورة المنطقية | `les-puzzle-nonogram` | beginner | 20 | nonogram |
| Logic grid · شبكة الاستنتاج | `les-puzzle-logicgrid` | beginner | 20 | logicgrid |
| Number patterns · أنماط الأعداد | `les-puzzle-pattern` | beginner | 20 | pattern |
| Mine detection · كشف الألغام | `les-puzzle-mines` | beginner | 18 | mines |
| Sliding tiles · البلاطات المنزلقة | `les-puzzle-sliding` | intermediate | 25 | sliding |
| Memory pairs · أزواج الذاكرة | `les-puzzle-memory` | beginner | 15 | memory |
| Chess puzzles · ألغاز الشطرنج | `les-puzzle-chess` | intermediate | 30 | chess |

## Learning paths

A path only orders lessons; nothing is locked, and a lesson can belong to several paths. No path lists a lesson before its prerequisite.

| Path | Identifier | Level | Lessons in order |
| --- | --- | --- | --- |
| From one equation to Cramer's rule · من معادلة واحدة إلى قاعدة كرامر | `pth-linear-algebra-start` | beginner | First-degree equations → Systems of two linear equations → Reading and writing matrices → The 2×2 determinant → Cramer's rule |
| How a computer stores whole numbers · كيف يخزّن الحاسوب الأعداد الصحيحة | `pth-computer-numbers` | beginner | Number bases → Binary arithmetic with fixed length |
| From logic to database queries · من المنطق إلى استعلامات قواعد البيانات | `pth-logic-to-queries` | beginner | Propositional logic → Asking a database: SQL queries |
| Equations, step by step · المعادلات خطوة بخطوة | `pth-algebra-equations` | beginner | First-degree equations → Equations with nested brackets → Equations with fractions → Quadratic equations → Complex numbers |
| Linear algebra: systems, inverses, eigenvalues · الجبر الخطي: الأنظمة والمعكوسات والقيم الذاتية | `pth-linear-algebra-full` | intermediate | First-degree equations → Systems of two linear equations → Reading and writing matrices → Equal matrices, sums and multiples → Gaussian elimination → Gauss-Jordan elimination → Solving a system step by step: Gauss-Seidel → The 2×2 determinant → The 3×3 determinant → Cofactor matrix, adjugate and inverse → Products and polynomials of matrices → Solving matrix equations → Quadratic equations → Eigenvalues of a matrix → Dot product, cross product and triple product → Rank, bases, eigenvectors and projections |
| From functions to areas · من الدوال إلى المساحات | `pth-calculus` | intermediate | First-degree equations → Exponents and logarithms → Sequences and series → Quadratic equations → Trigonometry: from the triangle to the circle → The derivative and its rules → Extreme values and linear programming → The definite integral, area and substitution → Numerical methods for zeros and integrals |
| Counting, chance and data · العد والاحتمال والبيانات | `pth-counting-probability` | intermediate | Set operations → Inclusion–exclusion → Counting: permutations and combinations → Probability: events, conditions, repeated trials → Describing data: centre and spread |
| The numbers behind encryption · الأعداد وراء التشفير | `pth-secure-numbers` | intermediate | Euclid's algorithm, gcd and lcm → Modular arithmetic → Cryptographic mathematics |
| Databases, from question to design · قواعد البيانات: من السؤال إلى التصميم | `pth-databases` | intermediate | Propositional logic → Asking a database: SQL queries → From a question to a query → Advanced SQL: named steps and window functions → From the real world to tables: the ER model → Functional dependencies and splitting tables → Candidate keys and normal forms |
| Programs and algorithms · البرامج والخوارزميات | `pth-algorithms` | intermediate | Programming fundamentals: values, names, functions → Tracing loops with a table → Searching and sorting → Stack, queue, search tree and heap → Complexity and big-O → Graph theory → Graph algorithms |
| Inside the computer · داخل الحاسوب | `pth-inside-computer` | intermediate | Number bases → Binary arithmetic with fixed length → Propositional logic → Logic gates and circuits → Boolean algebra → CPU scheduling → Memory management → Processes and threads → Synchronisation and deadlock |
| How data finds its way · كيف تجد البيانات طريقها | `pth-networks` | intermediate | Number bases → IP addresses and subnets → Finding and correcting transmission errors → Graph algorithms → How routers find the way → From a name to a page: network protocols |
| What a machine can decide · ما الذي تستطيع الآلة أن تقرره | `pth-theory` | intermediate | Set operations → Finite automata: deciding with a fixed memory → Formal languages: patterns and rules → Guessing, stacks and tapes: from automata to Turing machines |
| Software that can change · برمجيات تقبل التغيير | `pth-quality-software` | intermediate | Programming fundamentals: values, names, functions → Tracing loops with a table → Debugging and control flow → Software testing: few tests, well chosen → Design principles: what a change costs |
| Number puzzles by reasoning · ألغاز الأعداد بالاستدلال | `pth-number-puzzles` | beginner | Sudoku → Advanced Sudoku strategies → Inequality grid → Sum grid → Arithmetic cages → Magic square |
| Words and letters · الكلمات والحروف | `pth-word-puzzles` | beginner | Anagrams → Crossword → Word search → Cryptograms |
| Calculating with a goal · الحساب لهدف | `pth-puzzle-arithmetic` | beginner | Mental arithmetic → Arithmetic crossword → Number patterns → Letter sums |
| Excluding what cannot be · استبعاد المستحيل | `pth-puzzle-deduction` | beginner | Mine detection → Picture logic → Number path with diagonals → Number path along the sides → Logic grid |
| Looking, remembering, planning ahead · النظر والتذكر والتخطيط | `pth-puzzle-planning` | beginner | Number search → Memory pairs → Sliding tiles → Chess puzzles |
| Data you can trust · بيانات يمكن الوثوق بها | `pth-data-governance` | intermediate | The life of a data record → Metadata: data about data → Who decides about data: governance models → Ownership, stewardship, policies and the catalog → What good data means: quality dimensions → Profiling data and writing validation rules → Measuring quality over time: metrics and observability → From symptom to cause: root-cause analysis |
| From source to warehouse · من المصدر إلى المستودع | `pth-data-engineering` | intermediate | The life of a data record → Data architecture: where data lives and how it flows → Metadata: data about data → Master data and reference data → ETL and ELT → Pipelines that can be repeated → Facts and dimensions: the star schema → The data warehouse and changing dimensions → Integrating sources and tracing lineage |
| Answers from data · إجابات من البيانات | `pth-data-analysis` | intermediate | Describing data: centre and spread → From a question to a measure → Exploring data before explaining it → Choosing a chart and telling the truth with it → Advanced SQL: named steps and window functions → Patterns: gaps, streaks, top-n, pivots |
| Search and responsible automation · البحث والأتمتة المسؤولة | `pth-artificial-intelligence` | intermediate | Propositional logic → What artificial intelligence is and is not → Graph algorithms → Solving problems by search → Searching with an estimate: A* → Probability: events, conditions, repeated trials → Limits, risks and responsibility |
| Learning from examples · التعلم من الأمثلة | `pth-machine-learning` | intermediate | What artificial intelligence is and is not → Describing data: centre and spread → Learning from examples → Preparing data and building features → Regression: predicting a number → Classification: predicting a class → Clustering: groups without labels → Training, validation and test → The confusion matrix and its measures → Thresholds, ROC curve and AUC → Explaining models and the limits of an evaluation |
| Neural networks, one number at a time · الشبكات العصبونية عددًا بعد عدد | `pth-deep-learning` | advanced | Classification: predicting a class → Regression: predicting a number → Neurons, layers and activation functions → Gradient descent → Backpropagation: the chain rule from the end → Training networks: batches, vanishing gradients, regularisation |
| Planning a study · التخطيط لدراسة | `pth-research` | intermediate | From a problem to a question and a hypothesis → Reviewing literature and finding the gap → Quantitative, qualitative and mixed designs → Sampling → Validity, reliability and reproducibility → Evaluating a course, a product or a system → Research ethics and scientific writing |
| What a sample can say · ماذا تقول العينة | `pth-statistical-inference` | intermediate | Probability: events, conditions, repeated trials → Describing data: centre and spread → How much a sample mean varies → Confidence intervals → Testing a hypothesis → Correlation and the regression line → Interpreting results: effect size, power, many tests |
| Protecting systems and people · حماية الأنظمة والأشخاص | `pth-security-privacy` | intermediate | Protecting what matters: goals, threats, risk → Authentication: proving who you are → Authorisation and access control → Using cryptography: hashes, signatures, TLS → The life of a data record → Principles of data privacy → Anonymisation and its limits → Privacy law: reading the source |
| Running a service · تشغيل خدمة | `pth-cloud-devops` | intermediate | Service and deployment models → Reliability: availability and redundancy → Scaling and reasoning about cost → Version control and continuous integration → Containers and images → Delivery: releasing in small steps → Monitoring, percentiles and error budgets |
| Designing software · تصميم البرمجيات | `pth-architecture-patterns` | intermediate | Design principles: what a change costs → Patterns for creating objects → Patterns for combining objects → Patterns for behaviour → Quality attributes and scenarios → Architectural styles → Decisions and trade-offs |
| Keeping a database fast and safe · قاعدة بيانات سريعة وآمنة | `pth-database-administration` | intermediate | Asking a database: SQL queries → Indexes: finding rows without reading all of them → Synchronisation and deadlock → Transactions and isolation → Authorisation and access control → Permissions, backup and recovery → Reading a query plan → Advanced SQL: named steps and window functions → Recursive queries for hierarchies → Patterns: gaps, streaks, top-n, pivots |
