// The laboratory of the page "Graphing & Visualisation" (D-67, in the common frame since Release AA, D-90).
import FunctionsTool, { type FunctionsStart } from '../../viz/FunctionsTool.tsx';
import { bi, panel } from '../kit.tsx';

export default [
  panel<FunctionsStart>({
    id: 'graphs',
    title: bi('Graphs of functions', 'رسم الدوال'),
    how: [
      bi(
        'Type up to three functions of $x$. The letters `a`, `b` and `c` are parameters, and each gets a slider.',
        'اكتب حتى ثلاث دوال في $x$. الحروف `a` و`b` و`c` معاملات، ويظهر لكل منها منزلق.',
      ),
      bi(
        'To solve an equation by drawing, type its left side as $f$ and its right side as $g$: it holds where they meet.',
        'لحل معادلة بالرسم اكتب طرفها الأيسر في $f$ وطرفها الأيمن في $g$: تتحقق المعادلة حيث يلتقي المنحنيان.',
      ),
    ],
    exact: bi(
      'Everything is calculated numerically for the visible part. ≈ marks a rounded value; a value without it was checked by putting it in.',
      'كل القيم محسوبة عدديًا للجزء الظاهر. تدل ≈ على قيمة مقرّبة، والقيمة التي لا تسبقها جرى التحقق منها بالتعويض.',
    ),
    presets: [
      { title: bi('Parabola and sine', 'قطع مكافئ وجيب'), start: { src: ['x^2 - 2', 'sin(x)'] } },
      { title: bi('Two lines', 'مستقيمان'), start: { src: ['2x - 3', '-x/2 + 2'] } },
      {
        title: bi('A parabola with parameters', 'قطع مكافئ بمعاملات'),
        start: { src: ['a x^2 + b x + c'], params: { a: 1, b: -2, c: -3 }, view: { x0: -6, x1: 6, y0: -6, y1: 6 } },
      },
      { title: bi('Growth and its inverse', 'النمو ومعكوسه'), start: { src: ['exp(x)', 'ln(x)', 'x'] } },
      { title: bi('Gaps in the domain', 'فجوات في المجال'), start: { src: ['1/(x - 1)', 'sqrt(x + 2)'] } },
      {
        title: bi('A sum that approaches 2', 'مجموع يقترب من 2'),
        start: { src: ['2 - 2^(1 - x)', '2'], view: { x0: -1, x1: 10, y0: -1, y1: 3 } },
      },
      {
        title: bi('Which grows fastest?', 'أيها أسرع نموًا؟'),
        start: { src: ['x*ln(x)/ln(2)', 'x^2', '2^x'], view: { x0: 0, x1: 7, y0: 0, y1: 70 } },
      },
    ],
    View: FunctionsTool,
  }),
];
