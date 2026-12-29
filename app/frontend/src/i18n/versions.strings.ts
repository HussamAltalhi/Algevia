// Texts of Algevia 4.0 Release Z (G06, D-89): one unfinished puzzle on several devices. Loaded with the puzzles, the resume
// lists and the sync card.
import { addStrings } from './strings.ts';

const T: Record<string, [en: string, ar: string]> = {
  // ---------- the state beside a puzzle
  'version.state.pending': ['waiting to be synchronised', 'بانتظار المزامنة'],
  'version.state.synced': ['synchronised', 'تمت المزامنة'],
  'version.state.newer': ['newer on another device', 'أحدث على جهاز آخر'],
  'version.state.conflict': ['two versions: choose one', 'نسختان: اختر واحدة'],
  'version.state.ended': ['ended on another device', 'انتهت على جهاز آخر'],
  'version.state.failed': ['cannot be synchronised', 'لا يمكن مزامنتها'],
  // ---------- the choice
  'version.title.newer': ['You continued this puzzle on another device', 'تابعتَ هذه اللعبة على جهاز آخر'],
  'version.title.conflict': ['You continued this puzzle on two devices', 'تابعتَ هذه اللعبة على جهازين'],
  'version.title.ended': ['This puzzle ended on another device', 'انتهت هذه اللعبة على جهاز آخر'],
  'version.text.newer': [
    'Go on from there, or stay with this version: the other one is then kept for 30 days in My Workspace.',
    'تابع من هناك، أو ابقَ مع هذه النسخة: تُحفظ الأخرى عندئذ 30 يومًا في مساحة عملي.',
  ],
  'version.text.conflict': [
    'Choose the version to go on with. The other one is kept for 30 days in My Workspace.',
    'اختر النسخة التي تتابعها. تُحفظ الأخرى 30 يومًا في مساحة عملي.',
  ],
  'version.text.ended': [
    'It cannot go on here. Progress that only this device has is kept for 30 days in My Workspace.',
    'لا يمكن متابعتها هنا. يُحفظ التقدم الموجود على هذا الجهاز وحده 30 يومًا في مساحة عملي.',
  ],
  'version.mine': ['This device', 'هذا الجهاز'],
  'version.theirs': ['Other device', 'الجهاز الآخر'],
  'version.progress': ['Progress', 'التقدم'],
  'version.time': ['Active time', 'وقت اللعب'],
  'version.hints': ['Hints used', 'التلميحات المستعملة'],
  'version.played': ['Last played', 'آخر لعب'],
  'version.take': ['Go on with the newer version', 'تابع النسخة الأحدث'],
  'version.stay': ['Stay with this version', 'ابقَ مع هذه النسخة'],
  'version.keepMine': ['Go on with this device’s version', 'تابع نسخة هذا الجهاز'],
  'version.keepTheirs': ['Go on with the other version', 'تابع النسخة الأخرى'],
  'version.close': ['Close this puzzle', 'أغلق هذه اللعبة'],
  'resume.problem.open': [
    'This puzzle is open in another tab. Close it there first.',
    'هذه اللعبة مفتوحة في علامة تبويب أخرى. أغلقها هناك أولًا.',
  ],
  'version.error': [
    'This did not work and nothing was changed. Please try again.',
    'لم ينجح ذلك ولم يتغيّر شيء. حاول مرة أخرى.',
  ],
  // ---------- My Workspace
  'version.discardConfirm': [
    'Discard this unfinished puzzle? Its saved progress is removed from this device and from your account, and your other devices no longer offer it. Your history keeps it as abandoned.',
    'تجاهل هذه اللعبة غير المكتملة؟ يُحذف تقدمها المحفوظ من هذا الجهاز ومن حسابك، ولا تعرضها أجهزتك الأخرى بعد ذلك. ويحتفظ سجلك بها متروكة.',
  ],
  'version.kept': ['Versions you did not continue', 'نسخ لم تتابعها'],
  'version.keptNote': [
    'They are kept on this device for 30 days. Opening one starts a new attempt at the same puzzle.',
    'تُحفظ على هذا الجهاز 30 يومًا. فتح إحداها يبدأ محاولة جديدة للعبة نفسها.',
  ],
  'version.why.choice': ['you chose the other version', 'اخترتَ النسخة الأخرى'],
  'version.why.ended': ['the puzzle ended on another device', 'انتهت اللعبة على جهاز آخر'],
  'version.why.restart': ['this device had already closed the puzzle', 'كانت اللعبة قد أُغلقت على هذا الجهاز'],
  'version.openKept': ['Open as a new attempt', 'افتحها محاولةً جديدة'],
  'version.delete': ['Delete', 'احذف'],
  'version.deleteConfirm': ['Delete this version for good?', 'أتحذف هذه النسخة نهائيًا؟'],
  'version.unreadable': [
    'Unfinished puzzles in your account that a newer version of Algevia saved: {n}. Reload the page to update.',
    'ألعاب غير مكتملة في حسابك حفظها إصدار أحدث من Algevia: {n}. أعد تحميل الصفحة للتحديث.',
  ],
  // ---------- the sync card
  'sync.also': ['Also synchronised, if you choose it', 'يُزامَن أيضًا إن اخترته'],
  'sync.what.results': [
    'Learning results: practice, tests and finished puzzles',
    'نتائج التعلّم: التدريب والاختبارات والألعاب المنتهية',
  ],
  'sync.what.items': [
    'My workspace: review marks, goals and study plan, settings of Smart Practice and tests, collections, notes and test templates',
    'مساحة عملي: علامات المراجعة والأهداف وخطة الدراسة وإعدادات التدريب الذكي والاختبارات والمجموعات والملاحظات وقوالب الاختبارات',
  ],
  'sync.what.puzzles': [
    'Unfinished puzzles, to continue them on your other devices',
    'الألعاب غير المكتملة، لمتابعتها على أجهزتك الأخرى',
  ],
  'sync.what.learning': [
    'Learning progress: lessons, flashcards, diagnostics, revision sessions and bookmarks',
    'تقدّم التعلّم: الدروس وبطاقات المراجعة والتشخيص وجلسات المراجعة والإشارات المرجعية',
  ],
  'sync.here': ['on this device: {n}', 'على هذا الجهاز: {n}'],
  'sync.deleteKept': [
    'Puzzle versions you did not continue are deleted with it: {n}.',
    'وتُحذف معها نسخ الألعاب التي لم تتابعها: {n}.',
  ],
  'sync.puzzlesChoose': [
    'Unfinished puzzles with two versions: {n}. Choose in My Workspace.',
    'ألعاب غير مكتملة لها نسختان: {n}. اختر في مساحة عملي.',
  ],
  'sync.entity.practice_session': ['A learning result', 'نتيجة تعلّم'],
  'sync.entity.personal_item': ['An item of my workspace', 'عنصر من مساحة عملي'],
  'sync.entity.learning_item': ['A record of learning progress', 'سجل من تقدّم التعلّم'],
  'sync.why.too_large': ['larger than the account accepts', 'أكبر مما يقبله الحساب'],
};
const pick = (i: 0 | 1) => Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[i]]));
export const VERSION_STRINGS = { en: pick(0), ar: pick(1) };
addStrings(VERSION_STRINGS);
