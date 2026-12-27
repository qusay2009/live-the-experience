# عيش التجربة | LIVE THE EXPERIENCE

منصة ثنائية اللغة لاكتشاف تجارب العقبة البحرية والبيئية والمجتمعية وحجزها، مع تركيز على حماية المرجان.

- صاحب المشروع: خليل أشرف خليل الرياطي
- المطور: قصي أشرف الرياطي، qusayalrytai@gmail.com
- English version: [README.en.md](README.en.md)

التقنيات: HTML وCSS وJavaScript دون إطار عمل، وSupabase (الحسابات وقاعدة البيانات وتخزين الصور)، وCloudflare Pages (الاستضافة وCDN وواجهة API).

## ما الذي يعمل، وما الذي يحتاج إعداداً منك؟

| الجزء | الحالة |
|---|---|
| الموقع والحسابات والحجز ولوحتا المزوّد والإدارة | يعمل ومُختبر محلياً |
| صفحات مزوّدي الخدمة: من حجز، والمواعيد، وتسجيل الوصول، والتحقق بخطوتين | يعمل ومُختبر محلياً: [docs/HOST-PAGES.md](docs/HOST-PAGES.md) |
| المشهد ثلاثي الأبعاد ومحاكاة الصيد والغوص والقارب | يعمل من ملفات الموقع نفسه: [docs/VIRTUAL-EXPERIENCE.md](docs/VIRTUAL-EXPERIENCE.md) |
| التجارب والتقييمات والمبادرات المعروضة | نموذجية، وعليها علامة Demo |
| الدفع | تجريبي فقط. الدفع الحقيقي يحتاج بوابة مرخصة: [docs/PAYMENTS.md](docs/PAYMENTS.md) |
| البريد في الإنتاج | يحتاج حساب SMTP: [docs/EMAIL.md](docs/EMAIL.md) |
| النشر على Cloudflare وSupabase | لم يُنفّذ. الخطوات في الأسفل |
| بيانات التواصل وروابط التواصل الاجتماعي | تظهر بعد أن تملأها من صفحة الإدارة، قسم الإعدادات |
| سياسة الخصوصية وشروط الاستخدام | مسودة عملية، ويجب أن يراجعها محامٍ أردني قبل الإطلاق |

## 1. التشغيل على جهازك

تحتاج: Node.js 22 أو أحدث، وDocker Desktop شغّالاً (تعمل عليه نسخة Supabase المحلية).

```bash
npm install
npm run db:start      # يشغّل Supabase محلياً وينشئ الجداول والبيانات النموذجية (أول مرة تأخذ دقائق)
npm run setup:local   # يكتب ملف .dev.vars ويسجّل سر الخادم المحلي
npm run dev           # يبني الموقع ويشغّله
```

افتح http://localhost:8788. رسائل التفعيل واستعادة كلمة المرور لا تُرسل فعلياً في التشغيل المحلي، بل تجدها في http://localhost:54324.

بعد تعديل أي ملف في `src/` شغّل `npm run build` في نافذة ثانية. لإعادة قاعدة البيانات المحلية إلى البداية: `npm run db:reset`. للإيقاف: `npm run db:stop`.

## 2. ربط مشروع Supabase حقيقي

1. أنشئ مشروعاً على https://supabase.com في أقرب منطقة إلى الأردن، واحفظ كلمة مرور قاعدة البيانات في مدير كلمات مرور.
2. أنشئ الجداول بإحدى الطريقتين، وليس بكلتيهما:
   - **من المتصفح:** افتح SQL Editor، والصق محتوى `database/production-setup.sql` وشغّله.
   - **من سطر الأوامر:**
     ```bash
     npx supabase login
     npx supabase link --project-ref YOUR-PROJECT-REF
     npx supabase db push --remote
     ```
     ثم شغّل `database/reference-data.sql` من SQL Editor.

   الطريقتان لا تنشران أي تجربة نموذجية. إن أردت عرض البيانات النموذجية على نسخة تجريبية شغّل `supabase/seed.sql`، ولا تفعل ذلك على الموقع الحقيقي.
3. شغّل `npm run gateway:new`، واتبع الخطوتين اللتين يطبعهما. هذا السر يسمح لخادم الموقع وحده باستدعاء دوال حماية الدخول.
4. في Authentication اضبط:
   - Site URL: عنوان موقعك، مثل `https://example.com`. روابط البريد تُبنى منه.
   - Confirm email: مفعّل. Minimum password length: 10. Password requirements: حروف كبيرة وصغيرة وأرقام ورموز.
   - Email OTP expiration: ‏900 ثانية (15 دقيقة).
   - Rate Limits: ارفعها كما في [docs/RATE-LIMITING.md](docs/RATE-LIMITING.md)، لأن كل الطلبات تصل إلى Supabase من خادم الموقع.
5. اضبط البريد كما في [docs/EMAIL.md](docs/EMAIL.md).

## 3. متغيرات البيئة

| الاسم | أين | سري؟ | ما هو |
|---|---|---|---|
| `SUPABASE_URL` | Cloudflare | لا | عنوان مشروع Supabase |
| `SUPABASE_ANON_KEY` | Cloudflare | لا، ولا يصل إلى المتصفح | مفتاح publishable (أو anon) |
| `GATEWAY_SECRET` | Cloudflare، نوع Secret | **نعم** | ينتجه `npm run gateway:new` |
| `SITE_URL` | Cloudflare، وعند البناء | لا | عنوان الموقع دون `/` في آخره |
| `ALLOWED_ORIGINS` | Cloudflare | لا | فارغ عادةً. مواقع أخرى يُسمح لها باستدعاء API |
| `PAYMENT_WEBHOOK_SECRET` | أسرار Supabase Edge Functions | **نعم** | عند ربط بوابة دفع فقط |

المشروع لا يحتاج مفتاح `service_role` في الموقع إطلاقاً. لا تضعه في Cloudflare ولا في أي ملف.

## 4. النشر على Cloudflare Pages

**من سطر الأوامر:**

```bash
npx wrangler login
npx wrangler pages project create live-the-experience
npx wrangler pages secret put SUPABASE_URL          # كرر الأمر لكل متغير في الجدول
SITE_URL=https://example.com npm run deploy
```

في Windows PowerShell يكون السطر الأخير: `$env:SITE_URL="https://example.com"; npm run deploy`

**أو من GitHub:** ارفع المشروع إلى مستودع خاص، واربطه من Workers & Pages. أمر البناء `npm run build`، ومجلد الناتج `dist`، وأضف المتغيرات نفسها.

ثم أضف نطاقك من Custom domains، وفعّل Always Use HTTPS. ترويسة HSTS يرسلها الموقع نفسه.

## 5. إنشاء أول مدير بأمان

لا توجد كلمة مرور افتراضية ولا صفحة تسجيل للمديرين.

1. سجّل حساباً عادياً على موقعك وفعّل بريده.
2. افتح `database/create-first-admin.sql`، وضع بريدك مكان `REPLACE-WITH-YOUR-EMAIL`، وشغّله في SQL Editor. لا يفتح هذا المحرر إلا مالك مشروع Supabase.
3. سجّل الخروج ثم ادخل من جديد، وافتح `/admin`.

يرفض الملف العمل إذا كان هناك مدير. المديرون التالون يُضافون من الإدارة، قسم المستخدمين. فعّل التحقق بخطوتين على حسابي Supabase وCloudflare أيضاً.

## 6. الاختبارات

```bash
npm test               # 67 اختباراً للحسابات والحجز والصلاحيات والدفع والموقع المبني
npm run lint
npm run test:browser   # رحلة كاملة في متصفح حقيقي
```

كلها تحتاج نسخة Supabase المحلية، والموقع شغّالاً على المنفذ 8788. اختبار المتصفح يحتاج أيضاً `npx playwright install chromium` مرة واحدة. اختبار الدفع يحتاج إعادة تشغيل Supabase مرة واحدة بعد أول `npm run setup:local`. الاختبارات ترفض العمل على مشروع غير محلي.

## 7. تنظيم المشروع

```
src/            واجهة الموقع: الصفحات والأنماط وJavaScript والصور
server/         منطق API والحماية
functions/      نقاط دخول Cloudflare إلى server/
supabase/       إعدادات Supabase، وملفات قاعدة البيانات (migrations)، وقوالب البريد، ودالة الدفع
database/       ملف الإعداد الكامل للإنتاج، وأول مدير، والبيانات المرجعية، ومصدر البيانات النموذجية
scripts/        البناء والإعداد المحلي
tests/          الاختبارات
docs/           الأدلة وتقرير التدقيق
dist/           الموقع المبني (يُنتجه npm run build)
```

## 8. الأدلة

- [البنية والتوسع وموازنة الأحمال](docs/ARCHITECTURE.md)
- [صفحات مزوّدي الخدمة وحمايتها](docs/HOST-PAGES.md)
- [عالم العقبة الافتراضي: التشغيل والميزات والأصول وما بقي](docs/VIRTUAL-WORLD.md)
- [المحاكيات السابقة](docs/VIRTUAL-EXPERIENCE.md)
- [CDN والتخزين المؤقت](docs/CDN-CACHING.md)
- [تحديد معدل الطلبات](docs/RATE-LIMITING.md)
- [البريد](docs/EMAIL.md)
- [الدفع](docs/PAYMENTS.md)
- [المراقبة والنسخ الاحتياطي](docs/MONITORING.md)
- [مصادر المعلومات والصور](docs/SOURCES.md)
- [تقرير التدقيق الأمني](docs/SECURITY-AUDIT.md)

## 9. قبل الإطلاق

- [ ] مزوّدون حقيقيون بتراخيص مُراجعة، وأرشفة أي تجربة Demo
- [ ] صور تملك حق استخدامها
- [ ] مراجعة قانونية للخصوصية والشروط والتأمين
- [ ] ملء بيانات التواصل من صفحة الإدارة
- [ ] SMTP وتجربة رسالتي التفعيل والاستعادة على بريد حقيقي
- [ ] قرارك في ملاحظات تقرير التدقيق
- [ ] قاعدة WAF ونسخ احتياطي مفعّلان
