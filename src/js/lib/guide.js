// Short instructions shown before booking and before each simulation: what to do, and how to keep the reef alive.
// Sources: docs/SOURCES.md.
import { h, icon, t } from './core.js';

const TOUCH = ['لا تلمس المرجان ولا تقف عليه', 'Never touch or stand on coral', 'هو حيوان حي جلده رقيق جداً، واللمسة تجرحه وقد تمرضه.', 'It is a living animal with very thin skin. A touch wounds it and can make it sick.'];
const LITTER = ['ارجع بكل مخلفاتك', 'Take all your litter back', 'الكيس والقنينة وعقب السيجارة أيضاً.', 'Bags, bottles and cigarette ends too.'];
const SUN = ['البس قميص سباحة يحميك من الشمس', 'Wear a swim shirt against the sun', 'يحميك أكثر، وتضع كريماً أقل في الماء.', 'It covers you well, and less cream goes into the water.'];
const FEED = ['لا تطعم الأسماك ولا تلاحقها', 'Do not feed or chase animals', 'راقب بهدوء، وستقترب هي منك.', 'Watch quietly and they will come closer.'];
const BUOY = ['اربط بالعوّامة، لا ترمِ مرساة على المرجان', 'Tie to a buoy, never anchor on coral', 'المرساة تكسر في لحظة ما نما في سنوات.', 'An anchor breaks in a moment what took years to grow.'];
const JACKET = ['البس سترة النجاة وثبّتها', 'Wear your life jacket, fastened', 'واسمع كلام القبطان قبل أن تتحرك.', 'And listen to the captain before you move about.'];

const GUIDES = {
  game: [['اتبع الطيور وارمِ الصنارة', 'Follow the gulls and cast', 'الكبير في السلة، والصغير يرجع إلى البحر ليكبر.', 'Large fish go in the basket. Young ones go back to grow.'], ['صُفّ القارب وانزل إلى السوق', 'Park the boat and walk to the market', 'بِع سمكك، واحكِ مع الناس، واسمع حكايات العقبة.', 'Sell your catch, talk to people and hear Aqaba’s stories.'], ['افتح الخريطة واغطس في المحمية', 'Open the map and dive in the reserve', 'تعرّف على أسماء المرجان من دون أن تلمسه. الصيد هناك ممنوع.', 'Learn the names of the corals without touching them. Fishing is banned there.']],
  dive: [TOUCH, ['ابقَ أفقياً وارفع زعنفتيك', 'Stay level and keep your fins up', 'الزعنفة تكسر المرجان، والرمل الذي تثيره يخنقه.', 'Fins break coral, and the sand they stir up smothers it.'], ['اضبط طفوك فوق الرمل أولاً', 'Get your buoyancy right over sand first', 'ثم اقترب من الشعاب ببطء مع المرشد.', 'Then approach the reef slowly with your guide.'], ['صوّر عن بعد متر', 'Take photos from a metre away', 'ولا تستند إلى شيء لتثبت الكاميرا.', 'Never lean on anything to steady the camera.']],
  snorkel: [TOUCH, ['ابقَ عائماً ولا تقف في الضحل', 'Keep floating, do not stand in the shallows', 'إذا تعبت فقف على الرمل فقط.', 'If you are tired, stand on sand only.'], FEED, SUN],
  boat: [JACKET, BUOY, ['خفّف السرعة قرب الشاطئ والسباحين', 'Slow down near the shore and swimmers', 'وابتعد عن مناطق الغوص.', 'And keep away from dive areas.'], LITTER],
  fishing: [['نصطاد خارج المحمية فقط', 'We fish only outside the reserve', 'القبطان يعرف الأماكن المسموحة.', 'The captain knows the permitted areas.'], ['أعد السمكة الصغيرة بيد مبلولة', 'Return young fish with wet hands', 'لتكبر وتتكاثر. ونأخذ حاجتنا فقط.', 'So they can grow and breed. We take only what we need.'], ['لا تترك خيطاً أو صنارة في البحر', 'Leave no line or hook in the sea', 'تلتف على المرجان والسلاحف.', 'They tangle around coral and turtles.'], JACKET],
  cleanup: [TOUCH, ['لا تنزع شيئاً عالقاً بالمرجان', 'Do not pull off anything stuck to coral', 'نادِ المرشد، فقد ينكسر المرجان معه.', 'Call the guide. The coral could break with it.'], ['البس القفازات واستعمل الكيس الشبكي', 'Use the gloves and the mesh bag', 'واحذر من الزجاج والصنارات.', 'Watch for glass and hooks.'], ['تأكد أن القطعة ليست بيتاً لكائن', 'Check nothing is living in it', 'انظر داخل العلبة قبل أن ترفعها.', 'Look inside a can before you lift it.']],
  beach: [LITTER, ['ادخل الماء من الرمل', 'Enter the water over sand', 'المرجان يبدأ أحياناً قرب الشاطئ.', 'Coral can start close to the beach.'], ['اترك الأصداف والمرجان مكانها', 'Leave shells and coral where they are', 'هي بيوت لكائنات، وليست تذكاراً.', 'They are homes for animals, not souvenirs.'], SUN],
  land: [LITTER, ['أحضر قنينة ماء تعيد تعبئتها', 'Bring a bottle you can refill', 'كل قنينة أقل تعني بلاستيكاً أقل في البحر.', 'One bottle fewer is less plastic in the sea.'], ['استأذن قبل أن تصوّر الناس', 'Ask before photographing people', 'هذه بيوتهم وأماكن عملهم.', 'These are their homes and workplaces.']],
};
const KIND = { 'reef-dive': 'dive', 'dive-lesson': 'dive', buoyancy: 'dive', 'marine-life': 'snorkel', 'coral-closeup': 'snorkel', cleanup: 'cleanup', 'boat-trip': 'boat', 'launch-cruise': 'boat', 'group-cruise': 'boat', 'jet-ski': 'boat', 'banana-boat': 'boat', parasailing: 'boat', fishing: 'fishing', 'fisherman-day': 'fishing', biodiversity: 'beach', 'beach-initiative': 'beach', 'family-beach': 'beach' };

export const guideFor = (e) => GUIDES[KIND[e.activity] ?? (e.is_marine ? 'snorkel' : 'land')];
export const guideList = (items) => h('ol', { class: 'guide' }, items.map(([ar, en, whyAr, whyEn]) => h('li', null, h('b', null, t(ar, en)), h('span', null, t(whyAr, whyEn)))));
export const simGuide = (name) => guideList({ dive: GUIDES.dive, game: GUIDES.game, cruise: GUIDES.boat }[name].slice(0, 3));
export const guideBox = (e, title = t('قبل ما تروح', 'Before you go')) => h('section', { class: 'guide-box', id: 'before' }, h('h2', null, icon('eye'), title), guideList(guideFor(e)));
