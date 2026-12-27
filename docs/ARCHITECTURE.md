# البنية والتوسع وموازنة الأحمال

```
المتصفح / تطبيق مستقبلي
        │  HTTPS
Cloudflare: CDN + WAF ── ملفات ثابتة (HTML, CSS, JS, صور) دون تشغيل خادم
        │  /api/*  و /experiences/*
Pages Functions (server/app.js): تحقق، جلسات، حدود الطلبات، تخزين مؤقت
        │  مفتاح publishable + رمز المستخدم
Supabase: Auth · Postgres مع RLS · Storage · Edge Function للدفع
```

## لماذا خادم وسيط؟
المتصفح لا يكلّم Supabase مباشرة. لذلك تبقى رموز الجلسة في Cookies من نوع HttpOnly لا تقرؤها JavaScript، ويمكن فرض قفل الدخول وحدود الطلبات من مكان واحد. الحماية طبقتان: الخادم يتحقق أولاً، ثم سياسات RLS ودوال قاعدة البيانات تتحقق من جديد حتى لو أخطأ الخادم.

## موازنة الأحمال والتوسع الأفقي
**منفّذ في الكود:** الخادم لا يحفظ أي حالة في ذاكرته. الجلسات في Cookies، والعدادات والأقفال في Postgres، والصور في التخزين. أي نسخة تستطيع خدمة أي طلب.

**على Cloudflare:** لا تضبط موازن أحمال. المنصة نفسها توزع الطلبات على مراكزها وتشغّل نسخاً حسب الحاجة.

**إن نقلت الخادم إلى مكان آخر:** `handleApi(request, env)` دالة fetch قياسية تعمل على Node أو Deno أو Bun خلف أي موازن. انتبه إلى أمرين: الكود يأخذ عنوان الزائر من `CF-Connecting-IP`، فيجب أن يضبطه الموازن بنفسه ويمنع الوصول المباشر إلى النسخ؛ وصفحة التجربة تستخدم `HTMLRewriter` الخاصة بـCloudflare.

**عنق الزجاجة المتوقع هو قاعدة البيانات.** الترتيب المنطقي عند النمو:
1. راقب نسبة التخزين المؤقت وأبطأ الاستعلامات.
2. كبّر حجم خادم Supabase (Compute).
3. أضف Read Replica للقراءة العامة.
4. انقل عدادات الحدود إلى Durable Objects إذا أصبحت الكتابة عليها عبئاً.

الاتصالات لا تتراكم لأن الخادم يستخدم PostgREST عبر HTTP، وله تجمّع اتصالات خاص به.

## ما الذي يحمي الأداء الآن؟
- فهارس على كل مفاتيح الربط وحقول البحث والترتيب (`supabase/migrations/…200_indexes.sql`)، منها فهرس نص عربي يتجاهل اختلاف الهمزات والتاء المربوطة.
- كل القوائم مقسمة إلى صفحات بحد أقصى من الخادم.
- الحجز يقفل صف الموعد وحده، فلا يُباع المقعد مرتين ولا تنتظر المواعيد الأخرى.
- JavaScript مقسّم حسب الصفحة. الخرائط والرسوم البيانية تُحمّل عند فتحها فقط.

لم يُجرَ اختبار ضغط بأعداد كبيرة، لأنه يحتاج بيئة منشورة تملكها.

## تطبيق الهاتف لاحقاً
الواجهة نفسها جاهزة: يرسل التطبيق `"client": "native"` عند الدخول فيستلم الرموز بدل Cookies، ويستخدم `Authorization: Bearer`، ويجددها من `/api/auth/refresh`. احفظها في Keychain أو Keystore.

## الجداول
profiles، providers، categories، experiences، experience_images، availability، bookings، payments، reviews، favorites، environmental_activities، environmental_participants، reef_pledges، reef_reports، content_reports، contact_messages، notifications، currency_rates، site_settings، audit_log. وفي مخطط `private` الذي لا يصل إليه أي مستخدم: rate_limits، login_guard، known_logins، auth_events، payment_events، gateway.
