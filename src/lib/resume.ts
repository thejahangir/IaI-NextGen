// Reads a resume in the browser. Only its text leaves the device, without the contact details found here.

export interface ResumeContact {
  /** Found here and never sent to the AI. */
  email: string;
  mobile: string;
  linkedin: string;
  github: string;
}

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_TEXT = 20_000;

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const LINK = /(?:https?:\/\/|www\.)\S+|(?:[a-z]+\.)?(?:linkedin|github|gitlab)\.com\/\S+/gi;
const PHONE = new RegExp(
  [
    /(?:\+?91[\s.-]*)?\(?[6-9]\d{4}\)?[\s.-]?\d{5}/, // +91 98765 43210
    /(?:\+?\d{1,3}[\s.-]*)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/, // 555 123 4567
    /(?:\+?91[\s.-]*)?[6-9]\d{3}[\s.-]\d{3}[\s.-]\d{3}/, // 9876 543 210
    /\+\d{1,3}(?:[\s.()-]*\d){7,12}/, // any other number with a country code
  ].map((r) => `(?<!\\d)${r.source}(?!\\d)`).join('|'),
  'g',
);

const cleanLink = (link = '') => link.replace(/^(?:https?:\/\/)?(?:www\.)?/i, '').replace(/[),.;|/]+$/, '');

/** Splits the contact details from the rest of the text. */
export function separateContact(text: string): { text: string; contact: ResumeContact } {
  const links: string[] = text.match(LINK) ?? [];
  return {
    text: text.replace(EMAIL, '[email]').replace(LINK, '[link]').replace(PHONE, '[phone]').trim().slice(0, MAX_TEXT),
    contact: {
      email: text.match(EMAIL)?.[0] ?? '',
      mobile: text.match(PHONE)?.[0].trim() ?? '',
      linkedin: cleanLink(links.find((l) => /linkedin\.com\/in\//i.test(l))),
      github: cleanLink(links.find((l) => /github\.com\//i.test(l))),
    },
  };
}

async function extractText(file: File): Promise<string> {
  const data = await file.arrayBuffer();
  // The readers are large, so they load only when a resume is read.
  if (/\.pdf$/i.test(file.name)) {
    const pdf = await import('unpdf');
    return (await pdf.extractText(new Uint8Array(data), { mergePages: true })).text;
  }
  const { default: mammoth } = await import('mammoth');
  return (await mammoth.extractRawText({ arrayBuffer: data })).value;
}

/** Throws an Error whose message can be shown to the user. */
export async function readResume(file: File) {
  if (!/\.(pdf|docx)$/i.test(file.name)) throw new Error('Choose a PDF or Word file. Very old Word files (.doc) cannot be read.');
  if (file.size > MAX_BYTES) throw new Error('This file is larger than 5 MB. Choose a smaller one.');
  let text: string;
  try {
    text = await extractText(file);
  } catch {
    throw new Error('This file could not be opened. Check that it is not damaged or password protected.');
  }
  if (text.trim().length < 100) throw new Error('No text was found in this file. It may be a scanned image. Choose a PDF or Word file with real text.');
  return separateContact(text);
}

// The chosen resume, shared between the candidate pages. Kept in memory only, so it is gone after a reload.
let chosen: File | null = null;
export const getResume = () => chosen;
export const setResume = (file: File | null) => {
  chosen = file;
};
