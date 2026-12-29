/** Digit keys of a Latin or an Arabic keyboard. */
export const DIGIT = /^[0-9٠-٩]$/;
export const digitOf = (k: string) => (/[٠-٩]/.test(k) ? '٠١٢٣٤٥٦٧٨٩'.indexOf(k) : Number(k));
