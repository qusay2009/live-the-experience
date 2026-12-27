# مصادر المعلومات والصور

| المعلومة في الموقع | المصدر |
|---|---|
| أكثر من 150 نوع مرجان صلب و500 نوع أسماك، والإدراج في التراث العالمي سنة 2026، وإحداثيات المحمية | [UNESCO](https://whc.unesco.org/en/list/1742) |
| قواعد زيارة المحمية، وطول ساحلها 7 كم، وبريد الإدارة | [ASEZA](https://www.aseza.jo/EN/Pages/Aqaba_Marine_Reserve) |
| موقع قلعة العقبة | [Wikipedia](https://en.wikipedia.org/wiki/Aqaba_Fortress) |
| لمس المرجان يجرح طبقته الحية الرقيقة ويجهده | [NOAA](https://www.noaa.gov/media/61504) |
| سرعة نمو المرجان: الكتلي 0.3 إلى 2 سم في السنة، والمتفرع حتى 10 سم | [NOAA](https://oceanservice.noaa.gov/education/tutorial_corals/coral04_reefs.html) |
| تعليمات الغوص والرسو والصيد: لا لمس ولا استناد، والطفو فوق الرمل أولاً، والعوّامات، وإعادة السمك الصغير بيد مبلولة | [هيئة الحاجز المرجاني العظيم](https://www.gbrmpa.gov.au/access/responsible-reef-practices) |
| ضربات الزعانف تضر المرجان، والرمل المثار يخنقه | [Florida's Coral Reef](https://floridascoralreef.org/responsible-practices/diving-and-snorkeling) |
| السارية: ارتفاعها 130 متراً، وعلمها 60 × 30 متراً | [Wikipedia](https://en.wikipedia.org/wiki/Aqaba_Flagpole) |
| أسعار الدولار والريال والدرهم مقابل الدينار | أسعار الربط الرسمية: 0.709 دينار، و3.75 ريال، و3.6725 درهم للدولار |

كل التجارب والأسعار والمواعيد والتقييمات والمبادرات أمثلة من إعداد فريق المشروع، وعليها علامة Demo. لا تمثل شركات حقيقية.

**الرسومات والشعار** رُسمت خصيصاً للمشروع بالكود (`scripts/art.mjs`).

**الصور الفوتوغرافية**: مؤلف كل صورة ورخصتها ورابطها في `src/images/manifest.json`، وتظهر للزوار في صفحة "مصادر الصور والمعلومات". كلها من العقبة حسب مكان التصوير المعلن في صفحة الصورة وما يظهر فيها، ما عدا صورة وادي رم. لا يظهر فيها وجه يمكن التعرف عليه. أربعة أنشطة ليس لها صورة مرخصة من العقبة، ولذلك تظهر برسم: تنظيف القاع، والمأكولات البحرية، والطبخ، والفخار. ضع صورتك في `src/images`، وأضف بياناتها إلى `manifest.json`، ثم احذف `node_modules/.cache/photos` وابنِ المشروع.

**خلفية المشهد ثلاثي الأبعاد** (`src/static/3d`) مقصوصة من صورة العقبة في الصفحة الرئيسية (Tranthangnhat، رخصة Pexels). غُطي شخصان بعيدان فيها بأشجار مجاورة. باقي المشهد مرسوم بالكود، والأشخاص من Microsoft Rocketbox.

**البرمجيات**: خط Cairo (SIL OFL 1.1)، Leaflet (BSD-2-Clause)، Chart.js (MIT)، Three.js (MIT)، نماذج الأشخاص Microsoft Rocketbox (MIT، النص في `src/static/3d/people/LICENSE.txt`)، qrcode-generator (MIT)، بيانات الخرائط © OpenStreetMap (ODbL).
