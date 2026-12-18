import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { rateLimit } from 'express-rate-limit';
import { createServer as createViteServer } from 'vite';
import { restaurants } from './src/data/restaurants';
import type { CreateOrderBody } from './src/utils/order-types';

const app = express();
const port = Number(process.env.PORT || 3000);
const projectRoot = process.cwd();

app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));

const orderLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 6,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { ok: false, error: 'محاولات كثيرة خلال وقت قصير. حاول مجددًا بعد قليل.' }
});

const cleanText = (value: unknown, maxLength: number): string =>
  typeof value === 'string' ? value.trim().replace(/[<>]/g, '').slice(0, maxLength) : '';

function normalizePhone(value: string): string {
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = `213${digits.slice(1)}`;
  return digits;
}

function money(amount: number): string {
  return new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 0 }).format(amount);
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', orderDispatch: process.env.NODE_ENV === 'production' ? 'configured-at-runtime' : 'demo-only' });
});

app.post('/api/orders', orderLimiter, async (req, res) => {
  const body = req.body as Partial<CreateOrderBody>;
  const restaurant = restaurants.find((item) => item.id === body.restaurantId);
  if (!restaurant) return res.status(404).json({ ok: false, error: 'لم نعثر على المطعم المطلوب.' });

  const name = cleanText(body.customer?.name, 100);
  const customerPhone = cleanText(body.customer?.phone, 32);
  const address = cleanText(body.customer?.address, 220);
  const note = cleanText(body.customer?.note, 400);
  const phoneDigits = normalizePhone(customerPhone);
  if (name.length < 2 || phoneDigits.length < 9 || phoneDigits.length > 15 || address.length < 5) {
    return res.status(400).json({ ok: false, error: 'تحقق من الاسم ورقم الهاتف والعنوان.' });
  }
  if (body.customer?.consent !== true) {
    return res.status(400).json({ ok: false, error: 'يرجى الموافقة على مشاركة بيانات الطلب مع المطعم.' });
  }
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 12) {
    return res.status(400).json({ ok: false, error: 'أضف وجبة واحدة على الأقل إلى الطلب.' });
  }

  const lines: Array<{ name: string; quantity: number; unitPrice: number }> = [];
  for (const line of body.items) {
    const dish = restaurant.dishes.find((item) => item.id === line.dishId);
    const quantity = Number(line.quantity);
    if (!dish || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      return res.status(400).json({ ok: false, error: 'إحدى الوجبات أو الكميات غير صالحة.' });
    }
    lines.push({ name: dish.name, quantity, unitPrice: dish.price });
  }

  const total = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const orderReference = `FR-${Date.now().toString().slice(-7)}`;

  // Local preview never sends real messages. Production requires explicit API configuration.
  if (process.env.NODE_ENV !== 'production') {
    return res.json({
      ok: true,
      demo: true,
      orderReference,
      message: 'هذه معاينة تجريبية؛ لم تُرسل رسالة حقيقية إلى المطعم.'
    });
  }

  if (restaurant.demo || !restaurant.whatsappNumber || !restaurant.whatsappOptIn) {
    return res.status(409).json({
      ok: false,
      error: 'هذا المطعم لم يفعّل استقبال الطلبات عبر WhatsApp بعد.'
    });
  }

  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const apiVersion = process.env.WHATSAPP_API_VERSION?.trim();
  const templateName = process.env.WHATSAPP_ORDER_TEMPLATE?.trim() || 'restaurant_order_notice';
  const templateLanguage = process.env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || 'ar';

  if (!phoneNumberId || !accessToken || !apiVersion || !/^v\d+\.\d+$/.test(apiVersion)) {
    return res.status(503).json({ ok: false, error: 'إرسال الطلبات غير مهيأ بعد. حاول لاحقًا.' });
  }

  const itemSummary = lines.map((line) => `${line.name} × ${line.quantity} (${money(line.unitPrice * line.quantity)} دج)`).join('\n');
  const parameters = [
    orderReference,
    name,
    customerPhone,
    address,
    itemSummary,
    money(total),
    note || 'لا توجد ملاحظات'
  ].map((text) => ({ type: 'text', text }));
  const recipient = normalizePhone(restaurant.whatsappNumber);
  if (recipient.length < 9 || recipient.length > 15) {
    return res.status(409).json({ ok: false, error: 'رقم WhatsApp للمطعم غير صالح.' });
  }

  try {
    const response = await fetch(`https://graph.facebook.com/${apiVersion}/${encodeURIComponent(phoneNumberId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipient,
        type: 'template',
        template: {
          name: templateName,
          language: { code: templateLanguage },
          components: [{ type: 'body', parameters }]
        }
      }),
      signal: AbortSignal.timeout(15_000)
    });
    const result = await response.json().catch(() => ({})) as {
      messages?: Array<{ id?: string }>;
      error?: { code?: number; type?: string };
    };
    if (!response.ok || !result.messages?.length) {
      console.error('WhatsApp dispatch rejected', { status: response.status, code: result.error?.code, type: result.error?.type });
      return res.status(502).json({ ok: false, error: 'تعذر إرسال الطلب الآن. لم يتم تأكيده؛ حاول مجددًا أو تواصل مع المطعم.' });
    }
    return res.json({ ok: true, orderReference, message: 'تم إرسال الطلب إلى المطعم.' });
  } catch (error) {
    console.error('WhatsApp dispatch unavailable', error instanceof Error ? error.name : 'UnknownError');
    return res.status(502).json({ ok: false, error: 'تعذر الاتصال بخدمة إرسال الطلبات. لم يتم تأكيد الطلب.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      configFile: path.join(projectRoot, 'vite.config.ts'),
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
    app.get('*', async (req, res, next) => {
      try {
        const template = fs.readFileSync(path.join(projectRoot, 'index.html'), 'utf8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).type('html').send(html);
      } catch (error) {
        vite.ssrFixStacktrace(error as Error);
        next(error);
      }
    });
  } else {
    const distPath = path.join(projectRoot, 'dist');
    app.use(express.static(distPath, { index: false }));
    app.get('*', (_req, res) => res.sendFile(path.join(distPath, 'index.html')));
  }

  app.listen(port, '0.0.0.0', () => console.log(`Friha app listening on ${port}`));
}

startServer();
