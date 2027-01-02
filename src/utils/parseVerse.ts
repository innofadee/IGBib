export interface ParsedVerseResult {
  verseText: string;
  reference: string | null;
}

const VERSION_SUFFIX_RE =
  /\s*(?:和合本修訂版|和合本2010|和合本|RCUV2?|CUNP|CUV|新譯本|現代中文譯本|CNVT|CCB|NIV|ESV|NLT|KJV)\s*$/i;

/**
 * Cleans verse text by removing newlines/enters and any whitespace before 「神」.
 */
export function cleanVerseText(text: string): string {
  return text
    .replace(/[\r\n]+/g, '')
    .replace(/[\s\u00a0\u3000\u200b\u200c\u200d\ufeff]+神/g, '神');
}

function cleanReferenceText(rawRef: string): string {
  return rawRef
    .replace(/[\u00a0\u3000\u200b]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(VERSION_SUFFIX_RE, '')
    .trim();
}

/**
 * Auto-detects Bible verse text and trailing reference such as:
 *   每早晨，這都是新的；...
 *   ( 耶利米哀歌 3:23-24 和合本2010 )
 * Also handles full-width parentheses （...）, brackets 【...】/[...],
 * NBSP/ZWSP from mobile browsers, and optional trailing URLs.
 */
export function parsePastedVerse(raw: string): ParsedVerseResult {
  // Normalize line endings and invisible/special spaces common in mobile copy-paste
  let normalized = raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u200b\u200c\u200d\ufeff]/g, '')
    .replace(/[\u00a0\u3000]/g, ' ')
    .trim();

  if (!normalized) {
    return { verseText: '', reference: null };
  }

  // Drop trailing bare URL line if mobile browser appended the source link
  const rawLines = normalized.split('\n').map((l) => l.trimEnd());
  while (rawLines.length >= 2 && /^https?:\/\/\S+$/i.test(rawLines[rawLines.length - 1].trim())) {
    rawLines.pop();
  }
  normalized = rawLines.join('\n').trim();

  // 1. Match trailing parenthesized/bracketed reference: ( ... ), （ ... ）, [ ... ], 【 ... 】
  const parenMatch = normalized.match(/\s*[（(\[【]\s*([^()（）\[\]【】\n]+?)\s*[）)\]】]\s*$/);
  if (parenMatch) {
    const inside = parenMatch[1].trim();
    if (/\d+\s*[:：]\s*\d+/.test(inside) || /\d+\s*章/.test(inside) || (inside.length <= 36 && /\d+/.test(inside))) {
      const cleanRef = cleanReferenceText(inside);
      const verseBody = normalized.slice(0, parenMatch.index).trim();
      if (verseBody && cleanRef) {
        return {
          verseText: cleanVerseText(verseBody).trim(),
          reference: cleanRef,
        };
      }
    }
  }

  // 2. Fallback: last line looks like "書卷 章:節" (with optional leading dash/bullet or trailing version)
  const lines = normalized.split('\n');
  if (lines.length >= 2) {
    const lastLine = lines[lines.length - 1].trim().replace(/^[—–\-•·\s]+/, '');
    if (
      /^[\u4e00-\u9fa5A-Za-z0-9\s]{1,22}\s*\d+\s*[:：]\s*\d+(?:[-–—~,，]\s*\d+)*(?:\s+.+)?$/.test(
        lastLine
      )
    ) {
      const cleanRef = cleanReferenceText(lastLine);
      const verseBody = lines.slice(0, -1).join('\n').trim();
      if (verseBody && cleanRef) {
        return {
          verseText: cleanVerseText(verseBody).trim(),
          reference: cleanRef,
        };
      }
    }
  }

  return { verseText: cleanVerseText(normalized).trim(), reference: null };
}
