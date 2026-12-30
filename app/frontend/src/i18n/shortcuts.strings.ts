// Texts of the keyboard shortcuts (Algevia 4.0 Release Z, G08): sc.<group>.<shortcut>, as in ui/shortcuts.ts.
import { addStrings } from './strings.ts';

const T: Record<string, [en: string, ar: string]> = {
  'sc.title': ['Keyboard shortcuts', 'اختصارات لوحة المفاتيح'],
  'sc.app': ['Everywhere', 'في كل مكان'],
  'sc.go': ['Open a page', 'فتح صفحة'],
  'sc.reading': ['In a lesson', 'في الدرس'],
  'sc.practice': ['In the exercises', 'في التمارين'],
  'sc.app.search': ['Search', 'البحث'],
  'sc.app.help': ['This list', 'هذه القائمة'],
  'sc.app.focus': ['Focus mode on or off', 'تشغيل وضع التركيز أو إيقافه'],
  'sc.app.leave': ['Leave focus mode', 'الخروج من وضع التركيز'],
  'sc.app.typography': ['Typography', 'الخطوط'],
  'sc.reading.next': ['Next lesson', 'الدرس التالي'],
  'sc.reading.previous': ['Previous lesson', 'الدرس السابق'],
  'sc.reading.bookmark': ['Set or remove the bookmark', 'وضع الإشارة المرجعية أو إزالتها'],
  'sc.practice.showAll': ['Show all answers', 'إظهار كل الإجابات'],
  'sc.practice.hideAll': ['Hide all answers', 'إخفاء كل الإجابات'],
  'sc.practice.expandAll': ['Expand all solutions', 'توسيع كل الحلول'],
  'sc.practice.collapseAll': ['Collapse all solutions', 'طي كل الحلول'],
  'sc.practice.newBatch': ['New batch', 'دفعة جديدة'],
  'sc.practice.copySelected': ['Copy selected exercises', 'نسخ التمارين المحددة'],
  'sc.practice.forward': ['Next exercise (view “Single exercise”)', 'التمرين التالي (عرض «تمرين واحد»)'],
  'sc.practice.back': ['Previous exercise (view “Single exercise”)', 'التمرين السابق (عرض «تمرين واحد»)'],
  'sc.practice.filter': ['Go to the filter', 'الانتقال إلى التصفية'],
  'sc.then': ['then', 'ثم'],
  'sc.rule': [
    'While a text field or a puzzle board has the focus, single keys belong to it.',
    'ما دام التركيز على حقل كتابة أو على لوحة لغز، تعمل المفاتيح المفردة فيه هو.',
  ],
  'sc.off': ['The shortcuts are turned off in Settings.', 'الاختصارات متوقفة في الإعدادات.'],
};
addStrings({
  en: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[0]])),
  ar: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, v[1]])),
});
