# دليل رفع الموقع وقاعدة البيانات (LIVE THE EXPERIENCE)

كل التعديلات المطلوبة جاهزة ومبنية داخل مجلد `dist/` وملف قاعدة البيانات `database/production-setup.sql` (يحتوي على **40 جدول بيانات**).

## 1. إعداد قاعدة البيانات (Supabase) — 5 دقائق

1. أنشئ حساباً ومشروعاً جديداً على [supabase.com](https://supabase.com) (اختر أقرب منطقة للأردن، مثلاً Frankfurt).
2. من القائمة الجانبية افتح **SQL Editor** ← **New query**.
3. انسخ محتوى الملف [`database/production-setup.sql`](file:///c:/Users/user/Downloads/live-the-experience20000/live-the-experience/database/production-setup.sql) بالكامل والصقه ثم اضغط **Run**.
   - هذا ينشئ **40 جدولاً** (المستخدمين، المزوّدين، التجارب، المواعيد، الحجوزات، المدفوعات، التقييمات، المفضلة، الإشعارات وتفضيلاتها وسجل توصيلها، سجل حالات الحجوزات، الإضافات والأسئلة الشائعة، مستحقات المزوّدين، أكواد الخصم، تذاكر الدعم الفني، سجلات الصحة والنسخ الاحتياطي، التقدم في العالم 3D، إلخ) مع الفهارس وسياسات الأمان (RLS) والمشغلات (Triggers).
4. *(اختياري لعرض بيانات تجريبية)*: إذا أردت ظهور التجارب الـ 27 النموذجية فوراً على الموقع، شغّل بعدها ملف [`supabase/seed.sql`](file:///c:/Users/user/Downloads/live-the-experience20000/live-the-experience/supabase/seed.sql) في SQL Editor.
5. ولّد سر البوابة بتنفيذ الأمر التالي في المجلد:
   ```powershell
   npm run gateway:new
   ```
   ثم نفّذ أمر SQL الذي يطبعه لك داخل **SQL Editor** في Supabase، واحفظ السر نفسه لإضافته في Cloudflare.
6. من **Project Settings → API** انسخ:
   - `SUPABASE_URL` (رابط المشروع)
   - `SUPABASE_ANON_KEY` (المفتاح العام `anon` / `publishable` — لا تستخدم `service_role`)

## 2. رفع الموقع والحصول على رابط مباشر (Cloudflare Pages)

نفّذ هذه الأوامر بالترتيب داخل `C:\Users\user\Downloads\live-the-experience20000\live-the-experience`:

```powershell
# 1. تسجيل الدخول لحساب Cloudflare (سيفتح المتصفح)
npx wrangler login

# 2. إنشاء المشروع
npx wrangler pages project create live-the-experience --production-branch main

# 3. إضافة متغيرات البيئة السرية (سيطلب منك لصق قيمة كل متغير)
npx wrangler pages secret put SUPABASE_URL --project-name live-the-experience
npx wrangler pages secret put SUPABASE_ANON_KEY --project-name live-the-experience
npx wrangler pages secret put GATEWAY_SECRET --project-name live-the-experience
npx wrangler pages secret put SITE_URL --project-name live-the-experience

# 4. البناء مع رابط الموقع النهائي والنشر
$env:SITE_URL="https://live-the-experience.pages.dev"
npm run deploy
```

> بعد النشر سيعطيك Wrangler رابطاً رسمياً مثل `https://live-the-experience.pages.dev` يمكنك مشاركته مباشرة.

## 3. إنشاء أول حساب مدير (Admin)

1. افتح موقعك وسجّل حساباً عادياً وفعّل البريد الإلكتروني (أو عطّل Confirm email مؤقتاً أثناء التجربة في Supabase → Authentication → Providers → Email).
2. افتح [`database/create-first-admin.sql`](file:///c:/Users/user/Downloads/live-the-experience20000/live-the-experience/database/create-first-admin.sql)، ضع بريدك مكان `REPLACE-WITH-YOUR-EMAIL` وشغّله في SQL Editor.
3. سجّل الخروج ثم ادخل من جديد، وستظهر لك **لوحة الإدارة** (`/admin`).

## 4. التحقق من عمل كل شيء

- افحص الرابط `https://YOUR-SITE/api/health` ← يجب أن يعود بـ `{"ok": true, "status": "healthy", ...}` مع عدد الجداول.
- ادخل كمستخدم واحجز أي تجربة ← يجب أن يرنّ جرس الإشعارات لدى مزوّد الخدمة خلال 15 ثانية مع صوت تنبيه وبطاقة فيها اسم الزبون وعدد الأشخاص والمبلغ ورابط مباشر لتفاصيل الحجز.
- ادخل إلى `/live` وجرّب زر تغيير وقت اليوم (صباح / ظهر / غروب / ليل) وإعدادات الأمواج.
