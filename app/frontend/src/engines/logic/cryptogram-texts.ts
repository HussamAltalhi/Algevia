// Algevia 4.0 Release Y (F03, D-88): the sentences of the cryptograms, written for Algevia (no quotations, proverbs or
// texts of other authors), twelve per level and language, and the frequent words that, together with the words of the
// sentences, form the word list against which one reading is proved. A sentence is never removed or changed: a stored
// puzzle is rebuilt from its seed, and its text is chosen by its place in this list (a change needs a new
// CRYPTOGRAM_VERSION).
type Lang = 'ar' | 'en';

export const SENTENCES: Record<Lang, readonly (readonly string[])[]> = {
  en: [
    [
      'A triangle has three sides and three corners.',
      'Every even number ends in zero, two, four, six or eight.',
      'The sun is a star that we can see by day.',
      'Good questions lead to better answers.',
      'Water turns into ice when it gets cold enough.',
      'A square is a rectangle with four equal sides.',
      'Practise a little every day and you will improve.',
      'The heart pumps blood around the whole body.',
      'Plants need light, water and air to grow.',
      'Read the question twice before you answer it.',
      'Bees visit flowers and carry pollen between them.',
      'The moon shines because it reflects sunlight.',
    ],
    [
      'A mistake that you understand is worth more than a lucky answer.',
      'The shortest path between two points on a plane is a straight line.',
      'A number is divisible by three when the sum of its digits is.',
      'Computers store text, sound and pictures as long rows of bits.',
      'Sound travels faster through water than it does through air.',
      'Draw a picture of the problem before you start to calculate.',
      'The longest side of a right triangle faces the right angle.',
      'Many birds have hollow bones with thin supports inside.',
      'Explaining an idea to someone else shows you where your own gaps are.',
      'Rain begins when tiny drops in a cloud join and become too heavy.',
      'A map is useful because it leaves most of the world out.',
      'The empty set has no elements, yet it is a subset of every set.',
    ],
    [
      'Adding two odd numbers always gives an even number, however large they are.',
      'A good algorithm gives the right answer for every input, not only for easy ones.',
      'Many trees record each year of their life as a ring of wood inside the trunk.',
      'The average of a list can be a number that does not appear in the list at all.',
      'When you are stuck, solve a smaller version of the same problem first.',
      'The prime numbers never end, although they become rarer as you count higher.',
      'Light from the sun needs a little more than eight minutes to reach the earth.',
      'A graph can show in one glance what a table hides in a hundred rows.',
      'Write down what you know, then write down what you are looking for.',
      'Two fractions can look completely different and still have the same value.',
      'A program does exactly what it was told, which is not always what we meant.',
      'The equator divides the earth into a northern half and a southern half.',
    ],
    [
      'To test whether a number is prime, it is enough to divide it by the primes up to its square root.',
      'Binary search is fast because every comparison throws away half of the places where the answer could be.',
      'Salt lowers the freezing point of water, which is one reason why the sea stays liquid on many cold days.',
      'A proof by contradiction assumes the opposite and follows it until two statements cannot both be true.',
      'What you learn lasts longer when you test yourself from memory instead of reading the page once more.',
      'The angles of every triangle on a flat sheet of paper add up to exactly half of a full turn.',
      'A sample gives a fair picture of a population only when every member had a chance to be chosen.',
      'Whales live in the sea and look like fish, but they breathe air and feed their young with milk.',
      'An equation is like a balance, so whatever you do to one side you must also do to the other.',
      'The same data can support two very different stories, so always ask how they were collected.',
      'Deserts can be very cold at night because dry air and clear skies let the heat escape quickly.',
      'Naming a variable well saves more time than any comment you could write about it later.',
    ],
    [
      'If a pattern holds for the first hundred cases it may still fail for the next one, and that is why mathematicians ask for a proof.',
      'The more often you roll a fair die, the less likely it becomes that the share of any one face stays far away from one sixth.',
      'Every map of the round earth drawn on flat paper must distort something, whether it is distance, direction, shape or area.',
      'When two people solve the same problem in different ways, comparing their methods often teaches both of them more than the answer.',
      'A recursive function solves a problem by calling itself on a smaller part, until the part is so small that the answer is obvious.',
      'The night sky shows us the past, because the light of distant stars has travelled for years before it reaches our eyes.',
      'Checking an answer by a second method is slower than trusting the first one, but it is much faster than building on a mistake.',
      'An experiment is useful only if its result could have surprised us, for otherwise we have learned nothing that we did not know.',
      'A small error in the first step of a long calculation can grow quietly, so it is wise to estimate the result before you begin.',
      'Rivers shape the land slowly, carrying grains of rock from the mountains to the sea, where they settle in layers and become stone.',
      'The best way to find a fault in a program is to make it fail on purpose with the smallest example that you can think of.',
      'Zero was a late arrival among the numbers, yet without it our way of writing large quantities with ten digits would not work.',
    ],
  ],
  ar: [
    [
      'للمثلث ثلاثة أضلاع وثلاث زوايا.',
      'الشمس نجم نراه في النهار.',
      'العدد الزوجي يقبل القسمة على اثنين.',
      'السؤال الجيد يقود إلى إجابة أفضل.',
      'يتجمد الماء عندما يبرد كثيرا.',
      'المربع مستطيل أضلاعه كلها متساوية.',
      'تدرب قليلا كل يوم وسوف تتحسن.',
      'يضخ القلب الدم إلى أنحاء الجسم.',
      'يحتاج النبات إلى الضوء والماء والهواء.',
      'اقرأ السؤال مرتين قبل أن تجيب.',
      'تنقل النحلة حبوب اللقاح بين الأزهار.',
      'يلمع القمر لأنه يعكس ضوء الشمس.',
    ],
    [
      'الخطأ الذي تفهم سببه أنفع من إجابة صحيحة بالمصادفة.',
      'أقصر طريق بين نقطتين في المستوى هو الخط المستقيم.',
      'يقبل العدد القسمة على ثلاثة إذا قبلها مجموع أرقامه.',
      'يخزن الحاسوب النصوص والصور والأصوات أصفارا وآحادا.',
      'ينتقل الصوت في الماء أسرع من انتقاله في الهواء.',
      'ارسم شكلا يوضح المسألة قبل أن تبدأ الحساب.',
      'أطول أضلاع المثلث القائم هو الضلع المقابل للزاوية القائمة.',
      'عظام كثير من الطيور مجوفة وفي داخلها دعائم رقيقة تقويها.',
      'شرح الفكرة لشخص آخر يكشف لك ما لم تفهمه بعد.',
      'يهطل المطر عندما تكبر قطرات السحاب وتصبح ثقيلة.',
      'المجموعة الخالية مجموعة جزئية من كل مجموعة مع أنها بلا عناصر.',
      'الخريطة مفيدة لأنها تحذف معظم التفاصيل وتبقي المهم.',
    ],
    [
      'مجموع عددين فرديين عدد زوجي دائما مهما كان العددان كبيرين.',
      'الخوارزمية الجيدة تعطي الجواب الصحيح لكل مدخل وليس للحالات السهلة فقط.',
      'تسجل أشجار كثيرة كل سنة من عمرها حلقة من الخشب داخل جذعها.',
      'قد يكون متوسط مجموعة من الأعداد عددا لا يظهر بينها أبدا.',
      'إذا صعبت عليك مسألة فابدأ بحل نسخة أصغر منها أولا.',
      'الأعداد الأولية لا تنتهي لكنها تصبح أندر كلما كبرت الأعداد.',
      'يصل ضوء الشمس إلى الأرض بعد أكثر من ثماني دقائق بقليل.',
      'يوضح الرسم البياني في لحظة ما يخفيه الجدول في مئة سطر.',
      'اكتب ما تعرفه أولا ثم اكتب ما تبحث عنه وصل بينهما.',
      'قد يختلف شكل كسرين اختلافا تاما وتكون قيمتهما واحدة.',
      'ينفذ البرنامج ما طلب منه بالضبط وقد لا يكون ذلك ما قصدناه.',
      'يقسم خط الاستواء الأرض إلى نصف شمالي ونصف جنوبي.',
    ],
    [
      'لمعرفة هل العدد أولي يكفي أن نجرب قسمته على الأعداد الأولية حتى جذره التربيعي.',
      'البحث الثنائي سريع لأن كل مقارنة تستبعد نصف الأماكن التي قد يوجد فيها الجواب.',
      'يخفض الملح درجة تجمد الماء وهذا من أسباب بقاء البحر سائلا في كثير من أيام الشتاء الباردة.',
      'يفترض البرهان بالتناقض نقيض المطلوب ثم يتابعه حتى نصل إلى عبارتين لا تصدقان معا.',
      'يثبت التعلم عندما تختبر نفسك من الذاكرة بدلا من إعادة قراءة الصفحة نفسها مرات كثيرة.',
      'مجموع زوايا أي مثلث مرسوم على ورقة مستوية يساوي نصف دورة كاملة بالضبط.',
      'لا تعطي العينة صورة صادقة عن المجتمع إلا إذا كان من الممكن اختيار أي فرد فيه.',
      'تعيش الحيتان في البحر وتشبه الأسماك لكنها تتنفس الهواء وترضع صغارها.',
      'المعادلة مثل الميزان فما تفعله بأحد طرفيها يجب أن تفعله بالطرف الآخر أيضا.',
      'قد تدعم البيانات نفسها قصتين مختلفتين فاسأل دائما كيف جمعت ومن جمعها.',
      'تبرد الصحراء ليلا بسرعة لأن الهواء الجاف والسماء الصافية يسمحان للحرارة بالخروج.',
      'اختيار اسم واضح للمتغير يوفر وقتا أكثر من أي تعليق تكتبه عنه فيما بعد.',
    ],
    [
      'إذا صح النمط في أول مئة حالة فقد يفشل في الحالة التالية ولهذا يطلب الرياضيون برهانا يشمل كل الحالات.',
      'كلما زاد عدد مرات رمي حجر النرد العادل قل احتمال أن تبتعد نسبة ظهور أي وجه كثيرا عن السدس.',
      'كل خريطة مستوية للأرض الكروية لا بد أن تشوه شيئا ما سواء كان المسافة أو الاتجاه أو الشكل أو المساحة.',
      'عندما يحل شخصان المسألة نفسها بطريقتين مختلفتين فإن المقارنة بين الطريقتين تعلمهما أكثر من الجواب نفسه.',
      'تحل الدالة العودية المسألة باستدعاء نفسها على جزء أصغر حتى يصبح الجزء صغيرا إلى حد أن جوابه واضح.',
      'تعرض لنا السماء في الليل صورة من الماضي لأن ضوء النجوم البعيدة سافر سنوات طويلة قبل أن يصل إلى عيوننا.',
      'التحقق من الجواب بطريقة ثانية أبطأ من الثقة بالأولى لكنه أسرع كثيرا من بناء عمل طويل على خطأ.',
      'لا تفيد التجربة إلا إذا كان من الممكن أن تفاجئنا نتيجتها وإلا فإننا لم نتعلم منها شيئا لم نكن نعرفه.',
      'قد يكبر الخطأ الصغير في أول خطوة من حساب طويل دون أن ننتبه ولهذا يحسن أن نقدر الناتج قبل أن نبدأ.',
      'تشكل الأنهار سطح الأرض ببطء فهي تحمل فتات الصخور من الجبال إلى البحر حيث يترسب طبقات ويتحول إلى حجر.',
      'أفضل طريقة لاكتشاف خلل في برنامج هي أن تجعله يفشل عمدا باستعمال أصغر مثال يخطر ببالك.',
      'جاء الصفر متأخرا بين الأعداد لكن كتابة الأعداد الكبيرة بعشرة أرقام فقط لم تكن ممكنة من دونه.',
    ],
  ],
};

export const COMMON_WORDS: Record<Lang, string> = {
  en: `a able about above across act add afraid after again against age ago agree air all allow almost alone along already also
always am among an and animal another answer any anyone anything appear apple are area arm around arrive art as ask at away
baby back bad ball bank base be bear beat beautiful became because become bed been before began begin behind being believe
below best better between big bird black blue boat body bone book born both bottom bought box boy bread break bright bring
broke brother brought brown build building built burn busy but buy by call came can capital car care carry case cat catch
caught cause center certain chair chance change check child children choose circle city class clean clear climb close clothes
cloud coast cold color come common complete could count country course cover cross cry cut dance dark day dead deal dear decide
deep did die differ different difficult dinner direct distance do doctor does dog done door down draw dream dress drink drive
drop dry during each ear early earth east easy eat edge egg eight either else empty end enemy engine enjoy enough enter equal
even evening ever every everyone example except eye face fact fall family famous far farm fast father favor fear feed feel feet
fell felt few field fight figure fill final find fine finger finish fire first fish fit five floor flow flower fly follow food
foot for force forest forget form forward found four free fresh friend from front fruit full fun game garden gave general get
girl give glad glass go gold gone good got govern grass great green grew ground group grow guess guide had hair half hand
happen happy hard has hat have he head hear heard heart heat heavy held help her here high hill him his history hit hold hole
home hope horse hot hour house how huge human hundred hurry hurt i ice idea if imagine important in inch include indeed inside
instead interest into iron is island it its job join judge jump just keep kept key kill kind king knew know lady lake land
language large last late laugh law lay lead learn least leave led left leg length less let letter level lie life lift light
like line lion list listen little live long look lose lost lot loud love low machine made main make man many map mark market
matter may maybe me mean measure meat meet member men met metal middle might mile milk million mind mine minute miss modern
moment money month moon more morning most mother mountain mouth move much music must my name nation nature near necessary neck
need neighbor never new news next nice night nine no noise none noon nor north nose not note nothing notice now number object
ocean of off offer office often oil old on once one only open opposite or order other our out outside over own page paint pair
paper parent park part party pass past path pay peace people perhaps period person piece place plain plan plane plant play
please point poor possible pound power practice present press pretty price problem produce promise proud pull push put quarter
queen question quick quickly quiet quite race rain raise ran reach read ready real reason receive record red remember repeat
reply report rest result return rice rich ride right ring rise river road rock roll room root round rule run sad safe said sail
salt same sand sat save saw say school science sea season seat second secret see seed seem seen self sell send sense sent
sentence separate serve set settle seven several shape share sharp she sheep ship shirt shoe shop short should shoulder shout
show shut sick side sight sign silent silver similar simple since sing single sister sit six size skin sky sleep slow small
smell smile snow so soft soil soldier some son song soon sound south space speak special speed spell spend spent spoke spot
spread spring square stand star start state station stay steel step still stone stood stop store storm story straight strange
stream street strong student study subject such sudden sugar suggest suit summer sun supply suppose sure surface surprise swim
table tail take talk tall teach team tell ten test than thank that the their them then there these they thick thin thing think
third this those though thought thousand three through throw thus tie time tiny to today together told tomorrow tone too took
top total touch toward town trade train travel tree triangle trip trouble true truth try turn twelve twenty two under
understand unit until up upon us use usual valley value various very view village visit voice vowel wait walk wall want war warm
was wash watch water wave way we wear weather week weight well went were west what wheel when where whether which while white
who whole whose why wide wife wild will win wind window winter wire wise wish with within without woman women wonder wood word
work world would write written wrong wrote yard year yellow yes yesterday yet you young your`,
  ar: `في من على إلى عن مع هذا هذه ذلك تلك التي الذي الذين ما ماذا متى أين كيف لماذا كم هل لا لم لن ليس ليست غير سوى قد لقد كان كانت
يكون تكون كانوا هو هي هم هن نحن أنا أنت أنتم كل بعض أي كلما كلا بين قبل بعد عند عندما حتى منذ خلال أثناء تحت فوق أمام خلف وراء
حول داخل خارج ضد دون بدون مثل كما لكن بل أو أم ثم إذا إن أن لأن كأن لعل ليت لو لولا حيث حين بينما أيضا فقط جدا كثيرا قليلا
دائما أبدا أحيانا غالبا الآن اليوم أمس غدا صباحا مساء ليلا نهارا هنا هناك نعم ربما يوم أيام أسبوع شهر سنة عام ساعة دقيقة ثانية
وقت زمن ليل نهار صباح مساء واحد اثنان ثلاثة أربعة خمسة ستة سبعة ثمانية تسعة عشرة مئة ألف مليون نصف ربع ثلث أول ثان ثالث رابع
أخير آخر أخرى كبير كبيرة صغير صغيرة طويل طويلة قصير قصيرة جديد جديدة قديم قديمة جميل جميلة جيد جيدة سيئ سهل سهلة صعب صعبة سريع
بطيء قوي قوية ضعيف كثير كثيرة قليل قليلة واسع ضيق عال منخفض بعيد قريب قريبة حار بارد نظيف مفتوح مغلق صحيح خطأ مهم مهمة ممكن
مختلف مختلفة خاص عام رجل امرأة ولد بنت طفل أطفال أب أم أخ أخت ابن جد صديق أصدقاء جار ناس إنسان شخص معلم طالب طلاب طبيب مهندس
كاتب عامل ملك رئيس بيت دار غرفة باب نافذة جدار مدرسة جامعة كتاب كتب قلم ورقة دفتر درس صف سوق مدينة قرية شارع طريق بلد دولة
وطن أرض سماء شمس قمر نجم بحر نهر جبل صحراء شجرة شجر زهرة ماء هواء نار تراب حجر ريح مطر ثلج حيوان كلب قطة حصان جمل أسد طير سمك
خبز لحم حليب تفاح تمر ملح سكر شاي قهوة طعام رأس عين أذن أنف فم يد يدان رجل قلب دم جسم لون أبيض أسود أحمر أخضر أزرق أصفر عمل
علم فكرة سؤال جواب مشكلة حل كلمة كلام لغة قصة خبر رسالة صورة شكل حجم عدد رقم حساب درجة قيمة مال سعر حياة موت حب خوف فرح حزن
حرب سلام حرية حق قوة ضوء صوت لعبة رحلة سفر سيارة طائرة سفينة قال قالت يقول تقول ذهب ذهبت يذهب جاء جاءت يجيء أتى رأى يرى نظر
ينظر سمع يسمع عرف يعرف علم يعلم فهم يفهم ظن يظن أراد يريد أحب يحب أكل يأكل شرب يشرب نام ينام قام يقوم جلس يجلس وقف يقف مشى يمشي
جرى يجري كتب يكتب قرأ يقرأ درس يدرس عمل يعمل لعب يلعب فتح يفتح أغلق يغلق أخذ يأخذ أعطى يعطي وضع يضع ترك يترك وجد يجد بحث يبحث
بدأ يبدأ انتهى ينتهي دخل يدخل خرج يخرج رجع يرجع عاد يعود وصل يصل سافر يسافر سأل يسأل أجاب يجيب شرح يشرح حاول يحاول نجح ينجح
فشل يفشل بنى يبني حمل يحمل رسم يرسم غير يغير زاد يزيد نقص ينقص كبر يكبر صار يصير أصبح يصبح ظل يظل بقي يبقى يمكن يجب يوجد يحتاج
يستطيع له لها لهم لنا لي لك به بها فيه فيها منه منها عليه عليها إليه إليها عنه عنها معه معها عنده عندها كله كلها نفسه نفسها
وهو وهي ولا ولم وقد وكان ومن وفي وما فإن فلا البيت المدرسة الكتاب المدينة الطريق الشمس القمر الماء الهواء الأرض السماء البحر
النهر الجبل الشجرة الولد البنت الرجل المرأة الطفل الناس الإنسان العالم العلم العمل الوقت اليوم الليل النهار الصباح المساء الحياة
الحق السؤال الجواب المشكلة الحل العدد الرقم الكلمة اللغة القصة الصورة الضوء الصوت مكة صنف
الرياض دمشق بغداد بيروت عمان الدوحة مسقط ابوظبي صنعاء طرابلس تونس الرباط مقديشو موروني باريس لندن برلين روما مدريد
لشبونة اثينا موسكو بكين طوكيو سيول كابول طهران انقرة بانكوك مانيلا هانوي دكا واشنطن اوتاوا ليما كانبرا نيروبي ابوجا
داكار اكرا كمبالا فيينا بروكسل اوسلو هلسنكي وارسو براغ صوفيا دبلن باكو طشقند تبليسي يريفان بلغراد مينسك هافانا بوغوتا
كيتو اسمرة جوبا لواندا هراري لوساكا باماكو نيامي مصر العراق سوريا لبنان الاردن اليمن قطر الكويت ليبيا المغرب جيبوتي
فرنسا روسيا الصين الهند ايران تركيا كندا كينيا السويد هولندا سويسرا بولندا فنلندا مالي اوغندا كوبا تشيلي البيرو نيبال
مكة جدة الدمام الطائف ابها تبوك حائل بريدة نجران جازان الباحة عرعر سكاكا الجبيل ينبع العلا القصيم عسير النفود طويق
الريال نجد الحجاز تهامة فرسان الكبسة السدو العرضة النخلة رؤية النيل الفرات دجلة سيناء الاطلس الالب ايفرست اسيا اوروبا
القطب الهادئ الهندي الخليج قناة جزيرة واحة هضبة الوادي مضيق هرمز المندب قرطاج تدمر بابل الارز بوصلة الشمال بحيرة محيط
قارة دلتا مصب منبع ساحل نمر فهد فيل زرافة حوت دلفين قرش نملة عنكبوت غزال ذئب ثعلب ارنب سلحفاة تمساح نسر صقر بومة حمامة
ببغاء نعامة بطريق هدهد غراب ضب المها قط دب كنغر باندا فراشة جراد عقرب حرباء خفاش بقرة خروف ماعز حمار نورس طاووس بلبل
ديك دجاجة بعوضة ذبابة سمكة اخطبوط سرطان محار وعل ظبي فار سنجاب قنفذ ثور ناقة مهرة شبل جرو عجل فرخ حوار دودة ضفدع حلزون
ثعبان نخلة زيتون تين رمان عنب قمح ارز قطن ورد ياسمين صبار نعناع بن زعفران قرفة خزامى سدر ليمون برتقال موز بطيخ رطب جزر
بصل ثوم طماطم خيار بطاطس ذرة شعير عدس فول حمص سمسم جذر بذرة شوك صنوبر خيزران يخضور لوز جوز فستق مشمش خوخ كرز فراولة
اناناس مانجو جوافة كمثرى حنظل عشب خبز عسل لبن جبن عصير زبدة مهندس نجار حداد خباز طيار بحار مزارع صيدلي رسام خطاط شاعر
كاتب صحفي مبرمج جراح ممرض محاسب صياد خياط سباك مترجم فلكي طباخ حلاق مصور قبطان سائق حارس ساعي بائع نحات مخرج مذيع باحث
معماري بيطري صائغ ليث ضرغام غضنفر قسورة حسام مهند صارم بتار باسل مقدام سخي غيث بدر هلال بعير اسى سرور درب سبيل مسكن يم
ضياء حول خليل رفيق لب فرات كذب سلم غنى غرب جنوب ظلام فشل خروج يسار خفيف مر ظلم جهل نهاية خسارة رخيص امانة صمت فاعل
مبتدا نعت حال تمييز ضمير فعل حرف ياء جمع مثنى مفرد ماض امر مصدر سجع جناس طباق تشبيه شوقي حافظ محفوظ الجاحظ خلدون
المعري عنترة طه جبران كليلة قصيدة قافية رواية مقامة سيبويه عروض ديوان رثاء مدح هجاء حكمة زهير حطين احد الخندق الهجرة
قرطبة غرناطة الحرير مخطوطة اثار حضارة خليفة خلية نواة بروتون اكسجين كربون حديد فضة نحاس زئبق جاذبية نيوتن عطارد المريخ
زحل نبتون مجرة بركان زلزال رئة كبد جلد الفخذ كلية عدسة تبخر انصهار كتلة طاقة حرارة سرعة فيروس دماغ عصب عظم عضلة هرمون
تمثيل حمض مجهر تلسكوب كوكب مذنب نيزك دائرة زاوية حادة منفرجة مصفوفة محدد متجه كسر بسط مقام عشرون ستون خمسون فردي متغير
معامل ثابت جبر اقليدس نقطة شعاع تكامل اشتقاق مضلع هرم مكعب كرة مخروط وتر ارتفاع توازي عمودي اس مئوية منوال وسيط عمود
منقول معكوس قطري قاسم مضاعف الباقي انترنت برمجة معالج شاشة فارة طابعة هاتف روبوت بريد ملف مجلد بايت تطبيق متصفح خادم
كهرباء بطارية ليزر مذياع تلفاز قطار دراجة غواصة بيل اديسون صاروخ شبكة كاميرا محرك رادار مصعد تشفير لوحة القران البقرة
الكوثر رمضان شوال محرم الكعبة زمزم عرفات منى مزدلفة الجمعة ربيع صيف خريف يناير فبراير ديسمبر لسان قدم سن شعر عم خال
عمة خالة شطرنج سباحة رماية فروسية ملعب هدف حكم حبر ممحاة مسطرة فرجار منقلة برق رعد غيم ندى سور مسجد مكتبة مستشفى حديقة
متحف صداقة صبر مكدس طابور عقدة مؤشر فرز بايثون رابط بكسل شيفرة قرص واجهة سحابة تخزين تحديث منصة ذكاء سجل كائن صنف
وراثة شرط امتحان واجب سبورة طباشير حقيبة فصل شهادة منهج محاضرة تخرج ابجدية املاء تلميذ روضة كراسة معهد استاذ منحة
مختبر نجاح رسوب مهارة معرفة نشيد ثقافة غيمة ضباب عاصفة نسيم شلال كهف فيضان جفاف موجة مرجان غروب شروق كثبان غابة جليد
وردة غصن تربة صخر ينبوع وادي شاطئ خليج فجر غسق رمل حصى كرم شجاعة صدق تواضع وفاء بهجة سكينة عزيمة فصاحة رحمة نشاط عدل
احسان حياء همة فطنة امل نزاهة ايثار مروءة عفة قناعة طموح شهامة حلم اناة وداعة بسالة جراة`,
};
