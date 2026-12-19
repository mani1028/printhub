export const CONTACT_TOPICS = ["Install", "Account and devices", "Printer", "Other"] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

export type ContactDraft = {
  name: string;
  shop: string;
  email: string;
  topic: string;
  message: string;
};

export type ContactErrors = Partial<Record<keyof ContactDraft, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateContact(draft: ContactDraft): ContactErrors {
  const errors: ContactErrors = {};
  const name = draft.name.trim();
  const shop = draft.shop.trim();
  const email = draft.email.trim();
  const message = draft.message.trim();
  if (name.length < 2 || name.length > 80) errors.name = "Enter your name, 2 to 80 characters.";
  if (shop.length > 80) errors.shop = "Shop name must be 80 characters or fewer.";
  if (!EMAIL.test(email) || email.length > 120) errors.email = "Enter a valid email address.";
  if (!CONTACT_TOPICS.includes(draft.topic as ContactTopic)) errors.topic = "Choose a topic.";
  if (message.length < 12 || message.length > 1200) errors.message = "Write a message of 12 to 1200 characters.";
  return errors;
}

export function contactIssueUrl(draft: ContactDraft): string {
  const name = draft.name.trim();
  const shop = draft.shop.trim();
  const email = draft.email.trim();
  const topic = draft.topic.trim();
  const message = draft.message.trim();
  const title = `PrintHub contact: ${topic}`;
  const body = [
    `Name: ${name}`,
    `Shop: ${shop || "Not given"}`,
    `Email: ${email}`,
    `Topic: ${topic}`,
    "",
    message,
  ].join("\n");
  const params = new URLSearchParams({ title, body });
  return `https://github.com/mani1028/printhub/issues/new?${params.toString()}`;
}
