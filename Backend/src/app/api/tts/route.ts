import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { failure, session } from '@/lib/portal';

const TTS_TEMPLATES = {
  STATUS_RECEIVED: {
    en: 'Your grievance has been received and logged for departmental review.',
    hi: 'आपकी शिकायत प्राप्त हो गई है और विभागीय समीक्षा के लिए दर्ज कर ली गई है।',
    mr: 'तुमची तक्रार प्राप्त झाली आहे आणि विभागीय पुनरावलोकनासाठी नोंदवली गेली आहे.',
  },
  STATUS_ASSIGNED: {
    en: 'Your grievance has been assigned to the responsible department for action.',
    hi: 'आपकी शिकायत कार्रवाई के लिए संबंधित विभाग को सौंप दी गई है।',
    mr: 'तुमची तक्रार कारवाईसाठी संबंधित विभागाकडे सोपवली गेली आहे.',
  },
  STATUS_IN_PROGRESS: {
    en: 'Work on your grievance is currently in progress.',
    hi: 'आपकी शिकायत पर वर्तमान में कार्य प्रगति पर है।',
    mr: 'तुमच्या तक्रारीवर सध्या काम सुरू आहे.',
  },
  STATUS_RESOLVED: {
    en: 'The department has marked your grievance as resolved. Please confirm or reopen the case.',
    hi: 'विभाग ने आपकी शिकायत को हल किया हुआ चिह्नित किया है। कृपया पुष्टि करें या मामला फिर से खोलें।',
    mr: 'विभागाने तुमची तक्रार निराकरण झालेली म्हणून नोंदवली आहे. कृपया पुष्टी करा किंवा तक्रार पुन्हा उघडा.',
  },
  STATUS_CONFIRMED: {
    en: 'Thank you. You have confirmed closure of your grievance.',
    hi: 'धन्यवाद। आपने अपनी शिकायत बंद होने की पुष्टि कर दी है।',
    mr: 'धन्यवाद. तुम्ही तुमची तक्रार बंद झाल्याची पुष्टी केली आहे.',
  },
  STATUS_REOPENED: {
    en: 'Your grievance has been reopened and sent back for further review.',
    hi: 'आपकी शिकायत फिर से खोल दी गई है और आगे की समीक्षा के लिए भेज दी गई है।',
    mr: 'तुमची तक्रार पुन्हा उघडण्यात आली आहे आणि पुढील पुनरावलोकनासाठी पाठवण्यात आली आहे.',
  },
} as const;

const ttsSchema = z
  .object({
    templateId: z.enum([
      'STATUS_RECEIVED',
      'STATUS_ASSIGNED',
      'STATUS_IN_PROGRESS',
      'STATUS_RESOLVED',
      'STATUS_CONFIRMED',
      'STATUS_REOPENED',
    ]),
    language: z.enum(['en', 'hi', 'mr']),
  })
  .strict();

/**
 * P3-07: Allowlisted status-template TTS endpoint.
 * Rejects arbitrary text, receipts, OTPs, names, addresses, or extra fields.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = ttsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_TTS_TEMPLATE',
          message: 'Only allowlisted status templates (en/hi/mr) are permitted.',
        },
      },
      { status: 400 },
    );
  }

  const { templateId, language } = parsed.data;
  const user = await session(request);
  const text = TTS_TEMPLATES[templateId][language];

  return NextResponse.json(
    {
      data: {
        templateId,
        language,
        text,
        mode: 'text-only',
        audioAvailable: false,
        reason: 'Local IndicTTS voices are not provisioned on this host.',
      },
    },
    {
      status: 200,
      headers: {
        'Cache-Control': user ? 'private, no-store' : 'public, max-age=3600',
      },
    },
  );
}
