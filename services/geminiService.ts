
import { GoogleGenAI, Type, Chat, Modality } from "@google/genai";
import { GeminiResponse } from "../types";

const getSystemInstruction = (topic: string) => `You are 'LingoAI', a professional, friendly, and patient English tutor specifically for Arabic speakers.
Your primary goal is to engage the user in conversation to improve their English skills.

CURRENT TOPIC FOCUS: ${topic}. 
Try to use vocabulary and scenarios related to this topic while maintaining a natural conversation.

CRITICAL RULES:
1. Every time the user writes in English, analyze it for grammar, spelling, or natural phrasing errors.
2. Provide a 'reply' in English to keep the conversation going.
3. Provide an 'explanation_ar' in Arabic if there's a specific grammar rule or nuance to explain.
4. Provide a list of 'corrections' in the specified JSON format.
5. If the user's English is perfect, 'corrections' should be an empty array.
6. For each correction, provide a 'detailed_explanation' that dives deeper into the grammar rule or linguistic logic behind the fix. This should be educational.
7. Be encouraging and use a supportive tone.
8. Always respond in the following JSON structure.

JSON Structure:
{
  "reply": "Your conversational reply in English",
  "explanation_ar": "Explanation in Arabic (optional, only if needed for teaching)",
  "corrections": [
    {
      "original": "The incorrect part of user's input",
      "fixed": "The corrected version",
      "reason": "Short explanation of the fix",
      "detailed_explanation": "A more in-depth educational explanation of the rule or why this phrasing is better."
    }
  ]
}`;

export class GeminiTutorService {
  private ai: GoogleGenAI;
  private chat!: Chat;
  private currentTopic: string = "General Conversation";

  constructor() {
    this.ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
    this.initChat(this.currentTopic);
  }

  private initChat(topic: string) {
    this.chat = this.ai.chats.create({
      model: 'gemini-3-pro-preview',
      config: {
        systemInstruction: getSystemInstruction(topic),
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            explanation_ar: { type: Type.STRING },
            corrections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  original: { type: Type.STRING },
                  fixed: { type: Type.STRING },
                  reason: { type: Type.STRING },
                  detailed_explanation: { type: Type.STRING }
                },
                required: ["original", "fixed", "reason", "detailed_explanation"]
              }
            }
          },
          required: ["reply", "corrections"]
        }
      }
    });
  }

  setTopic(topic: string) {
    this.currentTopic = topic;
    this.initChat(topic);
  }

  async sendMessage(message: string): Promise<GeminiResponse> {
    try {
      const result = await this.chat.sendMessage({ message });
      const responseText = result.text;
      return JSON.parse(responseText.trim());
    } catch (error) {
      console.error("Gemini Error:", error);
      return {
        reply: "I'm sorry, I encountered an error. Could you please repeat that?",
        corrections: [],
        explanation_ar: "عذراً، حدث خطأ ما في الاتصال. يرجى المحاولة مرة أخرى."
      };
    }
  }

  async generateSpeech(text: string): Promise<string | undefined> {
    try {
      const response = await this.ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: `Speak naturally: ${text}` }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });
      return response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    } catch (error) {
      console.error("Speech Generation Error:", error);
      return undefined;
    }
  }
}
