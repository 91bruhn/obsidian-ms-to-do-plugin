// A URL ends at whitespace, quotes, angle brackets, or the "](" of a Markdown link label.
const URL_PATTERN = /(?:https?:\/\/|(?<![\w/.@-])www\.)[^\s<>"]+?(?=\]\(|[\s<>"]|$)/gi;

function count(value: string, character: string): number {
  return value.split(character).length - 1;
}

function trimTrailingPunctuation(value: string): string {
  let result = value;
  while (result.length > 0) {
    const last = result.slice(-1);
    const unbalanced =
      (last === ")" && count(result, ")") > count(result, "(")) ||
      (last === "]" && count(result, "]") > count(result, "["));
    if (!unbalanced && !/[.,;:!?']/.test(last)) break;
    result = result.slice(0, -1);
  }
  return result;
}

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function findRawUrls(text: string): string[] {
  return [...text.matchAll(URL_PATTERN)].map((match) => trimTrailingPunctuation(match[0]));
}

function toAbsoluteUrl(value: string): string {
  return /^www\./i.test(value) ? `https://${value}` : value;
}

/** Key for comparing URLs: ignores host casing and a trailing slash. */
export function getUrlKey(url: string): string {
  return (parseUrl(url)?.href ?? url).replace(/\/$/, "");
}

/** Returns all distinct URLs of a text in their original order. */
export function extractUrls(text: string): string[] {
  const urls = new Map<string, string>();
  for (const url of findRawUrls(text).map(toAbsoluteUrl)) {
    if (!parseUrl(url)?.hostname) continue;
    const key = getUrlKey(url);
    if (!urls.has(key)) urls.set(key, url);
  }
  return [...urls.values()];
}

export function isSingleUrl(text: string): boolean {
  const trimmed = text.trim();
  return extractUrls(trimmed).length === 1 && findRawUrls(trimmed)[0] === trimmed;
}
