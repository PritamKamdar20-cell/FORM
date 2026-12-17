/**
 * Maker details and contact channels shown on the About page and in the
 * onboarding panel. Edit the handles, links and copy here — both places read
 * from this single file.
 */
export type ContactKind = "instagram" | "youtube" | "email";

export interface ContactChannel {
  id: ContactKind;
  /** Channel name shown above the handle */
  label: string;
  /** The handle or address exactly as it should read on screen */
  handle: string;
  /** Full profile link, or mailto: for email */
  href: string;
  /** One short line on what the channel is for */
  note: string;
  /** Opens outside FORM in a new tab */
  external: boolean;
}

export const MAKER = {
  name: "Pritam Kamdar",
  initials: "PK",
  role: "Maker of FORM",
  note: "I design the screens, write the code and read every message that comes in. If FORM helps you keep a promise to yourself — or if something gets in your way — tell me. It shapes what gets fixed next.",
  ticks: ["Designs the screens", "Writes the code", "Reads the replies"],
};

export const INSTAGRAM: ContactChannel = {
  id: "instagram",
  label: "Instagram",
  handle: "@pritam_11_2009",
  href: "https://www.instagram.com/pritam_11_2009/",
  note: "Follow on Instagram",
  external: true,
};

export const YOUTUBE: ContactChannel = {
  id: "youtube",
  label: "YouTube",
  handle: "@Pritam_Kamdar",
  href: "https://www.youtube.com/@Pritam_Kamdar",
  note: "Subscribe on YouTube",
  external: true,
};

export const EMAIL_CONTACT: ContactChannel = {
  id: "email",
  label: "Email",
  handle: "pritamkamdar2.0@gmail.com",
  href: "mailto:pritamkamdar2.0@gmail.com",
  note: "Questions, feedback or anything that needs a longer reply",
  external: false,
};

/** All channels, in the order they appear on the page. */
export const CONTACTS: ContactChannel[] = [INSTAGRAM, YOUTUBE, EMAIL_CONTACT];

/** The social profiles that open in a new tab (everything except email). */
export const SOCIAL_CONTACTS: ContactChannel[] = [INSTAGRAM, YOUTUBE];
