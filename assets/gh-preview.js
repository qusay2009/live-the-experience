(() => {
  const BASE = '/live-the-experience';
  const RESERVE = { lat: 29.42972, lng: 34.97556, location_ar: 'محمية العقبة البحرية، الشاطئ الجنوبي', location_en: 'Aqaba Marine Reserve, South Coast' };
  const COAST = { lat: null, lng: null, location_ar: 'المناطق البحرية المسموحة، العقبة', location_en: 'Permitted sea zones, Aqaba' };
  const TOWN = { lat: null, lng: null, location_ar: 'وسط مدينة العقبة', location_en: 'Aqaba town centre' };
  const FORT = { lat: 29.52167, lng: 35.00194, location_ar: 'قلعة العقبة، وسط المدينة', location_en: 'Aqaba Fort, town centre' };

  const ALL = ['briefing', 'no_touch', 'mooring', 'small_groups', 'no_feeding', 'reef_safe_sunscreen', 'no_plastic', 'reports_damage'];
  const reef = (...skip) => ALL.filter((k) => !skip.includes(k));
  const sea = (skip = []) => ({ is_marine: true, reef_practices: reef(...skip) });

  const CATS = {
    1: { slug: 'marine', name_ar: 'التجارب البحرية', name_en: 'Sea experiences' },
    2: { slug: 'eco', name_ar: 'التجارب البيئية', name_en: 'Reef and nature' },
    3: { slug: 'community', name_ar: 'المجتمع والتراث', name_en: 'Community and heritage' },
    4: { slug: 'leisure', name_ar: 'الجولات والترفيه', name_en: 'Tours and leisure' },
  };

  const S = {
    dive: [
      ['إقرار صحي قبل النزول، وقد تُطلب موافقة طبيب', 'الغوص مع مدرب أو مرشد معتمد فقط', 'عدم الطيران خلال 18 ساعة على الأقل بعد الغوص', 'فحص المعدات والاتفاق على الإشارات قبل دخول الماء'],
      ['Health declaration before entering; a doctor’s approval may be needed', 'Dive only with a certified instructor or guide', 'No flying for at least 18 hours after diving', 'Equipment check and hand signals agreed before entering the water'],
    ],
    swim: [
      ['ارتداء سترة النجاة أو أداة الطفو طوال الوقت في الماء', 'البقاء ضمن المجموعة وعلى مرأى من المرشد', 'إبلاغ الطاقم بأي حالة صحية قبل الانطلاق'],
      ['Wear a life jacket or float the whole time you are in the water', 'Stay with the group and in sight of the guide', 'Tell the crew about any health condition before setting off'],
    ],
    boat: [
      ['سترة نجاة لكل راكب بمقاسه', 'الالتزام بتعليمات القبطان أثناء الحركة والرسو', 'قد تُلغى الرحلة إذا كانت حالة البحر غير مناسبة'],
      ['A life jacket in the right size for every passenger', 'Follow the captain’s instructions while moving and mooring', 'The trip may be cancelled if sea conditions are not suitable'],
    ],
    speed: [
      ['سترة نجاة إلزامية وإحاطة أمان قبل البدء', 'غير مناسب للحوامل ولمن لديهم مشاكل في الظهر أو القلب', 'البقاء داخل المنطقة المحددة وبعيداً عن المحمية البحرية والسبّاحين'],
      ['Life jacket is mandatory and a safety briefing comes first', 'Not suitable in pregnancy or with back or heart conditions', 'Stay inside the marked zone, away from the marine reserve and swimmers'],
    ],
    land: [
      ['ماء كافٍ وغطاء للرأس وواقي شمس', 'حذاء مريح مغلق', 'مرافقة الأطفال من شخص بالغ طوال الوقت'],
      ['Enough water, a hat and sun protection', 'Comfortable closed shoes', 'Children stay with an adult at all times'],
    ],
    kitchen: [
      ['أخبرنا بأي حساسية طعام قبل الموعد', 'الانتباه للأسطح الساخنة وأدوات التقطيع', 'مرافقة الأطفال من شخص بالغ طوال الوقت'],
      ['Tell us about any food allergy beforehand', 'Take care around hot surfaces and knives', 'Children stay with an adult at all times'],
    ],
  };

  const T = {
    sea: [
      ['الحضور قبل الموعد بنصف ساعة', 'الالتزام بميثاق المرجان: لا لمس ولا وقوف ولا جمع', 'يحق للمشرف إيقاف مشاركة من يخالف تعليمات السلامة أو حماية الشعاب'],
      ['Arrive 30 minutes early', 'Keep the reef promise: no touching, standing or collecting', 'The leader may stop anyone who ignores safety or reef rules'],
    ],
    cert: [
      ['بطاقة غوص معتمدة سارية وسجل غطسات حديث', 'الالتزام بميثاق المرجان: لا لمس ولا وقوف ولا جمع', 'يقرر المشرف توزيع المهام حسب الخبرة وحالة البحر'],
      ['A valid diving certification card and a recent dive log', 'Keep the reef promise: no touching, standing or collecting', 'The leader assigns tasks by experience and sea conditions'],
    ],
    land: [
      ['الحضور قبل الموعد بربع ساعة', 'لباس محتشم ومريح يناسب المكان', 'استئذان الناس قبل تصويرهم'],
      ['Arrive 15 minutes early', 'Modest, comfortable clothing that suits the place', 'Ask people before photographing them'],
    ],
  };

  const PACK = {
    dive: [['المعدات والهواء والأثقال', 'مرشد أو مدرب مرافق', 'إحاطة عن المرجان قبل النزول', 'ماء للشرب بأكواب متعددة الاستخدام'], ['Gear, air and weights', 'A guide or instructor with you', 'A reef briefing before entering', 'Drinking water in reusable cups'], ['ملابس سباحة ومنشفة', 'قميص واقٍ من الشمس بدلاً من الكريم'], ['Swimwear and a towel', 'A sun shirt instead of sunscreen']],
    boat: [['القارب والقبطان والوقود', 'سترات نجاة بكل المقاسات', 'ماء للشرب بأكواب متعددة الاستخدام'], ['Boat, captain and fuel', 'Life jackets in every size', 'Drinking water in reusable cups'], ['قبعة ونظارة شمسية', 'حذاء لا ينزلق'], ['Hat and sunglasses', 'Shoes that do not slip']],
    fish: [['القارب والصياد والوقود', 'عدة الصيد والطعم', 'سترات نجاة'], ['Boat, fisher and fuel', 'Fishing tackle and bait', 'Life jackets'], ['قبعة وماء إضافي', 'ملابس لا تخاف عليها من البلل'], ['A hat and extra water', 'Clothes that can get wet']],
    land: [['المرشد أو صاحب الحرفة', 'المواد والأدوات المذكورة في الوصف'], ['The guide or maker', 'Materials and tools named in the description'], ['ماء وحذاء مريح'], ['Water and comfortable shoes']],
  };
  const extras = (act, isMarine) => {
    const k = /fish/.test(act) ? 'fish' : /dive|marine-life|cleanup|coral|buoyancy/.test(act) ? 'dive' : isMarine ? 'boat' : 'land';
    const [includes_ar, includes_en, bring_ar, bring_en] = PACK[k];
    return { includes_ar, includes_en, bring_ar, bring_en };
  };

  const mk = (id, catId, slug, act, price, dur, people, place, safety, terms, ar, en, extra = {}) => {
    const flags = { is_marine: false, needs_certificate: false, reef_practices: [], ...extra };
    return {
      id: `demo-${id}`,
      slug,
      activity: act,
      category: CATS[catId].slug,
      category_obj: CATS[catId],
      title_ar: ar[0], summary_ar: ar[1], description_ar: ar[2],
      title_en: en[0], summary_en: en[1], description_en: en[2],
      price_jod: price, duration_min: dur,
      min_people: people[0], max_people: people[1], min_age: people[2] ?? 0,
      ...place,
      ...extras(act, flags.is_marine),
      safety_ar: S[safety][0], safety_en: S[safety][1],
      terms_ar: T[terms][0], terms_en: T[terms][1],
      is_marine: flags.is_marine,
      needs_certificate: flags.needs_certificate,
      reef_practices: flags.reef_practices,
      reef_score: flags.reef_practices.length,
      instant_confirm: true,
      is_demo: true,
      rating_avg: 0,
      rating_count: 0,
      provider: { id: 'demo-provider', business_name: 'مزوّد تجريبي | Demo Host', description: 'بيانات تجريبية للعرض فقط على GitHub Pages.', is_demo: true },
      image: { asset_key: act, alt_ar: ar[0], alt_en: en[0] },
      images: [{ asset_key: act, alt_ar: ar[0], alt_en: en[0], sort: 0 }],
    };
  };

  const EXPERIENCES = [
    mk(1, 1, 'coral-reef-dive', 'reef-dive', 45, 180, [1, 6, 12], RESERVE, 'dive', 'cert',
      ['غوص بين الشعاب المرجانية', 'غطستان مع مرشد في محمية العقبة البحرية، بين حدائق مرجان وأسماك ملونة قريبة من الشاطئ.', 'تبدأ التجربة بإحاطة عن الموقع وعن سلوك الغوص الذي لا يؤذي المرجان، ثم ننزل في غطستين بينهما استراحة على السطح. المجموعة صغيرة عن قصد حتى يبقى التحكم بالطفو سهلاً ولا يلمس أحد القاع.\n\nسترى مرجاناً صلباً وليّناً وأسماك المهرج والفراشة، وقد تمرّ سلحفاة إن حالفنا الحظ. لا نعد برؤية كائن بعينه لأننا ضيوف في بيتها.'],
      ['Dive the coral gardens', 'Two guided dives in the Aqaba Marine Reserve, among coral gardens and bright fish close to shore.', 'We start with a site briefing and the diving habits that keep coral safe, then make two dives with a surface break between them. Groups are small on purpose, so buoyancy stays easy to control and nobody touches the bottom.\n\nExpect hard and soft corals, clownfish and butterflyfish, and perhaps a turtle if we are lucky. We never promise a particular animal, because we are guests in its home.'],
      { ...sea(), needs_certificate: true }),
    mk(2, 1, 'first-dive-lesson', 'dive-lesson', 35, 150, [1, 4, 10], RESERVE, 'dive', 'sea',
      ['أول غطسة مع مدرب', 'درس عملي للمبتدئين ينتهي بغطسة ضحلة هادئة برفقة مدرب معتمد. لا تحتاج إلى خبرة سابقة.', 'نتعلم التنفس تحت الماء ومعادلة الضغط والإشارات الأساسية في مياه ضحلة، ثم ننزل مع المدرب إلى عمق بسيط يناسب المبتدئين. مدرب واحد لعدد قليل من المشاركين.\n\nأول ما نعلّمه هو الطفو من دون لمس القاع، لأن أول عادة تتعلمها في الغوص هي التي تبقى معك وتحمي المرجان.'],
      ['Your first dive, with an instructor', 'A hands-on beginner lesson that ends with a calm, shallow dive beside a certified instructor. No experience needed.', 'You learn to breathe underwater, equalise and use basic signals in shallow water, then go down with the instructor to a depth that suits beginners. One instructor looks after only a few people.\n\nThe first skill we teach is floating without touching the bottom. The habit you learn first is the one you keep, and it is the one that protects coral.'], sea()),
    mk(3, 1, 'glass-boat-trip', 'boat-trip', 15, 90, [1, 12, 0], RESERVE, 'boat', 'sea',
      ['رحلة قارب فوق المرجان', 'جولة هادئة بقارب زجاجي القاع تشاهد فيها الشعاب من دون أن تبتلّ.', 'خيار مناسب للعائلات ولمن لا يسبح. يتحرك القارب ببطء ويقف على العوّامات المخصصة بدل إلقاء المرساة، فيما يشرح المرشد ما تراه تحتك.\n\nأحضر نظارة شمسية وقبعة، واترك أكياس الخبز في البيت: إطعام الأسماك يخلّ بتوازن الشعاب.'],
      ['Boat trip above the reef', 'A gentle glass-bottom boat tour that shows you the reef without getting wet.', 'A good choice for families and non-swimmers. The boat moves slowly and ties up to fixed buoys instead of dropping anchor while the guide explains what is passing beneath you.\n\nBring sunglasses and a hat, and leave the bread at home: feeding fish upsets the balance of the reef.'], sea()),
    mk(4, 1, 'private-launch-cruise', 'launch-cruise', 60, 180, [2, 10, 0], COAST, 'boat', 'sea',
      ['جولة لانش وقت الغروب', 'ثلاث ساعات في الخليج مع توقف للسباحة ومشهد غروب خلف جبال سيناء.', 'ينطلق اللانش بعد العصر على طول الساحل، ويتوقف للسباحة في موقع يحدده القبطان حسب حالة البحر، ثم نعود مع الغروب. المشروبات في عبوات قابلة لإعادة الاستخدام.\n\nالسعر للشخص، والحد الأدنى شخصان.'],
      ['Sunset launch cruise', 'Three hours on the gulf with a swim stop and the sun setting behind the Sinai mountains.', 'The launch leaves in the late afternoon, follows the coast, stops for a swim where the captain judges conditions are right, and returns at sunset. Drinks come in reusable containers.\n\nThe price is per person, with a minimum of two.'], sea(['small_groups'])),
    mk(5, 1, 'fishing-with-locals', 'fishing', 30, 240, [1, 5, 8], COAST, 'boat', 'sea',
      ['رحلة صيد مع صياد من العقبة', 'اخرج فجراً مع صياد محلي وتعلّم الصيد بالخيط خارج حدود المحمية.', 'الصيد ممنوع بكل أشكاله داخل محمية العقبة البحرية، لذلك تتم هذه الرحلة في المناطق المسموحة فقط ومع صياد مرخّص. ستتعلم ربط الخيط واختيار الطُّعم وقراءة البحر، وتسمع حكايات المهنة.\n\nنعيد الأسماك الصغيرة وأسماك الشعاب إلى الماء، ونأخذ الخيوط والصنانير التالفة معنا إلى الشاطئ.'],
      ['Fishing trip with an Aqaba fisher', 'Head out at dawn with a local fisher and learn hand-line fishing outside the reserve.', 'All fishing is banned inside the Aqaba Marine Reserve, so this trip runs only in permitted areas with a licensed fisher. You learn to tie a line, choose bait and read the water, and you hear the stories that come with the trade.\n\nSmall fish and reef fish go back in the water, and worn lines and hooks come back to shore with us.'], sea(['no_feeding', 'small_groups'])),
    mk(6, 1, 'jet-ski-ride', 'jet-ski', 25, 30, [1, 2, 16], COAST, 'speed', 'sea',
      ['جت سكي في المنطقة المخصصة', 'نصف ساعة من السرعة على ماء مفتوح بعد إحاطة أمان قصيرة، بعيداً عن الشعاب.', 'بعد شرح القيادة والإشارات تنطلق داخل منطقة محددة بالعوّامات وبمتابعة من الطاقم. المسار بعيد عن المحمية والمياه الضحلة لأن المحركات السريعة تؤذي المرجان والسلاحف.\n\nالسعر للشخص. يلزم إبراز هوية للسائق.'],
      ['Jet ski in the marked zone', 'Half an hour of speed on open water after a short safety briefing, well away from the reef.', 'After learning the controls and signals you ride inside a buoyed zone while the crew watches. The course stays away from the reserve and shallow water, because fast engines harm coral and turtles.\n\nThe price is per person. Drivers must show ID.'], sea(['small_groups', 'no_feeding', 'no_plastic'])),
    mk(7, 1, 'banana-boat', 'banana-boat', 8, 20, [3, 8, 10], COAST, 'speed', 'sea',
      ['بنانا بوت مع الأصحاب', 'عشرون دقيقة من الضحك والرذاذ لمجموعة من ثلاثة أشخاص فأكثر.', 'يسحب القارب المجموعة في مسار مفتوح بسرعة تناسب أصغر مشارك. توقّع أن تقع في الماء مرة على الأقل، لذلك نبدأ بشرح طريقة العودة إلى القارب.\n\nالمسار بعيد عن الشعاب والسبّاحين.'],
      ['Banana boat with friends', 'Twenty minutes of spray and laughter for groups of three or more.', 'A boat tows the group along an open course at a speed that suits the youngest rider. Expect to fall in at least once, which is why we start by showing you how to climb back on.\n\nThe course stays clear of the reef and swimmers.'], sea(['small_groups', 'no_feeding', 'no_plastic'])),
    mk(8, 1, 'parasailing', 'parasailing', 30, 45, [1, 2, 12], COAST, 'speed', 'sea',
      ['الطيران المظلّي فوق الخليج', 'حلّق فوق الماء وشاهد العقبة والجبال من الأعلى.', 'تنطلق وتهبط من القارب نفسه برفقة طاقم مدرّب. التحليق يستغرق دقائق، وبقية الوقت للتجهيز والإحاطة وانتظار دورك.\n\nيعتمد الموعد على سرعة الريح، وإذا لم تكن مناسبة نعيد الجدولة أو نلغي.'],
      ['Parasailing over the gulf', 'Rise above the water and see Aqaba and its mountains from the air.', 'You take off from and land on the boat with a trained crew. The flight itself lasts minutes; the rest of the time is preparation, briefing and waiting for your turn.\n\nThe slot depends on wind speed. If it is not suitable, we reschedule or cancel.'], sea(['small_groups', 'no_feeding'])),
    mk(9, 1, 'group-day-at-sea', 'group-cruise', 28, 360, [1, 25, 0], COAST, 'boat', 'sea',
      ['يوم بحري جماعي', 'يوم كامل على القارب مع سنوركل في موقعين وغداء على السطح.', 'مناسب للأصدقاء والعائلات والمسافرين المنفردين. نقف في موقعين للسنوركل مع مرشد لكل مجموعة، ونتناول الغداء بين الموقعين في أطباق قابلة لإعادة الاستخدام.\n\nأحضر قميص سباحة بأكمام طويلة: يحميك من الشمس ويقلّل الحاجة إلى الواقي الكيميائي في الماء.'],
      ['Group day at sea', 'A full day on the boat with two snorkel stops and lunch on deck.', 'Good for friends, families and solo travellers. We make two snorkel stops with a guide for each group and serve lunch in between on reusable plates.\n\nBring a long-sleeved swim shirt. It protects you from the sun and means less sunscreen in the water.'], sea(['small_groups'])),
    mk(10, 1, 'responsible-snorkel-safari', 'marine-life', 18, 120, [1, 8, 7], RESERVE, 'swim', 'sea',
      ['مشاهدة الحياة البحرية بمسؤولية', 'سنوركل بطيء مع مرشد يعلّمك كيف ترى أكثر من دون أن تزعج أحداً.', 'نسبح ببطء ونحافظ على مسافة ثابتة من الكائنات، لأن السمكة التي لا تهرب منك تريك سلوكها الحقيقي. يوزّع المرشد بطاقة أنواع مقاومة للماء لتسجّل ما تراه.\n\nممنوع اللمس والمطاردة والإطعام. الصور مرحّب بها من دون فلاش.'],
      ['Watch marine life responsibly', 'Slow snorkelling with a guide who shows you how to see more by disturbing less.', 'We swim slowly and keep a steady distance, because a fish that is not fleeing shows you how it really lives. The guide hands out a waterproof species card so you can record what you see.\n\nNo touching, chasing or feeding. Photos are welcome, without flash.'], sea()),

    mk(11, 2, 'seabed-cleanup-dive', 'cleanup', 12, 180, [1, 10, 15], RESERVE, 'dive', 'cert',
      ['غطسة تنظيف قاع البحر', 'مبادرة بإشراف مختصين للغواصين المعتمدين لجمع المخلفات من القاع وتوثيقها.', 'نجمع البلاستيك والعلب والخيوط المهملة بأدوات مناسبة، ونترك كل ما نما عليه المرجان في مكانه لأن انتزاعه قد يضرّ أكثر مما ينفع. على الشاطئ نفرز ما جمعناه ونسجّل الأنواع والكميات.\n\nمن لا يحمل شهادة غوص يستطيع المشاركة في فريق الشاطئ.'],
      ['Seabed clean-up dive', 'A supervised initiative for certified divers to collect and record litter from the seabed.', 'We collect plastic, cans and lost fishing line with the right tools, and leave anything coral has grown on, because pulling it off can do more harm than good. Back on shore we sort the litter and record types and amounts.\n\nNo diving certificate? You can join the beach team.'], { ...sea(), needs_certificate: true }),
    mk(12, 2, 'coral-discovery', 'coral-closeup', 14, 90, [1, 10, 6], RESERVE, 'swim', 'sea',
      ['اكتشف المرجان عن قرب', 'جلسة تعريفية على الشاطئ ثم سنوركل موجّه لتمييز أشكال المرجان.', 'هل المرجان حيوان أم نبات أم صخر؟ نبدأ بعيّنات تعليمية وصور، ثم ننزل لنبحث عن المرجان المتفرّع والطبقي والدماغي في مكانه.\n\nالنشاط مناسب للأطفال من عمر ست سنوات مع مرافق بالغ يجيد السباحة.'],
      ['Meet the coral', 'A short beach session, then a guided snorkel to tell coral shapes apart.', 'Is coral an animal, a plant or a rock? We begin with teaching samples and pictures, then go in to find branching, table and brain corals where they live.\n\nSuitable for children from six, with an adult who can swim.'], sea()),
    mk(13, 2, 'biodiversity-walk', 'biodiversity', 10, 120, [1, 12, 6], RESERVE, 'land', 'sea',
      ['جولة التنوع الحيوي البحري', 'مشي على الشاطئ ومشاهدة من السطح للتعرف على كائنات الخليج وعلاقتها ببعضها.', 'يسجَّل في محمية العقبة البحرية أكثر من 150 نوعاً من المرجان الصلب وأكثر من 500 نوع من الأسماك. نتعرّف على بعضها، وعلى أعشاب البحر التي تتغذى عليها السلاحف، ونفهم كيف يعتمد كل كائن على الآخر.\n\nلا يلزم النزول إلى الماء.'],
      ['Marine biodiversity walk', 'A beach walk and surface viewing to meet the gulf’s species and see how they depend on each other.', 'More than 150 hard coral species and over 500 fish species are recorded in the Aqaba Marine Reserve. We meet some of them, look at the seagrass that turtles graze, and see how each depends on the others.\n\nYou do not need to enter the water.'], sea()),
    mk(14, 2, 'low-impact-dive-clinic', 'buoyancy', 40, 180, [1, 4, 12], RESERVE, 'dive', 'cert',
      ['ورشة الغوص المسؤول', 'حسّن طفوك وتموضعك حتى تغوص قرب المرجان من دون أن تلمسه.', 'معظم الضرر الذي يسببه الغواصون غير مقصود: زعنفة تضرب فرعاً أو خرطوم يتدلى على القاع. في هذه الورشة نصوّر حركتك تحت الماء ونراجعها معاً، ثم نعيد الغطسة.\n\nتخرج بقائمة شخصية من ثلاث عادات تركّز عليها في غطساتك القادمة.'],
      ['Low-impact diving clinic', 'Improve your buoyancy and trim so you can dive near coral without touching it.', 'Most diver damage is accidental: a fin that clips a branch, a hose that drags along the bottom. In this clinic we film you underwater, review it together and then dive again.\n\nYou leave with three personal habits to work on next time.'], { ...sea(), needs_certificate: true }),
    mk(15, 2, 'beach-initiative-day', 'beach-initiative', 0, 150, [1, 40, 5], RESERVE, 'land', 'land',
      ['يوم المبادرة البيئية على الشاطئ', 'تطوّع مجاني لتنظيف الشاطئ وفرز ما نجمعه وتسجيله.', 'القطعة التي نلتقطها عن الرمل لن تصل إلى المرجان. نوفّر القفازات والأكياس القابلة لإعادة الاستخدام، ونختم بجدول بسيط يوضّح أكثر أنواع المخلفات تكراراً.\n\nمناسب للمدارس والعائلات ومجموعات العمل.'],
      ['Beach initiative day', 'A free volunteer clean-up where we sort and record what we collect.', 'A piece picked up from the sand never reaches the coral. We provide gloves and reusable bags, and finish with a simple tally of the most common kinds of litter.\n\nGood for schools, families and work teams.']),
    mk(16, 2, 'pollution-awareness', 'awareness', 5, 60, [4, 30, 8], TOWN, 'land', 'land',
      ['ورشة: من الشارع إلى الشعاب', 'ساعة تفاعلية تتبع رحلة كيس بلاستيك من المدينة إلى البحر.', 'نستخدم خريطة كبيرة وقطع مخلفات حقيقية لنفهم كيف يصل التلوث إلى الخليج، وما الذي يغيّره كل واحد منا في يومه. تنتهي الورشة بتعهد يكتبه كل مشارك بنفسه.\n\nيمكن تقديمها بالعربية أو الإنجليزية.'],
      ['Workshop: from street to reef', 'An interactive hour that follows a plastic bag from the city to the sea.', 'With a large map and real pieces of litter we trace how pollution reaches the gulf and what each of us can change in a normal day. Everyone finishes by writing a promise of their own.\n\nAvailable in Arabic or English.']),

    mk(17, 3, 'local-seafood-table', 'local-food', 16, 120, [2, 12, 0], TOWN, 'kitchen', 'land',
      ['مائدة عقباوية: صيادية وسمك', 'غداء بيتي حول الصيادية وحكايات المطبخ البحري في العقبة.', 'الصيادية رز بالبصل المحمّر والبهارات مع سمك طازج، وهي من أشهر أطباق العقبة. نجلس حول مائدة واحدة ونتحدث عن مصدر السمك وموسمه.\n\nتتوفر خيارات نباتية عند الطلب المسبق.'],
      ['An Aqaba table: sayadieh and fish', 'A home-style lunch built around sayadieh and the stories of Aqaba’s sea kitchen.', 'Sayadieh is rice with browned onion and spices, served with fresh fish, and one of Aqaba’s best-known dishes. We sit at one table and talk about where the fish comes from and when it is in season.\n\nVegetarian options are available if you ask in advance.']),
    mk(18, 3, 'a-day-with-a-fisherman', 'fisherman-day', 22, 180, [1, 4, 8], COAST, 'boat', 'sea',
      ['نهار مع صياد', 'رافق صياداً في تجهيز الشباك والقارب وبيع الصيد في السوق.', 'هذه التجربة عن المهنة أكثر من السمك: كيف تُصلَّح الشبكة، وكيف يُختار مكان الصيد المسموح، وماذا يحدث عندما يعود القارب فارغاً. نختم بكأس شاي على الرصيف.\n\nيذهب مقابل التجربة إلى الصياد مباشرة عند تفعيل مزوّد حقيقي.'],
      ['A day with a fisherman', 'Join a fisher as he prepares nets and boat and sells the catch at the market.', 'This is about the trade more than the fish: how a net is mended, how a permitted spot is chosen, and what happens when the boat comes back empty. We finish with tea on the dock.\n\nOnce a real host is active, the fee goes to the fisher.'], sea(['small_groups', 'no_feeding'])),
    mk(19, 3, 'maritime-trades', 'maritime-trades', 9, 90, [1, 10, 7], TOWN, 'land', 'land',
      ['مهن البحر في العقبة', 'جولة على أصحاب المهن البحرية: صيانة القوارب ونسج الشباك وتجهيز معدات الغوص.', 'نزور ورشاً صغيرة ونستمع إلى أصحابها وهم يعملون. ستجرّب عقدة بحرية أو اثنتين، وتعرف كيف تغيّرت المهنة خلال جيل واحد.\n\nالورش أماكن عمل حقيقية، فالرجاء اتباع تعليمات أصحابها.'],
      ['Aqaba’s sea trades', 'Meet the people who repair boats, mend nets and service diving gear.', 'We visit small workshops and listen to their owners while they work. You try a sailor’s knot or two and hear how the trade has changed in a single generation.\n\nThese are working places, so please follow the owners’ instructions.']),
    mk(20, 3, 'pottery-workshop', 'pottery', 14, 120, [1, 8, 6], TOWN, 'land', 'land',
      ['ورشة فخار وحِرف يدوية', 'اصنع قطعتك بيديك بنقوش مستوحاة من البحر الأحمر.', 'تبدأ الورشة بتجهيز الطين، ثم التشكيل على الدولاب أو باليد حسب رغبتك. نقترح نقوش أمواج ومرجان، والقرار لك.\n\nتحتاج القطعة إلى تجفيف وحرق قبل أن تستلمها، ويُتفق على ذلك مع الحِرفي.'],
      ['Pottery and craft workshop', 'Make your own piece with patterns inspired by the Red Sea.', 'We prepare the clay, then shape it on the wheel or by hand, whichever you prefer. Waves and coral are our suggested patterns, but the choice is yours.\n\nPieces need drying and firing before you can collect them, which you arrange with the maker.']),
    mk(21, 3, 'cooking-class', 'cooking', 20, 150, [2, 8, 8], TOWN, 'kitchen', 'land',
      ['تعلّم الطبخ العقباوي', 'حضّر طبقاً رئيسياً ومقبلات مع طاهية من المدينة، ثم كُل ما طبخت.', 'نختار المكونات معاً، ونتعلم تتبيل السمك وضبط بهارات الصيادية، ثم نجلس إلى المائدة. تأخذ معك الوصفات مكتوبة بالعربية والإنجليزية.\n\nنختار أسماكاً ليست من أسماك الشعاب.'],
      ['Learn to cook like Aqaba', 'Prepare a main dish and starters with a local cook, then eat what you made.', 'We choose ingredients together, learn to season the fish and balance sayadieh spices, then sit down to eat. You take the recipes home in Arabic and English.\n\nWe use fish that do not come from the reef.']),
    mk(22, 3, 'community-evening', 'community', 7, 120, [1, 25, 0], TOWN, 'land', 'land',
      ['أمسية مجتمعية على البحر', 'لقاء خفيف مع أهل المدينة: موسيقى وشاي وألعاب شعبية.', 'أمسية بسيطة تجمع الزوار والعائلات المحلية، من دون عروض مصطنعة. قد تكون هناك سمسمية أو قصة أو لعبة طاولة، حسب من حضر.\n\nنطلب من الجميع إحضار كوبه الخاص.'],
      ['Community evening by the sea', 'An easy-going evening with local people: music, tea and traditional games.', 'A simple evening that brings visitors and local families together, with nothing staged. There may be a simsimiyya, a story or a board game, depending on who turns up.\n\nWe ask everyone to bring their own cup.']),

    mk(23, 4, 'aqaba-old-town-tour', 'city-tour', 12, 150, [1, 15, 0], FORT, 'land', 'land',
      ['جولة العقبة القديمة والقلعة', 'مشي بين القلعة والأسواق مع حكايات المدينة من أيلة إلى الثورة العربية.', 'يعود شكل القلعة الحالي في معظمه إلى القرن السادس عشر، وكانت خاناً على طريق الحجاج. نمشي منها إلى الأسواق ونتذوق البهارات والحلويات.\n\nالمسار سهل، ومناسب لعربات الأطفال في معظمه.'],
      ['Old Aqaba and the fort', 'A walk from the fort through the markets, with stories from Ayla to the Arab Revolt.', 'Most of the fort you see dates from the 16th century, when it served pilgrims on the road to Mecca. From there we walk to the markets to taste spices and sweets.\n\nThe route is easy and mostly suitable for pushchairs.']),
    mk(24, 4, 'family-beach-day', 'family-beach', 11, 240, [2, 20, 0], { lat: null, lng: null, location_ar: 'الشاطئ الجنوبي، العقبة', location_en: 'South Beach, Aqaba' }, 'swim', 'sea',
      ['يوم عائلي على الشاطئ الجنوبي', 'ألعاب رملية وسنوركل للمبتدئين وبحث عن أصداف نتركها في مكانها.', 'برنامج خفيف للأطفال مع مشرف، ومساحة مظللة للأهل. نعلّم الصغار لعبة «انظر ولا تلمس» قبل النزول إلى الماء.\n\nالأصداف بيوت محتملة لسرطانات صغيرة، لذلك نصوّرها ونتركها.'],
      ['Family day at South Beach', 'Sand games, beginner snorkelling and a shell hunt where the shells stay put.', 'An easy programme for children with a leader, and shade for the adults. Before anyone gets in, we teach the little ones the “look, don’t touch” game.\n\nShells can be homes for small crabs, so we photograph them and leave them there.'], sea(['mooring', 'small_groups'])),
    mk(25, 4, 'wadi-rum-day-trip', 'wadi-rum', 38, 480, [2, 12, 5], { lat: null, lng: null, location_ar: 'وادي رم، بالانطلاق من العقبة', location_en: 'Wadi Rum, departing from Aqaba' }, 'land', 'land',
      ['رحلة يوم إلى وادي رم', 'من زرقة البحر إلى حمرة الصحراء في يوم واحد، مع سيارة دفع رباعي ودليل.', 'ننطلق صباحاً من العقبة، ونجول بين الجبال الرملية والنقوش القديمة، ونتناول الغداء في الظل، ثم نعود بعد العصر.\n\nنسير على المسارات الموجودة ونعيد كل مخلفاتنا معنا.'],
      ['Day trip to Wadi Rum', 'From blue sea to red desert in one day, by 4×4 with a guide.', 'We leave Aqaba in the morning, explore the sandstone mountains and ancient inscriptions, have lunch in the shade and return in the late afternoon.\n\nWe keep to existing tracks and bring all our waste back.']),
    mk(26, 4, 'red-sea-culture-night', 'culture-night', 15, 150, [1, 30, 0], TOWN, 'land', 'land',
      ['ليلة ثقافة البحر الأحمر', 'موسيقى السمسمية وقهوة وحكايات البحّارة في أمسية واحدة.', 'السمسمية آلة وترية ارتبطت بمدن البحر الأحمر وأغاني بحّارته. نستمع إليها ونتعرف على إيقاعاتها، ومن يرغب يجرّب العزف.\n\nالأمسية بالعربية مع شرح بالإنجليزية.'],
      ['Red Sea culture night', 'Simsimiyya music, coffee and sailors’ stories in one evening.', 'The simsimiyya is a lyre tied to Red Sea towns and the songs of their sailors. We listen, learn its rhythms and let anyone who wishes have a go.\n\nThe evening is in Arabic, with explanations in English.']),
    mk(27, 4, 'mountain-sunrise-hike', 'hike', 17, 210, [2, 10, 12], { lat: null, lng: null, location_ar: 'جبال العقبة', location_en: 'Aqaba mountains' }, 'land', 'land',
      ['مسير الشروق فوق العقبة', 'مسير متوسط الصعوبة ينتهي بمشهد الخليج عند أول ضوء.', 'نبدأ قبل الفجر بمصابيح رأس، ونصعد بإيقاع هادئ مع استراحات. من الأعلى تظهر حدود البحر والصحراء بوضوح لا تراه من الشاطئ.\n\nيلزم لياقة جيدة وحذاء مشي. لا يناسب من يخاف المرتفعات.'],
      ['Sunrise hike above Aqaba', 'A moderate hike that ends with first light over the gulf.', 'We start before dawn with head torches and climb at a gentle pace with breaks. From the top, the line between sea and desert is clearer than it ever looks from the beach.\n\nYou need good fitness and walking shoes. Not suitable if you are afraid of heights.']),
  ];

  const RAW_REVIEWS = [
    ['coral-reef-dive', 'زائر تجريبي 1', 5, 5, 'الإحاطة عن الطفو قبل النزول غيّرت طريقتي في الغوص. المجموعة صغيرة والوقت كافٍ.'],
    ['coral-reef-dive', 'Demo visitor 2', 4, 5, 'Calm guide and healthy coral. I would have liked a longer surface break.'],
    ['responsible-snorkel-safari', 'زائرة تجريبية 3', 5, 5, 'رأينا أسماكاً أكثر لأننا كنا أبطأ. بطاقة الأنواع فكرة ممتازة للأطفال.'],
    ['glass-boat-trip', 'Demo visitor 4', 4, 4, 'Perfect for my parents, who do not swim. The boat used a buoy, not an anchor.'],
    ['local-seafood-table', 'زائر تجريبي 5', 5, null, 'الصيادية رائعة والجلسة كأنها في بيت العائلة.'],
    ['wadi-rum-day-trip', 'Demo visitor 6', 5, null, 'Sea in the morning, desert by noon. Bring more water than you think.'],
    ['first-dive-lesson', 'زائرة تجريبية 7', 5, 5, 'كنت خائفة في البداية، والمدرب كان صبوراً جداً.'],
    ['aqaba-old-town-tour', 'زائر تجريبي 8', 4, null, 'معلومات كثيرة بأسلوب بسيط، وتذوّق البهارات كان الأجمل.'],
    ['pottery-workshop', 'Demo visitor 9', 4, null, 'Messy, relaxing and well taught.'],
    ['seabed-cleanup-dive', 'زائر تجريبي 10', 5, 5, 'منظمة وواضحة. تعلّمت متى أترك القطعة مكانها.'],
  ];

  const EXP_BY_SLUG = Object.fromEntries(EXPERIENCES.map((e) => [e.slug, e]));
  const REVIEWS = RAW_REVIEWS.map(([slug, author_name, rating, reef_rating, comment], idx) => {
    const e = EXP_BY_SLUG[slug];
    return {
      id: `rev-${idx + 1}`,
      slug,
      author_name,
      rating,
      reef_rating,
      comment,
      is_demo: true,
      created_at: new Date(Date.now() - (idx + 1) * 86400000 * 3).toISOString(),
      experiences: { slug, title_ar: e.title_ar, title_en: e.title_en },
    };
  });

  for (const e of EXPERIENCES) {
    const mine = REVIEWS.filter((r) => r.slug === e.slug);
    if (mine.length) {
      e.rating_count = mine.length;
      e.rating_avg = Number((mine.reduce((a, r) => a + r.rating, 0) / mine.length).toFixed(2));
    }
  }

  const futureAt = (days, hour) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + days);
    d.setUTCHours(hour - 3, 0, 0, 0);
    return d.toISOString();
  };

  const ACTIVITIES = [
    {
      id: 'act-1', slug: 'south-coast-seabed-cleanup', starts_at: futureAt(12, 9), capacity: 20, joined_count: 7, needs_certificate: true, is_demo: true,
      location_ar: 'الشاطئ الجنوبي، العقبة', location_en: 'South Coast, Aqaba',
      title_ar: 'تنظيف قاع البحر: الشاطئ الجنوبي', title_en: 'Seabed clean-up: South Coast',
      description_ar: 'غطسة جماعية بإشراف مختصين لجمع المخلفات وتسجيلها، مع فريق مساند على الشاطئ.', description_en: 'A supervised group dive to collect and record litter, with a support team on the beach.',
      requirements_ar: ['شهادة غوص سارية', 'إقرار صحي', 'عمر 15 سنة فأكثر'], requirements_en: ['Valid diving certificate', 'Health declaration', 'Age 15 or over'],
    },
    {
      id: 'act-2', slug: 'beach-sort-and-count', starts_at: futureAt(19, 16), capacity: 60, joined_count: 23, needs_certificate: false, is_demo: true,
      location_ar: 'محمية العقبة البحرية، الشاطئ الجنوبي', location_en: 'Aqaba Marine Reserve, South Coast',
      title_ar: 'اجمع، افرز، سجّل: يوم الشاطئ', title_en: 'Collect, sort, record: beach day',
      description_ar: 'تنظيف الشاطئ وفرز المخلفات وعدّها لمعرفة مصدرها.', description_en: 'Clean the beach, then sort and count the litter to learn where it comes from.',
      requirements_ar: ['مرافق بالغ لمن هم دون 16 سنة', 'حذاء مغلق وقبعة'], requirements_en: ['An adult with anyone under 16', 'Closed shoes and a hat'],
    },
    {
      id: 'act-3', slug: 'reef-watch-training', starts_at: futureAt(26, 10), capacity: 16, joined_count: 5, needs_certificate: false, is_demo: true,
      location_ar: 'محمية العقبة البحرية', location_en: 'Aqaba Marine Reserve',
      title_ar: 'تدريب مراقبي الشعاب', title_en: 'Reef watcher training',
      description_ar: 'تعلّم كيف تلاحظ ابيضاض المرجان والضرر، وكيف تكتب بلاغاً يفيد المختصين.', description_en: 'Learn to spot bleaching and damage, and to write a report that helps specialists.',
      requirements_ar: ['إجادة السباحة', 'عمر 12 سنة فأكثر'], requirements_en: ['Confident swimmer', 'Age 12 or over'],
    },
  ];

  const jsonRes = (body, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });

  const search = (sp) => {
    const q = (sp.get('q') || '').trim().toLowerCase();
    const cat = sp.get('category') || '';
    const place = (sp.get('place') || '').trim().toLowerCase();
    const minP = sp.get('min_price') ? Number(sp.get('min_price')) : null;
    const maxP = sp.get('max_price') ? Number(sp.get('max_price')) : null;
    const minD = sp.get('min_duration') ? Number(sp.get('min_duration')) : null;
    const maxD = sp.get('max_duration') ? Number(sp.get('max_duration')) : null;
    const people = sp.get('people') ? Number(sp.get('people')) : 1;
    const reefOnly = sp.get('reef') === '1';
    const sort = sp.get('sort') || 'popular';
    const page = Math.max(1, Number(sp.get('page')) || 1);
    const size = Math.min(24, Math.max(1, Number(sp.get('size')) || 12));

    let items = EXPERIENCES.filter((e) => {
      if (cat && e.category !== cat) return false;
      if (q && ![e.title_ar, e.title_en, e.summary_ar, e.summary_en, e.location_ar, e.location_en].some((s) => s.toLowerCase().includes(q))) return false;
      if (place && ![e.location_ar, e.location_en].some((s) => s.toLowerCase().includes(place))) return false;
      if (minP !== null && e.price_jod < minP) return false;
      if (maxP !== null && e.price_jod > maxP) return false;
      if (minD !== null && e.duration_min < minD) return false;
      if (maxD !== null && e.duration_min > maxD) return false;
      if (people > 1 && e.max_people < people) return false;
      if (reefOnly && e.reef_score < 6) return false;
      return true;
    });

    items = [...items];
    if (sort === 'rating') items.sort((a, b) => b.rating_avg - a.rating_avg || b.rating_count - a.rating_count);
    else if (sort === 'price_asc') items.sort((a, b) => a.price_jod - b.price_jod);
    else if (sort === 'price_desc') items.sort((a, b) => b.price_jod - a.price_jod);
    else if (sort === 'duration') items.sort((a, b) => a.duration_min - b.duration_min);
    else items.sort((a, b) => b.rating_count - a.rating_count || b.reef_score - a.reef_score);

    const total = items.length;
    const start = (page - 1) * size;
    return { items: items.slice(start, start + size), total, page, size };
  };

  const origFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const raw = typeof input === 'string' ? input : input?.url || '';
    const u = new URL(raw, location.origin);
    const p = u.pathname.startsWith(`${BASE}/api/`) ? u.pathname.slice(BASE.length) : u.pathname;
    if (!p.startsWith('/api/')) return origFetch(input, init);

    const method = (init.method || (typeof input !== 'string' ? input?.method : '') || 'GET').toUpperCase();
    const route = p.slice(4); // strip '/api'

    if (route === '/telemetry') return new Response(null, { status: 204 });
    if (method === 'GET' && route === '/config') {
      return jsonRes({
        rates: [
          { code: 'USD', units_per_jod: 1.41, note: 'approx' },
          { code: 'EUR', units_per_jod: 1.3, note: 'approx' },
        ],
        settings: {},
      });
    }
    if (method === 'GET' && route === '/session') return jsonRes({ user: null, favorites: [], unread: 0 });
    if (method === 'GET' && route === '/home') {
      return jsonRes({
        experiences: search(new URLSearchParams('size=24')).items,
        stats: {
          experiences: EXPERIENCES.length,
          demo_experiences: EXPERIENCES.length,
          bookings: 0,
          pledges: 0,
          reef_reports: 0,
          initiatives: ACTIVITIES.length,
        },
        reviews: REVIEWS.slice(0, 8),
        activities: ACTIVITIES,
      });
    }
    if (method === 'GET' && route === '/experiences') return jsonRes(search(u.searchParams));
    if (method === 'GET' && route === '/activities') return jsonRes(ACTIVITIES);

    const expMatch = route.match(/^\/experiences\/([^/]+)$/);
    if (method === 'GET' && expMatch) {
      const slug = decodeURIComponent(expMatch[1]);
      const e = EXP_BY_SLUG[slug];
      if (!e) return jsonRes({ error: 'NOT_FOUND' }, 404);
      return jsonRes({ ...e, category: e.category_obj });
    }
    if (method === 'GET' && /^\/experiences\/[^/]+\/slots$/.test(route)) return jsonRes([]);
    const revMatch = route.match(/^\/experiences\/([^/]+)\/reviews$/);
    if (method === 'GET' && revMatch) {
      const slug = decodeURIComponent(revMatch[1]);
      const items = REVIEWS.filter((r) => r.slug === slug);
      return jsonRes({ items, total: items.length, page: 1, size: 6 });
    }

    return jsonRes({ error: 'NOT_CONFIGURED' }, 501);
  };
})();
