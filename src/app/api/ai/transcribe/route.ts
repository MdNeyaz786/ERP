import { NextRequest, NextResponse } from 'next/server';
import { acquireGroqKey } from '@/lib/ai/groqRotator';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');

    if (!file) {
      return NextResponse.json({ error: 'No audio file provided' }, { status: 400 });
    }

    const keyInfo = acquireGroqKey();
    if (!keyInfo) {
      return NextResponse.json({ error: 'All Groq keys at capacity' }, { status: 503 });
    }

    const groqFormData = new FormData();
    groqFormData.append('file', file);
    groqFormData.append('model', 'whisper-large-v3-turbo');
    groqFormData.append('language', 'hi');
    groqFormData.append('temperature', '0');

    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${keyInfo.key}`,
      },
      body: groqFormData,
    });

    if (!res.ok) {
      const errText = await res.text();
      console.warn('[Whisper API Error]:', errText);
      return NextResponse.json({ error: 'Whisper failed' }, { status: res.status });
    }

    const data = await res.json();
    return NextResponse.json({ text: data.text || '' });
  } catch (err: any) {
    console.error('[Transcribe Route Error]:', err);
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 });
  }
}
