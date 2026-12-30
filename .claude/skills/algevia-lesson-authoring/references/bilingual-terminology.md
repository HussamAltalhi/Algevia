# Bilingual writing and terminology

## Terms

1. The glossary (`data/source/learn/glossary/`) is the only list of equivalents. One English term has one Arabic
   equivalent per meaning. A different equivalent in another domain needs `variantOf` with the reason.
2. Order of preference for an Arabic equivalent: the term used in Arabic university teaching of the subject; then a
   clear descriptive term; then the English term kept in Latin letters. Do not coin a word when an accepted one exists.
   If two are common, take the one already used by the app's category names (`app/frontend/src/engines/catalog.ts`) and strings.
3. At first use in a lesson write the Arabic term with the English one in brackets: التعلم الموجَّه (supervised
   learning). Afterwards use the Arabic term alone. Abbreviations stay in Latin letters: SQL, ROC, F1, CI/CD.
4. Names of products, commands, keywords, functions and files are never translated and are written as code.

## Decided terms (D-84)

Lessons use the word of the exercises, whose texts are published. The other word is named once, in the glossary or at the
first mention.

| English | Arabic | Not used |
|---|---|---|
| graph, edge | مخطط (named once: الرسم البياني)، حافة | ضلع for an edge |
| spanning tree; Dijkstra | شجرة امتداد؛ دايكسترا | شجرة ممتدة |
| truth table | جدول الصواب | جدول الحقيقة |
| attribute, closure | سمة، انغلاق | خاصية، إغلاق |
| normal form, decomposition | صيغة معيارية، تفكيك | صيغة طبيعية، تقسيم |
| cardinality ratio | نسبة التعدد | |
| finite automaton, pushdown automaton | أوتوماتا منتهٍ (masculine)، أوتوماتا المكدس | آلة منتهية |
| cyclomatic complexity, control-flow graph | التعقيد الدوري، مخطط تدفق التحكم | |
| critical section, preemption | القسم الحرج، المقاطعة | |
| TCP segment, throughput, acknowledgement | قطعة، الإنتاجية، إقرار | إشعار |
| adjugate, cofactor | المصفوفة المرافقة، العامل المرافق | الملحقة، المصاحبة |
| back substitution, (reduced) row echelon form, pivot | التعويض الخلفي، الصيغة الدرجية الصفية (المختزلة)، المحور | |
| modular inverse | المعكوس الضربي بمقياس n | النظير الضربي |
| inclusion–exclusion | الاحتواء والاستبعاد | التضمين والاستبعاد |
| minterm, maxterm | حد أصغري، حد أعظمي | الحد الأدنى، الحد الأعلى |
| size of a matrix; rank | أبعاد المصفوفة؛ الرتبة (number of pivots only) | رتبة or قياس for the size |
| statement (of a program, of SQL); expression | تعليمة؛ تعبير (plural تعابير) | عبارة (a statement of logic or in words) |
| recursion, recursive; recurrence; iteration | تعاود، تعاودي؛ علاقة تكرارية؛ تكرار | عودية، تكراري for recursive |
| operand; parameter, argument | طرف العملية؛ معامل | معامل for an operand |
| routing table; forwarding table (its extract, used for each packet) | جدول التوجيه؛ جدول التمرير | one word for both |
| checksum | مجموع اختباري | مجموع تحقق |
| connected graph | مخطط مترابط | متصل |
| load of a system | الحمل | العبء |
| Chomsky normal form | صيغة تشومسكي المعيارية | الطبيعية |
| millisecond; completion time | ميلي ثانية؛ زمن الاكتمال | مللي، ملّي؛ الانتهاء |
| to replace A by B | وضع B مكان A | استبدل بـ (readers take it in both directions) |
| category (of exercises) | تصنيف | فئة (a class or group: machine learning, logic grid) |
| mean | المتوسط الحسابي (named once: الوسط الحسابي) | المعدل |
| graph algorithms (category CS20) | خوارزميات المخططات | خوارزميات الرسوم البيانية (only in the published manifest, which never changes) |
| linked list; hash table; AVL tree | قائمة مترابطة؛ جدول تجزئة؛ شجرة AVL | قائمة متصلة؛ جدول هاش |
| Master theorem; induction; recurrence | المبرهنة الرئيسية؛ استقراء رياضي؛ علاقة تكرارية | |
| interpolation; fixed point; Taylor polynomial | استيفاء؛ نقطة ثابتة؛ كثيرة حدود تايلور | |
| percent-encoding; Karnaugh map | ترميز النسبة المئوية؛ مخطط كارنوف | |

### Data, AI, research and professional domains (D-85)

| English | Arabic | Not (name once at most) |
|---|---|---|
| data catalog | دليل البيانات | فهرس البيانات (فهرس is the database index) |
| database index | فهرس | |
| record, row | سجل (of data), صف (of a table) | |
| data set | مجموعة بيانات | |
| data pipeline / deployment pipeline | خط بيانات / خط نشر | أنبوب |
| graph used for dependencies | مخطط موجّه بلا دورات | |
| model (learned) / to train / training data | نموذج / درّب / بيانات التدريب | |
| feature (machine learning) | سمة النموذج، السمات | خاصية، ميزة |
| label / class | تسمية / فئة | |
| threshold | حد القرار | عتبة |
| false positive / false negative | إيجابي كاذب / سلبي كاذب | |
| precision / recall / accuracy | الدقة الإيجابية / الاستدعاء / الصحة الكلية | الضبط، الدقة alone |
| regression (statistics and machine learning) / gradient descent | انحدار / انحدار تدريجي | |
| gradient / derivative | تدرج / مشتقة | |
| significance level / p-value | مستوى الدلالة / القيمة الاحتمالية | |
| confounder | متغير مربك | |
| bias (statistics, algorithms) / bias of a neuron | تحيز / حد الانحياز | |
| encryption / hash function | تشفير / دالة تجزئة | هاش |
| authentication / authorisation | مصادقة / تخويل | توثيق، تفويض |
| permission, privilege | صلاحية | |
| vulnerability / threat / risk | ثغرة / تهديد / خطر | |
| server / service / request | خادم / خدمة / طلب | |
| commit / branch / merge | إيداع / فرع / دمج | |
| transaction / schedule / lock | معاملة / جدول تنفيذ / قفل | |
| backup / restore | نسخة احتياطية / استعادة | |
| trade-off | مفاضلة | |
| synthetic (made-up) data | بيانات مصطنعة لغرض التعليم | |
| data controller / data processor | جهة التحكم / جهة المعالجة (words of the Saudi law) | مراقب البيانات / معالج البيانات |
| cost | تكلفة، تكاليف | كلفة، كلف |
| evaluation; formative, summative | التقييم؛ تكويني، ختامي | التقويم |
| output; outcome | مخرجات؛ محصلة | نتيجة for either of them |
| baseline; benchmark; usability test | خط الأساس؛ اختبار معياري؛ اختبار سهولة الاستخدام | |
| regression to the mean | الانحدار نحو المتوسط | |

### Puzzles (D-88)

| English | Arabic | Not (name once at most) |
|---|---|---|
| rank, file, square (chess) | صف، عمود، مربع | خانة for a chess square |
| check / checkmate / stalemate | كش / كش مات / خنق الملك | تعادل alone (a draw has other causes too) |
| fork / pin / skewer / discovered attack | شوكة / تثبيت / سيخ / هجوم مكشوف | ربط |
| move / key move | نقلة / النقلة المفتاحية | حركة |
| cryptogram / pattern of a word | نص مشفر / نمط الكلمة | شيفرة |
| anagram (the puzzle) | ترتيب الحروف | |
| inverse operation / compensation | العملية العكسية / التعويض في الحساب | |
| naked, hidden single, pair, triple / colouring (Sudoku) | مفرد، زوج، ثلاثي + ظاهر، مخفي / التلوين | خانة وحيدة الاحتمال، موضع وحيد |
| candidate (Sudoku) | مرشّح (in sentences also رقم ممكن) | |
| clue; combination of a cage | دليل (plural أدلة)؛ تركيبة | قرينة؛ توليفة؛ تعريف for a crossword clue |
| pointing pair or triple; box-line reduction | زوج أو ثلاثي مشير؛ اختزال المربع والخط | مرشّحات مقفلة (locked candidates: both together) |

## Sentences

- Write Arabic from the meaning: verb-first where natural, active, short. A sentence that only works when one knows the
  English original is a translation error.
- "If and only if", "at least", "at most", "unless" and quantifiers change the mathematics: check them first.
- Diacritics only where a word would be misread.

## Numbers, formulas, code

- Digits are 0–9 in both languages, as in the rest of the app; decimal point, no thousands separator inside formulas.
- Formulas, code spans and numbers are identical in both languages; the validator compares them. Words inside a formula go into
  `\text{…}` and may be translated.
- A number written as a word in one language ("three rows") is a word in the other too.
- Punctuation: Arabic comma ، semicolon ؛ and question mark ؟ in Arabic text; never inside formulas or code.
