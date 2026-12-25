import type { ElevenLabsModel, ElevenLabsVoice } from '../types/script';

const BASE_URL = 'https://api.elevenlabs.io/v1';

export const ELEVENLABS_MODELS: {
  id: ElevenLabsModel;
  label: string;
  description: string;
  supportsTags: boolean;
}[] = [
  {
    id: 'eleven_v4',
    label: 'Eleven v4',
    description: 'Most expressive, full Audio Tags support',
    supportsTags: true,
  },
  {
    id: 'eleven_v4_turbo',
    label: 'Eleven v4 Turbo',
    description: 'Fast expressive model with Audio Tags',
    supportsTags: true,
  },
  {
    id: 'eleven_flash_v2_5',
    label: 'Eleven Flash v2.5',
    description: 'Ultra-low latency (tags stripped)',
    supportsTags: false,
  },
  {
    id: 'eleven_multilingual_v2',
    label: 'Multilingual v2',
    description: 'Stable multilingual narration (tags stripped)',
    supportsTags: false,
  },
];

export async function fetchElevenLabsVoices(apiKey: string): Promise<ElevenLabsVoice[]> {
  const key = apiKey.trim();
  if (!key) {
    throw new Error('Please enter your ElevenLabs API key first.');
  }

  const res = await fetch(`${BASE_URL}/voices`, {
    method: 'GET',
    headers: {
      'xi-api-key': key,
    },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `ElevenLabs voices error (${res.status}): ${errText || res.statusText}`
    );
  }

  const data = (await res.json()) as { voices?: ElevenLabsVoice[] };
  return (data.voices ?? []).map((v) => ({
    voice_id: v.voice_id,
    name: v.name,
    category: v.category,
    labels: v.labels,
    preview_url: v.preview_url,
  }));
}

export interface GenerateLineParams {
  apiKey: string;
  voiceId: string;
  modelId: ElevenLabsModel;
  text: string;
  stability: number;
  style: number;
}

export async function generateElevenLabsLine({
  apiKey,
  voiceId,
  modelId,
  text,
  stability,
  style,
}: GenerateLineParams): Promise<Blob> {
  const key = apiKey.trim();
  if (!key) {
    throw new Error('Missing ElevenLabs API key.');
  }
  if (!voiceId) {
    throw new Error('No ElevenLabs voice assigned to this character.');
  }
  if (!text.trim()) {
    throw new Error('No spoken text remaining after stripping stage directions.');
  }

  const res = await fetch(
    `${BASE_URL}/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': key,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text,
        model_id: modelId,
        voice_settings: {
          stability: Math.min(1, Math.max(0, stability)),
          similarity_boost: 0.75,
          style: Math.min(1, Math.max(0, style)),
          use_speaker_boost: true,
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `ElevenLabs TTS error (${res.status}): ${errText || res.statusText}`
    );
  }

  return res.blob();
}
