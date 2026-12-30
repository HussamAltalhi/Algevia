// The identifiers of exercises, in one place. Until 4.0 Release Z two copies of these patterns knew only mathematics
// ("C" and two digits), so a published Computer Science exercise could not be found again by its identifier.

/** published: C04-L3-000123, C01-A-L1-000001, CS17-L2-000042 → category, level, number */
export const PUBLISHED_ID = /^(CS?\d{2}(?:-[AB])?)-L([1-5])-(\d{6})$/;
/** generated: G-C07-L2-0123456789, G-CS01-L1-ABCDEF0123 → category, level */
export const GENERATED_ID = /^G-(CS?\d{2}(?:-[AB])?)-L([1-5])-[0-9A-F]{10}$/;
