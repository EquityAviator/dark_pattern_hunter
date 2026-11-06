/**
 * @darkpatternhunter/domain — language of a piece of page text.
 *
 * Pakistani shop pages mix English, Urdu (Perso-Arabic script) and Roman Urdu
 * (Urdu in Latin letters). Script share decides Urdu; a small Roman Urdu
 * vocabulary separates it from English.
 */

export type TextLanguage = 'en' | 'ur' | 'roman' | 'mixed';

/** Common Roman Urdu words on shop pages (lower-case). */
const ROMAN_URDU =
  /\b(aur|hai|hain|kar(?:en|ein|o)?|kijiye|jaldi|sirf|baqi|baaqi|abhi|khareed(?:ain|en)?|mauqa|aakhri|mufat|muft|wapis|qeemat|rupay|bachat|apna|apni|hamare|hamari|liye|sath|mein|nahi|shukriya|chahiye)\b/gi;

/** Language of text by Urdu-script share and Roman Urdu vocabulary. */
export function detectLanguage(text: string): TextLanguage {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (!letters) return 'en';
  const urdu = text.match(/[؀-ۿ]/g)?.length ?? 0;
  const share = urdu / letters;
  const roman = text.match(ROMAN_URDU)?.length ?? 0;
  const words = text.split(/\s+/).filter(Boolean).length || 1;
  if (share > 0.5) return 'ur';
  if (share > 0.05) return 'mixed';
  // Short texts (a label) need one hit; pages need a share.
  if (roman >= 3 ? roman / words > 0.03 : words <= 12 && roman >= 1) return 'roman';
  return 'en';
}
