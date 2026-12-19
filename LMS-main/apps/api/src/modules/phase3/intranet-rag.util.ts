import { CreateExamQuestionSchema } from '@lms/shared-types';
import type {
  AiCitationDto,
  ExamChoiceDto,
  ExamDifficulty,
  ExamQuestionType,
  GeneratedAiQuestionDraftDto,
} from '@lms/shared-types';
import type { StoredAiKnowledgeChunkRecord } from '../../storage/phase3-seed-data';

// =============================================================================
// 1. VIETNAMESE TOKENIZATION, BM25 + TF-IDF LOCAL RAG ENGINE (0 INTERNET CALLS)
// =============================================================================

const VN_STOPWORDS = new Set([
  'la',
  'va',
  'cua',
  'cho',
  'trong',
  'khi',
  'tai',
  'voi',
  'theo',
  'cac',
  'nhung',
  'duoc',
  'phai',
  'nhu',
  'the',
  'nao',
  'bao',
  'nhieu',
  'hoi',
  'toi',
  'xin',
  'hay',
  'mot',
  'nay',
  'do',
  'thi',
  'de',
  've',
  'tu',
  'den',
  'tren',
  'duoi',
  'hoac',
  'neu',
  'ma',
  'co', // Note: uppercase 'CO' (carbon monoxide) is preserved separately before stopword filtering!
]);

export function stripVietnameseDiacritics(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/**
 * Chuẩn hóa số liệu kỹ thuật tiếng Việt (ví dụ `1,0%` -> `1.0%`, `0,0024%` -> `0.0024%`)
 */
function normalizeTechnicalUnits(text: string): string {
  return text
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(\d+)\s*%/g, '$1%')
    .replace(/(\d+)\s*(ppm|mpa|giay|phut|gio|thang|nam)\b/gi, '$1$2');
}

/**
 * Tách từ tiếng Việt kết hợp unigram + bigram + ký hiệu kỹ thuật mỏ hầm lò
 * (`ch4`, `co`, `co2`, `h2s`, `o2`, `1.0%`, `1.5%`, `qcvn`, `01:2011/bct`, `ex`, `mfa`...)
 */
export function tokenizeVietnameseRag(rawText: string): string[] {
  if (!rawText || !rawText.trim()) return [];

  const preservedUpperTokens: string[] = [];
  // Giữ ký hiệu hóa học viết hoa như CO, CH4, CO2, H2S, O2, SO2, NO2, Ex, ExdI, MFA, TOTP, QCVN, TCVN
  const chemMatches = rawText.match(
    /\b(CH4|CO2|CO|H2S|SO2|NO2|O2|KO2|ExdI|ExiaI|Ex|QCVN|TCVN|MFA|TOTP|SSO|SCORM|ATLD|ATVSLD|ATTT)\b/g,
  );
  if (chemMatches) {
    for (const m of chemMatches) {
      preservedUpperTokens.push(`sym_${m.toLowerCase()}`);
    }
  }

  const normalized = normalizeTechnicalUnits(
    stripVietnameseDiacritics(rawText).toLowerCase(),
  );

  // Giữ chữ cái, chữ số, dấu chấm trong số thập phân, dấu % và dấu gạch chéo quy chuẩn
  const rawWords = normalized
    .replace(/[^a-z0-9.%/-]+/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^[./-]+|[./-]+$/g, ''))
    .filter((w) => w.length >= 2);

  const unigrams: string[] = [];
  for (const w of rawWords) {
    if (VN_STOPWORDS.has(w) && !/\d/.test(w)) {
      continue;
    }
    unigrams.push(w);
    // Nếu là số thập phân như 1.0% thì thêm cả biến thể 1% để khớp câu hỏi "1%" hoặc "1,0%"
    const cleanPct = /^(\d+)\.0+%$/.exec(w);
    if (cleanPct) {
      unigrams.push(`${cleanPct[1]}%`);
    }
  }

  const bigrams: string[] = [];
  for (let i = 0; i < rawWords.length - 1; i += 1) {
    const a = rawWords[i];
    const b = rawWords[i + 1];
    if (a.length >= 2 && b.length >= 2) {
      bigrams.push(`${a}_${b}`);
    }
  }

  return [...preservedUpperTokens, ...unigrams, ...bigrams];
}

function extractDocumentCode(sectionRef: string, sourceTitle: string): string | null {
  const combined = `${sectionRef} ${sourceTitle}`;
  const qcvn = /(QCVN\s*\d+:\d+\/[A-Z]+)/i.exec(combined);
  if (qcvn) return qcvn[1].replace(/\s+/g, ' ').toUpperCase();
  const nd = /(Nghị định\s*\d+\/\d+\/NĐ-CP)/i.exec(combined);
  if (nd) return nd[1];
  const tcvn = /(TCVN\s*\d+:\d+)/i.exec(combined);
  if (tcvn) return tcvn[1].toUpperCase();
  return null;
}

// Chỉ dùng để so sánh. Đoạn trích trả về luôn lấy nguyên văn từ nguồn.
function comparisonKey(text: string): string {
  return text.normalize('NFC').toLowerCase().trim()
    .replace(/\s+/g, ' ').replace(/(\d),(?=\d)/g, '$1.')
    .replace(/(\d)\s+%/g, '$1%').replace(/[.!?;]+$/, '');
}

function selectBestExcerpt(chunkText: string, queryTokens: Set<string>): string {
  // Không ghép hai câu rời nhau hoặc cắt mất phần điều kiện cuối quy định.
  let best = '';
  let score = -1;
  for (const sentence of chunkText.split(/(?<=[.!?;])\s+|\n+/)) {
    if (!sentence.trim()) continue;
    let hits = 0;
    for (const token of new Set(tokenizeVietnameseRag(sentence))) {
      if (queryTokens.has(token)) hits++;
    }
    if (hits > score) {
      best = sentence.trim();
      score = hits;
    }
  }
  return best;
}

export interface RankedKnowledgeChunk {
  chunk: StoredAiKnowledgeChunkRecord;
  rawScore: number;
  relevanceScore: number;
  excerpt: string;
}

/**
 * Truy hồi phân đoạn tri thức nội bộ bằng thuật toán BM25 + TF-IDF thuần TypeScript (`0` gọi mạng ngoài).
 */
export function retrieveKnowledgeChunksBm25(params: {
  question: string;
  chunks: StoredAiKnowledgeChunkRecord[];
  courseId?: string | null;
  topic?: string | null;
  topK?: number;
}): RankedKnowledgeChunk[] {
  const { question, courseId, topic, topK = 3 } = params;
  const chunks = params.chunks.filter((chunk) =>
    (!courseId || chunk.courseId === courseId) && chunk.contentText.trim());
  if (chunks.length === 0) return [];

  const queryTokensList = tokenizeVietnameseRag(question);
  const queryTokenFreq = new Map<string, number>();
  for (const qt of queryTokensList) {
    queryTokenFreq.set(qt, (queryTokenFreq.get(qt) ?? 0) + 1);
  }
  const uniqueQueryTokens = Array.from(queryTokenFreq.keys());
  const queryTokenSet = new Set(uniqueQueryTokens);

  if (uniqueQueryTokens.length === 0) {
    return [];
  }

  // Xây dựng chỉ mục tài liệu (weighted fields: topic x3, sectionRef x2.5, keywords x3, sourceTitle x2, contentText x1)
  const docTermMaps: Array<{
    chunk: StoredAiKnowledgeChunkRecord;
    tf: Map<string, number>;
    docLength: number;
  }> = [];

  const docFreq = new Map<string, number>();
  let totalDocLength = 0;

  for (const chunk of chunks) {
    const tf = new Map<string, number>();
    let docLength = 0;

    const addField = (fieldText: string, weight: number) => {
      const toks = tokenizeVietnameseRag(fieldText);
      for (const tok of toks) {
        tf.set(tok, (tf.get(tok) ?? 0) + weight);
        docLength += weight;
      }
    };

    addField(chunk.topic, 3.0);
    addField(chunk.sectionRef, 2.5);
    addField(chunk.sourceTitle, 2.0);
    addField(chunk.keywords.join(' '), 3.5);
    addField(chunk.contentText, 1.0);

    for (const term of tf.keys()) {
      docFreq.set(term, (docFreq.get(term) ?? 0) + 1);
    }

    totalDocLength += docLength;
    docTermMaps.push({ chunk, tf, docLength });
  }

  const N = chunks.length;
  const avgDocLen = Math.max(1, totalDocLength / N);
  const k1 = 1.5;
  const b = 0.75;

  const topicFilterNorm = topic ? stripVietnameseDiacritics(topic).toLowerCase().trim() : '';

  const scoredDocs: Array<{ chunk: StoredAiKnowledgeChunkRecord; rawScore: number; coverage: number }> = [];

  for (const doc of docTermMaps) {
    let bm25Score = 0;
    let matchedUniqueTerms = 0;

    for (const [qTerm, qWeight] of queryTokenFreq.entries()) {
      const f = doc.tf.get(qTerm) ?? 0;
      if (f <= 0) continue;
      matchedUniqueTerms += 1;

      const df = docFreq.get(qTerm) ?? 0;
      // Công thức Okapi BM25 IDF chuẩn (luôn dương cho tập tài liệu nhỏ và vừa)
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const numerator = f * (k1 + 1);
      const denominator = f + k1 * (1 - b + b * (doc.docLength / avgDocLen));
      const termBoost = qTerm.startsWith('sym_') || qTerm.includes('_') || /\d/.test(qTerm) ? 1.45 : 1.0;

      bm25Score += idf * (numerator / denominator) * Math.min(2, qWeight) * termBoost;
    }

    if (bm25Score <= 0 || matchedUniqueTerms < Math.min(2, uniqueQueryTokens.length)) continue;

    // Thưởng ngữ cảnh nếu khớp courseId hoặc topic đang học
    const coverageRatio = matchedUniqueTerms / Math.max(1, uniqueQueryTokens.length);
    if (coverageRatio < 0.12) continue;
    let finalRaw = bm25Score * (1 + 0.35 * coverageRatio);

    if (courseId && doc.chunk.courseId === courseId) {
      finalRaw *= 1.2;
    }
    if (
      topicFilterNorm &&
      stripVietnameseDiacritics(doc.chunk.topic).toLowerCase().includes(topicFilterNorm)
    ) {
      finalRaw *= 1.25;
    }

    scoredDocs.push({ chunk: doc.chunk, rawScore: finalRaw, coverage: coverageRatio });
  }

  scoredDocs.sort((a, b) => b.rawScore - a.rawScore);

  if (scoredDocs.length === 0) return [];

  const maxScore = scoredDocs[0].rawScore;
  // Lọc bỏ các đoạn quá yếu (< 22% điểm đoạn đứng đầu)
  const selected: RankedKnowledgeChunk[] = [];
  const seen = new Set<string>();
  for (const d of scoredDocs) {
    if (selected.length >= topK || d.rawScore < maxScore * 0.22) break;
    const excerpt = selectBestExcerpt(d.chunk.contentText, queryTokenSet);
    const key = comparisonKey(excerpt);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    selected.push({
      chunk: d.chunk,
      rawScore: d.rawScore,
      relevanceScore: Number(d.coverage.toFixed(3)),
      excerpt,
    });
  }
  return selected;
}

function buildFollowUpSuggestions(
  primaryChunk: StoredAiKnowledgeChunkRecord | undefined,
  chunks: StoredAiKnowledgeChunkRecord[],
): string[] {
  if (!primaryChunk) return [];
  const topics = new Set(chunks.map((chunk) => chunk.topic));
  return [
    'Nội dung chính của ' + primaryChunk.sectionRef + ' là gì?',
    ...Array.from(topics).slice(0, 2).map((topic) => 'Giáo trình đề cập gì về ' + topic + '?'),
  ];
}

export function answerQuestionWithLocalRag(params: {
  question: string;
  chunks: StoredAiKnowledgeChunkRecord[];
  courseId?: string | null;
  topic?: string | null;
}): {
  answerMarkdown: string;
  citations: AiCitationDto[];
  followUpSuggestions: string[];
} {
  const ranked = retrieveKnowledgeChunksBm25({
    question: params.question,
    chunks: params.chunks,
    courseId: params.courseId,
    topic: params.topic,
    topK: 3,
  });

  if (ranked.length === 0) {
    return {
      answerMarkdown: 'Chưa tìm thấy căn cứ phù hợp trong học liệu bạn được phép xem. Hãy thử từ khóa cụ thể hơn hoặc trao đổi với giảng viên.',
      citations: [],
      followUpSuggestions: buildFollowUpSuggestions(undefined, params.chunks),
    };
  }

  const primary = ranked[0];
  const lines = [
    'Trích từ **' + primary.chunk.sectionRef + '** (*' + primary.chunk.sourceTitle + '*)',
    '',
    primary.chunk.contentText,
  ];

  const citations: AiCitationDto[] = ranked.map((r) => ({
    chunkId: r.chunk.id,
    documentCode: extractDocumentCode(r.chunk.sectionRef, r.chunk.sourceTitle),
    courseId: r.chunk.courseId,
    sourceTitle: r.chunk.sourceTitle,
    sectionRef: r.chunk.sectionRef,
    excerpt: r.excerpt,
    relevanceScore: r.relevanceScore,
  }));

  return {
    answerMarkdown: lines.join('\n'),
    citations,
    followUpSuggestions: buildFollowUpSuggestions(primary.chunk, ranked.map((r) => r.chunk)),
  };
}

// =============================================================================
// 2. VIETNAMESE SOURCE-TEXT QUIZ AUTHORING ENGINE (1..10 OBJECTIVE QUESTIONS)
// =============================================================================

interface ExtractedFactClause {
  clause: string;
  numericTokens: Array<{ raw: string; value: number; unit: string; index: number }>;
  isProhibition: boolean;
  isMandatory: boolean;
}

function isUsableClause(text: string): boolean {
  // Bỏ số trang, dòng chấm, chuỗi số liệu đứng riêng và tiêu đề lặp sau trích xuất PDF.
  const words = comparisonKey(text).match(/\p{L}[\p{L}\p{M}]*/gu) ?? [];
  return text.length >= 20 && new Set(words).size >= 3;
}

function parseClausesFromSourceText(sourceText: string): ExtractedFactClause[] {
  const normalizedLines = sourceText
    .replace(/\r\n/g, '\n')
    .split(/(?:(?<=[.!?;])\s+)|\n+|(?=\(\d+\)\s)/)
    .map((s) => s.replace(/^\s*(?:[-*•]|\(\d+\)|\d+[.)](?!\d))\s*/, '').trim())
    .filter(isUsableClause);

  return normalizedLines.map((clause) => {
    const numericTokens: ExtractedFactClause['numericTokens'] = [];
    const numRegex =
      /(?<![\p{L}\d.,])(\d{1,12}(?:[.,]\d{1,8})?)\s*(%|ppm|MPa|mét|m|giây|s|phút|giờ|h|ngày|tháng|ký tự|lần|bước)(?!\p{L})/giu;
    let match: RegExpExecArray | null = numRegex.exec(clause);
    while (match) {
      const rawNum = match[1].replace(',', '.');
      const val = Number(rawNum);
      if (Number.isFinite(val)) {
        numericTokens.push({
          raw: match[0].trim(),
          value: val,
          unit: match[2].trim(),
          index: match.index,
        });
      }
      match = numRegex.exec(clause);
    }

    const lowerNoMark = stripVietnameseDiacritics(clause).toLowerCase();
    const isProhibition =
      lowerNoMark.includes('nghiem cam') ||
      lowerNoMark.includes('tuyet doi cam') ||
      lowerNoMark.includes('khong duoc');
    const isMandatory =
      lowerNoMark.includes('bat buoc') ||
      lowerNoMark.includes('phai ') ||
      lowerNoMark.includes('toi thieu') ||
      lowerNoMark.includes('toi da');

    return {
      clause,
      numericTokens,
      isProhibition,
      isMandatory,
    };
  });
}

function formatNumberVn(val: number, likeOriginal: string): string {
  const useComma = likeOriginal.includes(',');
  const decimals = likeOriginal.includes(',')
    ? (likeOriginal.split(',')[1]?.replace(/\D/g, '').length ?? 0)
    : likeOriginal.includes('.')
      ? (likeOriginal.split('.')[1]?.replace(/\D/g, '').length ?? 0)
      : 0;
  const formatted = decimals > 0 ? val.toFixed(decimals) : String(Math.round(val));
  return useComma ? formatted.replace('.', ',') : formatted;
}

function buildNumericDistractors(token: {
  raw: string;
  value: number;
  unit: string;
}): [string, string, string] {
  const { raw, value, unit } = token;
  const spacer = /\s/.test(raw) ? ' ' : '';
  const multipliers =
    value <= 2
      ? [0.5, 2.0, 3.5]
      : value <= 15
        ? [0.5, 1.5, 2.5]
        : [0.5, 1.5, 2.0];

  const out: string[] = [];
  for (const mult of multipliers) {
    let candidate = value * mult;
    if (value >= 5 && Number.isInteger(value)) {
      candidate = Math.max(1, Math.round(candidate));
      if (candidate === value) candidate += 3;
    } else if (Math.abs(candidate - value) < 0.0001) {
      candidate = value + 0.5;
    }
    const str = `${formatNumberVn(candidate, raw)}${spacer}${unit}`;
    if (str !== raw && !out.includes(str)) {
      out.push(str);
    }
  }
  while (out.length < 3) {
    const extra = `${formatNumberVn(value + (out.length + 2) * 2, raw)}${spacer}${unit}`;
    out.push(extra);
  }
  return [out[0], out[1], out[2]];
}

function pointsForDifficulty(difficulty: ExamDifficulty, type: ExamQuestionType): number {
  if (type === 'MULTIPLE') {
    return difficulty === 'HARD' ? 2.0 : 1.5;
  }
  if (difficulty === 'HARD') return 1.5;
  return 1.0;
}

interface AuthoringInput {
  sourceText: string;
  topic: string;
  difficulty: ExamDifficulty;
  questionCount: number;
  courseId?: string | null;
  isShared?: boolean;
}

/** Sinh tối đa 10 câu hỏi khách quan từ giáo trình, không gọi dịch vụ bên ngoài. */
export function generateQuizDraftsFromSourceText(params: AuthoringInput): GeneratedAiQuestionDraftDto[] {
  const count = Math.min(10, Math.max(1, Math.trunc(params.questionCount || 5)));
  const clauses = parseClausesFromSourceText(params.sourceText);
  const drafts: GeneratedAiQuestionDraftDto[] = [];

  // Ưu tiên các mệnh đề có số liệu quy chuẩn hoặc quy tắc cấm/bắt buộc trước
  const prioritized = [...clauses].sort((a, b) => {
    const scoreA =
      a.numericTokens.length * 3 + (a.isProhibition ? 2 : 0) + (a.isMandatory ? 1 : 0);
    const scoreB =
      b.numericTokens.length * 3 + (b.isProhibition ? 2 : 0) + (b.isMandatory ? 1 : 0);
    return scoreB - scoreA;
  });

  const choiceIds = ['a', 'b', 'c', 'd'] as const;

  const used = new Set<string>();
  for (const fact of prioritized) {
    if (drafts.length === count) break;
    const key = comparisonKey(fact.clause);
    if (used.has(key)) continue;
    used.add(key);

    // Mask a phrase in an exact excerpt instead of inventing generic safety rules.
    const numeric = fact.numericTokens[0];
    const words = Array.from(fact.clause.matchAll(/\p{L}[\p{L}\p{M}\p{N}]*/gu));
    const distinct = new Map<string, RegExpMatchArray>();
    for (const word of words) {
      const id = comparisonKey(word[0]);
      if (!distinct.has(id) && word[0].length <= 80) distinct.set(id, word);
    }
    if (!numeric && distinct.size < 4) continue;
    const candidates = Array.from(distinct.values()).sort((a, b) => b[0].length - a[0].length);
    const target = numeric?.raw ?? candidates[0][0];
    const begin = numeric?.index ?? candidates[0].index!;
    const excerpt = fact.clause.slice(Math.max(0, begin - 128), begin + target.length + 128);
    const offset = Math.min(128, begin);
    const masked = excerpt.slice(0, offset) + '[...]' + excerpt.slice(offset + target.length);
    const alternatives = numeric
      ? buildNumericDistractors(numeric)
      : candidates.slice(1, 4).map((word) => word[0]);
    if (alternatives.length < 3) continue;
    const slot = drafts.length % choiceIds.length;
    const texts = [...alternatives];
    texts.splice(slot, 0, target);
    if (new Set(texts.map(comparisonKey)).size !== 4 || texts.some((text) => text.length > 2000)) continue;
    const choices: ExamChoiceDto[] = choiceIds.map((id, i) => ({ id, text: texts[i] }));
    drafts.push({
      topic: params.topic,
      type: 'SINGLE',
      difficulty: params.difficulty,
      stem: 'Điền vào chỗ trống theo giáo trình “' + params.topic + '”. ' + masked,
      choices,
      matchingPairs: [],
      correctAnswer: choiceIds[slot],
      explanation: 'Trích giáo trình “' + excerpt + '”',
      points: pointsForDifficulty(params.difficulty, 'SINGLE'),
      courseId: params.courseId ?? null,
      isShared: params.isShared ?? false,
      partialCredit: true,
      sourceExcerpt: excerpt,
      savedQuestionId: null,
    });
  }
  return drafts;
}

function hasAnswerText(excerpt: string, answer: string) {
  const haystack = comparisonKey(excerpt);
  const needle = comparisonKey(answer);
  if (!needle) return false;
  // Không xem "5%" là bằng chứng cho "15%" hoặc "1,5%".
  for (let i = haystack.indexOf(needle); i >= 0; i = haystack.indexOf(needle, i + 1)) {
    const left = haystack.slice(0, i);
    const right = haystack.slice(i + needle.length);
    if (/[\p{L}\p{N}]$/u.test(left) || /^[\p{L}\p{N}]/u.test(right)) continue;
    if (/\d\.$/.test(left) && /^\d/.test(needle)) continue;
    if (/\d$/.test(needle) && /^\.\d/.test(right)) continue;
    return true;
  }
  return false;
}

/** Chỉ nhận bản nháp có đáp án đối chiếu được trong trích đoạn nguyên văn. */
export function validateIntranetDrafts(params: AuthoringInput, candidates: unknown[]): GeneratedAiQuestionDraftDto[] {
  const drafts: GeneratedAiQuestionDraftDto[] = [];
  const stems = new Set<string>();
  const excerpts = new Set<string>();
  for (const candidate of candidates.slice(0, 10)) {
    if (drafts.length >= params.questionCount) break;
    const parsed = CreateExamQuestionSchema.safeParse(candidate);
    if (!parsed.success || !candidate || typeof candidate !== 'object' || !('sourceExcerpt' in candidate)) continue;
    const excerpt = candidate.sourceExcerpt;
    if (typeof excerpt !== 'string' || excerpt.length > 4900 || !isUsableClause(excerpt) ||
        !params.sourceText.includes(excerpt)) continue;
    const { type, stem, choices, correctAnswer, points, partialCredit } = parsed.data;
    if (type !== 'SINGLE' && type !== 'MULTIPLE') continue;
    const stemKey = comparisonKey(stem);
    const excerptKey = comparisonKey(excerpt);
    if (!stemKey || stems.has(stemKey) || excerpts.has(excerptKey)) continue;
    const byId = new Map(choices.map(({ id, text }) => [id, text]));
    const labels = new Set(choices.map(({ text }) => comparisonKey(text)));
    if (choices.length < 2 || byId.size !== choices.length || labels.size !== choices.length || labels.has('')) continue;
    const answers = type === 'SINGLE' ? [correctAnswer] : correctAnswer;
    if (!Array.isArray(answers) || !answers.length || new Set(answers).size !== answers.length ||
        !answers.every((id) => typeof id === 'string' && hasAnswerText(excerpt, byId.get(id) ?? ''))) continue;
    stems.add(stemKey);
    excerpts.add(excerptKey);
    drafts.push({
      topic: params.topic, difficulty: params.difficulty, courseId: params.courseId ?? null,
      isShared: Boolean(params.isShared), stem, type, choices, correctAnswer, points, partialCredit,
      explanation: 'Trích giáo trình “' + excerpt + '”', sourceExcerpt: excerpt, savedQuestionId: null,
    });
  }
  return drafts;
}
