export interface ParsedVerseResult {
  verseText: string;
  reference: string | null;
}

/**
 * Auto-detects Bible verse text and trailing reference such as:
 *   每早晨，這都是新的；...
 *   ( 耶利米哀歌 3:23-24 和合本2010 )
 * Also handles full-width parentheses （...）, optional version tags, and trailing spaces.
 */
export function parsePastedVerse(raw: string): ParsedVerseResult {
  const normalized = raw.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { verseText: '', reference: null };
  }

  // Match trailing parenthesized reference: ( ... ) or （ ... ）
  const parenMatch = normalized.match(/\s*[（(]\s*([^()（）\n]+?)\s*[）)]\s*$/);
  if (parenMatch) {
    const inside = parenMatch[1].trim();
    // Require something that looks like a reference (contains chapter:verse or digits)
    if (/\d+\s*[:：]\s*\d+/.test(inside) || /\d+/.test(inside)) {
      const cleanRef = inside
        .replace(/\s*(和合本修訂版|和合本2010|和合本|RCUV2?|CUNP|CUV|新譯本|現代中文譯本)\s*$/i, '')
        .trim();
      const verseBody = normalized.slice(0, parenMatch.index).trim();
      if (verseBody) {
        return {
          verseText: verseBody,
          reference: cleanRef,
        };
      }
    }
  }

  // Fallback: last line looks like "書卷 章:節" (optionally with version name)
  const lines = normalized.split('\n');
  if (lines.length >= 2) {
    const lastLine = lines[lines.length - 1].trim();
    if (/^[\u4e00-\u9fa5A-Za-z0-9\s]{1,18}\s*\d+\s*[:：]\s*\d+(?:[-–—]\d+)?(?:\s+.+)?$/.test(lastLine)) {
      const cleanRef = lastLine
        .replace(/\s*(和合本修訂版|和合本2010|和合本|RCUV2?|CUNP|CUV|新譯本|現代中文譯本)\s*$/i, '')
        .trim();
      const verseBody = lines.slice(0, -1).join('\n').trim();
      if (verseBody) {
        return {
          verseText: verseBody,
          reference: cleanRef,
        };
      }
    }
  }

  return { verseText: normalized, reference: null };
}
