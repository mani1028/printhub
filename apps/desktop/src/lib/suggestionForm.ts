export const SUGGESTION_KINDS = ["Suggestion", "Feature request", "Problem", "Other"] as const;
export type SuggestionKind = (typeof SUGGESTION_KINDS)[number];

export type SuggestionDraft = {
  kind: string;
  title: string;
  message: string;
  name: string;
  email: string;
};

export type SuggestionErrors = Partial<Record<keyof SuggestionDraft, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISSUE_PREFIX = "https://github.com/mani1028/printhub/issues/new?";

export function validateSuggestion(draft: SuggestionDraft): SuggestionErrors {
  const errors: SuggestionErrors = {};
  const title = draft.title.trim();
  const message = draft.message.trim();
  const name = draft.name.trim();
  const email = draft.email.trim();
  if (!SUGGESTION_KINDS.includes(draft.kind as SuggestionKind)) errors.kind = "Choose suggestion, feature request, problem, or other.";
  if (title.length < 4 || title.length > 80) errors.title = "Enter a title, 4 to 80 characters.";
  if (message.length < 12 || message.length > 1200) errors.message = "Write 12 to 1200 characters.";
  if (name.length > 80) errors.name = "Name must be 80 characters or fewer.";
  if (email && (!EMAIL.test(email) || email.length > 120)) errors.email = "Enter a valid email address, or leave it blank.";
  return errors;
}

export function suggestionIssueUrl(draft: SuggestionDraft, shop: string): string {
  const kind = draft.kind.trim();
  const title = draft.title.trim();
  const message = draft.message.trim();
  const name = draft.name.trim();
  const email = draft.email.trim();
  const shopName = shop.trim();
  const params = new URLSearchParams({
    title: `PrintHub ${kind}: ${title}`,
    body: [
      `Kind: ${kind}`,
      `Title: ${title}`,
      `Shop: ${shopName || "Not given"}`,
      `Name: ${name || "Not given"}`,
      `Email: ${email || "Not given"}`,
      "",
      message,
    ].join("\n"),
  });
  return `${ISSUE_PREFIX}${params.toString()}`;
}

export function isSuggestionIssueUrl(url: string): boolean {
  return url.startsWith(ISSUE_PREFIX) && url.length <= 8000 && !/[\s<>]/.test(url);
}
