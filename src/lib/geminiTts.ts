import { GoogleGenAI } from '@google/genai';

export const ALLOWED_STUDIO_VOICES = ['Charon', 'Fenrir', 'Kore', 'Puck', 'Zephyr'] as const;
export type AllowedStudioVoice = (typeof ALLOWED_STUDIO_VOICES)[number];

const apiKey = (process.env.GEMINI_API_KEY || '').trim();

// Dedicated module-scope v1beta client for Gemini 3.8 TTS (never instantiated per request)
const audioAi = apiKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

export function isStudioTtsConfigured(): boolean {
  return Boolean(audioAi);
}

export function sanitizeStudioVoice(voice: unknown): AllowedStudioVoice {
  if (typeof voice === 'string' && (ALLOWED_STUDIO_VOICES as readonly string[]).includes(voice)) {
    return voice as AllowedStudioVoice;
  }
  return 'Charon';
}

export async function synthesizeStudioSpeech(params: {
  text: string;
  voice?: unknown;
  style?: string;
}): Promise<Buffer> {
  if (!audioAi) {
    throw new Error('Studio AI voice is not configured on the server.');
  }

  const cleanText = params.text.trim().slice(0, 1200);
  if (!cleanText) {
    throw new Error('Speech text cannot be empty.');
  }

  const voice = sanitizeStudioVoice(params.voice);
  const style = (params.style || 'Warm, calm, articulate personal desktop assistant').slice(0, 140);

  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text: cleanText,
        annotations: [
          {
            type: 'speech_metadata',
            style,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: 'en-US',
          voice,
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('Studio TTS returned no audio data.');
  }

  return Buffer.from(audio.data, 'base64');
}
