// Algevia 4.0 Release Z (G09): the configurable Home. Loaded with it, not with the first screen of the other pages.
import { addStrings } from './strings.ts';

const T: Record<string, [en: string, ar: string]> = {
  'home.lessons': ['Recommended lessons', 'دروس مقترحة'],
  'home.lessons.path': ['Path: {name}', 'المسار: {name}'],
  'home.lessons.none': [
    'No new lesson is left in the learning paths of your study plan.',
    'لم يبق درس جديد في مسارات خطة دراستك.',
  ],
  'home.results': ['Recent results', 'أحدث النتائج'],
  'home.concepts': ['Concept mastery', 'إتقان المفاهيم'],
  'home.presets': ['Ready-made arrangements', 'ترتيبات جاهزة'],
  'home.preset.standard': ['Standard', 'الأساسي'],
  'home.preset.learning': ['Learning', 'التعلّم'],
  'home.preset.puzzles': ['Puzzles', 'الألغاز'],
  'home.preset.short': ['Short', 'المختصر'],
  'home.mine': ['Back to my arrangement', 'العودة إلى ترتيبي'],
  'home.empty': ['Every part of this page is hidden.', 'كل أجزاء هذه الصفحة مخفية.'],
  'day.next': ['Next: {d}', 'التالية: {d}'],
  'day.week': ['In the next 7 days: {n}', 'خلال الأيام السبعة القادمة: {n}'],
  'home.goalsNone': ['No goals are set.', 'لم تحدد أهدافًا بعد.'],
  'home.unread': [
    'Not every dataset could be read. The numbers appear when there is a connection.',
    'تعذّرت قراءة بعض مجموعات البيانات. تظهر الأعداد عند توفّر الاتصال.',
  ],
  'home.puzzles.all': ['All unfinished puzzles ({n})', 'كل الألغاز غير المكتملة ({n})'],
};
addStrings({
  en: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[0]])),
  ar: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[1]])),
});
