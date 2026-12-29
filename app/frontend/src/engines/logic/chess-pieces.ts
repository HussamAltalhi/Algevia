// The chess pieces of Algevia: drawn for the app as single paths in a 45 × 45 box, used on the screen and in the PDF.
// No font, image or set by others is used. Index = piece type (1 pawn … 6 king).
const circle = (x: number, y: number, r: number) =>
  `M${x} ${y - r}a${r} ${r} 0 1 1 0 ${2 * r}a${r} ${r} 0 1 1 0 ${-2 * r}z`;
export const PIECE_BOX = 45;
export const PIECE_PATHS: readonly string[] = [
  '',
  `${circle(22.5, 13.5, 5.5)}M16.5 19.5h12v2.5h-2.6c.3 4.6 2 7.6 4.6 10.5h-16c2.6-2.9 4.3-5.9 4.6-10.5h-2.6zM12 34h21v4.5H12z`,
  'M15 33c0-6.5 4.6-8.6 6.2-13.2c-2.2 2.4-4.6 3.2-7.4 4.4l-3.6-3.4c2.6-3.8 4-8 7.6-10.8l.8-4.5l3.8 3.2C29.8 9 33 15.4 33 23v10zM11 34.5h24v4H11z',
  `${circle(22.5, 7.6, 2.4)}M22.5 11c5.6 3.8 8.3 8.2 8.3 12.6c0 2.9-1.3 4.8-3.3 6.4l1.5 3h-13l1.5-3c-2-1.6-3.3-3.5-3.3-6.4c0-4.4 2.7-8.8 8.3-12.6zM11 34.5h23v4H11z`,
  'M12 8.5h5.2v3.8h2.9V8.5h4.8v3.8h2.9V8.5H33v8.3l-3.4 2.7v9.4l2.9 3.6h-20l2.9-3.6v-9.4L12 16.8zM10 34h25v4.5H10z',
  `${circle(8.5, 12.5, 2.4)}${circle(17, 9, 2.4)}${circle(28, 9, 2.4)}${circle(36.5, 12.5, 2.4)}M9 16l5 9.5L17.4 13l5.1 11.5L27.6 13L31 25.5l5-9.5l-3.4 16.5H12.4zM11 34h23v4.5H11z`,
  'M20.8 4h3.4v3.2h3.2v3.2h-3.2v3h-3.4v-3h-3.2V7.2h3.2zM22.5 18.2c2.2-4.2 12.3-4.4 12.3 3c0 4.2-3.4 7-4.6 11.3H14.8c-1.2-4.3-4.6-7.1-4.6-11.3c0-7.4 10.1-7.2 12.3-3zM11 34h23v4.5H11z',
];
