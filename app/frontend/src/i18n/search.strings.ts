// Texts of the search (Algevia 4.0 Release Z, G01), loaded with it.
import { addStrings } from './strings.ts';

const T: Record<string, [en: string, ar: string]> = {
  'search.hint': [
    'Lesson, concept, formula, exercise, tool, puzzle, note or result',
    'درس أو مفهوم أو قانون أو تمرين أو أداة أو لغز أو ملاحظة أو نتيجة',
  ],
  'search.results': ['Results', 'النتائج'],
  'search.count': ['Results: {n}', 'النتائج: {n}'],
  'search.more': ['Show all {n}', 'أظهر الكل ({n})'],
  'search.none': ['Nothing found.', 'لا توجد نتائج.'],
  'search.near': ['Nothing matches exactly. Similar:', 'لا يوجد تطابق تام. نتائج مشابهة:'],
  'search.missing.names': [
    'Concepts, terms and formulas are not on this device yet. Search once with a connection to keep their names.',
    'المفاهيم والمصطلحات والقوانين ليست على هذا الجهاز بعد. ابحث مرة واحدة مع اتصال لتُحفظ أسماؤها.',
  ],
  'search.missing.content': ['Lessons cannot be searched right now.', 'لا يمكن البحث في الدروس الآن.'],
  'search.kind.page': ['Page', 'صفحة'],
  'search.kind.domain': ['Domain', 'مجال'],
  'search.kind.subject': ['Subject', 'موضوع'],
  'search.kind.guide': ['Study guide', 'دليل دراسة'],
  'search.kind.lesson': ['Lesson', 'درس'],
  'search.kind.path': ['Learning path', 'مسار تعليمي'],
  'search.kind.concept': ['Concept', 'مفهوم'],
  'search.kind.formula': ['Formula', 'قانون'],
  'search.kind.term': ['Term', 'مصطلح'],
  'search.kind.exercises': ['Exercises', 'تمارين'],
  'search.kind.lab': ['Laboratory', 'مختبر'],
  'search.kind.tool': ['Tool', 'أداة'],
  'search.kind.puzzle': ['Puzzle', 'لغز'],
  'search.kind.own': ['My puzzle', 'لغز من إعدادي'],
  'search.kind.note': ['My note', 'ملاحظة لي'],
  'search.kind.collection': ['My collection', 'مجموعة لي'],
  'search.kind.template': ['My test template', 'قالب اختبار لي'],
  'search.kind.goal': ['My goal', 'هدف لي'],
  'search.kind.favorite': ['Favourite exercise', 'تمرين مفضل'],
  'search.kind.result': ['My result', 'نتيجة لي'],
};
addStrings({
  en: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[0]])),
  ar: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[1]])),
});
