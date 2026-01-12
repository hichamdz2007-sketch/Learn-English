
export interface Correction {
  original: string;
  fixed: string;
  reason: string;
  detailed_explanation?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  explanationAr?: string;
  corrections?: Correction[];
  timestamp: Date;
}

export interface GeminiResponse {
  reply: string;
  explanation_ar?: string;
  corrections: Correction[];
}
