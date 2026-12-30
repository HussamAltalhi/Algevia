// Texts of the puzzles of Algevia 4.0 Release Y: chess, cryptograms, anagrams, arithmetic crosswords, mental arithmetic,
// staged hints, the daily pack and the puzzle editor. Loaded with those pages; the names of the kinds are in strings.ts.
import { addStrings } from './strings.ts';

const T: Record<string, [en: string, ar: string]> = {
  // ---------- rules
  'logic.rules.chess': [
    'Find the move that solves the task: force mate in one, two or three moves, or win a piece. The opponent answers with the defence that lasts longest. Exactly one first move is right.',
    'ابحث عن النقلة التي تحل المهمة: فرض كش مات في نقلة أو نقلتين أو ثلاث، أو كسب قطعة. يرد الخصم بأطول دفاع. النقلة الأولى الصحيحة واحدة فقط.',
  ],
  'logic.rules.cryptogram': [
    'Every letter of a sentence is replaced by another letter: the same letter always by the same one, and never by itself. Find the sentence. The small letter is the printed one; put the true letter above it.',
    'استُبدل كل حرف في الجملة بحرف آخر: لكل حرف بديل واحد في الجملة كلها، ولا يبقى أي حرف على حاله. اكتشف الجملة. الحرف الصغير هو الحرف المطبوع، فضع الحرف الحقيقي فوقه.',
  ],
  'logic.rules.anagram': [
    'Put the letters of each word back in order. Up to level 3 the clue helps; from level 4 only the theme is shown. If the letters allow several words of the word list, each of them counts.',
    'أعد ترتيب حروف كل كلمة. حتى المستوى 3 يساعدك دليل الكلمة، ومن المستوى 4 يظهر الموضوع فقط. إذا سمحت الحروف بأكثر من كلمة من قائمة الكلمات فكل واحدة منها صحيحة.',
  ],
  'logic.rules.arithcross': [
    'Fill the empty cells so that every equation across and down is true. Each number below the board is used exactly once; one that is listed twice or marked ×2 is used twice. There is one solution.',
    'املأ الخانات الفارغة حتى تصح كل معادلة أفقية وعمودية. يُستعمل كل عدد من الأعداد أسفل اللوحة مرة واحدة بالضبط، والعدد المكتوب مرتين أو الذي بجانبه \u2066×2\u2069 يُستعمل مرتين. الحل وحيد.',
  ],
  'logic.rules.mental': [
    'Calculate without paper: one try for each question, whole numbers only. How many answers are right and how much active time you needed are shown side by side and never combined into one number.',
    'احسب دون ورقة: محاولة واحدة لكل سؤال، والأعداد صحيحة فقط. يُعرض عدد الإجابات الصحيحة والوقت الفعلي الذي احتجته كل على حدة، ولا يُدمجان في رقم واحد.',
  ],
  // ---------- every puzzle (Release AA, D-90)
  'play.full': ['Everything is filled in, but not everything is right yet.', 'كل شيء مملوء، لكن ليس كله صحيحًا بعد.'],
  'play.revealConfirm': [
    'This ends the attempt: it counts as “solution shown”.',
    'ينهي هذا المحاولة، وتُسجَّل على أن الحل عُرض.',
  ],
  'play.restartConfirm': [
    'Everything you entered is cleared. Time and hints go on counting.',
    'يُمحى كل ما أدخلته، ويستمر حساب الوقت والتلميحات.',
  ],
  'play.roundConfirm': ['This round ends here and is not counted as a result.', 'تنتهي هذه الجولة هنا ولا تُحسب نتيجة.'],
  'cw.keys': [
    'The arrow keys go from cell to cell. A letter goes on to the next cell of the word, Backspace in an empty cell goes back, and Space changes between across and down.',
    'تنقلك الأسهم من خانة إلى خانة. بعد كتابة الحرف تنتقل إلى الخانة التالية في الكلمة، ومفتاح المسح في خانة فارغة يعيدك إلى السابقة، ومفتاح المسافة يبدّل بين الأفقي والعمودي.',
  ],
  'logic.type': ['Type of puzzle', 'نوع اللغز'],
  'logic.filled': ['Filled in: {n} of {total}', 'المملوء: {n} من {total}'],
  'logic.filled.nonogram': ['Cells shaded: {n} of {total}', 'الخانات المظللة: {n} من {total}'],
  'logic.filled.mines': ['Cells marked: {n} of {total}', 'الخانات المعلَّمة: {n} من {total}'],
  'logic.language': ['Language of the puzzle', 'لغة اللغز'],
  'logic.lang.ar': ['Arabic', 'العربية'],
  'logic.lang.en': ['English', 'الإنجليزية'],

  // ---------- cryptogram
  'crypt.letter': ['Printed letter {c}, entered: {v}', 'الحرف المطبوع {c}، المُدخل: {v}'],
  'crypt.open': ['open', 'فارغ'],
  'crypt.counts': ['How often each printed letter occurs', 'عدد مرات ظهور كل حرف مطبوع'],
  'crypt.solved': ['Solved: this is the sentence.', 'حُلّ اللغز: هذه هي الجملة.'],
  'crypt.progress': ['Letters entered: {n} of {total}', 'الحروف المُدخلة: {n} من {total}'],
  'crypt.hint1': [
    'Look at the printed letter {c}. Occurrences in the text: {n}. It is open or wrong.',
    'انظر إلى الحرف المطبوع {c}. عدد مرات ظهوره في النص: {n}. مكانه فارغ أو خاطئ.',
  ],
  'crypt.hint2': ['{c} stands for {v}.', 'الحرف {c} يمثل {v}.'],

  // ---------- anagram
  'ana.letters': ['Letters: {s}', 'الحروف: {s}'],
  'ana.answer': ['Word {n}', 'الكلمة {n}'],
  'ana.right': ['Right', 'صحيح'],
  'ana.theme': ['Theme: {s}', 'الموضوع: {s}'],
  'ana.begins': ['begins with {s}', 'تبدأ بـ {s}'],
  'ana.also': ['Words with these letters: {s}', 'كلمات بهذه الحروف: {s}'],
  'ana.unlisted': [
    'The letters are right, but this is not in the word list, so it cannot be counted.',
    'الحروف صحيحة، لكن هذه ليست في قائمة الكلمات، ولذلك لا يمكن احتسابها.',
  ],
  'ana.wrong': ['These are not exactly the letters shown.', 'هذه ليست الحروف المعروضة نفسها.'],
  'ana.solved': ['Solved: every word is found.', 'حُلّ اللغز: وُجدت كل الكلمات.'],

  // ---------- arithmetic crossword
  'arc.bank': ['Numbers to place', 'الأعداد المطلوب وضعها'],
  'arc.free': ['{v}, still free: {n}', '{v}، المتبقي: {n}'],
  'arc.solved': ['Solved: every equation is true.', 'حُلّ اللغز: كل المعادلات صحيحة.'],
  'arc.progress': ['Cells filled: {n} of {total}', 'الخانات المملوءة: {n} من {total}'],
  'arc.hint1': ['Look at the marked equation.', 'انظر إلى المعادلة المحددة.'],
  'arc.hint1both': [
    'Look at the two marked equations: they cross in the marked cell.',
    'انظر إلى المعادلتين المحددتين: تتقاطعان في الخانة المحددة.',
  ],
  'arc.hint.last': ['Only one number is missing, so it can be calculated:', 'ينقص عدد واحد فقط، فيمكن حسابه:'],
  'arc.hint.one': [
    'Try the numbers that are still free: only one of them is possible in the marked cell:',
    'جرّب الأعداد المتبقية: عدد واحد منها فقط ممكن في الخانة المحددة:',
  ],
  'arc.hint.both': [
    'Try the numbers that are still free in both equations: only one of them suits both in the marked cell:',
    'جرّب الأعداد المتبقية في المعادلتين: عدد واحد منها فقط يناسبهما معًا في الخانة المحددة:',
  ],
  'arc.hint.more': [
    'In every open cell, strike out the numbers that do not suit the equations through it, and repeat this with what is left: one number remains for the marked cell:',
    'اشطب في كل خانة فارغة الأعداد التي لا تناسب المعادلات المارّة بها، ثم كرر ذلك بما بقي: يبقى للخانة المحددة عدد واحد:',
  ],
  'arc.hint3': ['The number is {v}:', 'العدد هو {v}:'],

  // ---------- mental arithmetic
  'men.ops': ['Operations', 'العمليات'],
  'men.op.+': ['Addition', 'الجمع'],
  'men.op.-': ['Subtraction', 'الطرح'],
  'men.op.*': ['Multiplication', 'الضرب'],
  'men.op./': ['Division', 'القسمة'],
  'men.count': ['Questions', 'عدد الأسئلة'],
  'men.time.limit': ['Time limit', 'حد الوقت'],
  'men.none': ['No limit', 'بلا حد'],
  'men.minutes': ['{n} min', '{n} د'],
  'men.intro': ['Questions in this round: {n}, one try each.', 'أسئلة هذه الجولة: {n}، ولكل سؤال محاولة واحدة.'],
  'men.limit': ['Time limit in minutes of active time: {n}.', 'حد الوقت الفعلي بالدقائق: {n}.'],
  'men.noLimit': ['There is no time limit.', 'لا يوجد حد للوقت.'],
  'men.start': ['Start', 'ابدأ'],
  'men.question': ['Question {n} of {total}', 'السؤال {n} من {total}'],
  'men.answer': ['Answer to {q}', 'جواب {q}'],
  'men.next': ['Next', 'التالي'],
  'men.stop': ['End the round', 'إنهاء الجولة'],
  'men.done': ['Round finished', 'انتهت الجولة'],
  'men.timeUp': ['Time is up', 'انتهى الوقت'],
  'men.stopped': ['Round ended early', 'أُنهيت الجولة قبل اكتمالها'],
  'men.right': ['Right answers', 'الإجابات الصحيحة'],
  'men.of': ['{n} of {total}', '{n} من {total}'],
  'men.accuracy': ['Accuracy', 'الدقة'],
  'men.time': ['Active time', 'الوقت الفعلي'],
  'men.per': ['Active time per answer', 'الوقت الفعلي لكل إجابة'],
  'men.seconds': ['{n} s', '{n} ث'],
  'men.mistakes': ['Answers to look at again', 'إجابات تستحق المراجعة'],
  'men.yours': ['your answer: {n}', 'إجابتك: {n}'],
  'men.lastRight': ['Right:', 'صحيح:'],
  'men.lastWrong': ['Your answer was wrong. Right:', 'إجابتك خاطئة. الصحيح:'],
  'men.left': ['Time left', 'الوقت المتبقي'],

  // ---------- chess
  // ---------- how it is entered on the screen; the rules above are also printed
  'logic.play.magic': [
    'The sums beside the grid turn green when a full line is right.',
    'تصبح المجاميع بجانب الشبكة خضراء حين يكتمل خط صحيح.',
  ],
  'logic.play.digits': [
    'Digits typed quickly in one cell make one number.',
    'الأرقام المكتوبة بسرعة في الخانة نفسها تكوّن عددًا واحدًا.',
  ],
  'logic.play.numsearch': [
    'Select the first digit of a number, then its last digit.',
    'اختر أول أرقام العدد ثم آخرها.',
  ],
  'logic.play.logicgrid': ['Select a cell, then choose an item.', 'اختر خانة ثم اختر عنصرًا.'],
  'logic.play.mines': [
    'Choose Mine or Safe, then tap cells, or press Space for a mine and X for safe.',
    'اختر «لغم» أو «آمنة» ثم اضغط على الخانات، أو اضغط المسافة للغم وX للآمنة.',
  ],
  'logic.play.chess': [
    'Choose a piece and then a square, use the arrow keys and Enter, or type the move. From the second move on, every move that keeps the mate is accepted.',
    'اختر قطعة ثم مربعًا، أو استعمل الأسهم ومفتاح الإدخال، أو اكتب النقلة. ابتداءً من النقلة الثانية تُقبل كل نقلة تُبقي كش مات محتومًا.',
  ],
  'logic.play.cryptogram': [
    'A letter that you enter appears everywhere at once.',
    'يظهر الحرف الذي تكتبه في كل مواضعه دفعة واحدة.',
  ],
  // ---------- what a level means
  'chess.level.1': ['mate in 1', 'مات في نقلة'],
  'chess.level.2': ['mate in 2, first a check', 'مات في نقلتين، أولاهما كش'],
  'chess.level.3': ['win a piece', 'كسب قطعة'],
  'chess.level.4': ['mate in 2, first a quiet move', 'مات في نقلتين، أولاهما هادئة'],
  'chess.level.5': ['mate in 3', 'مات في ثلاث نقلات'],
  'logic.size.cryptarithm': ['digits of the numbers', 'أرقام كل عدد'],
  'logic.size.numsearch': ['board · hidden numbers', 'اللوحة · الأعداد المخفية'],
  'logic.size.logicgrid': ['things in a group × groups', 'عناصر المجموعة × المجموعات'],
  'logic.size.pattern': ['sequences', 'عدد المتتاليات'],
  'logic.size.memory': ['pairs', 'عدد الأزواج'],
  'logic.size.cryptogram': ['letters', 'عدد الحروف'],
  'logic.size.anagram': ['letters in a word', 'حروف الكلمة'],
  'logic.size.arithcross': ['calculations · largest number', 'المعادلات · أكبر عدد'],
  'logic.size.mental': ['largest result', 'أكبر ناتج'],
  'chess.board': ['Chess board', 'رقعة الشطرنج'],
  'chess.p1': ['pawn', 'البيدق'],
  'chess.p2': ['knight', 'الحصان'],
  'chess.p3': ['bishop', 'الفيل'],
  'chess.p4': ['rook', 'الرخ'],
  'chess.p5': ['queen', 'الوزير'],
  'chess.p6': ['king', 'الملك'],
  'chess.white': ['white', 'أبيض:'],
  'chess.black': ['black', 'أسود:'],
  'chess.possible': ['possible move', 'نقلة ممكنة'],
  'chess.toWhite': ['White to move:', 'الدور للأبيض:'],
  'chess.toBlack': ['Black to move:', 'الدور للأسود:'],
  'chess.task1': ['mate in one move.', 'كش مات في نقلة واحدة.'],
  'chess.task2': ['mate in two moves.', 'كش مات في نقلتين.'],
  'chess.task3': ['mate in three moves.', 'كش مات في ثلاث نقلات.'],
  'chess.taskWin': ['find the move that wins a piece.', 'ابحث عن النقلة التي تكسب قطعة.'],
  'chess.played': ['Played so far:', 'ما لُعب حتى الآن:'],
  'chess.type': ['Or type the move', 'أو اكتب النقلة'],
  'chess.go': ['Play', 'العب'],
  'chess.promote': ['Promote to', 'رقِّ إلى'],
  'chess.judging': ['Checking your move…', 'يجري فحص نقلتك…'],
  'chess.failed': [
    'The move could not be checked. Nothing was counted. Load the page again and continue.',
    'تعذّر فحص النقلة، ولم يُحتسب شيء. أعد تحميل الصفحة ثم تابع.',
  ],
  'chess.right': ['is right.', 'نقلة صحيحة.'],
  'chess.reply': ['The opponent answers', 'يرد الخصم بـ'],
  'chess.wrong': [
    'does not force the mate in the number of moves asked for.',
    'لا تفرض كش مات في عدد النقلات المطلوب.',
  ],
  'chess.wrongWin': ['does not win a piece.', 'لا تكسب قطعة.'],
  'chess.refuted': ['A sufficient answer is', 'يكفي الرد بـ'],
  'chess.illegal': ['is not a legal move here.', 'ليست نقلة قانونية هنا.'],
  'chess.unclear': ['can mean different moves. Write one of these:', 'تحتمل أكثر من نقلة. اكتب واحدة من هذه:'],
  'chess.solved': ['Solved. Wrong tries: {n}', 'حُلّ اللغز. المحاولات الخاطئة: {n}'],
  'chess.progress': ['Moves found: {n} of {total}', 'النقلات المكتشفة: {n} من {total}'],
  'chess.tries': ['wrong tries: {n}', 'المحاولات الخاطئة: {n}'],
  'chess.hint1': ['Piece to move: {p} on {s}.', 'القطعة التي تتحرك: {p} على {s}.'],
  'chess.hint3': ['The move is', 'النقلة هي'],
  'chess.idea.mate': [
    'The move gives check, and the king has no square, no block and no capture left.',
    'النقلة كش، ولا يبقى للملك مربع يهرب إليه ولا قطعة تصد أو تأخذ.',
  ],
  'chess.idea.check': [
    'The move gives check and leaves the opponent only answers that lead to mate.',
    'النقلة كش، ولا تترك للخصم إلا ردودًا تؤدي إلى كش مات.',
  ],
  'chess.idea.quiet': [
    'The move gives no check. It prepares a mate that no answer can prevent.',
    'النقلة ليست كشًّا، بل تُحضّر كش مات لا يمنعه أي رد.',
  ],
  'chess.idea.fork': ['Look for a fork: one piece attacks two targets.', 'ابحث عن شوكة: قطعة واحدة تهاجم هدفين.'],
  'chess.idea.discovered': [
    'Look for a discovered attack: the piece that moves opens the line of a piece behind it.',
    'ابحث عن هجوم مكشوف: القطعة المتحركة تفتح الخط لقطعة خلفها.',
  ],
  'chess.idea.skewer': [
    'Look for a skewer: one piece attacks a valuable piece, and another one stands behind it on the same line.',
    'ابحث عن سيخ: قطعة تهاجم قطعة ثمينة، وخلفها على الخط نفسه قطعة أخرى.',
  ],
  'chess.idea.pin': [
    'Look for a pin: a piece cannot leave its line without loss, because something more valuable stands behind it.',
    'ابحث عن تثبيت: قطعة لا يمكنها ترك خطها دون خسارة لأن خلفها ما هو أثمن منها.',
  ],
  'chess.the': ['{p} on {s}', '{p} على {s}'],
  'chess.line': ['Solution:', 'الحل:'],
  'chess.why.fork': ['Fork: {by} attacks two targets at once, {a} and {b}.', 'شوكة: {by} يهاجم هدفين معًا، {a} و{b}.'],
  'chess.why.discovered': [
    'Discovered attack: the move opens the line of {by}, which now attacks {a}.',
    'هجوم مكشوف: تفتح النقلة خط {by} فيهاجم الآن {a}.',
  ],
  'chess.why.skewer': [
    'Skewer: {by} attacks {a}, and {b} stands behind it on the same line.',
    'سيخ: {by} يهاجم {a}، وخلفه على الخط نفسه {b}.',
  ],
  'chess.why.pin': [
    'Pin: {by} holds {b} on the line, because {a} stands behind it.',
    'تثبيت: {by} يمنع {b} من ترك الخط لأن خلفه {a}.',
  ],
  'chess.why.gain': [
    'Gain in pawn units: {n}. This is material counted by a search of four half-moves (a half-move is one move by one side) and the captures after them; it says nothing about the rest of the game.',
    'المكسب بوحدة البيدق: {n}. هذا حساب للقطع ببحث عمقه أربعة أنصاف نقلات (نصف النقلة هو نقلة طرف واحد) وما يليها من أخذ، ولا يقول شيئًا عن بقية المباراة.',
  ],
  'chess.why.threat': ['The first move threatens', 'تهدد النقلة الأولى بـ'],
  'chess.why.answers': [
    'Possible replies to the first move: {n}. Each one is answered by mate:',
    'الردود الممكنة على النقلة الأولى: {n}. ولكل رد كش مات:',
  ],
  'chess.why.three': [
    'Possible replies to the first move: {n}. The search has shown that mate follows within the number of moves asked for after each of them; the line above is the longest defence.',
    'الردود الممكنة على النقلة الأولى: {n}. أثبت البحث أن كش مات يأتي ضمن عدد النقلات المطلوب بعد كل منها، والسطر أعلاه هو أطول دفاع.',
  ],
  'chess.why.check': [
    'Mate: the king on {k} is attacked by {by}. Around it:',
    'كش مات: الملك على {k} يهاجمه {by}. وحوله:',
  ],
  'chess.why.own': ['{s}: occupied by its own {p}', '{s}: تشغله قطعة من لونه، {p}'],
  'chess.why.covered': ['{s}: attacked by {by}', '{s}: يهاجمه {by}'],

  // ---------- staged hints of the cell puzzles (engines/logic/hints.ts)
  'hint.wrong': [
    'The value in the marked cell is not right. Every further step would build on it.',
    'القيمة في الخانة المحددة غير صحيحة، وكل خطوة بعدها ستُبنى عليها.',
  ],
  'hint.noStep': [
    'No short argument was found for this board. The next hint fills the marked cell without a reason.',
    'لم يُعثر على استدلال قصير لهذه اللوحة. سيملأ التلميح التالي الخانة المحددة دون تعليل.',
  ],
  'hint.filled': ['The marked cell is filled. Hints used: {n}', 'مُلئت الخانة المحددة. التلميحات المستخدمة: {n}'],
  'hint.nextWhy': ['The next hint gives the reason.', 'التلميح التالي يعرض السبب.'],
  'hint.nextValue': ['The next hint fills the cell.', 'التلميح التالي يملأ الخانة.'],
  'hint.at.row': ['Look at row {n}.', 'انظر إلى الصف {n}.'],
  'hint.at.col': ['Look at column {n}.', 'انظر إلى العمود {n}.'],
  'hint.at.diagonal': ['Look at the marked diagonal.', 'انظر إلى القطر المحدد.'],
  'hint.at.across': [
    'Look at the run across in row {n} with the sum {sum}.',
    'انظر إلى الامتداد الأفقي في الصف {n} الذي مجموعه {sum}.',
  ],
  'hint.at.down': [
    'Look at the run down in column {n} with the sum {sum}.',
    'انظر إلى الامتداد الرأسي في العمود {n} الذي مجموعه {sum}.',
  ],
  'hint.at.number': ['Look for the place of the number {v}.', 'ابحث عن مكان العدد {v}.'],
  'hint.at.column': [
    'Look at column {n} of the calculation, counted from the right.',
    'انظر إلى العمود {n} من العملية الحسابية، عدًّا من اليمين.',
  ],
  'hint.at.clue': ['Look at the clue {n} in row {r}, column {c}.', 'انظر إلى العدد {n} في الصف {r}، العمود {c}.'],
  'hint.at.clues2': [
    'Compare the clue in row {r}, column {c} with the clue in row {r2}, column {c2}.',
    'قارن العدد في الصف {r}، العمود {c} بالعدد في الصف {r2}، العمود {c2}.',
  ],
  'hint.at.total': [
    'Count the mines you have marked and compare with the total: {n}.',
    'عُدّ الألغام التي علّمتها وقارنها بالعدد الكلي: {n}.',
  ],
  'hint.at.gap': ['Look at the part of the path from {a} to {b}.', 'انظر إلى جزء المسار من {a} إلى {b}.'],
  'hint.at.lgClues': ['Read these clues again. Numbers: {n}', 'اقرأ هذه الأدلة مرة أخرى. أرقامها: {n}'],
  'hint.at.category': ['Look at the row “{cat}”.', 'انظر إلى صف «{cat}».'],
  'hint.at.sequence': [
    'Look at sequence {n}. Compare neighbouring terms: their differences, their ratios, every second term.',
    'انظر إلى المتتالية {n}. قارن الحدود المتجاورة: الفروق والنسب، ثم الحدود التي يفصل بينها حد واحد.',
  ],
  'hint.last': [
    'Only one cell there is still open, and only one value is missing.',
    'بقيت هناك خانة واحدة فارغة، وتنقص قيمة واحدة فقط.',
  ],
  'hint.cross': [
    'The row and the column of the marked cell already contain every other number.',
    'يحتوي صف الخانة المحددة وعمودها على كل الأعداد الأخرى.',
  ],
  'hint.only': [
    'One of the missing numbers fits only in the marked cell.',
    'أحد الأعداد الناقصة لا يناسب إلا الخانة المحددة.',
  ],
  'hint.onlyClues': [
    'Check which numbers its clues allow in each cell: one of the missing numbers fits only in the marked cell.',
    'تحقق من الأعداد التي تسمح بها الأدلة في كل خانة: أحد الأعداد الناقصة لا يناسب إلا الخانة المحددة.',
  ],
  'hint.signs': [
    'The chain of signs through the marked cell, with the rows and columns, leaves only one number.',
    'سلسلة الإشارات التي تمر بالخانة المحددة، مع الصفوف والأعمدة، لا تترك سوى عدد واحد.',
  ],
  'hint.cage': [
    'Cage {cage}: every way of filling it that suits the rows and columns puts the same number in the marked cell.',
    'القفص {cage}: كل طريقة لملئه تناسب الصفوف والأعمدة تضع العدد نفسه في الخانة المحددة.',
  ],
  'hint.compare': [
    'Compare its clues with those that cross them and strike out what cannot fit: one number is left for the marked cell.',
    'قارن أدلته بالأدلة المتقاطعة معها واشطب ما لا يناسب: يبقى للخانة المحددة عدد واحد.',
  ],
  'hint.runLast': [
    'One cell of the run is still open: subtract the numbers already there from {sum}.',
    'بقيت في الامتداد خانة واحدة فارغة: اطرح الأعداد الموجودة من {sum}.',
  ],
  'hint.runCross': [
    'The marked cell belongs to the sum {a} across and the sum {b} down. Only one digit is possible in both.',
    'تنتمي الخانة المحددة إلى المجموع {a} أفقيًا والمجموع {b} رأسيًا. رقم واحد فقط ممكن في كليهما.',
  ],
  'hint.magicLast': [
    'One cell of this line is still open. The numbers in it add up to {s}, and the sum must be {m}.',
    'بقيت في هذا الخط خانة واحدة فارغة. مجموع الأعداد فيه {s}، والمجموع المطلوب {m}.',
  ],
  'hint.magicPair': [
    'In the marked cell, try the numbers not used yet: only one of them keeps every line through it possible.',
    'جرّب في الخانة المحددة الأعداد التي لم تُستعمل بعد: عدد واحد منها فقط يُبقي كل خط يمر بها ممكنًا.',
  ],
  'hint.magicPlace': [
    'In every other open cell, {v} would make the sum of a line impossible.',
    'في كل خانة فارغة أخرى يجعل العدد {v} مجموع أحد الخطوط مستحيلًا.',
  ],
  'hint.column': [
    'The carry into this column is known. With the digits already found, one digit is left for the marked letter.',
    'الرقم المحمول إلى هذا العمود معروف. ومع الأرقام المعروفة يبقى للحرف المحدد رقم واحد.',
  ],
  'hint.columnMore': [
    'Compare the columns and what they carry: one digit is left for the marked letter.',
    'قارن الأعمدة وما يُحمل من عمود إلى آخر: يبقى للحرف المحدد رقم واحد.',
  ],
  'hint.line': [
    'Its clue is {clue}. The marked cell is the same in every arrangement that suits the marks made so far.',
    'دليله {clue}. الخانة المحددة هي نفسها في كل ترتيب يناسب العلامات الحالية.',
  ],
  'hint.minesDone': [
    'All mines around it are marked, so its other neighbours are safe.',
    'كل الألغام حوله معلَّمة، فالخانات الأخرى المجاورة له آمنة.',
  ],
  'hint.minesAll': [
    'It still needs as many mines as it has open neighbours, so each of them is a mine.',
    'ينقصه من الألغام بقدر ما بجواره من خانات فارغة، فكل خانة منها لغم.',
  ],
  'hint.minesTwo': [
    'The second clue still needs more mines than the first. Difference: {n}. Exactly as many open cells touch the second clue alone, so each of these is a mine, and every open cell that touches the first clue alone is safe.',
    'ينقص العددَ الثاني من الألغام أكثر مما ينقص الأول. الفرق: {n}. وعدد الخانات الفارغة التي تجاور الثاني وحده يساوي هذا الفرق بالضبط، فكل خانة منها لغم، وكل خانة فارغة تجاور الأول وحده آمنة.',
  ],
  'hint.minesSame': [
    'Both clues still need the same number of mines, and every open cell at the second also touches the first. So all of these mines lie at both, and every open cell that touches the first clue alone is safe.',
    'ينقص العددين العددُ نفسه من الألغام، وكل خانة فارغة بجوار الثاني تجاور الأول أيضًا. إذن تقع هذه الألغام كلها بجوار العددين معًا، وكل خانة فارغة تجاور الأول وحده آمنة.',
  ],
  'hint.minesTotal': [
    'Either no mine is missing any more, or exactly as many as there are open cells: that decides all of them.',
    'إما أنه لم يبقَ أي لغم، أو أن الباقي يساوي عدد الخانات الفارغة: وهذا يحسمها كلها.',
  ],
  'hint.pathNumber': [
    'Count the steps from {a} and from {b}: {x} fits in only one free cell.',
    'عُدّ الخطوات من {a} ومن {b}: لا يناسب العدد {x} إلا خانة فارغة واحدة.',
  ],
  'hint.pathCell': [
    'The marked cell can be reached by one missing number only: it is too far away for all the others.',
    'لا يصل إلى الخانة المحددة سوى عدد ناقص واحد: فهي أبعد من أن تصل إليها الأعداد الأخرى.',
  ],
  'hint.lgClues': [
    'Together with the items already placed, they leave one item for the marked cell.',
    'مع العناصر الموضوعة من قبل، لا تترك هذه الأدلة للخانة المحددة سوى عنصر واحد.',
  ],
  'hint.cw.at': [
    'Continue with {n} {dir}. Letters already right: {k} of {total}',
    'تابع مع {n} {dir}. الحروف الصحيحة حتى الآن: {k} من {total}',
  ],
  'hint.cw.wrong': ['{n} {dir}: one letter there is not right.', '{n} {dir}: فيها حرف غير صحيح.'],
  'hint.cw.letter': ['A letter is filled in. Hints used: {n}', 'أُضيف حرف. التلميحات المستخدمة: {n}'],

  // ---------- Sudoku strategies (engines/puzzles/sudoku-steps.ts)
  'sdk.path': ['Solving path', 'مسار الحل'],
  'sdk.path.intro': [
    'Every step follows from the board alone. R4C2 means row 4, column 2.',
    'كل خطوة تنتج من اللوحة وحدها. يعني R4C2 الصف 4 والعمود 2.',
  ],
  'sdk.path.step': ['Step {n} of {total}', 'الخطوة {n} من {total}'],
  'sdk.path.prev': ['Previous step', 'الخطوة السابقة'],
  'sdk.path.next': ['Next step', 'الخطوة التالية'],
  'sdk.path.skip': ['Next step that is not a single', 'الخطوة التالية التي ليست مفردًا'],
  'sdk.path.used': ['Strategies used', 'الاستراتيجيات المستخدمة'],
  'sdk.path.start': ['The puzzle at the start, with all candidates.', 'اللغز في البداية مع كل المرشّحات.'],
  'sdk.path.unsolved': [
    'The strategies of this app go no further here. Cells still open: {n}. The solution itself was found and proved by a full search.',
    'لا تصل استراتيجيات هذا التطبيق إلى أبعد من هذا. الخانات التي ما زالت فارغة: {n}. أما الحل نفسه فوُجد وأُثبت ببحث كامل.',
  ],
  'sdk.path.board': ['Board after step {n}', 'اللوحة بعد الخطوة {n}'],
  'sdk.s.naked_single': ['Naked single', 'مفرد ظاهر'],
  'sdk.s.hidden_single': ['Hidden single', 'مفرد مخفي'],
  'sdk.s.pointing': ['Pointing pair or triple (locked candidates)', 'زوج أو ثلاثي مشير (مرشّحات مقفلة)'],
  'sdk.s.claiming': ['Box-line reduction (locked candidates)', 'اختزال المربع والخط (مرشّحات مقفلة)'],
  'sdk.s.naked_pair': ['Naked pair', 'زوج ظاهر'],
  'sdk.s.hidden_pair': ['Hidden pair', 'زوج مخفي'],
  'sdk.s.naked_triple': ['Naked triple', 'ثلاثي ظاهر'],
  'sdk.s.hidden_triple': ['Hidden triple', 'ثلاثي مخفي'],
  'sdk.s.x_wing': ['X-Wing', 'نمط X-Wing'],
  'sdk.s.swordfish': ['Swordfish', 'سمكة السيف'],
  'sdk.s.xy_wing': ['XY-Wing', 'جناح XY'],
  'sdk.s.xyz_wing': ['XYZ-Wing', 'جناح XYZ'],
  'sdk.s.colouring': ['Colouring', 'التلوين'],
  'sdk.s.contradiction': ['Assume and refute', 'افتراض ثم نقض'],
  'sdk.sep': [', ', '، '],
  'sdk.u.row': ['row {n}', 'الصف {n}'],
  'sdk.u.col': ['column {n}', 'العمود {n}'],
  'sdk.u.box': ['box {n}', 'المربع {n}'],
  'sdk.at': ['Look at {x}.', 'انظر إلى {x}.'],
  'sdk.at.digit': ['Follow the digit {d}: where can it still go?', 'تتبّع الرقم {d}: أين يمكن أن يوضع؟'],
  'sdk.w.naked_single': ['{cells} has only one candidate left.', 'بقي في {cells} مرشّح واحد فقط.'],
  'sdk.w.hidden_single': ['In {u}, {d} fits only in {cells}.', 'في {u} لا يوضع {d} إلا في {cells}.'],
  'sdk.w.hidden_single.hint': [
    'In {u}, one of the missing digits fits only in one cell.',
    'في {u} رقم ناقص لا يناسب إلا خانة واحدة.',
  ],
  'sdk.w.pointing': [
    'In {u}, {d} is possible only in cells that also lie in {u2}. It must stand there, so it cannot stand elsewhere in {u2}.',
    'في {u} لا يمكن وضع {d} إلا في خانات تقع أيضًا في {u2}. فلا بد أن يكون فيها، ولا يمكن أن يكون في بقية {u2}.',
  ],
  'sdk.w.claiming': [
    'In {u}, {d} is possible only in cells that also lie in {u2}. It must stand there, so it cannot stand elsewhere in {u2}.',
    'في {u} لا يمكن وضع {d} إلا في خانات تقع أيضًا في {u2}. فلا بد أن يكون فيها، ولا يمكن أن يكون في بقية {u2}.',
  ],
  'sdk.w.naked_pair': [
    'In {u}, the cells {cells} have only the candidates {d}. They take these digits, so no other cell of {u} can.',
    'في {u} لا تحوي الخانات {cells} سوى المرشّحات {d}. فهذه الأرقام لها، ولا يمكن أن تكون في خانة أخرى من {u}.',
  ],
  'sdk.w.naked_triple': [
    'In {u}, the cells {cells} have only the candidates {d}. They take these digits, so no other cell of {u} can.',
    'في {u} لا تحوي الخانات {cells} سوى المرشّحات {d}. فهذه الأرقام لها، ولا يمكن أن تكون في خانة أخرى من {u}.',
  ],
  'sdk.w.hidden_pair': [
    'In {u}, the digits {d} are possible only in {cells}. These cells take them, so their other candidates go.',
    'في {u} لا يمكن وضع الأرقام {d} إلا في {cells}. فهذه الخانات لها، وتُحذف بقية مرشّحاتها.',
  ],
  'sdk.w.hidden_triple': [
    'In {u}, the digits {d} are possible only in {cells}. These cells take them, so their other candidates go.',
    'في {u} لا يمكن وضع الأرقام {d} إلا في {cells}. فهذه الخانات لها، وتُحذف بقية مرشّحاتها.',
  ],
  'sdk.w.x_wing': [
    'In {base}, {d} is possible only where they cross {over}. So {d} stands there in {over}, and nowhere else in them.',
    'في {base} لا يمكن وضع {d} إلا عند التقاطع مع {over}. فيكون {d} هناك في {over}، وليس في أي خانة أخرى منها.',
  ],
  'sdk.w.swordfish': [
    'In {base}, {d} is possible only where they cross {over}. So {d} stands there in {over}, and nowhere else in them.',
    'في {base} لا يمكن وضع {d} إلا عند التقاطع مع {over}. فيكون {d} هناك في {over}، وليس في أي خانة أخرى منها.',
  ],
  'sdk.w.xy_wing': [
    'Whichever of its two digits stands in {pivot}, one of {wings} becomes {z}. A cell that sees both cannot be {z}.',
    'أيًّا كان الرقم في {pivot} من مرشّحَيه، تصبح إحدى الخانتين {wings} هي {z}. فالخانة التي تراهما معًا لا تكون {z}.',
  ],
  'sdk.w.xyz_wing': [
    'Whichever of its three digits stands in {pivot}, one of the cells {pivot}, {wings} is {z}. A cell that sees all three cannot be {z}.',
    'أيًّا كان الرقم في {pivot} من مرشّحاته الثلاثة، تكون إحدى الخانات {pivot}، {wings} هي {z}. فالخانة التي تراها كلها لا تكون {z}.',
  ],
  'sdk.w.colouring': [
    'Where only two cells of a row, column or box can be {d}, exactly one of them is. Following such pairs gives two groups: A = {a} and B = {b}. One group is entirely {d}, the other not at all. A cell that sees both groups cannot be {d}.',
    'حيث لا يمكن وضع {d} إلا في خانتين من صف أو عمود أو مربع، تكون إحداهما بالضبط {d}. بتتبّع هذه الأزواج تنتج مجموعتان: A = {a} و B = {b}. إحداهما كلها {d} والأخرى ليس فيها {d}. فالخانة التي ترى المجموعتين لا تكون {d}.',
  ],
  'sdk.w.colouring.same': [
    'Where only two cells of a row, column or box can be {d}, exactly one of them is. Following such pairs gives two groups: A = {a} and B = {b}. Two cells of B lie in the same row, column or box, so B cannot be {d}.',
    'حيث لا يمكن وضع {d} إلا في خانتين من صف أو عمود أو مربع، تكون إحداهما بالضبط {d}. بتتبّع هذه الأزواج تنتج مجموعتان: A = {a} و B = {b}. في B خانتان من صف أو عمود أو مربع واحد، فلا يمكن أن تكون B هي {d}.',
  ],
  'sdk.w.contradiction': [
    'Suppose {cells} is {d}. Then this follows: {chain}. After that, {clash}. So {cells} is not {d}.',
    'افترض أن {cells} هي {d}. فينتج: {chain}. وبعد ذلك {clash}. إذن {cells} ليست {d}.',
  ],
  'sdk.w.contradiction.short': [
    'Suppose {cells} is {d}. Then {clash}. So {cells} is not {d}.',
    'افترض أن {cells} هي {d}. عندئذ {clash}. إذن {cells} ليست {d}.',
  ],
  'sdk.clash.cell': ['{c} has no candidate left', 'لا يبقى مرشّح في {c}'],
  'sdk.clash.unit': ['{d} has no place left in {u}', 'لا يبقى مكان للرقم {d} في {u}'],
  'sdk.removed': ['Candidates removed: {s}', 'المرشّحات المحذوفة: {s}'],
  'sdk.more': ['Steps before the next digit: {n}', 'خطوات قبل الرقم التالي: {n}'],
  'sdk.placed': ['Placed: {s}', 'وُضع: {s}'],
  // ---------- daily puzzle pack (F07)
  'pack.intro': [
    'A few puzzles of different types. The date and the choices below decide which: the same date with the same choices gives the same puzzles on every device. They are made here, without a download.',
    'بضعة ألغاز من أنواع مختلفة يحددها التاريخ والخيارات أدناه: التاريخ نفسه مع الخيارات نفسها يعطي الألغاز نفسها على كل جهاز، وتُنشأ هنا دون تنزيل.',
  ],
  'pack.today': ['Today’s pack', 'حزمة اليوم'],
  'pack.day': ['Pack of {d}', 'حزمة {d}'],
  'pack.size': ['Puzzles', 'عدد الألغاز'],
  'pack.band.easy': ['Easy', 'سهل'],
  'pack.band.medium': ['Medium', 'متوسط'],
  'pack.band.hard': ['Hard', 'صعب'],
  'pack.choose': [
    'You can change these choices until you start the first puzzle of the day.',
    'يمكنك تغيير هذه الخيارات إلى أن تبدأ أول لغز في اليوم.',
  ],
  'pack.fixed': [
    'The pack of this day has been started, so its choices stay as they are.',
    'بدأت حزمة هذا اليوم، لذلك تبقى خياراتها كما هي.',
  ],
  'pack.progress': ['Finished: {n} of {total}', 'المنجز: {n} من {total}'],
  'pack.start': ['Play', 'العب'],
  'pack.playing': ['Open below', 'مفتوح أدناه'],
  'pack.startHere': ['Start here', 'ابدأ هنا'],
  'pack.away': [
    'Begun on another device; its board is not stored on this one.',
    'بدأ على جهاز آخر، ولوحته غير محفوظة على هذا الجهاز.',
  ],
  'pack.alone': ['Solved without help: {n}', 'المحلول دون مساعدة: {n}'],
  'pack.hints': ['Hints: {n}', 'التلميحات: {n}'],
  'pack.complete': [
    'The pack is finished. Each puzzle is recorded once; you find them in',
    'اكتملت الحزمة. يُسجَّل كل لغز مرة واحدة، وتجد الألغاز في',
  ],
  'pack.advice.unsolved': [
    'Suggestion: {kind}, level {n}. It went least well today, so this is one level lower.',
    'اقتراح: {kind}، المستوى {n}. كان الأصعب عليك اليوم، لذلك هذا أقل بمستوى واحد.',
  ],
  'pack.advice.assisted': [
    'Suggestion: {kind}, level {n}. It needed the most hints today, so this is one level lower.',
    'اقتراح: {kind}، المستوى {n}. احتاج أكثر التلميحات اليوم، لذلك هذا أقل بمستوى واحد.',
  ],
  'pack.advice.stepUp': [
    'Suggestion: {kind}, level {n}. You solved the whole pack without help, so this is one level higher.',
    'اقتراح: {kind}، المستوى {n}. حللت الحزمة كلها دون مساعدة، لذلك هذا أعلى بمستوى واحد.',
  ],
  // the suggestion stays between level 1 and level 5
  'pack.advice.unsolved.limit': [
    'Suggestion: {kind}, level {n}. It went least well today, and this is already the lowest level.',
    'اقتراح: {kind}، المستوى {n}. كان الأصعب عليك اليوم، وهذا أدنى مستوى.',
  ],
  'pack.advice.assisted.limit': [
    'Suggestion: {kind}, level {n}. It needed the most hints today, and this is already the lowest level.',
    'اقتراح: {kind}، المستوى {n}. احتاج أكثر التلميحات اليوم، وهذا أدنى مستوى.',
  ],
  'pack.advice.stepUp.limit': [
    'Suggestion: {kind}, level {n}. You solved the whole pack without help, and this is already the highest level.',
    'اقتراح: {kind}، المستوى {n}. حللت الحزمة كلها دون مساعدة، وهذا أعلى مستوى.',
  ],
  'pack.advice.go': ['Practise', 'تدرّب'],
  'pack.week': ['Last seven days', 'آخر سبعة أيام'],
  'pack.note': [
    'You can still play the pack of a past day; its results count on the day you play. All 22 puzzle types come up: within five days in packs of five puzzles, within nine in packs of three.',
    'يمكنك لعب حزمة يوم سابق، وتُحسب نتائجها في يوم اللعب. تظهر أنواع الألغاز الـ 22 كلها: خلال خمسة أيام في الحزم ذات الألغاز الخمسة، وخلال تسعة أيام في الحزم ذات الألغاز الثلاثة.',
  ],
  // ---------- puzzle editor (F08)
  'ed.intro': [
    'Make your own puzzles, have them checked, and play or print them. They stay on this device.',
    'اصنع ألغازك، ودع التطبيق يفحصها، ثم العبها أو اطبعها. تبقى على هذا الجهاز.',
  ],
  'ed.new': ['New puzzle', 'لغز جديد'],
  'ed.type': ['Type', 'النوع'],
  'ed.start': ['Start', 'ابدأ'],
  'ed.mine': ['Your puzzles', 'ألغازك'],
  'ed.none': ['You have not made a puzzle yet.', 'لم تصنع أي لغز بعد.'],
  'ed.draft': ['Draft', 'مسودة'],
  'ed.own': ['your own puzzle', 'لغز من صنعك'],
  'ed.play': ['Play', 'العب'],
  'ed.edit': ['Edit', 'تعديل'],
  'ed.back': ['Back to your puzzles', 'العودة إلى ألغازك'],
  'ed.replace': [
    '“{name}” is still being made and is not saved. Editing this puzzle discards it.',
    'اللغز «{name}» قيد الإعداد ولم يُحفظ. تعديل هذا اللغز يحذفه.',
  ],
  'ed.local': [
    'Your puzzles are kept on this device only and are not synchronised. Their results appear in Results History, but not in your statistics, because you know the solution.',
    'تُحفظ ألغازك على هذا الجهاز فقط ولا تُزامَن. تظهر نتائجها في سجل النتائج دون أن تدخل في إحصاءاتك، لأنك تعرف الحل.',
  ],
  'ed.results': [
    'The result appears in Results History, but not in your statistics.',
    'تظهر النتيجة في سجل النتائج، لكنها لا تدخل في إحصاءاتك.',
  ],
  'ed.title': ['Title', 'العنوان'],
  'ed.size': ['Size', 'الحجم'],
  'ed.board': ['Board to fill in', 'لوحة التعبئة'],
  'ed.digits': ['Digits', 'الأرقام'],
  'ed.erase': ['Erase', 'امسح'],
  'ed.empty': ['empty', 'فارغة'],
  'ed.shaded': ['shaded', 'مظللة'],
  'ed.sign.right': ['Sign to the right-hand cell', 'الإشارة مع الخانة على اليمين'],
  'ed.sign.below': ['Sign to the cell below', 'الإشارة مع الخانة أسفلها'],
  'ed.sign.none': ['none', 'لا شيء'],
  'ed.sign.less': ['this cell is smaller', 'هذه الخانة أصغر'],
  'ed.sign.more': ['this cell is larger', 'هذه الخانة أكبر'],
  'ed.cry.op': ['Operation', 'العملية'],
  'ed.cry.number': ['Number {n}, in letters', 'العدد {n} بالحروف'],
  'ed.cry.result': ['Result, in letters', 'الناتج بالحروف'],
  'ed.cry.more': ['Add a number', 'أضف عددًا'],
  'ed.cry.less': ['Remove a number', 'احذف عددًا'],
  'ed.cry.known': ['Digits given in advance', 'أرقام معطاة مسبقًا'],
  'ed.word': ['Word', 'الكلمة'],
  'ed.clue': ['Clue', 'دليل الكلمة'],
  'ed.clueOptional': ['Clue (optional)', 'دليل الكلمة (اختياري)'],
  'ed.addWord': ['Add a word', 'أضف كلمة'],
  'ed.removeWord': ['Remove word {n}', 'احذف الكلمة {n}'],
  'ed.wordLines': ['Words, one on each line', 'الكلمات، كلمة في كل سطر'],
  'ed.crg.level': ['Level: how many letters are given', 'المستوى: عدد الحروف المعطاة'],
  'ed.crg.text': ['Sentence', 'الجملة'],
  'ed.check': ['Check', 'افحص'],
  'ed.checking': ['Checking the puzzle…', 'يجري فحص اللغز…'],
  'ed.save': ['Save', 'احفظ'],
  'ed.showSolution': ['Show the solution', 'أظهر الحل'],
  'ed.hideSolution': ['Hide the solution', 'أخفِ الحل'],
  'ed.solution': ['Solution', 'الحل'],
  'ed.saved.ready': ['Saved on this device.', 'حُفظ على هذا الجهاز.'],
  'ed.saved.draft': [
    'Saved as a draft. It can be played once the check accepts it.',
    'حُفظ مسودةً. يمكن لعبه عندما يقبله الفحص.',
  ],
  'ed.full': [
    'You have {n} puzzles, the most that can be kept. Delete one first.',
    'لديك {n} لغز، وهو الحد الأقصى. احذف واحدًا أولًا.',
  ],
  'ed.print': ['PDF', 'PDF'],
  'ed.printFailed': ['The PDF could not be made.', 'تعذّر إنشاء ملف PDF.'],
  'ed.printMissing': [
    'The print font does not contain these characters; the PDF shows an empty box for each:',
    'لا يحتوي خط الطباعة على هذه الرموز، ويظهر مكان كل منها مربع فارغ في ملف PDF:',
  ],
  'pdf.fontOffline': [
    'A print font is not on this device yet and could not be loaded, because there is no connection. The fonts are kept once this page has been opened online.',
    'أحد خطوط الطباعة غير محفوظ على هذا الجهاز بعد، وتعذّر تحميله لعدم وجود اتصال. تُحفظ الخطوط بعد فتح هذه الصفحة مرة مع وجود اتصال.',
  ],
  'wb.fewer': [
    '{name}: {n} per page instead of {m}, because one of the puzzles needs more room.',
    '{name}: {n} في الصفحة بدلًا من {m}، لأن أحد الألغاز يحتاج إلى مساحة أكبر.',
  ],
  'ed.gone': ['This puzzle is no longer on this device.', 'لم يعد هذا اللغز على هذا الجهاز.'],
  'ed.invalid': [
    'This puzzle does not pass the check any more. Open it for editing to see why.',
    'لم يعد هذا اللغز يجتاز الفحص. افتحه للتعديل لترى السبب.',
  ],
  'ed.older': [
    'You changed this puzzle after you started playing it. The unfinished attempt belongs to the earlier version.',
    'عدّلت هذا اللغز بعد أن بدأت حله. المحاولة غير المكتملة تخص النسخة السابقة.',
  ],
  'ed.timeout': [
    'The check did not finish within {n} seconds. Add more clues, then check again.',
    'لم ينتهِ الفحص خلال {n} ثانية. أضف معطيات أكثر ثم افحص من جديد.',
  ],
  'ed.failed': ['The check could not run. Please try again.', 'تعذّر إجراء الفحص. حاول مرة أخرى.'],
  'ed.how.sudoku': [
    'Enter the digits that are given at the start. The check accepts the board only if it has exactly one solution.',
    'أدخل الأرقام المعطاة في البداية. لا يقبل الفحص اللوحة إلا إذا كان لها حل واحد بالضبط.',
  ],
  'ed.how.nonogram': [
    'Draw the picture. The numbers beside the rows and columns follow from it, and the check makes sure that they allow no other picture.',
    'ارسم الصورة. تنتج منها الأعداد بجانب الصفوف والأعمدة، ويتأكد الفحص من أنها لا تسمح بصورة أخرى.',
  ],
  'ed.how.futoshiki': [
    'Enter digits and set signs between neighbouring cells. The check accepts the board only if it has exactly one solution.',
    'أدخل أرقامًا وضع إشارات بين الخانات المتجاورة. لا يقبل الفحص اللوحة إلا إذا كان لها حل واحد بالضبط.',
  ],
  'ed.how.cryptarithm': [
    'Write a sum or a difference in letters A–Z, with at most ten different letters. Every letter stands for a different digit. Digits given in advance can make the solution unique.',
    'اكتب عملية جمع أو طرح بالحروف A–Z، بعشرة حروف مختلفة على الأكثر. يمثل كل حرف رقمًا مختلفًا. يمكن للأرقام المعطاة مسبقًا أن تجعل الحل وحيدًا.',
  ],
  'ed.how.crossword': [
    'Enter words with clues; the app arranges them so that they cross. It checks the grid, but whether a clue fits its word is for you to decide.',
    'أدخل كلمات مع أدلتها، فيرتبها التطبيق متقاطعة. يفحص التطبيق الشبكة، أما ملاءمة الدليل للكلمة فأنت من يقررها.',
  ],
  'ed.how.wordsearch': [
    'Enter words; the app hides them among other letters and checks that each one appears exactly once.',
    'أدخل كلمات، فيخفيها التطبيق بين حروف أخرى ويتأكد من أن كل واحدة تظهر مرة واحدة بالضبط.',
  ],
  'ed.how.cryptogram': [
    'Write a sentence. The app replaces its letters and gives as many as are needed so that no other sentence of known words fits.',
    'اكتب جملة. يستبدل التطبيق حروفها ويعطي منها ما يلزم حتى لا تناسبها جملة أخرى من الكلمات المعروفة.',
  ],
  'ed.how.anagram': [
    'Enter words; the app mixes their letters. Other words of its word list with the same letters are accepted as answers too.',
    'أدخل كلمات، فيخلط التطبيق حروفها. وتُقبل أيضًا الكلمات الأخرى من قائمة كلماته إذا كانت من الحروف نفسها.',
  ],
  'ed.verdict.solver': ['Valid: exactly one solution.', 'صحيح: حل واحد بالضبط.'],
  'ed.verdict.reading': [
    'Valid: only one sentence of known words fits.',
    'صحيح: لا تناسبه إلا جملة واحدة من الكلمات المعروفة.',
  ],
  'ed.verdict.layout': ['Valid: the grid has been built and checked.', 'صحيح: بُنيت الشبكة وفُحصت.'],
  'ed.verdict.placed': [
    'Valid: every word appears exactly once in the grid.',
    'صحيح: تظهر كل كلمة مرة واحدة بالضبط في الشبكة.',
  ],
  'ed.verdict.letters': ['Valid: the letters have been mixed.', 'صحيح: خُلطت الحروف.'],
  'ed.verdict.several': ['More than one solution.', 'أكثر من حل واحد.'],
  'ed.verdict.none': ['Not possible.', 'غير ممكن.'],
  'ed.verdict.input': ['Something is missing.', 'هناك شيء ناقص.'],
  'ed.ok.level': ['Level {n}.', 'المستوى {n}.'],
  'ed.ok.given': ['Letters given: {n} of {total}.', 'الحروف المعطاة: {n} من {total}.'],
  'ed.ok.also': ['Also accepted: {s}.', 'تُقبل أيضًا: {s}.'],
  'ed.no.empty': ['The board is still empty.', 'ما زالت اللوحة فارغة.'],
  'ed.no.full': ['Nothing is left to find.', 'لم يبقَ شيء للبحث عنه.'],
  'ed.no.digits': ['Only the digits 1 to {n} are allowed.', 'يُسمح بالأرقام من 1 إلى {n} فقط.'],
  'ed.no.clash': [
    'The {d} in {c} stands twice in a row, column or box.',
    'الرقم {d} في {c} مكرر في صف أو عمود أو مربع.',
  ],
  'ed.no.solution': ['The entries contradict each other, so there is no solution.', 'المعطيات متناقضة، فلا يوجد حل.'],
  'ed.no.several': ['{c} can be {a} or {b}. Give one more digit.', 'يمكن أن تكون {c} هي {a} أو {b}. أضف رقمًا آخر.'],
  'ed.no.letter': [
    '{s} can be {a} or {b}. Give one more digit in advance.',
    'يمكن أن يكون {s} هو {a} أو {b}. أعطِ رقمًا آخر مسبقًا.',
  ],
  'ed.no.picture': [
    'The numbers also allow a picture in which {c} is different. Change the picture there.',
    'تسمح الأعداد بصورة أخرى تختلف فيها {c}. غيّر الصورة هناك.',
  ],
  'ed.no.signs': ['Set at least one sign between two cells.', 'ضع إشارة واحدة على الأقل بين خانتين.'],
  'ed.no.terms': [
    'Write two to four numbers and their result; a difference has exactly two numbers.',
    'اكتب من عددين إلى أربعة أعداد مع الناتج، وللطرح عددان بالضبط.',
  ],
  'ed.no.latin': [
    '“{s}”: use the letters A to Z only, at most eight.',
    '«{s}»: استعمل الحروف A إلى Z فقط، وثمانية على الأكثر.',
  ],
  'ed.no.letters': [
    'There are {n} different letters, but only ten digits.',
    'عدد الحروف المختلفة {n}، لكن الأرقام عشرة فقط.',
  ],
  'ed.no.known': [
    '“{s}” cannot be read. Write a letter of the puzzle and its digit, such as A=1.',
    'لا يمكن قراءة «{s}». اكتب حرفًا من اللغز ورقمه، مثل A=1.',
  ],
  'ed.no.knownTwice': [
    '“{s}” does not fit the digits before it: a letter has one digit, and two letters never have the same one.',
    '«{s}» لا يتفق مع الأرقام التي قبله: للحرف رقم واحد، ولا يكون لحرفين الرقم نفسه.',
  ],
  'ed.no.zero': [
    '{s} is the first digit of a number, so it cannot be 0.',
    '{s} هو الرقم الأول في أحد الأعداد، فلا يمكن أن يكون 0.',
  ],
  'ed.no.words': [
    'These cannot be used in this language: {s}. A word needs 3 to 15 letters.',
    'لا يمكن استعمال هذه في هذه اللغة: {s}. تتكون الكلمة من 3 إلى 15 حرفًا.',
  ],
  'ed.no.single': [
    'Only single words can be mixed, without a space or a hyphen: {s}.',
    'لا تُخلط إلا حروف كلمة واحدة دون مسافة أو شرطة: {s}.',
  ],
  'ed.no.signsText': [
    'These characters do not belong to the language of the puzzle: {s}.',
    'هذه الرموز ليست من لغة اللغز: {s}.',
  ],
  'ed.no.twice': ['Entered twice: {s}.', 'أُدخلت مرتين: {s}.'],
  'ed.no.count': ['Enter {a} to {b} words.', 'عدد الكلمات المطلوب: من {a} إلى {b}.'],
  'ed.no.clue': ['A clue is missing for: {s}.', 'ينقص دليل لـ: {s}.'],
  'ed.no.cross': [
    'No arrangement was found in which these cross the others: {s}. Try words that share more letters.',
    'لم يُعثر على ترتيب تتقاطع فيه هذه مع البقية: {s}. جرّب كلمات فيها حروف مشتركة أكثر.',
  ],
  'ed.no.long': ['Too long for this size and difficulty: {s}.', 'أطول من أن تناسب هذا الحجم وهذه الصعوبة: {s}.'],
  'ed.no.place': [
    'No place was found for: {s}. Choose a larger size or fewer words.',
    'لم يُعثر على مكان لـ: {s}. اختر حجمًا أكبر أو كلمات أقل.',
  ],
  'ed.no.mirror': [
    'These read the same in both directions, so each would stand in the grid twice: {s}. Leave them out.',
    'تُقرأ هذه بالصورة نفسها من الاتجاهين، فتظهر كل منها في الشبكة مرتين: {s}. احذفها.',
  ],
  'ed.no.nested': [
    'One of these stands inside the other, forwards or backwards, so it would appear twice: {s}. Leave one out.',
    'إحدى هاتين الكلمتين داخل الأخرى، من أولها أو معكوسة، فتظهر مرتين: {s}. احذف إحداهما.',
  ],
  'ed.no.text': [
    'Write a sentence of at least three words and {n} letters.',
    'اكتب جملة من ثلاث كلمات و{n} حرفًا على الأقل.',
  ],
  'ed.no.longText': ['The sentence may have at most {n} characters.', 'يمكن أن تحوي الجملة {n} رمزًا على الأكثر.'],
  'ed.no.reading': [
    'Even with most letters given, other sentences fit. Write a longer sentence.',
    'تناسبه جمل أخرى حتى مع إعطاء معظم الحروف. اكتب جملة أطول.',
  ],
  'ed.no.mix': ['The letters of these words allow no other order: {s}.', 'لا تسمح حروف هذه الكلمات بترتيب آخر: {s}.'],
  'ed.matrix': ['What each type can do', 'ما يتيحه كل نوع'],
  'ed.matrix.type': ['Type', 'النوع'],
  'ed.matrix.editor': ['Editor', 'المحرر'],
  'ed.matrix.how': ['How it is checked, or why there is no editor', 'كيف يُفحص، أو لماذا لا يوجد محرر'],
  'ed.matrix.print': ['Printing', 'الطباعة'],
  'ed.yes': ['Yes', 'نعم'],
  'ed.no': ['No', 'لا'],
  'ed.screenOnly': ['Screen only', 'على الشاشة فقط'],
  'ed.proof.solver': [
    'A solver searches for every solution; exactly one is required.',
    'يبحث برنامج حل عن كل الحلول، والمطلوب حل واحد بالضبط.',
  ],
  'ed.proof.layout': [
    'The structure of the grid is checked. Clues are not checked: that is up to you.',
    'تُفحص بنية الشبكة. أما الأدلة فلا تُفحص، وهي مسؤوليتك.',
  ],
  'ed.proof.placed': [
    'A search through the finished grid confirms that every word appears exactly once.',
    'يؤكد البحث في الشبكة المكتملة أن كل كلمة تظهر مرة واحدة بالضبط.',
  ],
  'ed.proof.reading': [
    'Only one sentence may fit, among the words the app knows and the words of your text.',
    'يجب ألا تناسب إلا جملة واحدة من الكلمات التي يعرفها التطبيق وكلمات نصك.',
  ],
  'ed.proof.letters': [
    'Other words of the app’s word list with the same letters are accepted too.',
    'تُقبل أيضًا الكلمات الأخرى من قائمة كلمات التطبيق إذا كانت من الحروف نفسها.',
  ],
  'ed.why.shape': [
    'It needs a tool for drawing its regions or categories, which does not exist yet.',
    'يحتاج إلى أداة لرسم مناطقه أو فئاته، وهي غير متوفرة بعد.',
  ],
  'ed.why.search': [
    'Checking an arbitrary board reliably can take too long in a browser.',
    'قد يستغرق فحص لوحة يضعها المستخدم فحصًا موثوقًا وقتًا طويلًا في المتصفح.',
  ],
  'ed.why.rule': [
    'Whether a sequence allows only one rule cannot be proved.',
    'لا يمكن إثبات أن المتتالية لا تسمح إلا بقاعدة واحدة.',
  ],
  'ed.why.nothing': [
    'There is little to design; the options of the puzzle page cover it.',
    'لا يوجد ما يُصمَّم فيه تقريبًا، وتكفيه خيارات صفحة الألغاز.',
  ],
};
export const PUZZLE_STRINGS = {
  en: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[0]])),
  ar: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[1]])),
};
addStrings(PUZZLE_STRINGS);
