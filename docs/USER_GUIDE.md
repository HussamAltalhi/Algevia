# User Guide · دليل الاستخدام

## دليل البدء السريع (بالعربية)
1. شغّل `D:\Algevia\scripts\windows\Start-Algevia.cmd` — يفتح التطبيق في المتصفح.
2. من القائمة اختر **الرياضيات**، ثم التصنيف والصعوبة والعدد (الافتراضي 50)، واضغط **دفعة جديدة**.
   - **المصدر:** «المجموعة المتحقق منها» (51,000 تمرين متحقق منه) أو «توليد جديد» داخل المتصفح.
3. تظهر التمارين في جدول: الرقم، المعرّف، التمرين، **الإجابة النهائية بجانبه**، والحل.
   - رمز العين 👁 يُظهر/يخفي إجابة تمرين واحد فقط؛ زر «الحل» يفتح الحل المفصل لذلك التمرين.
   - أزرار عامة: إظهار/إخفاء كل الإجابات، توسيع/طي كل الحلول. إخفاء كل الإجابات يُخفي الحلول أيضًا.
   - تغيير طريقة العرض (تمرين واحد، الأسئلة فقط، الحلول المفصلة) لا يغيّر التمارين ولا ترتيبها.
4. اختصارات: Alt+A إظهار الكل، Alt+H إخفاء الكل، Alt+E توسيع الحلول، Alt+C طي الحلول، Alt+N دفعة جديدة، Alt+S نسخ المحدد، `/` للتصفية، Alt+T الخطوط.
5. **النسخ:** اختر «الأسئلة فقط» حتى لا تُنسخ الإجابات، وصيغة نص/Markdown/LaTeX/JSON.
6. **سودوكو** و**الكلمات المتقاطعة**: توليد فوري مع إظهار/إخفاء الحل. **منشئ الكراسات** يُنشئ ملف PDF للسودوكو والكلمات المتقاطعة فقط.
7. **الخطوط:** صفحة «الخطوط» لاختيار الخط العربي (منها رقعة عارف، رقعة عارف إنك، بالو بهيجان 2) والإنجليزي وخط البرمجة بشكل مستقل، مع معاينة حية.
8. **العمل دون اتصال:** من الإعدادات نزّل التصنيفات التي تريدها. صدّر الإعدادات والمفضلة إلى ملف JSON للاحتفاظ بنسخة؛ قد يمسح المتصفح بياناته.
ملاحظة: إخفاء الإجابات وسيلة تدريب وليس حماية؛ الإجابات موجودة في ملفات البيانات.

## English
Same flow: Mathematics → choose category/level/quantity → New batch. Answers sit beside each question (eye icon per row, global buttons). Modes: batch, single, questions only, detailed solutions; Mixed Practice combines categories. Sudoku/Crosswords pages generate puzzles; Workbook Builder makes PDFs (puzzles only). Typography page sets Arabic/English/code/math fonts independently. Settings: language, theme, density, defaults, export/import, offline datasets.

"Save batch (JSON)" / "Load batch (JSON)": a loaded file is checked exercise by exercise against the published data (or,
for generated exercises, against the exercise regenerated from its seed). If any exercise was edited the file is
refused with the exercise number and reason; otherwise every exercise shows an "Imported" badge. Offline, a published
exercise can only be checked by recomputing its answer, so its badge reads "Imported · answer only".
