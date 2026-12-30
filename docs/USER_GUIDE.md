# User Guide · دليل الاستخدام

## دليل البدء السريع (بالعربية)
1. شغّل `scripts\windows\Start-Algevia.cmd` من مجلد المشروع — يفتح التطبيق في المتصفح (أو افتح الموقع المنشور).
2. من القائمة اختر **الرياضيات**، ثم التصنيف والصعوبة والعدد (الافتراضي 50)، واضغط **دفعة جديدة**.
   - **المصدر:** «المجموعة المتحقق منها» (61,500 تمرين متحقق منه: 51,000 في الإصدار 2.1.0 و10,500 في التصنيفات الجديدة C15–C20 من الإصدار 3.0.0) أو «توليد جديد» داخل المتصفح.
   - **خيارات التوليد** (مع «توليد جديد» لتصنيف واحد): التصنيف الفرعي، أصغر وأكبر قيمة في الإجابة، السماح بالقيم السالبة وبالصفر، حجم المصفوفة وعدد المجاهيل. تختار الخيارات من بين تمارين متحقق منها ولا تخفف التحقق؛ إذا ضاقت الخيارات يظهر عدد أقل مع رسالة توضح ذلك.
   - **علوم الحاسب** (من القائمة) تعمل بالطريقة نفسها لتسعة تصنيفات (9,000 تمرين متحقق منه، منفصلة عن الرياضيات)؛ الإجابات التي هي قوائم (مصفوفة، ترتيب مرور، خانات عنوان IP الأربع) تُكتب قيمة في كل خانة بالترتيب.
   - **الرسوم البيانية والتمثيل** (من القائمة): ارسم حتى ثلاث دوال (مثل `x^2 - 2` أو `a*sin(b x)` مع منزلقات للمعاملات)، وجرّب المشتقة والمماس والنهايات والتكامل، والتحويلات الخطية، ومحاكاة النرد والعملات بجانب الاحتمالات الدقيقة، وجداول الحقيقة والمخططات والآلات. لا يُنفَّذ أي نص مكتوب كشيفرة، وكل شيء يعمل دون اتصال.
   - **ألغاز منطقية** (من القائمة): تسعة عشر نوعًا في خمسة مستويات. اللعب بالفأرة أو اللمس أو لوحة المفاتيح، مع «تلميح» و«اعرض الحل» و«ابدأ من جديد» ومؤقت للوقت الفعلي. يُولَّد اللغز على جهازك من بذرة، والرابط أو «احفظ اللغز» يعيد فتحه نفسه. تظهر النتائج في السجل والأداء كنسب إكمال، منفصلة عن درجات الرياضيات. وتفصيل الأنواع في البند 13.
3. تظهر التمارين في جدول: الرقم، المعرّف، التمرين، **الإجابة النهائية بجانبه**، والحل.
   - رمز العين 👁 يُظهر/يخفي إجابة تمرين واحد فقط؛ زر «الحل» يفتح الحل المفصل لذلك التمرين.
   - أزرار عامة: إظهار/إخفاء كل الإجابات، توسيع/طي كل الحلول. إخفاء كل الإجابات يُخفي الحلول أيضًا.
   - تغيير طريقة العرض (تمرين واحد، الأسئلة فقط، الحلول المفصلة) لا يغيّر التمارين ولا ترتيبها.
4. اختصارات: Alt+A إظهار الكل، Alt+H إخفاء الكل، Alt+E توسيع الحلول، Alt+C طي الحلول، Alt+N دفعة جديدة، Alt+S نسخ المحدد، `/` للتصفية، Alt+T الخطوط، وفي وضع التمرين الواحد Alt+← للتمرين التالي وAlt+→ للسابق. المفتاح `؟` يعرض كل الاختصارات، ومنها `G` ثم حرف لفتح صفحة، و`F` لوضع التركيز. لا تعمل المفاتيح المفردة أثناء الكتابة ولا على لوحات الألغاز، ويمكن إيقاف الاختصارات كلها من الإعدادات.
5. **النسخ:** اختر «الأسئلة فقط» حتى لا تُنسخ الإجابات، وصيغة نص/Markdown/LaTeX/JSON.
6. **سودوكو** و**الكلمات المتقاطعة** و**البحث عن الكلمات**: توليد فوري مع إظهار/إخفاء الحل واللعب على الشاشة. **منشئ الكراسات** يُنشئ ملف PDF للألغاز فقط (السودوكو والكلمات المتقاطعة والبحث عن الكلمات وستة عشر نوعًا من الألغاز المنطقية)، بأقسام مختلطة وغلاف وفهرس ومفاتيح حل. «توفير الحبر» يطبع الخانات المظللة بالرمادي، و«التباعد» يضبط المسافة بين الألغاز. احفظ إعداداتك كـ«قالب» باسم، وتجد آخر الكراسات في «أُنشئت مؤخرًا»: «أعد الإنشاء» يصنع الكراسة نفسها من بذرتها. القواميس في الإصدار 3.0 (930 مدخلًا عربيًا و437 إنجليزيًا) بعد مراجعة كل التلميحات.
7. **الخطوط:** صفحة «الخطوط» لاختيار الخط العربي (منها رقعة عارف، رقعة عارف إنك، بالو بهيجان 2) والإنجليزي وخط البرمجة بشكل مستقل، مع معاينة حية.
8. **المحتوى دون اتصال** (في مجموعة الإعدادات): نزّل ما تريده من الدروس بحسب المجال أو الموضوع، ومن التمارين بحسب التصنيف، ومن خطوط الطباعة. ترى حجم كل جزء وما نُزّل منه، وتوقف التنزيل أو تزيله متى شئت. لا يُنزَّل شيء من تلقاء نفسه، والإزالة لا تمس ملاحظاتك ولا نتائجك ولا ألغازك. إذا صدر محتوى أحدث لشيء نزّلته ظهر «يتوفر تحديث». صدّر الإعدادات والمفضلة إلى ملف JSON للاحتفاظ بنسخة؛ قد يمسح المتصفح بياناته.
9. **القائمة** مقسّمة إلى مجموعات تُطوى وتُفتح (الرياضيات، المختبرات، التقييم، الأداء، الألغاز، مساحة عملي، الإعدادات). زر **بحث** في الأعلى أو Ctrl+K يجد الصفحات والتصنيفات والدروس والمفاهيم والمصطلحات والقوانين والمختبرات والألغاز وملاحظاتك، بالعربية أو الإنجليزية. يجري البحث على جهازك ولا يُرسَل ما تكتبه. زر **ترتيب** في الصفحة الرئيسية يُخفي أجزاءها أو يغيّر ترتيبها على هذا الجهاز، وفيه أربعة ترتيبات جاهزة. الروابط القديمة ما زالت تعمل.
10. **دفتر الملاحظات** (في القائمة): اكتب ملاحظاتك عن التطبيق (مشكلة، فكرة، محتوى، أخرى) واربطها بصفحة. تبقى على هذا الجهاز ولا تُزامَن ولا تُرسَل؛ علّم الملاحظة «منجزة» أو احذفها، وصدّر الدفتر بصيغة JSON أو Markdown.
11. **التعلّم** (المجموعة الأولى في القائمة):
   - **مركز التعلّم:** مجال ثم موضوع ثم درس. في الأمثلة المحلولة تفتح الخطوات واحدة بعد أخرى لتجرّب بنفسك أولًا، وفي آخر الدرس أسئلة قصيرة وروابط إلى التمارين. «أنهيت القراءة» تسجّل القراءة فقط ولا تغيّر إتقانك.
   - **المجالات:** الرياضيات، وعلوم الحاسوب، والبيانات، والذكاء الاصطناعي، والبحث والإحصاء، والتقنية المهنية، وأكاديمية الألغاز. بيانات الأمثلة مصطنعة للتعليم. ودروس القانون والأمن تشرح المبادئ، وليست استشارة قانونية ولا تمنح شهادة.
   - **لغة القراءة:** لغة الواجهة أو العربية أو الإنجليزية أو كلتاهما جنبًا إلى جنب.
   - **المسارات التعليمية**، مرتبة بحسب المجال، ترتّب الدروس، و«من أين أبدأ؟» يقترح نقطة بداية. لا شيء مقفل.
   - **المعلّم خطوة بخطوة:** اكتب السطر التالي في الحل، ويُقبل كل سطر صحيح. ما لا يستطيع المعلّم الحكم عليه يصفه بأنه غير مدعوم.
   - **البطاقات التعليمية** و**مكتبة القوانين** و**المصطلحات** (بالعربية والإنجليزية) و**خريطة المفاهيم**؛ ويمكن قصر كل منها على مادة واحدة.
   - لكل تصنيف من التمارين ولكل نوع من الألغاز رابط إلى درسه. ويشرح درس اللغز قواعده، ويحل أمثلة خطوة بخطوة على شبكة اللغز، ثم يعيدك إلى اللغز.
   - **متابعة القراءة:** يتذكر الدرس الجزء الذي توقفت عنده، وتعرض الصفحة الرئيسية ومركز التعلّم ما بدأته ولم تنهه. هذا تقدّم في القراءة، ولا يغيّر إتقانك.
   - **الإشارات المرجعية:** ضع إشارة على درس أو مسار أو مفهوم أو مصطلح أو قانون أو مختبر، وتجدها كلها في مساحة عملي.
   - **وضع التركيز:** يُخفي القوائم وأنت تقرأ أو تحل. يعيدها زر «اخرج من وضع التركيز» أو المفتاح Esc.
   - **موضوعات ذات صلة** في آخر كل درس: ما يعتمد عليه وما يقود إليه وتمارينه.
   - الدرس الذي قرأته يبقى متاحًا دون اتصال، ومن «المحتوى دون اتصال» تنزّل مجالًا كاملًا أو موضوعًا واحدًا.
12. **المختبرات** (مجموعة في القائمة):
   - **المختبرات التفاعلية:** الجبر الخطي، والتفاضل والتكامل، والإحصاء، والاحتمالات، والأمثلية، والطرق العددية، والخوارزميات، وهياكل البيانات، وتصميم قواعد البيانات، وSQL، والمنطق الرقمي، وأنظمة التشغيل، والشبكات، والأوتوماتا، والتعابير النمطية. ابدأ بمثال جاهز، ثم غيّر القيم. تتنقّل بين الخطوات بالأزرار أو بأسهم لوحة المفاتيح على شريط الموضع، و«إعادة الضبط» تعيد المثال.
   - **الأدوات:** حاسبات لقيمك أنت: علمية، ومصفوفات، وأنظمة عدّ، وإحصاء، وشبكات فرعية، وعبارات منطقية، وجداول صواب، ومجموعات، وترميز نصوص، ومعادلات LaTeX، وتكامل عددي، وتعقيد.
   - **دقة النتائج:** العلامة = لقيمة تامة، و≈ لقيمة مقرّبة، و~ لنتيجة محاكاة. وتحت كل عرض سطر يذكر حدوده.
   - كل شيء يعمل على جهازك ودون اتصال، ولا يُرسَل ما تكتبه ولا يُنفَّذ كشيفرة. ومحاكاة الشبكات وأنظمة التشغيل نماذج للتعليم فقط.
   - تجد رابط المختبر في الدرس وفي صفحة التمارين أيضًا.
13. **الألغاز** (مجموعة في القائمة): 22 نوعًا، ولكل نوع درس يشرح قواعده.
   - **الأنواع:** سودوكو، والكلمات المتقاطعة، والبحث عن الكلمات، وفي صفحة الألغاز المنطقية: شبكة المجاميع، والصورة المنطقية، والأقفاص الحسابية، وشبكة المتباينات، والمربع السحري، وجمع الحروف، ومسارا الأعداد، والبحث عن الأعداد، وشبكة الاستنتاج، وأنماط الأعداد، وكشف الألغام، والبلاطات المنزلقة، وأزواج الذاكرة، وألغاز الشطرنج، والنصوص المشفرة، وترتيب الحروف، والمعادلات المتقاطعة، والحساب الذهني.
   - **ألغاز الشطرنج:** ابحث عن النقلة التي تفرض كش مات أو تكسب المادة. اختر القطعة ثم المربع، أو اكتب النقلة، وتُقبل كل نقلة تؤدي إلى كش مات في العدد المطلوب من النقلات. النقلة التي لا تحل اللغز تُسحب مع بيان الرد عليها.
   - **النصوص المشفرة وترتيب الحروف:** بالعربية أو الإنجليزية. في ترتيب الحروف تُقبل كل كلمة من قائمة الكلمات تتكون من الحروف نفسها.
   - **الحساب الذهني:** اختر العمليات وعدد الأسئلة وحد الوقت. تظهر الدقة والوقت الفعلي رقمين منفصلين.
   - **التلميحات على مراحل:** الأول يحدد المكان، والثاني يعطي السبب، والثالث يملأ الخانة (ولبعض الأنواع مرحلتان). كل مرحلة تُحسب تلميحًا. وبعد حل السودوكو يمكنك عرض خطوات الحل كلها مع اسم كل استراتيجية.
   - **حزمة ألغاز اليوم:** ثلاثة ألغاز أو خمسة من أنواع مختلفة يحددها التاريخ، وتكون نفسها على كل أجهزتك. تختار المستوى والعدد، وبعد إنهاء الحزمة تظهر توصية يمكنك تجاهلها.
   - **محرر الألغاز:** اصنع لغزك من ثمانية أنواع: سودوكو، والصورة المنطقية، وشبكة المتباينات، وجمع الحروف، والكلمات المتقاطعة، والبحث عن الكلمات، والنصوص المشفرة، وترتيب الحروف. لا يُلعب اللغز إلا بعد أن يقبله الفحص، وغير المكتمل يُحفظ مسودة. تبقى ألغازك على هذا الجهاز، ولا تدخل نتائجها في إحصاءاتك.
   - كل لغز يكمل من حيث توقفت، وكل شيء يعمل دون اتصال.
14. **مساحة عملي:**
   - **الملاحظات:** لكل ملاحظة عنوان ونص ووسوم، ويمكن ربطها بدرس أو مفهوم أو قانون أو تمرين أو مختبر أو لغز أو نتيجة. اختر «نص منسّق» للعناوين والقوائم والصيغ الرياضية، وثبّت الملاحظة المهمة في الأعلى، وابحث في الملاحظات كلها. ملاحظاتك القديمة لم تتغيّر.
   - **التصدير والاستيراد:** يحفظ كل محتوى مساحتك في ملف واحد. وعند الاستيراد ترى أولًا ما سيُضاف وما سيُحدَّث، ولا يُحذف شيء.
15. **أجهزة متعددة** (اختياري، لمالك الموقع بعد تسجيل الدخول): في الإعدادات تختار ما يُزامَن، وكل خيار مستقل ومتوقف في البداية. منها «الألغاز غير المكتملة» لتتابع لغزًا على جهاز آخر، و«تقدّم التعلّم». إذا تابعت اللغز نفسه على جهازين عُرضت النسختان لتختار، وتبقى الأخرى محفوظة 30 يومًا. واللعب لا ينتظر المزامنة أبدًا.
ملاحظة: إخفاء الإجابات وسيلة تدريب وليس حماية؛ الإجابات موجودة في ملفات البيانات.

## English
**Learn** (first group of the menu):
- *Learning Center:* choose a domain, a subject and a lesson. The steps of a worked example open one by one, so you can try
  each first. A lesson ends with short questions and links to its exercises. *I finished reading* records reading only; it
  does not change your mastery.
- *Domains:* mathematics, computer science, data, artificial intelligence, research and statistics, professional technology
  and the Puzzle Academy. The data in the examples is made up. The lessons on law and security explain principles; they are
  no legal advice and lead to no certificate.
- *Reading language:* the interface language, Arabic, English, or both side by side (one below the other on a phone).
- *Learning paths*, listed by domain, put lessons in order; the optional diagnostic suggests where to start. Nothing is locked.
- *Step-by-step tutor:* write the next line of a solution yourself; every correct line is accepted. What the tutor cannot
  decide it calls unsupported, not wrong.
- *Flashcards*, *Formula library*, *Glossary* (Arabic and English) and *Concept map*; each can be narrowed to one subject.
- Every exercise category and every puzzle type links to its lesson. A puzzle tutorial explains the rules, solves examples
  step by step on a board, and links back to the puzzle.
- *Continue reading:* a lesson remembers the part where you stopped, and Home and the Learning Center list what you began. This is reading
  progress; it does not change your mastery.
- *Bookmarks:* mark a lesson, path, concept, term, formula, laboratory or tool. All of them are listed in My Workspace.
- *Focus mode* hides the menus while you read or practise. *Leave focus mode* or the Escape key brings them back.
- *Related topics* at the end of a lesson: what it builds on, what it leads to, and its exercises.
- A lesson you have read stays available offline; *Offline content* stores a whole domain or one subject.

**Laboratories** (menu group):
- *Interactive labs:* linear algebra, calculus, statistics, probability, optimisation, numerical methods, algorithms, data
  structures, database design, SQL, digital logic, operating systems, networks, automata and regular expressions. Start with
  an example, then change the values. Move through the steps with the buttons, or with the arrow keys on the position slider;
  *Reset* brings the example back.
- *Tools:* calculators for your own values — scientific, matrices, number systems, statistics, subnets, Boolean expressions,
  truth tables, sets, text encodings, LaTeX, numerical integration and complexity.
- *How exact is it?* `=` marks an exact value, `≈` a rounded one, `~` a simulated one. A line under each view names its limits.
- Everything runs on your device, also offline. What you type is neither sent nor run as code. The networks and operating
  systems are models for learning only.
- Lessons and exercise pages link to their laboratories.

**Computer Science** (menu) works the same way for nine computer-science categories (9,000 verified exercises,
kept apart from mathematics): binary arithmetic, logic circuits, SQL queries, sorting and searching, data
structures, CPU scheduling, IP subnetting, finite automata and code tracing. Answers that are lists (an array, a
traversal, the four parts of an IP address) are entered one value per field, in order.

**Graphing & Visualisation** (menu): plot up to three functions (for example `x^2 - 2`, or `a*sin(b x)` with a
slider per parameter), explore derivatives, tangents, limits and integrals, 2×2 linear transformations, dice and
coin simulations beside the exact probabilities, truth tables, graph searches and finite automata. Nothing you type
is run as code, and everything works offline.

**Puzzles** (menu group): 22 types, each with a tutorial that explains its rules. Everything is made on your device, works
offline and continues where you left it. Results appear in History and Performance as completion rates, apart from
mathematics scores.
- *Own pages:* Sudoku, Crosswords and Word Search.
- *Logic Puzzles,* nineteen types in five levels: sum grid, picture logic, arithmetic cages, inequality grid, magic square,
  letter sums, two kinds of number path, number search, logic grid, number patterns, mine detection, sliding tiles, memory
  pairs, chess puzzles, cryptograms, anagrams, arithmetic crossword and mental arithmetic. Play with the mouse, touch or
  keyboard (arrows, digits, Backspace; Space and X in picture logic, where a drag shades a whole line). A link or *Save
  puzzle* reopens the same puzzle.
- *Chess puzzles:* find the move that forces mate or wins material. Choose a piece and then a square, or type the move. Every
  move that mates in the stated number of moves is accepted; a move that does not solve the task is taken back, with the
  reply that refutes it.
- *Cryptograms and anagrams* come in Arabic and English. An anagram accepts every word of the word list with the same letters.
- *Mental arithmetic:* choose the operations, the number of questions and a time limit. Accuracy and active time are two
  separate figures, on the result, in History and in Performance.
- *Restart* in the middle of a round of mental arithmetic begins the round again; the answers given so far stay in History.
- *Restart* on a finished puzzle begins a new attempt with its own time and hints. It appears in History, but is no personal record,
  because the solution was just seen.
- *Hints come in stages:* the first shows where to look, the second says why, the third fills in the value (some
  types have two stages). Each stage counts as a hint. After a solved Sudoku you can open every step of the solution with the name of its strategy.
- *Daily Puzzle Pack:* three or five puzzles of different types, chosen by the date, so they are the same on all your
  devices. You choose the level and the number. After the whole pack one suggestion appears, which you can ignore. A puzzle
  begun on one device continues on another only when you synchronise unfinished puzzles (*Several devices*, below).
- *Puzzle Editor:* make your own puzzle of eight types (Sudoku, picture logic, inequality grid, letter sums, crossword, word
  search, cryptogram, anagram). It can be played only after the check accepts it; anything unfinished is kept as a draft. Your
  puzzles stay on this device, and their results do not enter your statistics.

**Workbook Builder** (menu): PDF workbooks of puzzles only — Sudoku, crosswords, word search and sixteen logic
puzzle types — in mixed sections with a cover and contents and answer keys (compact, standard or full). *Ink saving* prints
shaded cells in light grey; *Spacing* sets the gap between boards; *Page design* offers the refined pages
or the classic ones of earlier versions. Save the settings as a named *template*; *Recently
built* lists the last 10 workbooks, and *Rebuild* makes the same one again from its seed. To print without a connection later,
open this page once while you are online, or download the print fonts under *Offline content*. Crosswords and word search
use the reviewed dictionaries 3.0 (930 Arabic, 437 English entries).

**Menu, search and Home:** the menu groups (Learn, Mathematics, Laboratories, Assessment, Performance, Puzzles, My Workspace,
Settings) open and close, and on a wide screen the menu can shrink to icons. *Search* in the bar, or Ctrl+K, finds pages,
exercise categories, lessons, concepts, terms, formulas, laboratories, puzzles and your own notes, in English or Arabic. The
search runs on your device; what you type is not sent. *Arrange* on Home hides parts or changes their order on this device and
offers four ready-made arrangements. Earlier links and bookmarks still open the same pages.

**Keyboard:** `?` lists all shortcuts, for example `G` and a letter to open a page, `F` for focus mode, `N` and `P` for the next and the
previous lesson. Single keys do nothing while you type or play on a board. Settings can turn all shortcuts off.

**Offline content** (menu group Settings): download lessons by domain or subject, exercises by category, and the fonts for printing puzzles.
Each entry shows its size and how much of it is stored. You can stop a download or remove it at any time. Nothing is downloaded by itself, and
removing a download never touches your notes, results or puzzles. *Update available* means that a newer edition is published.

**My Workspace:**
- *Notes* have a title, a text and tags, and can refer to a lesson, concept, formula, exercise, laboratory, puzzle or result. *Formatted
  text* gives headings, lists and formulas. Keep an important note at the top, and search in all notes. Your earlier notes are unchanged.
- *Export and import* keeps everything of your workspace in one file. Before an import you see what will be added and updated. Nothing is
  deleted.

**Several devices** (optional, for the owner of the site after signing in): in Settings you choose what is synchronised. Every choice is
separate and off at first, among them *Unfinished puzzles*, to go on with a puzzle on another device, and *Learning progress*. When you
played one puzzle on two devices, both versions are shown and you choose; the other one is kept for 30 days. Playing never waits for
the synchronisation. What you delete while a choice is off or the synchronisation is paused is deleted on this device only; it comes back when
you switch it on again. What had never been sent is gone for good.

**When the browser has no space left,** a notice above the page says how many entries exist only in the open tab. Free up space (*Offline
content* shows the downloads), then choose *Try again*, before you close the tab.

**Feedback notebook** (menu): write notes about the app — a problem, an idea, content, or other — optionally tied
to a page. Notes stay on this device: they are never synchronised or sent anywhere, even with sync on. Mark a note
*Done* (or *Reopen* it), delete it (asked twice), and export the notebook as JSON or Markdown when you want to keep or
share it.

Same flow: Mathematics → choose category/level/quantity → New batch. The verified collection holds 61,500 exercises:
51,000 in dataset 2.1.0 and 10,500 in the new categories C15–C20 (dataset 3.0.0: number bases, modular arithmetic,
GCD/LCM, combinatorics, eigenvalues, inclusion–exclusion). With *Generate new* and one category, **Generation
options** choose the subcategory, the smallest and largest answer value, whether negative values or zero may appear,
the matrix size and the number of unknowns; they choose among verified exercises and never relax verification, so a
narrow choice can give fewer exercises (the page says so). Answers sit beside each question (eye icon per row, global buttons). Modes: batch, single, questions only, detailed solutions; Mixed Practice combines categories. Sudoku, Crosswords, Word Search and Logic Puzzles pages generate puzzles to play on screen; Workbook Builder makes PDFs (puzzles only). Typography page sets Arabic/English/code/math fonts independently. Settings: language, theme, density, interface scale, keyboard shortcuts, default visibility of answers and solutions, export/import, offline datasets (and, in a build with the private cloud, the owner's sign-in and sync opt-ins).

**Learning tools:** *Practice* and *Test* modes on the Mathematics page check answers exactly (with hints, timed, untimed, diagnostic tests and speed drills, test templates and optional confidence); Home shows the Daily Challenge, goals, streak and insights; the **Mistake Bank** schedules reviews of your mistakes (spaced repetition); **Smart Practice** picks reviews and new questions from your results and says why; **Results History** keeps every session on the device (search, CSV/JSON export); **Performance** shows your results by category and puzzle, your concepts and weak areas, a report to save (Markdown or JSON) and achievements; **Diagnostic** suggests where a learning path should start; **Study plan** turns goals, days and minutes into sessions; **Revision session** joins due mistakes, questions, flashcards and recaps; the **Exam simulator** (on Tests) has sections, breaks and a time for each section; **My Workspace** holds collections, notes and goals (JSON export); **Favorites** lists starred exercises. Shortcuts in single-exercise mode: Alt+← / Alt+→ for the previous / next exercise.

"Save batch (JSON)" / "Load batch (JSON)": a loaded file is checked exercise by exercise against the published data (or,
for generated exercises, against the exercise regenerated from its seed). If any exercise was edited the file is
refused with the exercise number and reason; otherwise every exercise shows an "Imported" badge. Offline, a published
exercise can only be checked by recomputing its answer, so its badge reads "Imported · answer only".
