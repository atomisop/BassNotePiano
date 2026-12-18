// Shared by the account form and server. Keep code generation and Node crypto
// out of this module so the browser only loads the input and display rules.
export const SCHOLARSHIP_CODE_LENGTH = 16;

/** Accept groups separated by spaces or dashes and return the 16 digits. */
export function normalizeScholarshipCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/[\s-]/g, "");
  return /^\d{16}$/.test(digits) ? digits : null;
}

/** "1234 5678 9012 3456" for display. */
export function formatScholarshipCode(code: string): string {
  return code.replace(/(\d{4})(?=\d)/g, "$1 ");
}
