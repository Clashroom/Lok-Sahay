import fs from 'node:fs';
import path from 'node:path';

export interface IndicTranscribeTokenizerData {
  pieces: string[];
  special_count: number;
  eos_id: number;
  pad_id: number;
  itn_id?: number;
  romanized_id?: number;
  prompts: Record<string, number[]>;
  language_tokens: Record<string, number>;
}

export const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  hi: 'Hindi (हिन्दी)',
  mr: 'Marathi (मराठी)',
  as: 'Assamese',
  bhb: 'Bhili',
  bho: 'Bhojpuri',
  bn: 'Bengali',
  brx: 'Bodo',
  doi: 'Dogri',
  gu: 'Gujarati',
  kn: 'Kannada',
  kok: 'Konkani',
  ks: 'Kashmiri',
  mai: 'Maithili',
  ml: 'Malayalam',
  mni: 'Manipuri',
  ne: 'Nepali',
  or: 'Odia',
  pa: 'Punjabi',
  sa: 'Sanskrit',
  sat: 'Santali',
  sd: 'Sindhi',
  ta: 'Tamil',
  te: 'Telugu',
  ur: 'Urdu',
};

export class IndicTranscribeTokenizer {
  public readonly pieces: string[];
  public readonly specialCount: number;
  public readonly eosId: number;
  public readonly padId: number;
  public readonly prompts: Record<string, number[]>;
  public readonly languageTokens: Record<string, number>;
  public readonly supportedLanguages: string[];
  public readonly promptTokenIdToLang: Map<number, string>;

  constructor(modelDir: string) {
    const tokenizerPath = path.join(modelDir, 'tokenizer.json');
    if (!fs.existsSync(tokenizerPath)) {
      throw new Error(`tokenizer.json not found at ${tokenizerPath}`);
    }

    const raw = JSON.parse(
      fs.readFileSync(tokenizerPath, 'utf-8'),
    ) as IndicTranscribeTokenizerData;

    if (!Array.isArray(raw.pieces) || raw.pieces.length === 0) {
      throw new Error('Invalid tokenizer.json: missing pieces array.');
    }
    if (!raw.prompts || typeof raw.prompts !== 'object') {
      throw new Error('Invalid tokenizer.json: missing prompts map.');
    }

    this.pieces = raw.pieces;
    this.specialCount = Number(raw.special_count ?? 1152);
    this.eosId = Number(raw.eos_id ?? 3);
    this.padId = Number(raw.pad_id ?? 2);
    this.prompts = raw.prompts;
    this.languageTokens = raw.language_tokens ?? {};
    this.supportedLanguages = Object.keys(this.prompts).sort();

    this.promptTokenIdToLang = new Map<number, string>();
    for (const lang of this.supportedLanguages) {
      const tokenId = this.prompts[lang]?.[3];
      if (typeof tokenId === 'number') {
        this.promptTokenIdToLang.set(tokenId, lang);
      }
    }
  }

  public getVocabSize(): number {
    return this.pieces.length;
  }

  public isSupported(lang: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.prompts, lang);
  }

  public getPrompt(lang: string): number[] {
    const prompt = this.prompts[lang];
    if (!prompt || prompt.length === 0) {
      throw new Error(
        `Unsupported language "${lang}". Supported: ${this.supportedLanguages.join(', ')}`,
      );
    }
    return prompt;
  }

  public getLidPrefix(): number[] {
    // Shared prefix across all prompts: [<|startofcontext|>, <|startoftranscript|>, <|emo:undefined|>]
    const sample = this.prompts.en ?? this.prompts[this.supportedLanguages[0]];
    return sample.slice(0, 3);
  }

  public decode(tokenIds: number[]): string {
    const parts: string[] = [];
    for (const id of tokenIds) {
      if (id === this.eosId || id === this.padId) {
        break;
      }
      if (id < this.specialCount || id >= this.pieces.length) {
        continue;
      }
      parts.push(this.pieces[id]);
    }
    return parts
      .join('')
      .replaceAll('\u2581', ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
}
