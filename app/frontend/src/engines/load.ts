/** The code that makes and checks exercises (about 170 KB compressed), loaded when it is needed. What only names or lists
 * categories reads the catalogue (catalog.ts). */
export const generators = () => import('./math/registry.ts');
