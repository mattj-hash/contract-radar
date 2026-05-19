const SUFFIX_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bINCORPORATED\b/g, "INC"],
  [/\bCORPORATION\b/g, "CORP"],
  [/\bCOMPANY\b/g, "CO"],
  [/\bLIMITED LIABILITY COMPANY\b/g, "LLC"],
  [/\bL L C\b/g, "LLC"],
  [/\bL L P\b/g, "LLP"],
  [/\bP L L C\b/g, "PLLC"],
];

export function normalizeVendorName(name: string) {
  let normalized = name
    .toUpperCase()
    .replace(/&/g, " AND ")
    .replace(/[^A-Z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  for (const [pattern, replacement] of SUFFIX_REPLACEMENTS) {
    normalized = normalized.replace(pattern, replacement);
  }

  return normalized.replace(/\s+/g, " ").trim();
}

export function displayVendorName(name: string) {
  return name.replace(/\s+/g, " ").trim();
}
