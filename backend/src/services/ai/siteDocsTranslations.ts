import type { AiLocale } from './types.js';

type Translation = [aliases: string, answer: string];
type Article = [path: string, bengali: Translation, hindi: Translation];

const articles: Article[] = [
  ['/dashboard',
    ['প্রিজমকোড|পরিচিতি|কোথা থেকে শুরু|prismcode',
      'PrismCode-এ কোডিং অনুশীলন ও সাক্ষাৎকারের প্রস্তুতি নিতে পারবেন। Overview থেকে Learn, Practice, Prep ও Compete বিভাগে যান। পৃষ্ঠা বা সমস্যা খুঁজতে Ctrl+K (Mac-এ Cmd+K) চাপুন।'],
    ['प्रिज़्मकोड|परिचय|कहाँ से शुरू|prismcode',
      'PrismCode पर कोडिंग अभ्यास और इंटरव्यू की तैयारी करें। Overview से Learn, Practice, Prep और Compete खोलें। पेज या समस्या खोजने के लिए Ctrl+K (Mac पर Cmd+K) दबाएँ।']],
  ['/dashboard',
    ['এআই গাইড|ভয়েস কোচ|এআই ক্রেডিট|ai guide|live coach|ai credits',
      'PrismCode AI-তে Ask প্রোগ্রামিং প্রশ্নের জন্য, Guide সাইট ব্যবহারের জন্য এবং Live কথোপকথনের জন্য। Guide বিনামূল্যে। Ask-এর ক্রেডিট ড্রয়ারে দেখা যায়। চলমান তত্ত্বাবধানে নেওয়া পরীক্ষায় AI ব্যবহার বন্ধ থাকে।'],
    ['एआई गाइड|वॉइस कोच|एआई क्रेडिट|ai guide|live coach|ai credits',
      'PrismCode AI में Ask प्रोग्रामिंग प्रश्नों के लिए, Guide साइट सहायता के लिए और Live बातचीत के लिए है। Guide मुफ़्त है। Ask के क्रेडिट पैनल में दिखते हैं। निगरानी वाले सक्रिय आकलन में AI बंद रहता है।']],
  ['/login',
    ['লগ ইন|সাইন ইন|অ্যাকাউন্ট|পাসওয়ার্ড|ইমেইল যাচাই|login|sign in|forgot password|verify email',
      'অ্যাকাউন্ট মেনু থেকে সাইন ইন বা নিবন্ধন করুন। পাসওয়ার্ড ভুলে গেলে Forgot Password থেকে নতুন লিংক চান। ইমেইল যাচাইয়ের লিংক মেয়াদোত্তীর্ণ হলে Verify Email থেকে আবার পাঠানোর অনুরোধ করুন।'],
    ['लॉगिन|साइन इन|खाता|पासवर्ड|ईमेल सत्यापन|login|sign in|forgot password|verify email',
      'खाता मेनू से साइन इन करें या नया खाता बनाएँ। पासवर्ड भूलने पर Forgot Password से नया लिंक माँगें। सत्यापन लिंक की अवधि समाप्त हो तो Verify Email से दूसरा लिंक माँगें।']],
  ['/problems',
    ['সমস্যার তালিকা|কোডিং সমস্যা|অনুশীলনের প্রশ্ন|বুকমার্ক|problems|problem library',
      'Practice থেকে Problems খুলুন। নাম দিয়ে খুঁজুন বা বিষয়, কঠিনতার স্তর ও পুনরাবৃত্তির ফিল্টার ব্যবহার করুন। সমস্যা খুললে তার কোডিং ওয়ার্কস্পেসে যাবেন।'],
    ['समस्या सूची|कोडिंग समस्या|अभ्यास प्रश्न|बुकमार्क|problems|problem library',
      'Practice से Problems खोलें। नाम से खोजें या विषय, कठिनाई और पुनरावृत्ति के फ़िल्टर लगाएँ। किसी समस्या को खोलने पर उसका कोडिंग वर्कस्पेस खुलता है।']],
  ['/workspace/two-sum',
    ['কোডিং ওয়ার্কস্পেস|টেস্ট কেস|ভিজুয়াল স্ক্রাবার|workspace|test cases|visual scrubber',
      'সমস্যার বিবরণ ও উদাহরণ পড়ুন, ভাষা বেছে কোড লিখুন, তারপর Run দিয়ে পরীক্ষা করুন এবং Submit দিয়ে জমা দিন। দৃশ্যমান টেস্ট কেস বদলে আউটপুট তুলনা করতে পারেন। Visual Scrubber সমর্থিত Python ট্রেস ধাপে ধাপে দেখায়।'],
    ['कोडिंग वर्कस्पेस|टेस्ट केस|विजुअल स्क्रबर|workspace|test cases|visual scrubber',
      'समस्या और उदाहरण पढ़ें, भाषा चुनकर कोड लिखें, Run से जाँचें और Submit से जमा करें। दिखाई देने वाले टेस्ट केस बदलकर आउटपुट की तुलना करें। Visual Scrubber समर्थित Python ट्रेस को चरण दर चरण दिखाता है।']],
  ['/editor',
    ['কোড এডিটর|কম্পাইলার|স্ট্যান্ডার্ড ইনপুট|code editor|stdin|autocomplete|compiler',
      'Learn থেকে Code Editor খুলুন। Python, JavaScript, TypeScript, C, C++, Java, Rust ও Go সমর্থিত। প্রোগ্রামের ইনপুট Input অংশে দিন। Ctrl/Cmd+Enter দিয়ে কোড চালান। Tab দিয়ে AI পরামর্শ গ্রহণ করুন, আর Alt+Backslash দিয়ে দীর্ঘ পরামর্শ চান।'],
    ['कोड एडिटर|कंपाइलर|स्टैंडर्ड इनपुट|code editor|stdin|autocomplete|compiler',
      'Learn से Code Editor खोलें। Python, JavaScript, TypeScript, C, C++, Java, Rust और Go उपलब्ध हैं। प्रोग्राम का इनपुट Input में दें। Ctrl/Cmd+Enter से कोड चलाएँ। Tab से AI सुझाव स्वीकार करें और Alt+Backslash से लंबा सुझाव माँगें।']],
  ['/learning-paths',
    ['লার্নিং পাথ|শেখার পথ|শেখার ধাপ|learning paths|guided sequence',
      'Learn থেকে Learning Paths খুলুন ও উপযুক্ত ট্র্যাক বেছে নিন। Guided sequence চালু থাকলে আগের মডিউলের শর্ত পূরণ করে পরেরটি খুলুন। প্রতিটি ট্র্যাকে সমস্যা ও অগ্রগতি দেখা যায়।'],
    ['लर्निंग पाथ|सीखने का क्रम|सीखने का रास्ता|learning paths|guided sequence',
      'Learn से Learning Paths खोलें और उपयुक्त ट्रैक चुनें। Guided sequence चालू हो तो अगले मॉड्यूल के लिए पिछले मॉड्यूल की शर्तें पूरी करें। हर ट्रैक में समस्याएँ और प्रगति दिखती हैं।']],
  ['/mastery',
    ['প্যাটার্ন মাস্টারি|ব্লুপ্রিন্ট|pattern mastery|blueprints',
      'Learn থেকে Pattern Mastery খুলুন। ব্লুপ্রিন্ট বেছে সূত্র, উপধাপ, অনুশীলন এবং কোড দিয়ে প্যাটার্নটি শিখুন। ইঙ্গিত নেওয়ার আগে সমস্যার সূত্রগুলো দেখে চেষ্টা করুন।'],
    ['पैटर्न मास्टरी|ब्लूप्रिंट|pattern mastery|blueprints',
      'Learn से Pattern Mastery खोलकर ब्लूप्रिंट चुनें। संकेत, छोटे चरण, अभ्यास और कोड से पैटर्न सीखें। संकेत खोलने से पहले समस्या की जानकारी से खुद कोशिश करें।']],
  ['/daily-challenges',
    ['দৈনিক চ্যালেঞ্জ|আজকের সমস্যা|ডেইলি চ্যালেঞ্জ|daily challenge|daily streak',
      'Practice থেকে Daily Challenges খুলুন। আজকের সমস্যা ও আগের চ্যালেঞ্জ দেখা যায়। সমস্যা খুলে সমাধান জমা দিন এবং আপনার ধারাবাহিকতা দেখুন।'],
    ['दैनिक चुनौती|आज की समस्या|डेली चैलेंज|daily challenge|daily streak',
      'Practice से Daily Challenges खोलें। आज की समस्या और पिछली चुनौतियाँ देखें। समस्या खोलकर हल जमा करें और अपनी स्ट्रीक देखें।']],
  ['/review',
    ['ডিবাগিং এরিনা|কোড রিভিউ|debugging arena|code review',
      'Practice থেকে Debugging Arena খুলুন। একটি দৃশ্য বেছে ফাইল ও পরিবর্তন দেখুন, পরীক্ষা চালিয়ে ত্রুটিটি খুঁজুন, এবং প্রয়োজনে ধাপে ধাপে ইঙ্গিত নিন।'],
    ['डिबगिंग एरीना|कोड समीक्षा|debugging arena|code review',
      'Practice से Debugging Arena खोलें। एक अभ्यास चुनकर फ़ाइलें और बदलाव देखें, टेस्ट चलाकर गलती खोजें और ज़रूरत पर चरणबद्ध संकेत लें।']],
  ['/role-specific',
    ['রোল স্পেসিফিক|এসকিউএল কাজ|role specific|frontend task|backend task|sql pipeline',
      'Role-Specific Workspaces-এ ফ্রন্টএন্ড, ব্যাকএন্ড ও SQL অনুশীলন আছে। চ্যালেঞ্জ বেছে তার শর্ত পড়ুন, ফাইল সম্পাদনা করুন এবং স্বয়ংক্রিয় পরীক্ষা চালান।'],
    ['रोल स्पेसिफिक|एसक्यूएल अभ्यास|role specific|frontend task|backend task|sql pipeline',
      'Role-Specific Workspaces में फ़्रंटएंड, बैकएंड और SQL के अभ्यास हैं। चुनौती चुनें, उसकी शर्तें पढ़ें, फ़ाइलें संपादित करें और स्वचालित जाँच चलाएँ।']],
  ['/interview',
    ['মক ইন্টারভিউ|সাক্ষাৎকার|mock interview|interview scorecard',
      'Prep থেকে Mock Interview খুলুন ও একটি ফরম্যাট বেছে নিন। সময়বদ্ধ রাউন্ডে AI বন্ধ থাকে এবং রুম ছাড়লে স্বয়ংক্রিয়ভাবে জমা হতে পারে। শেষে স্কোরকার্ড দেখুন।'],
    ['मॉक इंटरव्यू|साक्षात्कार|mock interview|interview scorecard',
      'Prep से Mock Interview खोलें और फ़ॉर्मैट चुनें। समयबद्ध राउंड में AI बंद रहता है और रूम छोड़ने पर प्रयास अपने आप जमा हो सकता है। अंत में स्कोरकार्ड देखें।']],
  ['/placement',
    ['প্লেসমেন্ট|অ্যাপটিটিউড|কোম্পানির পরীক্ষা|placement mock|aptitude|company assessment',
      'Prep থেকে Placement Mocks খুলুন। অ্যাপটিটিউড, কম্পিউটার বিজ্ঞানের মৌলিক বিষয়, SQL ও জীবনবৃত্তান্তের প্রস্তুতি নিন, অথবা সময়বদ্ধ মক পরীক্ষা দিন। জমা দেওয়ার পরে স্কোরকার্ড দেখুন।'],
    ['प्लेसमेंट|एप्टीट्यूड|कंपनी परीक्षा|placement mock|aptitude|company assessment',
      'Prep से Placement Mocks खोलें। एप्टीट्यूड, कंप्यूटर विज्ञान, SQL और रिज़्यूमे की तैयारी करें या समयबद्ध मॉक दें। जमा करने के बाद स्कोरकार्ड देखें।']],
  ['/contests',
    ['প্রতিযোগিতা|কনটেস্ট|ক্যাম্পাস এরিনা|contests|campus arena|upsolving',
      'Compete থেকে Contests খুলুন। সময়সূচি ও নিয়ম দেখে যোগ দিন। চলমান প্রতিযোগিতায় AI বন্ধ থাকে। রাউন্ড শেষ হলে উপলভ্য ফল ও আপসলভিং দেখুন।'],
    ['प्रतियोगिता|कॉन्टेस्ट|कैंपस एरीना|contests|campus arena|upsolving',
      'Compete से Contests खोलें। समय और नियम देखकर जुड़ें। चल रहे कॉन्टेस्ट में AI बंद रहता है। राउंड पूरा होने पर उपलब्ध परिणाम और अपसॉल्विंग देखें।']],
  ['/progress',
    ['অগ্রগতি|পুনরাবৃত্তি|পরিসংখ্যান|progress|spaced repetition|review due',
      'Progress-এ অনুশীলনের ইতিহাস, বিষয়ভিত্তিক অগ্রগতি ও অর্জন দেখুন। পুনরাবৃত্তির জন্য নির্ধারিত সমস্যা আবার সমাধান করুন। সফল পর্যালোচনার ব্যবধান ৩, ৭ ও ২১ দিন পর্যন্ত বাড়ে।'],
    ['प्रगति|पुनरावृत्ति|अभ्यास इतिहास|progress|spaced repetition|review due',
      'Progress में अभ्यास का इतिहास, विषयवार प्रगति और उपलब्धियाँ देखें। समीक्षा के लिए तय समस्याएँ फिर हल करें। सफल समीक्षाओं के बाद अंतराल 3, 7 और 21 दिनों तक बढ़ता है।']],
  ['/year',
    ['বর্ষ পরিকল্পনা|বছরের পরিকল্পনা|ক্যালেন্ডার|অভ্যাস|ত্রৈমাসিক লক্ষ্য|year planner|add a habit|quarter goals',
      'Year Planner-এ সপ্তাহ বা দিন বেছে পরিকল্পনা যোগ করুন। Habits থেকে অভ্যাস যোগ ও সম্পন্ন চিহ্নিত করুন। Quarter goals-এ ত্রৈমাসিক লক্ষ্য সম্পাদনা করুন। Share পৃষ্ঠার লিংক কপি করে।'],
    ['वर्ष योजनाकार|साल की योजना|कैलेंडर|आदत|तिमाही लक्ष्य|year planner|add a habit|quarter goals',
      'Year Planner में हफ़्ता या दिन चुनकर योजना जोड़ें। Habits में आदत जोड़ें और उसे पूरा चिह्नित करें। Quarter goals में तिमाही लक्ष्य बदलें। Share पेज का लिंक कॉपी करता है।']],
  ['/profile',
    ['প্রোফাইল|সার্টিফিকেট|সনদ|ব্যাজ|profile|certificate|verified badge',
      'Profile থেকে ছবি ও পরিচিতি বদলান, গোপনীয়তা দেখুন এবং পাবলিক প্রোফাইলের লিংক কপি করুন। যোগ্য ট্র্যাকের সার্টিফিকেট পাওয়া গেলে Profile থেকে নিন এবং যাচাইয়ের লিংক ব্যবহার করুন।'],
    ['प्रोफ़ाइल|प्रोफाइल|सर्टिफिकेट|प्रमाणपत्र|बैज|profile|certificate|verified badge',
      'Profile में तस्वीर और परिचय बदलें, गोपनीयता देखें और सार्वजनिक लिंक कॉपी करें। योग्य ट्रैक का प्रमाणपत्र उपलब्ध हो तो Profile से लें और उसका सत्यापन लिंक इस्तेमाल करें।']],
  ['/leaderboard',
    ['লিডারবোর্ড|র‌্যাঙ্কিং|leaderboard|ranking',
      'Compete থেকে Leaderboard খুলে সমাধানসংখ্যা ও অনুশীলনের ধারাবাহিকতার মতো কমিউনিটি পরিসংখ্যান দেখুন। তালিকায় প্রকাশ্য প্রোফাইল খোলা যায়।'],
    ['लीडरबोर्ड|रैंकिंग|leaderboard|ranking',
      'Compete से Leaderboard खोलें और हल की गई समस्याओं तथा स्ट्रीक जैसे सामुदायिक आँकड़े देखें। सूची से सार्वजनिक प्रोफ़ाइल खोल सकते हैं।']],
  ['/settings',
    ['সেটিংস|ডার্ক মোড|থিম|ফন্ট|settings|dark mode|theme|font size',
      'Settings থেকে ডার্ক বা লাইট মোড, রঙের প্যালেট, ফন্ট, গোপনীয়তা ও নতুন Live Coach সেশনের কণ্ঠ বদলান।'],
    ['सेटिंग्स|डार्क मोड|थीम|फ़ॉन्ट|settings|dark mode|theme|font size',
      'Settings में डार्क या लाइट मोड, रंग, फ़ॉन्ट, गोपनीयता और नए Live Coach सत्र की आवाज़ बदलें।']],
  ['/projects',
    ['প্রজেক্ট|প্রকল্প|projects',
      'Projects এখনো তৈরি হচ্ছে এবং পৃষ্ঠাটি ইমেইল সংগ্রহ করে না। আপাতত Problems, Role-Specific Workspaces অথবা Code Editor ব্যবহার করুন।'],
    ['प्रोजेक्ट|परियोजना|projects',
      'Projects अभी बन रहा है और यह पेज ईमेल नहीं लेता। अभी अभ्यास के लिए Problems, Role-Specific Workspaces या Code Editor खोलें।']],
  ['/privacy',
    ['গোপনীয়তা নীতি|তথ্য মুছতে|privacy policy|delete data',
      'Privacy Policy-তে তথ্য সংগ্রহ, কুকি, সংরক্ষণ ও গোপনীয়তার অধিকার সম্পর্কে পড়ুন। তথ্য মুছতে নীতিতে দেওয়া privacy@codearena.com ঠিকানায় যোগাযোগ করুন।'],
    ['गोपनीयता नीति|डेटा हटाना|privacy policy|delete data',
      'Privacy Policy में डेटा संग्रह, कुकी, डेटा रखने की अवधि और गोपनीयता अधिकार पढ़ें। डेटा हटवाने के लिए नीति में दिए privacy@codearena.com पर संपर्क करें।']],
  ['/terms',
    ['ব্যবহারের শর্ত|terms of service|acceptable use',
      'Terms of Service পৃষ্ঠায় অ্যাকাউন্ট, গ্রহণযোগ্য ব্যবহার, প্রতিযোগিতার নিয়ম এবং কোড চালানোর শর্ত দেখুন।'],
    ['सेवा की शर्तें|terms of service|acceptable use',
      'Terms of Service में खाते, स्वीकार्य उपयोग, प्रतियोगिता नियम और कोड चलाने की शर्तें पढ़ें।']],
  ['/admin',
    ['অ্যাডমিন|admin dashboard|administrator',
      'Admin পৃষ্ঠা শুধু অনুমোদিত প্রশাসকদের জন্য। সেখানে সমস্যা ও Learning Paths-এর খসড়া এবং প্রকাশনা পরিচালনা করা যায়।'],
    ['एडमिन|admin dashboard|administrator',
      'Admin पेज केवल अधिकृत प्रशासकों के लिए है। वहाँ समस्याओं और Learning Paths के ड्राफ़्ट और प्रकाशन प्रबंधित करें।']],
];

export const localizedRefusals = {
  bn: 'PrismCode-এর গাইডে এই প্রশ্নের উত্তর পাইনি। পৃষ্ঠা বা ফিচারের নাম দিয়ে আবার চেষ্টা করুন।',
  hi: 'PrismCode की गाइड में इस प्रश्न का उत्तर नहीं मिला। पेज या सुविधा का नाम देकर फिर कोशिश करें।',
};

const words = (value: string) => value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

export function localizedSiteHelp(question: string, locale: Exclude<AiLocale, 'en'>, path?: string) {
  const tokens = words(question);
  if (!tokens.length || tokens.length > 35) return undefined;
  const query = ` ${tokens.join(' ')} `;
  const matches = articles.flatMap(([route, bn, hi]) => {
    if (path && route !== path) return [];
    const [aliases, answer] = locale === 'bn' ? bn : hi;
    const names = aliases.split('|');
    const score = Math.max(0, ...names.map(name => {
      const phrase = words(name);
      return query.includes(` ${phrase.join(' ')} `) ? phrase.length : 0;
    }));
    return [{ title: names[0], path: route, answer, score }];
  }).sort((a, b) => b.score - a.score);
  const match = matches[0];
  if (!match || (!match.score && !path) || (!path && matches[1]?.score === match.score && matches[1].path !== match.path)) return undefined;
  return { title: match.title, path: match.path, answer: match.answer };
}
