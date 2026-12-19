import JSZip from 'jszip';

export interface DocxExtractionResult {
  comments: string[];
  source: 'comments' | 'paragraphs' | 'empty';
  fileName: string;
}

export function cleanTextLine(input: string): string {
  return input
    .replace(/\u00A0/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizePastedNotes(rawText: string): string[] {
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const cleaned: string[] = [];

  for (const rawLine of lines) {
    let line = cleanTextLine(rawLine);
    if (!line) continue;

    // Strip common Word bullet characters, checkboxes, and list numbering prefixes
    line = line
      .replace(/^[\u2022\u00B7\u25AA\u25AB\u25E6\u25CF\u25CB\u2023\u2043\-*+>]+\s*/g, '')
      .replace(/^\(?\d{1,3}[.)]\s+/g, '')
      .replace(/^[a-zA-Z][.)]\s+/g, '')
      .trim();

    if (line.length > 0) {
      cleaned.push(line);
    }
  }

  return cleaned;
}

const CONVERSATIONAL_FILLER_PATTERNS: RegExp[] = [
  /^(thanks|thank you|thx|ty|cheers|appreciate it|much appreciated)[!.\s]*$/i,
  /^(done|fixed|resolved|updated|completed|noted|sorted|all good|looks good|lgtm|good job|great job|nice work|well done|awesome|perfect|great|ok|okay|sure|yep|yes|no worries|will do|got it|agreed|acknowledged)[!.\s]*$/i,
  /^(please check|pls check|see attached|fyi|for review|for your review|let me know|lmk|can you check\??)[!.\s]*$/i,
  /^(hi|hello|hey)[\s,!.]*$/i,
];

/**
 * 100% browser-local deterministic cleanup for extracted reviewer comments.
 * Removes trivial conversational filler, redacts common PII patterns (emails, phone numbers,
 * TFNs, account/member numbers), normalizes sentence punctuation, and removes duplicates.
 */
export function cleanCommentsLocally(rawComments: string[]): string[] {
  const seen = new Set<string>();
  const cleanedList: string[] = [];

  for (const raw of rawComments) {
    let line = cleanTextLine(raw)
      .replace(/^[\u2022\u00B7\u25AA\u25AB\u25E6\u25CF\u25CB\u2023\u2043\-*+>]+\s*/g, '')
      .replace(/^\(?\d{1,3}[.)]\s+/g, '')
      .trim();

    if (!line) continue;
    if (CONVERSATIONAL_FILLER_PATTERNS.some((pattern) => pattern.test(line))) {
      continue;
    }

    // Redact obvious PII patterns (email, phone, labeled TFN/account/member/policy numbers)
    line = line
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted email]')
      .replace(/(?:\+?\d{1,3}[\s-]?)?(?:\(0?\d{1,2}\)|0\d{1,3})[\s-]?\d{3,4}[\s-]?\d{3,4}\b/g, '[redacted phone]')
      .replace(/\b(TFN|tax file number|account\s*(?:no\.?|number|#)?|acct\s*(?:no\.?|#)?|member\s*(?:no\.?|number|#|id)?|policy\s*(?:no\.?|number|#)?)\s*[:#-]?\s*[A-Z0-9-]{5,}\b/gi, '$1 [redacted]');

    // Capitalize leading letter and ensure terminal punctuation
    line = line.charAt(0).toUpperCase() + line.slice(1);
    if (!/[.!?]$/.test(line)) {
      line = `${line}.`;
    }

    const dedupeKey = line.toLowerCase();
    if (!seen.has(dedupeKey)) {
      seen.add(dedupeKey);
      cleanedList.push(line);
    }
  }

  return cleanedList;
}

export function deriveCaseTitleFromFilename(fileName: string): string {
  const withoutExt = fileName.replace(/\.docx$/i, '').trim();
  const normalized = withoutExt
    .replace(/[_]+/g, ' ')
    .replace(/\s*-\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
  return normalized || 'Untitled Case';
}

function extractTextFromElement(element: Element): string {
  const paragraphs: string[] = [];
  const pNodes = Array.from(element.getElementsByTagName('*')).filter(
    (node) => node.localName === 'p'
  );

  if (pNodes.length === 0) {
    const directText = Array.from(element.getElementsByTagName('*'))
      .filter((node) => node.localName === 't')
      .map((node) => node.textContent || '')
      .join('');
    return cleanTextLine(directText);
  }

  for (const p of pNodes) {
    let pText = '';
    const descendants = Array.from(p.getElementsByTagName('*'));
    for (const node of descendants) {
      if (node.localName === 't') {
        pText += node.textContent || '';
      } else if (node.localName === 'tab' || node.localName === 'br') {
        pText += ' ';
      }
    }
    const cleaned = cleanTextLine(pText);
    if (cleaned) {
      paragraphs.push(cleaned);
    }
  }

  return cleanTextLine(paragraphs.join(' '));
}

export async function extractDocxFeedback(file: File): Promise<DocxExtractionResult> {
  if (!file.name.toLowerCase().endsWith('.docx')) {
    throw new Error('Please upload a valid .docx Word document.');
  }

  const arrayBuffer = await file.arrayBuffer();
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(arrayBuffer);
  } catch {
    throw new Error(
      'Unable to open this file as a .docx Word document. If it is a legacy .doc or corrupted file, please re-save it as .docx in Word.'
    );
  }

  // 1. Primary path: extract reviewer comment bubbles from word/comments.xml
  const commentsFile = zip.file('word/comments.xml');
  if (commentsFile) {
    const xmlText = await commentsFile.async('string');
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
    const commentNodes = Array.from(xmlDoc.getElementsByTagName('*')).filter(
      (node) => node.localName === 'comment'
    );

    const extractedComments: string[] = [];
    for (const commentNode of commentNodes) {
      const text = extractTextFromElement(commentNode);
      if (text) {
        extractedComments.push(text);
      }
    }

    if (extractedComments.length > 0) {
      return {
        comments: extractedComments,
        source: 'comments',
        fileName: file.name,
      };
    }
  }

  // 2. Fallback path: extract non-empty paragraphs from word/document.xml
  const documentFile = zip.file('word/document.xml');
  if (documentFile) {
    const xmlText = await documentFile.async('string');
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
    const pNodes = Array.from(xmlDoc.getElementsByTagName('*')).filter(
      (node) => node.localName === 'p'
    );

    const paragraphs: string[] = [];
    for (const p of pNodes) {
      let text = '';
      const descendants = Array.from(p.getElementsByTagName('*'));
      for (const node of descendants) {
        if (node.localName === 't') {
          text += node.textContent || '';
        } else if (node.localName === 'tab' || node.localName === 'br') {
          text += ' ';
        }
      }
      const cleaned = cleanTextLine(text);
      if (cleaned) {
        paragraphs.push(cleaned);
      }
    }

    if (paragraphs.length > 0) {
      return {
        comments: paragraphs,
        source: 'paragraphs',
        fileName: file.name,
      };
    }
  }

  return {
    comments: [],
    source: 'empty',
    fileName: file.name,
  };
}
