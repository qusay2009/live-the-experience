// Aqaba Fisher: every rule, name and line of the game, with no drawing code, so it can be tested on its own.
// Texts are [Arabic, English]. People in the game are invented, money is game money. Facts are sourced in docs/SOURCES.md.

// ---------- fish. cm: [smallest, largest]; young: below this length the game sends it back; kg: game dinars per kilo; where: sand, edge or open water
export const FISH = {
  goat: { cm: [12, 30], young: 18, price: 9, where: ['sand'], odds: 5 },
  rabbit: { cm: [13, 34], young: 19, price: 7, where: ['sand', 'edge'], odds: 5 },
  emperor: { cm: [22, 68], young: 36, price: 8, where: ['sand', 'edge'], odds: 5 },
  hind: { cm: [16, 42], young: 25, price: 10, where: ['edge'], odds: 4 },
  grouper: { cm: [15, 38], young: 23, price: 10, where: ['edge'], odds: 4 },
  parrot: { cm: [22, 70], young: 34, price: 5, where: ['edge'], odds: 3, keeper: true },
  jack: { cm: [28, 85], young: 42, price: 7, where: ['edge', 'open'], odds: 3 },
  barracuda: { cm: [45, 120], young: 66, price: 6, where: ['open'], odds: 2 },
  tuna: { cm: [32, 78], young: 40, price: 7, where: ['open'], odds: 6, migrant: true },
};
export const WHERE = { sand: ['قاع رملي', 'Sandy bottom'], edge: ['طرف الصخور', 'Rocky edge'], open: ['عرض البحر', 'Open water'] };
export const RODS = [{ name: ['صنارة خفيفة', 'Light rod'], cost: 0, hold: 1 }, { name: ['صنارة متينة', 'Strong rod'], cost: 45, hold: 1.35 }, { name: ['صنارة الريّس', 'Captain’s rod'], cost: 120, hold: 1.8 }];
export const BASKETS = [{ name: ['سلة صغيرة', 'Small basket'], cost: 0, room: 6 }, { name: ['سلة وسط', 'Medium basket'], cost: 35, room: 12 }, { name: ['سلة كبيرة', 'Large basket'], cost: 90, room: 20 }];
export const RANKS = [[0, ['بحّار جديد', 'New sailor']], [40, ['صيّاد', 'Fisher']], [120, ['ريّس القارب', 'Boat captain']], [260, ['حارس المرجان', 'Coral guardian']]];
export const NURSERY = 40; // game dinars for one coral cutting

// ---------- corals, in the order the reef is drawn. Answer to "does touching harm it?" is always yes; how it harms differs.
export const CORALS = {
  brain: { ar: 'مرجان المخ', en: 'Brain coral', latin: 'Platygyra', harm: ['سطحه المتعرج كله لحم حي رقيق فوق هيكل حاد. الضغط عليه يجرحه من تحت، والجرح باب للمرض.', 'Its winding surface is thin living flesh over a sharp skeleton. Pressing it cuts the flesh from below, and a cut lets disease in.'] },
  staghorn: { ar: 'مرجان متفرّع (أكروبورا)', en: 'Branching coral', latin: 'Acropora', harm: ['أغصانه هشّة وتنكسر بلمسة أو ضربة زعنفة، وأسرعها ينمو 10 سم في السنة على الأكثر.', 'Its branches are brittle. A touch or a fin snaps them, and even the fastest grow 10 cm a year at most.'] },
  table: { ar: 'مرجان الطاولة', en: 'Table coral', latin: 'Acropora', harm: ['في تجربة علمية جعله اللمس المتكرر ينكمش ويفرز مخاطاً كثيراً، وهذا يستهلك طاقته. ولا تقف عليه أبداً، فهو ينكسر.', 'In an experiment, repeated touching made it shrink back and pour out mucus, which costs it energy. And never stand on it: it breaks.'] },
  fire: { ar: 'مرجان النار', en: 'Fire coral', latin: 'Millepora dichotoma', stings: true, harm: ['اللمسة تؤذيه وتؤذيك: يلسع الجلد ويحرقه لساعات وقد يترك طفحاً. وهو قريب للمرجان وليس مرجاناً حقيقياً.', 'A touch hurts it and you: it stings, burns for hours and can leave a rash. It is a relative of corals, not a true coral.'] },
  soft: { ar: 'مرجان ناعم', en: 'Soft coral', latin: 'Dendronephthya', harm: ['لا يحميه هيكل صلب، جسمه لحم وشوك دقيق، فتمزقه اليد بسهولة.', 'No solid skeleton protects it. Its body is flesh and tiny spines, so a hand tears it easily.'] },
  porites: { ar: 'مرجان كتلي (بوريتس)', en: 'Boulder coral', latin: 'Porites', harm: ['يبدو صخرة صلبة، ويحتمل أكثر من غيره، لكن سطحه حي وينمو ببطء: من 0.3 إلى 2 سم في السنة. فلا نلمسه ولا نقف عليه.', 'It looks like solid rock and withstands more than others, but its surface is alive and slow: 0.3 to 2 cm a year. So we never touch it or stand on it.'] },
};
export const CORAL_KEYS = Object.keys(CORALS);

// ---------- the map: real coordinates. go: what the player can do there
export const PLACES = [
  { id: 'port', at: [29.52135, 35.0004], name: ['مرسى الساحة وسوق السمك', 'Plaza jetty and fish market'], text: ['سارية بارتفاع 130 متراً وعلم الثورة العربية الكبرى. هنا تصفّ القارب وتنزل إلى السوق. السوق في اللعبة مرسوم، ومكانه ليس مكان السوق الحقيقي.', 'A 130 metre pole with the flag of the Great Arab Revolt. Park the boat here and walk to the market. The market is drawn for the game and is not where the real one stands.'], go: 'port' },
  { id: 'sand', at: [29.5195, 34.9962], name: ['مصيد القاع الرملي', 'Sandy ground'], text: ['سلطان إبراهيم وسيجان وشعور. المكان من خيال اللعبة.', 'Goatfish, rabbitfish and emperor. An invented spot for the game.'], go: 'sand' },
  { id: 'edge', at: [29.5165, 34.9945], name: ['مصيد طرف الصخور', 'Rocky edge'], text: ['شرني ودغمة وجش. المكان من خيال اللعبة.', 'Coral hind, grouper and trevally. An invented spot for the game.'], go: 'edge' },
  { id: 'open', at: [29.511, 34.9875], name: ['عرض البحر', 'Open water'], text: ['التونة التي يسميها أهل العقبة «الفتلة» تمر من هنا أسراباً. المكان من خيال اللعبة.', 'Schools of tuna, called “fatla” in Aqaba, pass here. An invented spot for the game.'], go: 'open' },
  { id: 'reserve', at: [29.42, 34.9735], area: true, name: ['محمية العقبة البحرية', 'Aqaba Marine Reserve'], text: ['الصيد هنا ممنوع بكل أشكاله. نترك الصنارة في القارب، ونغطس لنتعلّم أسماء المرجان. الموقع على الخريطة تقريبي.', 'All fishing is banned here. We leave the rod in the boat and dive to learn the names of the corals. The spot on the map is approximate.'], go: 'dive' },
  { id: 'fort', at: [29.521756, 35.00203], name: ['قلعة العقبة', 'Aqaba Fortress'], text: ['كانت خاناً للحجاج القادمين من مصر. تحمل نقوش السلطان المملوكي قانصوه الغوري، وجُددت في العهد العثماني سنة 1587، وسقطت بيد الثورة العربية في تموز 1917.', 'Once an inn for pilgrims from Egypt. It bears inscriptions of the Mamluk sultan Qansuh al-Ghuri, was rebuilt under the Ottomans in 1587, and fell to the Arab Revolt in July 1917.'] },
  { id: 'ayla', at: [29.5309, 35.0004], name: ['مدينة أيلة الإسلامية', 'Islamic city of Ayla'], text: ['مدينة إسلامية مبكرة بُنيت خارج أسوار المدينة القديمة، في عهد عثمان بن عفان. ومن اسمها جاء اسم «عقبة أيلة». الموقع على الخريطة تقريبي.', 'An early Islamic city, founded outside the older walls in the time of Uthman ibn Affan. The spot on the map is approximate.'] },
];
// Both shores of the gulf, from Natural Earth (public domain), so the map still works when tiles do not load.
export const COAST = [[29.1748, 34.8936], [29.1877, 34.8982], [29.2101, 34.9094], [29.2307, 34.9094], [29.2391, 34.919], [29.2505, 34.9421], [29.2673, 34.9352], [29.2893, 34.9326], [29.3039, 34.9364], [29.3051, 34.9556], [29.32, 34.948], [29.3517, 34.9494], [29.3598, 34.9624], [29.4508, 34.969], [29.477, 34.9761], [29.518, 34.9978], [29.5339, 34.9968], [29.5522, 34.9761], [29.5522, 34.9624], [29.5595, 34.9602], [29.559, 34.9556], [29.5369, 34.945], [29.5074, 34.9198], [29.4899, 34.9108], [29.49, 34.8867], [29.4722, 34.8597], [29.4511, 34.847], [29.4286, 34.8254], [29.4174, 34.8242], [29.4007, 34.8191], [29.3964, 34.8052], [29.3876, 34.8123], [29.3461, 34.7776], [29.3158, 34.745]];

// ---------- people ashore
export const PEOPLE = {
  merchant: { name: ['أبو سالم', 'Abu Salem'], job: ['تاجر السمك', 'Fish merchant'], hello: [['يا هلا بالريّس! وريني شو معك اليوم.', 'Welcome, captain! Show me what you brought.'], ['السمك الطازة رزقه على الله. افتح السلة.', 'Fresh fish finds its buyer. Open the basket.'], ['أنا بشتري منك إذا كبيرة، والصغيرة خلّيها للبحر.', 'I buy the big ones. Leave the small ones to the sea.']] },
  cook: { name: ['أم راشد', 'Umm Rashed'], job: ['طبّاخة الصيادية', 'Sayadieh cook'], hello: [['أهلاً يمّه! القدر على النار وناقصه سمك.', 'Welcome, dear! The pot is on the fire and wants fish.']] },
  elder: { name: ['الحاج عايد', 'Hajj Ayed'], job: ['صيّاد قديم وراوي حكايات', 'Old fisherman and storyteller'], hello: [['اقعد يا ولدي، البحر ما بيهرب.', 'Sit down, the sea is not going anywhere.']] },
  player: { name: ['أبو طلال', 'Abu Talal'], job: ['عازف السمسمية', 'Simsimiyya player'], hello: [['اسمع هالنغمة، هاي نغمة البحّارة.', 'Listen to this. It is the sailors’ tune.']] },
  shopkeeper: { name: ['رامي', 'Rami'], job: ['دكان عدّة البحر', 'Sea gear shop'], hello: [['كل عدّة الصيد عندي. وعندي مشتل مرجان كمان.', 'I have all the gear you need, and a coral nursery too.']] },
};
export const STORIES = [
  { id: 'flag', title: ['حكاية السارية', 'The flagpole'], text: ['هالسارية طولها 130 متر، ورفعوا عليها سنة 2004 علم الثورة العربية الكبرى، 60 متر بـ30. بتذكّرنا بمعركة العقبة سنة 1917.', 'This pole is 130 metres tall. Since 2004 it has flown the flag of the Great Arab Revolt, 60 metres by 30, in memory of the Battle of Aqaba in 1917.'], ask: [['بأي سنة كانت معركة العقبة؟', 'What year was the Battle of Aqaba?'], ['1917', '1946', '2004'], 0] },
  { id: 'fishers', title: ['يوم الصيّاد', 'A fisher’s day'], text: ['كنا نطلع على البحر من الستة الصبح ونرجع مع الغروب. الناس تشتري منا على الشط، والكمية الكبيرة تروح للتجار والسوق. وقبل حرب الـ67 كان سمكنا يوصل للشام والضفة والسعودية.', 'We went out at six in the morning and came back at sunset. People bought from us on the beach, and big catches went to the merchants. Before the 1967 war our fish reached Syria, the West Bank and Saudi Arabia.'], ask: [['متى كان الصيّاد يطلع على البحر؟', 'When did the fishers go out?'], ['الظهر|At noon', 'الستة الصبح|Six in the morning', 'نص الليل|Midnight'], 1] },
  { id: 'boats', title: ['قوارب الخشب', 'Wooden boats'], text: ['أهل العقبة بنوا قوارب خشب، ومنها قوارب قاعها زجاج عشان الناس تشوف المرجان بدون ما تلمسه. اليوم الفايبر غلب الخشب، وقليل اللي ظل يصنعها بإيده.', 'Aqaba’s people built wooden boats, some with a glass floor so visitors could see the coral without touching it. Today fibreglass has replaced most of them, and few still build by hand.'], ask: [['ليش قاع القارب زجاج؟', 'Why a glass floor?'], ['عشان نشوف المرجان بدون لمس|To see coral without touching it', 'عشان يكون أخف|To make it lighter', 'عشان يصيد أكثر|To catch more fish'], 0] },
  { id: 'closure', title: ['ليش بنوقّف الصيد؟', 'Why we stop fishing'], text: ['من أول كانون الثاني لآخر نيسان 2026 وقّفت سلطة العقبة صيد السمك المتوطن عشان يبيض ويتكاثر. المسموح بس السمك المهاجر مثل التونة، وللمرخّصين. هاي رابع سنة، والسمك زاد.', 'From 1 January to 30 April 2026 the Aqaba authority stopped the fishing of resident fish so they could spawn. Only migrating fish such as tuna were allowed, for licensed fishers. It was the fourth year, and stocks had improved.'], ask: [['أي سمكة مسموح صيدها وقت الوقف؟', 'Which fish may be caught during the closure?'], ['الشعور|Emperor', 'الدغمة|Grouper', 'التونة المهاجرة|Migrating tuna'], 2] },
  { id: 'wedding', title: ['أعراس العقبة', 'Aqaba weddings'], text: ['بأعراسنا فرقة السمسمية لازم تيجي. بيصفّوا الرجال صفين للرفيحي، أو قوس للعرضة، وبيقودهم اللي ماسك السيف.', 'No wedding here without a simsimiyya band. Men stand in two rows for the rafihi, or in a bow for the ardah, led by the one who holds the sword.'], ask: [['شو بيمسك قائد الرقصة؟', 'What does the leader hold?'], ['عصا|A stick', 'السيف|A sword', 'شبكة|A net'], 1] },
];
export const LORE = {
  sayadieh: ['الصيادية أشهر أكلات العقبة ورمز كرم الضيافة: سمك ورز وبهارات وصنوبر. وعنا كمان الكُشنة والسمك المشوي.', 'Sayadieh is Aqaba’s best-known dish and a sign of a generous welcome: fish, rice, spices and pine nuts.'],
  simsimiyya: ['السمسمية آلة بحّارة العقبة. العازف بيصنعها بإيده: صندوق خشب عليه جلد ماعز أو جمل، وخمس أوتار بالأصل. ويُروى إن عيد الجيني، صيّاد من الحجاز، من أوائل من جابها للعقبة أول القرن العشرين.', 'The simsimiyya is the instrument of Aqaba’s sailors. Players make it by hand: a wooden box covered with goat or camel skin and, in the old form, five strings. It is told that Eid al-Jeeni, a fisherman from the Hejaz, was among the first to bring it here, early in the twentieth century.'],
};
export const SONGS = [ // chosen by the owner; played only in YouTube's own player
  { id: 'n1fMgCbkgdE', name: ['عقباوي يا خال', 'Aqabawi ya khal'], by: ['إرث الأردن', 'Jordan Heritage'] },
  { id: 'emJ5xnIIXGE', name: ['احنا الشباب الصيادين، يا ليله دانا', 'We are the young fishermen'], by: ['فرقة المرسى', 'Al-Marsa band'] },
  { id: 'nH20uDGHJN4', name: ['أنا وأنت لوحدينا', 'Just you and me'], by: ['فرقة أبو سراج', 'Abu Siraj band'] },
  { id: 'fGgqDL8lblE', name: ['الهيلا يا ريّس', 'Al-hayla ya rayyes'], by: ['قناة عرفات أبو معيتق', 'Arafat Abu Muaiteq’s channel'] },
  { id: 'tacNf-x4oIM', name: ['اشتقنا يا حلو', 'We missed you'], by: ['قناة على يوتيوب', 'A YouTube channel'] },
];

// ---------- missions, in order. have(save) -> number reached
export const MISSIONS = [
  { id: 'catch', need: 1, pay: 5, sea: 0, text: ['صِد أول سمكة', 'Catch your first fish'], have: (s) => s.stats.caught },
  { id: 'free', need: 1, pay: 0, sea: 10, text: ['رجّع سمكة صغيرة إلى البحر', 'Return a young fish to the sea'], have: (s) => s.stats.freed },
  { id: 'dock', need: 1, pay: 5, sea: 0, text: ['صُفّ القارب وانزل إلى السوق', 'Park the boat and walk to the market'], have: (s) => s.stats.docked },
  { id: 'sell', need: 1, pay: 5, sea: 0, text: ['بِع سمكك للتاجر', 'Sell your fish to the merchant'], have: (s) => s.stats.sold },
  { id: 'story', need: 1, pay: 0, sea: 10, text: ['اسمع حكاية من الحاج عايد', 'Hear a story from Hajj Ayed'], have: (s) => s.stories.length },
  { id: 'dance', need: 1, pay: 5, sea: 5, text: ['شغّل أغنية وارقص على القارب', 'Play a song and dance on the boat'], have: (s) => s.stats.danced },
  { id: 'coral', need: 6, pay: 20, sea: 30, text: ['اغطس وتعرّف على 6 أنواع مرجان', 'Dive and learn 6 kinds of coral'], have: (s) => Object.keys(s.corals).length },
  { id: 'clean', need: 5, pay: 0, sea: 25, text: ['ارفع 5 قطع مخلفات من البحر', 'Lift 5 pieces of litter out of the sea'], have: (s) => s.stats.litter },
  { id: 'cook', need: 1, pay: 10, sea: 0, text: ['أحضر سمكة الصيادية لأم راشد', 'Bring Umm Rashed her sayadieh fish'], have: (s) => s.stats.orders },
  { id: 'kinds', need: 6, pay: 25, sea: 10, text: ['تعرّف على 6 أنواع سمك', 'Get to know 6 kinds of fish'], have: (s) => Object.keys(s.fish).length },
  { id: 'nursery', need: 1, pay: 0, sea: 40, text: ['ازرع مرجانة في مشتل رامي', 'Plant a coral in Rami’s nursery'], have: (s) => s.stats.planted },
  { id: 'stories', need: STORIES.length, pay: 30, sea: 20, text: ['اسمع كل حكايات الحاج عايد', 'Hear all of Hajj Ayed’s stories'], have: (s) => s.stories.length },
  { id: 'all', need: 9, pay: 60, sea: 40, text: ['أكمل دفتر السمك: 9 أنواع', 'Complete the fish book: 9 kinds'], have: (s) => Object.keys(s.fish).length },
];

// ---------- rules
export const fresh = () => ({ v: 1, money: 0, sea: 0, day: 1, basket: [], room: 0, rod: 0, fish: {}, corals: {}, stories: [], done: [], stats: { caught: 0, freed: 0, docked: 0, sold: 0, danced: 0, litter: 0, orders: 0, planted: 0 } });
const count = (v, max = 1e6) => (Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);
// A saved game comes back from the visitor's own browser: keep only what the game understands.
export function read(raw) {
  const s = fresh(); let o; try { o = JSON.parse(raw); } catch { return s; } if (!o || typeof o !== 'object' || o.v !== 1) return s;
  s.money = count(o.money); s.sea = count(o.sea); s.day = Math.max(1, count(o.day)); s.room = count(o.room, BASKETS.length - 1); s.rod = count(o.rod, RODS.length - 1);
  if (Array.isArray(o.basket)) s.basket = o.basket.filter((f) => Object.hasOwn(FISH, f?.key) && Number.isFinite(f.cm)).slice(0, BASKETS[s.room].room).map((f) => ({ key: f.key, cm: Math.min(FISH[f.key].cm[1], Math.max(FISH[f.key].young, Math.round(f.cm))) }));
  for (const k of Object.keys(FISH)) if (o.fish?.[k]) s.fish[k] = { n: count(o.fish[k].n), best: count(o.fish[k].best, FISH[k].cm[1]) };
  for (const k of CORAL_KEYS) if (o.corals?.[k]) s.corals[k] = 1;
  s.stories = STORIES.map((x) => x.id).filter((id) => o.stories?.includes?.(id)); s.done = MISSIONS.map((x) => x.id).filter((id) => o.done?.includes?.(id)); for (const k of Object.keys(s.stats)) s.stats[k] = count(o.stats?.[k]); return s;
}
export const closed = (day) => day % 6 === 5; // one day in six stands for the real spawning closure
export const kilos = (cm) => Math.max(0.05, Math.round(0.013 * cm ** 3 / 10) / 100);
export const worth = (f, k = 1) => Math.max(1, Math.round(kilos(f.cm) * FISH[f.key].price * k));
export const isYoung = (f) => f.cm < FISH[f.key].young;
// May this fish go into the basket? Returns '' or the reason it goes back.
export const refuse = (f, s) => (isYoung(f) ? 'young' : FISH[f.key].keeper ? 'keeper' : closed(s.day) && !FISH[f.key].migrant ? 'closed' : s.basket.length >= BASKETS[s.room].room ? 'full' : '');
export function bite(where, rnd = Math.random) {
  if (rnd() < 0.1) return { litter: true };
  const list = Object.entries(FISH).filter(([, f]) => f.where.includes(where)); let r = rnd() * list.reduce((n, [, f]) => n + f.odds, 0);
  const [key, f] = list.find(([, x]) => (r -= x.odds) < 0) ?? list[0], small = rnd() < 0.36, [a, b] = small ? [f.cm[0], f.young - 1] : [f.young, f.cm[1]];
  return { key, cm: Math.round(a + (b - a) * rnd() ** (small ? 1 : 1.7)) };
}
export const rank = (s) => RANKS.filter(([n]) => s.sea >= n).at(-1)[1];
export const mission = (s) => MISSIONS.find((m) => !s.done.includes(m.id));
// Pay every mission that has just been completed, in any order.
export function settle(s) { const won = MISSIONS.filter((m) => !s.done.includes(m.id) && m.have(s) >= m.need); for (const m of won) { s.done.push(m.id); s.money += m.pay; s.sea += m.sea; } return won; }
export const order = (day) => ['emperor', 'grouper', 'hind', 'tuna', 'goat', 'rabbit'][day % 6 === 5 ? 3 : day % 6]; // what the cook wants today
