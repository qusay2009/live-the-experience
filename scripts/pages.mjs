// Every page of the site: source file, address, title and description in both languages.
const BRAND = ['عيش التجربة', 'Live the Experience'];
const p = (file, path, ar, en, dar, den, o = {}) => ({ file, path, title: [`${ar} | ${BRAND[0]}`, `${en} | ${BRAND[1]}`], description: [dar, den], page: o.page ?? file, ...o });
const auth = { page: 'auth', noindex: true };
const cat = (slug, ar, en, dar, den) => p('experiences', `/category/${slug}`, `${ar} في العقبة`, `${en} in Aqaba`, dar, den, { category: slug, h1: [ar, en], intro: [dar, den] });

export const pages = [
  { ...p('home', '/', '', '', 'اكتشف تجارب العقبة البحرية والبيئية والمجتمعية واحجزها بسعر واضح، وساهم في حماية مرجان البحر الأحمر.', 'Discover and book Aqaba’s sea, nature and community experiences at clear prices, and help protect Red Sea coral.'), title: ['عيش التجربة | تجارب العقبة وحماية بحرها', 'Live the Experience | Things to do in Aqaba, reef first'] },
  p('experiences', '/experiences', 'كل تجارب العقبة', 'All experiences in Aqaba', 'ابحث في تجارب العقبة حسب السعر والمدة والتاريخ والمكان، من الغوص إلى الفخار.', 'Search Aqaba experiences by price, duration, date and place, from diving to pottery.', { h1: ['تجارب العقبة', 'Aqaba experiences'], intro: ['اختر ما يناسب يومك. السعر والمقاعد ظاهرة قبل الحجز.', 'Pick what suits your day. Price and seats are clear before you book.'] }),
  cat('marine', 'التجارب البحرية', 'Sea experiences', 'غوص وسنوركل وقوارب ورياضات مائية، مع قواعد واضحة تحمي الشعاب.', 'Diving, snorkelling, boats and water sports, with clear rules that protect the reef.'),
  cat('eco', 'التجارب البيئية', 'Reef and nature experiences', 'تعلّم عن المرجان وشارك في تنظيف البحر واغطس من دون أن تترك أثراً.', 'Learn about coral, help clean the sea and dive without leaving a mark.'),
  cat('community', 'المجتمع والتراث', 'Community and heritage', 'اطبخ مع أهل العقبة واخرج مع صياديها وتعلّم حرفها من أصحابها.', 'Cook with local families, go out with fishers and learn crafts from their makers.'),
  cat('leisure', 'الجولات والترفيه', 'Tours and leisure', 'جولات في المدينة والصحراء وأنشطة عائلية وثقافية لكل الأعمار.', 'City and desert tours, family days and cultural outings for all ages.'),
  p('experience', '/experience-details', 'تفاصيل التجربة', 'Experience details', 'تفاصيل تجربة في العقبة: السعر والمواعيد والسلامة وحماية المرجان.', 'An experience in Aqaba: price, times, safety and reef care.', { template: true }),
  p('checkout', '/checkout', 'إتمام الحجز', 'Complete your booking', 'راجع حجزك وادفع واستلم تذكرتك.', 'Review, pay and get your ticket.', { noindex: true }),
  p('live', '/live', 'التجربة الافتراضية', 'Virtual experience', 'جرّب الصيد والغوص وقيادة القارب في خليج العقبة بمحاكاة ثلاثية الأبعاد، ثم احجز التجربة الحقيقية.', 'Try fishing, diving and driving a boat in the Gulf of Aqaba in 3D, then book the real trip.'),
  p('reef', '/reef', 'احمِ مرجان العقبة', 'Protect Aqaba’s reef', 'كيف تزور شعاب العقبة من دون أن تؤذيها، وقواعد المحمية، وكيف تبلّغ عن ضرر.', 'How to visit Aqaba’s reef without harming it, the reserve’s rules and how to report damage.'),
  p('initiatives', '/initiatives', 'المبادرات البيئية', 'Environmental initiatives', 'مبادرات تنظيف البحر والشاطئ وتدريب مراقبي الشعاب في العقبة.', 'Sea and beach clean-ups and reef watcher training in Aqaba.'),
  p('about', '/about', 'عن المنصة', 'About', 'منصة تجمع تجارب العقبة وتدعم الاقتصاد الأزرق وتحمي المرجان.', 'A platform for Aqaba experiences that supports the blue economy and protects coral.', { page: 'static' }),
  p('contact', '/contact', 'تواصل معنا', 'Contact', 'اكتب لفريق عيش التجربة.', 'Write to the Live the Experience team.'),
  p('privacy', '/privacy', 'سياسة الخصوصية', 'Privacy policy', 'ما نجمعه من بيانات ولماذا.', 'What data we collect and why.', { page: 'static' }),
  p('terms', '/terms', 'شروط الاستخدام', 'Terms of use', 'شروط استخدام المنصة والحجز.', 'Terms for using the platform and booking.', { page: 'static' }),
  p('credits', '/credits', 'المصادر', 'Sources', 'مصادر الصور والمعلومات والبرمجيات.', 'Photo, fact and software sources.', { page: 'static' }),
  p('login', '/login', 'تسجيل الدخول', 'Sign in', 'ادخل إلى حسابك.', 'Sign in to your account.', auth),
  p('register', '/register', 'إنشاء حساب', 'Create account', 'أنشئ حسابك المجاني.', 'Create your free account.', auth),
  p('forgot', '/forgot-password', 'نسيت كلمة المرور', 'Forgot password', 'استعد الوصول إلى حسابك.', 'Get back into your account.', auth),
  p('reset', '/reset-password', 'كلمة مرور جديدة', 'New password', 'اختر كلمة مرور جديدة.', 'Choose a new password.', auth),
  p('confirm', '/confirm', 'تفعيل الحساب', 'Activate account', 'أكّد بريدك.', 'Confirm your email.', auth),
  ...[['profile', 'حسابي', 'My account'], ['bookings', 'حجوزاتي', 'My bookings'], ['favorites', 'المفضلة', 'Favourites'], ['provider', 'لوحة المزوّد', 'Host dashboard'], ['admin', 'لوحة الإدارة', 'Administration']].map(([f, ar, en]) => p(f, `/${f}`, ar, en, ar, en, { noindex: true })),
  ...['bookings', 'calendar', 'experiences', 'earnings', 'business', 'security'].map((x) => p('provider', `/provider/${x}`, 'صفحات المزوّد', 'Host pages', 'صفحات المزوّد', 'Host pages', { noindex: true })),
  p('404', '/404', 'الصفحة غير موجودة', 'Page not found', 'الصفحة غير موجودة.', 'Page not found.', { page: 'static', noindex: true }),
];
