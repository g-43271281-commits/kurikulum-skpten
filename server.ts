import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import type { GenerateContentResponse } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODEL_NAME = 'gemini-4-hydrogen';
const PORT = Number(process.env.PORT) || 3000;

interface OverlappingDateItem {
  dateLabel: string;
  count: number;
  programs: string[];
}

interface TightClusterItem {
  rangeLabel: string;
  count: number;
  programs: string[];
}

interface ScheduleStatsPayload {
  totalEvents: number;
  upcomingCount: number;
  pastCount: number;
  currentMonthName: string;
  currentMonthCount: number;
  busiestMonths: Array<{ month: string; count: number }>;
  overlappingDates: OverlappingDateItem[];
  tightClusters: TightClusterItem[];
  topUnits: Array<{ unit: string; count: number }>;
  upcomingSample: Array<{ dateLabel: string; unit: string; program: string }>;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /429|503|502|504|ECONNRESET|ETIMEDOUT|fetch failed|unavailable/i.test(msg);
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt === maxRetries || !isRetryableError(err)) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function sanitizeErrorText(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .trim();
}

function mapGeminiError(err: unknown): { status: number; code: string; message: string; upstreamDetail: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const sanitized = sanitizeErrorText(raw);
  console.error('[Gemini API Error]', sanitized);
  if (/free tier is not available|billing/i.test(raw)) {
    return {
      status: 403,
      code: 'GEMINI_BILLING_REQUIRED',
      message:
        'Gemini API memulangkan 403 PERMISSION_DENIED: Pakej percuma (free tier) tidak tersedia untuk projek Google Cloud ini. Sila aktifkan pengebilan (Paid Tier) atau gunakan kunci API daripada projek yang telah diaktifkan pengebilan dalam Settings > Secrets.',
      upstreamDetail: sanitized.slice(0, 500),
    };
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(raw)) {
    return {
      status: 403,
      code: 'GEMINI_AUTH_ERROR',
      message:
        'Gemini API memulangkan 403 PERMISSION_DENIED: Kunci API atau kebenaran projek Google Cloud ditolak. Sila semak GEMINI_API_KEY dan kebenaran Generative Language API dalam Settings > Secrets / Google Cloud Console.',
      upstreamDetail: sanitized.slice(0, 500),
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      code: 'GEMINI_QUOTA_EXCEEDED',
      message: 'Had kuota permintaan Gemini API dicapai buat sementara. Sila cuba sebentar lagi.',
      upstreamDetail: sanitized.slice(0, 500),
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 502,
      code: 'GEMINI_MODEL_UNAVAILABLE',
      message: 'Model Gemini yang diminta tidak tersedia buat masa ini.',
      upstreamDetail: sanitized.slice(0, 500),
    };
  }
  return {
    status: 502,
    code: 'GEMINI_UPSTREAM_ERROR',
    message: 'Sambungan ke perkhidmatan Gemini AI gagal memulangkan respons. Sila cuba semula.',
    upstreamDetail: sanitized.slice(0, 500),
  };
}

function buildSchedulePrompt(queryType: 'general' | 'busy' | 'focus', stats: ScheduleStatsPayload): string {
  const unitText = stats.topUnits.length > 0
    ? stats.topUnits.map((u) => `${u.unit} (${u.count} aktiviti)`).join('; ')
    : 'Tiada rekod unit';

  const busyMonthText = stats.busiestMonths.length > 0
    ? stats.busiestMonths.map((m) => `${m.month} (${m.count} aktiviti)`).join('; ')
    : 'Tiada data bulanan';

  const overlapText = stats.overlappingDates.length > 0
    ? stats.overlappingDates
        .map((o) => `${o.dateLabel} [${o.count} aktiviti: ${o.programs.join(' & ')}]`)
        .join('; ')
    : 'Tiada tarikh bertindih dikesan';

  const clusterText = stats.tightClusters.length > 0
    ? stats.tightClusters
        .map((c) => `${c.rangeLabel} (${c.count} aktiviti berdekatan: ${c.programs.join(', ')})`)
        .join('; ')
    : 'Tiada kelompok tarikh terlalu rapat dikesan';

  const upcomingText = stats.upcomingSample.length > 0
    ? stats.upcomingSample.map((u) => `${u.dateLabel} - ${u.program} (${u.unit})`).join('; ')
    : 'Tiada aktiviti mendatang selepas tarikh hari ini';

  const sharedContext = `
DATA TAKWIM SEBENAR SK PEKAN TENOM (SUMBER GOOGLE SHEETS):
- Jumlah Keseluruhan Aktiviti Takwim: ${stats.totalEvents}
- Aktiviti Belum Dilaksana (Mendatang): ${stats.upcomingCount}
- Aktiviti Telah Lepas: ${stats.pastCount}
- Bulan Semasa: ${stats.currentMonthName} (${stats.currentMonthCount} aktiviti pada bulan ini)
- Bulan Paling Padat: ${busyMonthText}
- Tarikh Bertindih (>= 2 aktiviti serentak): ${overlapText}
- Kelompok Tarikh Terlalu Rapat (selang 1-2 hari): ${clusterText}
- Pecahan Unit/Panitia Paling Aktif: ${unitText}
- Contoh Aktiviti Mendatang: ${upcomingText}
  `.trim();

  if (queryType === 'busy') {
    return `${sharedContext}

TUGAS KHUSUS (KEPADATAN TAKWIM):
Berdasarkan data sebenar di atas, analisis kepadatan takwim sekolah dengan menyebut bulan paling padat, tarikh bertindih atau kelompok aktiviti yang terlalu rapat (jika ada), serta berikan cadangan penyelarasan jadual yang praktikal untuk mengelakkan pertindihan tugas guru.`;
  }

  if (queryType === 'focus') {
    return `${sharedContext}

TUGAS KHUSUS (HALA TUJU UNIT):
Berdasarkan penglibatan unit/panitia dalam data takwim sebenar di atas, jana pandangan strategik tentang hala tuju unit kurikulum sekolah serta hubungkan cadangan dengan keutamaan pengurusan kurikulum (kemenjadian murid, keberkesanan PdP, dan penyelarasan antara panitia).`;
  }

  return `${sharedContext}

TUGAS KHUSUS (ANALISIS PERANCANGAN):
Analisis status perancangan takwim dan aktiviti kurikulum sebenar di atas (jumlah keseluruhan, baki mendatang, dan aktiviti bulan semasa), serta berikan cadangan perancangan pelaksanaan yang jelas dan relevan untuk pentadbir serta guru.`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/gemini/health', (_req, res) => {
    res.json({ configured: Boolean(process.env.GEMINI_API_KEY?.trim()), model: MODEL_NAME });
  });

  app.post('/api/gemini/schedule-insights', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'GEMINI_NOT_CONFIGURED',
        error: 'Kunci API Gemini (GEMINI_API_KEY) belum dikonfigurasikan pada pelayan. Sila tetapkan GEMINI_API_KEY melalui panel Settings > Secrets.',
      });
      return;
    }

    const body = req.body as { queryType?: string; stats?: ScheduleStatsPayload };
    const queryType = body?.queryType === 'busy' || body?.queryType === 'focus' ? body.queryType : 'general';
    const stats = body?.stats;

    if (!stats || typeof stats.totalEvents !== 'number') {
      res.status(400).json({
        code: 'INVALID_PAYLOAD',
        error: 'Data takwim tidak lengkap untuk dianalisis.',
      });
      return;
    }

    try {
      const prompt = buildSchedulePrompt(queryType, stats);
      const response: GenerateContentResponse = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'Anda ialah EduSKPT AI, pakar analisis pengurusan kurikulum Sekolah Kebangsaan Pekan Tenom (SKPTEN), Sabah. Jawab dalam Bahasa Melayu rasmi yang jelas, padat dan profesional tanpa format Markdown (*, **, #), dan susun jawapan tepat kepada lima tajuk berikut pada baris tersendiri: RINGKASAN ANALISIS, PENEMUAN UTAMA, CADANGAN TINDAKAN, KEUTAMAAN PENGURUSAN, dan SUMBER ANALISIS. Wajib rujuk fakta/angka sebenar daripada data takwim yang diberikan tanpa mereka-reka maklumat dan jangan menganggap aktiviti lepas tarikh sebagai selesai secara automatik.',
          },
        })
      );

      const text = (response.text || '').trim().replace(/^["']|["']$/g, '');
      if (!text) {
        res.status(502).json({
          code: 'EMPTY_RESPONSE',
          error: 'Gemini AI tidak memulangkan teks analisis. Sila cuba jana semula.',
        });
        return;
      }

      res.json({ text, queryType, model: MODEL_NAME });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.message,
        upstreamDetail: mapped.upstreamDetail,
      });
    }
  });

  app.post('/api/gemini/pbd-insight', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'GEMINI_NOT_CONFIGURED',
        error: 'Kunci API Gemini (GEMINI_API_KEY) belum dikonfigurasikan pada pelayan.',
      });
      return;
    }

    const { subject, stats } = req.body as {
      subject?: string;
      stats?: { total: number; mtm: string; quality: string };
    };
    if (!subject || !stats) {
      res.status(400).json({ code: 'INVALID_PAYLOAD', error: 'Data PBD tidak lengkap.' });
      return;
    }

    try {
      const prompt = `Analisis data PBD bagi subjek: ${subject}\n- Jumlah Murid: ${stats.total}\n- Peratus MTM (TP3-TP6): ${stats.mtm}%\n- Peratus Kualiti (TP5-TP6): ${stats.quality}%\nBerikan ulasan eksekutif ringkas (maksimum 50 patah perkataan) dalam Bahasa Melayu yang profesional dan memberi galakan kepada guru SKPTEN.`;
      const response: GenerateContentResponse = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction: 'Anda ialah Pakar Analisis Data Akademik UNIKUR SK Pekan Tenom. Jawab ringkas dalam Bahasa Melayu tanpa Markdown.',
          },
        })
      );
      const text = (response.text || '').trim();
      if (!text) {
        res.status(502).json({ code: 'EMPTY_RESPONSE', error: 'Respons analisis PBD kosong.' });
        return;
      }
      res.json({ text });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.message,
        upstreamDetail: mapped.upstreamDetail,
      });
    }
  });

  app.post('/api/gemini/chat', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'GEMINI_NOT_CONFIGURED',
        error: 'Kunci API Gemini (GEMINI_API_KEY) belum dikonfigurasikan pada pelayan.',
      });
      return;
    }

    const { message, history } = req.body as {
      message?: string;
      history?: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
    };
    if (!message || !message.trim()) {
      res.status(400).json({ code: 'INVALID_PAYLOAD', error: 'Mesej konsultasi kosong.' });
      return;
    }

    try {
      const chat = ai.chats.create({
        model: MODEL_NAME,
        config: {
          systemInstruction:
            'Anda ialah Edu_UNIKUR AI (Cgu Din) - Pakar Pengurusan Kurikulum UNIKUR SK Pekan Tenom. Gunakan Bahasa Melayu yang profesional, berfokuskan solusi, dan mesra guru.',
        },
        history: Array.isArray(history) ? history : [],
      });
      const response: GenerateContentResponse = await withRetry(() => chat.sendMessage({ message: message.trim() }));
      const text = (response.text || '').trim();
      if (!text) {
        res.status(502).json({ code: 'EMPTY_RESPONSE', error: 'Tiada respons diterima daripada model.' });
        return;
      }
      res.json({ text });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.message,
        upstreamDetail: mapped.upstreamDetail,
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
