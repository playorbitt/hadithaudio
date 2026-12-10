// Interface labels only: [Arabic, Urdu]. Hadith text, translations, collection names and book names are never changed here.
// These labels still need a check by a fluent Arabic reader and a fluent Urdu reader.
(() => {
  const ui = document.documentElement.dataset.ui || (() => { try { return JSON.parse(localStorage.getItem("app:ui")); } catch {} })() || "en";
  if (ui !== "ar" && ui !== "ur") return;
  const at = ui === "ar" ? 0 : 1;
  const L = {
    "Back": ["رجوع", "واپس"], "Back to top": ["العودة للأعلى", "اوپر جائیں"],
    "Word-by-word font size": ["حجم خط معاني الكلمات", "لفظ بہ لفظ معنی کا سائز"],
    "Library Sync": ["مزامنة المكتبة", "لائبریری سنک"],
    "Reader": ["القارئ", "مطالعہ"],
    "Topics": ["الموضوعات", "موضوعات"],
    "Downloads": ["التنزيلات", "ڈاؤن لوڈز"],
    "Check for Updates": ["التحقق من التحديثات", "اپ ڈیٹس چیک کریں"],
    "Install text": ["تنزيل النص", "متن ڈاؤن لوڈ کریں"],
    "Read offline": ["القراءة دون اتصال", "آف لائن پڑھیں"],
    "Display settings": ["إعدادات العرض", "ڈسپلے کی ترتیبات"],
    "Reading text size": ["حجم نص القراءة", "مطالعے کے متن کا سائز"],
    "Control layout": ["تخطيط الأزرار", "بٹنوں کی ترتیب"],
    "Automatic": ["تلقائي", "خودکار"],
    "Compact": ["مصغّر", "مختصر"],
    "Expand": ["توسيع", "پھیلائیں"],
    "Expand navigation": ["توسيع القائمة", "مینو پھیلائیں"],
    "Compact navigation": ["تصغير القائمة", "مینو مختصر کریں"],
    "Export": ["تصدير", "برآمد کریں"],
    "Export MP3": ["تصدير MP3", "MP3 برآمد کریں"],
    "Export saved audio": ["تصدير الصوت المحفوظ", "محفوظ آڈیو برآمد کریں"],
    "Compare languages": ["مقارنة اللغات", "زبانوں کا موازنہ"],
    "Close comparison": ["إغلاق المقارنة", "موازنہ بند کریں"],
    "Word-by-word": ["كلمة بكلمة", "لفظ بہ لفظ"],
    "Word-by-word meanings": ["معاني الكلمات", "لفظ بہ لفظ معنی"],
    "Download and play Arabic": ["تنزيل الصوت العربي وتشغيله", "عربی آڈیو ڈاؤن لوڈ کر کے چلائیں"],
    "Download and play English": ["تنزيل الصوت الإنجليزي وتشغيله", "انگریزی آڈیو ڈاؤن لوڈ کر کے چلائیں"],
    "Download and play Urdu": ["تنزيل الصوت الأردي وتشغيله", "اردو آڈیو ڈاؤن لوڈ کر کے چلائیں"],
    "Selected hadith": ["الحديث المحدد", "منتخب حدیث"], "Audio player": ["مشغل الصوت", "آڈیو پلیئر"], "Choose a book and hadith": ["اختر كتابًا وحديثًا", "کتاب اور حدیث منتخب کریں"],
    "Back to books": ["العودة إلى الكتب", "کتابوں پر واپس"], "Search every collection": ["ابحث في كل المجموعات", "تمام مجموعوں میں تلاش کریں"],
    "Find hadith containing": ["ابحث عن حديث يحتوي على", "ایسی حدیث تلاش کریں جس میں ہو"], "Find hadith containing…": ["ابحث عن حديث يحتوي على…", "ایسی حدیث تلاش کریں جس میں ہو…"],
    "English: Hadith.to Translation. Some hadith are not translated yet.": ["الإنجليزية: ترجمة Hadith.to. بعض الأحاديث لم تُترجم بعد.", "انگریزی: Hadith.to ترجمہ۔ کچھ احادیث کا ترجمہ ابھی نہیں ہوا۔"],
    "English and Urdu: published translations from hadith-api. Where a translation was missing, some hadith use Hadith.to Translation.": ["الإنجليزية والأردية: ترجمات منشورة من hadith-api. وحيث لا توجد ترجمة، استُخدمت لبعض الأحاديث ترجمة Hadith.to.", "انگریزی اور اردو: hadith-api کے شائع شدہ ترجمے۔ جہاں ترجمہ موجود نہیں تھا، وہاں بعض احادیث کے لیے Hadith.to ترجمہ استعمال ہوا ہے۔"], "English: published translation.": ["الإنجليزية: ترجمة منشورة.", "انگریزی: شائع شدہ ترجمہ۔"],
    "Languages": ["اللغات", "زبانیں"],
    "Your library": ["مكتبتك", "آپ کی لائبریری"],
    "Help": ["المساعدة", "مدد"],
    "Highlights": ["التظليلات", "نمایاں احادیث"],
    "Nothing here yet.": ["لا يوجد شيء هنا بعد.", "ابھی یہاں کچھ نہیں۔"],
    "Urdu audio": ["صوت أردي", "اردو آڈیو"],
    "Hadith with text found": ["أحاديث وُجد نصها", "احادیث جن کا متن ملا"],
    "Hadith with stored text": ["أحاديث نصها محفوظ", "احادیث جن کا متن محفوظ ہے"],
    "Hadith with audio": ["أحاديث بصوت", "آڈیو والی احادیث"],
    "Menu languages": ["لغات القائمة", "مینو کی زبانیں"],
    "Some translations are loaded from an online service. Urdu text loaded that way is not in the Urdu text count.": ["تُحمَّل بعض الترجمات من خدمة على الإنترنت، ولا يشمل عدد النصوص الأردية ما يُحمَّل بهذه الطريقة.", "کچھ تراجم آن لائن سروس سے لوڈ ہوتے ہیں۔ اس طرح لوڈ ہونے والا اردو متن اس گنتی میں شامل نہیں۔"],
    "How do I change how hadith are shown?": ["كيف أغيّر طريقة عرض الأحاديث؟", "احادیث دکھانے کا طریقہ کیسے بدلیں؟"],
    "Open a book, then use the view button at the top to switch between Book view and Hadith by hadith.": ["افتح كتابًا، ثم استخدم زر العرض في الأعلى للتبديل بين عرض الكتاب وعرض الأحاديث واحدًا واحدًا.", "کوئی کتاب کھولیں، پھر اوپر موجود بٹن سے کتابی منظر اور ایک ایک حدیث کے منظر میں تبدیلی کریں۔"],
    "How do I listen?": ["كيف أستمع؟", "کیسے سنیں؟"],
    "Press Play. In Hadith by hadith view, each hadith has its own Play button.": ["اضغط زر التشغيل. في عرض الأحاديث واحدًا واحدًا، لكل حديث زر تشغيل خاص به.", "چلائیں کا بٹن دبائیں۔ ایک ایک حدیث کے منظر میں ہر حدیث کا اپنا بٹن ہوتا ہے۔"],
    "How do I jump to a word?": ["كيف أنتقل إلى كلمة؟", "کسی لفظ پر کیسے جائیں؟"],
    "While a hadith is playing, tap a word. This works where word times are available.": ["اضغط على كلمة أثناء تشغيل الحديث. يعمل هذا حيث يتوفر توقيت الكلمات.", "حدیث چلتے وقت کسی لفظ پر ٹیپ کریں۔ یہ وہاں کام کرتا ہے جہاں الفاظ کا وقت موجود ہو۔"],
    "Why does some audio not play?": ["لماذا لا تعمل بعض التسجيلات؟", "کچھ آڈیو کیوں نہیں چلتی؟"],
    "Some hadith have no recording. Some recordings are turned off while they are being checked.": ["بعض الأحاديث ليس لها تسجيل، وبعض التسجيلات متوقفة لحين مراجعتها.", "کچھ احادیث کی ریکارڈنگ نہیں ہے، اور کچھ ریکارڈنگز جانچ مکمل ہونے تک بند ہیں۔"],
    "How do I find a hadith?": ["كيف أجد حديثًا؟", "حدیث کیسے تلاش کریں؟"],
    "Search for words, or type a reference such as Muslim 74.": ["ابحث عن كلمات، أو اكتب مرجعًا مثل: صحيح مسلم 74.", "الفاظ تلاش کریں، یا حوالہ لکھیں، جیسے صحيح مسلم 74۔"],
    "Where are my notes and highlights?": ["أين ملاحظاتي وتظليلاتي؟", "میرے نوٹس اور نمایاں احادیث کہاں ہیں؟"],
    "They are saved on this device, in Your library. Clearing your browser data removes them.": ["محفوظة على هذا الجهاز في مكتبتك. ويؤدي مسح بيانات المتصفح إلى حذفها.", "یہ اسی آلے پر آپ کی لائبریری میں محفوظ ہیں۔ براؤزر کا ڈیٹا صاف کرنے سے یہ ختم ہو جائیں گے۔"],
    "How do I change the language or theme?": ["كيف أغيّر اللغة أو المظهر؟", "زبان یا تھیم کیسے بدلیں؟"],
    "Use the language and theme buttons at the bottom of the page.": ["استخدم زرَّي اللغة والمظهر في أسفل الصفحة.", "صفحے کے نیچے زبان اور تھیم کے بٹن استعمال کریں۔"],
    "hadith.to is a place to read, search and listen to hadith.": ["hadith.to موقع لقراءة الأحاديث والبحث فيها والاستماع إليها.", "hadith.to احادیث پڑھنے، تلاش کرنے اور سننے کی جگہ ہے۔"],
    "This is a beta": ["هذه نسخة تجريبية", "یہ آزمائشی ورژن ہے"],
    "Please check important texts in a printed edition and ask a qualified scholar.": ["يُرجى مراجعة النصوص المهمة في طبعة مطبوعة وسؤال عالم مؤهل.", "براہِ کرم اہم متن مطبوعہ نسخے میں دیکھیں اور کسی مستند عالم سے پوچھیں۔"],
    "Text": ["النص", "متن"],
    "Translations": ["الترجمات", "تراجم"],
    "Some hadith text and openings have not yet been checked against a printed edition.": ["لم تُراجَع بعض نصوص الأحاديث وبداياتها على طبعة مطبوعة بعد.", "کچھ احادیث کے متن اور ابتدائی حصے ابھی مطبوعہ نسخے سے نہیں ملائے گئے۔"],
    "Translations marked Hadith.to Translation were made with AI. They have not all been checked by a person.": ["الترجمات المشار إليها باسم Hadith.to Translation أُعدَّت بالذكاء الاصطناعي، ولم يراجعها إنسان كلها.", "Hadith.to Translation کے نام والے تراجم اے آئی سے بنائے گئے ہیں۔ ان سب کی کسی انسان نے جانچ نہیں کی۔"],
    "Some recordings use a computer-generated voice. Many recordings have not yet been checked by a person.": ["بعض التسجيلات بصوت مولَّد بالحاسوب، وكثير من التسجيلات لم يراجعها إنسان بعد.", "کچھ ریکارڈنگز کمپیوٹر کی بنائی ہوئی آواز میں ہیں۔ بہت سی ریکارڈنگز کی ابھی کسی انسان نے جانچ نہیں کی۔"],
    "Home": ["الرئيسية", "ہوم"], "Hadith": ["الحديث", "حدیث"], "Today": ["اليوم", "آج"], "Search": ["بحث", "تلاش"], "Hadith of the Day": ["حديث اليوم", "آج کی حدیث"], "Recents": ["الأخيرة", "حالیہ"],
    "Search books, words, numbers…": ["ابحث عن كتاب أو كلمة أو رقم…", "کتاب، لفظ یا نمبر تلاش کریں…"], "Skip to content": ["انتقل إلى المحتوى", "مواد پر جائیں"], "Main": ["القائمة الرئيسية", "مرکزی مینو"],
    "Books": ["الكتب", "کتابیں"], "Collections": ["المجموعات", "مجموعے"], "All Collections": ["كل المجموعات", "تمام مجموعے"], "Major Collections": ["المجموعات الرئيسية", "اہم مجموعے"], "Collection": ["المجموعة", "مجموعہ"],
    "Hadith, read and heard": ["اقرأ الحديث واستمع إليه", "حدیث پڑھیں اور سنیں"], "Read Hadith Online": ["اقرأ الحديث", "حدیث پڑھیں"], "Continue Reading": ["تابع القراءة", "پڑھنا جاری رکھیں"], "Start Reading": ["ابدأ القراءة", "پڑھنا شروع کریں"],
    "One hadith to read and hear today.": ["حديث واحد تقرؤه وتسمعه اليوم.", "آج پڑھنے اور سننے کے لیے ایک حدیث۔"], "Read Now": ["اقرأ الآن", "ابھی پڑھیں"], "Listen": ["استمع", "سنیں"], "Saved": ["المحفوظات", "محفوظ"], "Search Hadith For…": ["ابحث في الحديث عن…", "حدیث میں تلاش کریں…"],
    "Made for Reading and Listening": ["للقراءة والاستماع", "پڑھنے اور سننے کے لیے"], "Two ways to read": ["طريقتان للقراءة", "پڑھنے کے دو طریقے"], "Read a whole book, or go hadith by hadith.": ["اقرأ كتابًا كاملًا، أو حديثًا حديثًا.", "پوری کتاب پڑھیں، یا ایک ایک حدیث۔"],
    "Follow the words": ["تابع الكلمات", "الفاظ کے ساتھ چلیں"], "Where word times are available, each word lights up as it is read.": ["تُميَّز كل كلمة عند قراءتها حيث يتوفر التوقيت.", "جہاں وقت کا ڈیٹا موجود ہو، ہر لفظ پڑھتے وقت نمایاں ہوتا ہے۔"],
    "Side by side": ["جنبًا إلى جنب", "ساتھ ساتھ"], "Read a translation beside the Arabic, where there is one.": ["اقرأ الترجمة بجانب النص العربي إن وُجدت.", "جہاں ترجمہ موجود ہو، اسے عربی کے ساتھ پڑھیں۔"],
    "Keep your place": ["احفظ موضعك", "اپنی جگہ محفوظ رکھیں"], "Save, highlight and write notes. They stay on this device.": ["احفظ وظلّل واكتب ملاحظاتك. تبقى على هذا الجهاز.", "محفوظ کریں، نمایاں کریں اور نوٹ لکھیں۔ یہ اسی آلے پر رہتے ہیں۔"], "With Urdu audio": ["بصوت أردي", "اردو آڈیو کے ساتھ"],
    "Explore": ["استكشف", "دریافت کریں"], "More": ["المزيد", "مزید"], "About": ["حول الموقع", "تعارف"], "API": ["API", "API"], "Theme": ["المظهر", "تھیم"], "Language": ["اللغة", "زبان"], "Display": ["العرض", "ڈسپلے"],
    "Read, search and listen to hadith, word by word.": ["اقرأ الحديث وابحث فيه واستمع إليه كلمة كلمة.", "حدیث پڑھیں، تلاش کریں اور لفظ بہ لفظ سنیں۔"], "Some recordings are still being checked.": ["بعض التسجيلات قيد المراجعة.", "بعض ریکارڈنگز کی جانچ ابھی جاری ہے۔"], "About hadith.to": ["حول hadith.to", "hadith.to کا تعارف"],
    "Auto": ["تلقائي", "خودکار"], "Light": ["فاتح", "روشن"], "White": ["أبيض", "سفید"], "Sepia": ["بني فاتح", "سیپیا"], "Dark": ["داكن", "گہرا"], "Settings": ["الإعدادات", "ترتیبات"], "Settings and more": ["الإعدادات والمزيد", "ترتیبات اور مزید"], "Arabic font": ["الخط العربي", "عربی فونٹ"], "Numbers and titles": ["الأرقام والعناوين", "نمبر اور عنوانات"], "Text size": ["حجم النص", "متن کا سائز"], "Font": ["الخط", "فونٹ"], "Small": ["صغير", "چھوٹا"], "Medium": ["متوسط", "درمیانہ"], "Large": ["كبير", "بڑا"],
    "Expand menu": ["توسيع القائمة", "مینو کھولیں"], "Collapse menu": ["طي القائمة", "مینو سمیٹیں"],
    "Arabic": ["العربية", "عربی"], "English": ["الإنجليزية", "انگریزی"], "Urdu": ["الأردية", "اردو"], "Arabic and English": ["العربية والإنجليزية", "عربی اور انگریزی"], "Not yet in this book": ["غير متوفر في هذا الكتاب بعد", "اس کتاب میں ابھی دستیاب نہیں"], "Arabic and Urdu": ["العربية والأردية", "عربی اور اردو"],
    "Audio": ["الصوت", "آڈیو"], "Companion": ["اللوحة الجانبية", "معاون پینل"], "Parallel": ["عرض متوازٍ", "متوازی"], "Close parallel": ["إغلاق العرض المتوازي", "متوازی منظر بند کریں"], "Full screen": ["ملء الشاشة", "پوری اسکرین"], "Exit full screen": ["الخروج من ملء الشاشة", "پوری اسکرین سے نکلیں"], "Keyboard shortcuts": ["اختصارات لوحة المفاتيح", "کی بورڈ شارٹ کٹس"],
    "Hadith by hadith": ["حديثًا حديثًا", "ایک ایک حدیث"], "Book view": ["عرض الكتاب", "کتابی منظر"], "Play": ["تشغيل", "چلائیں"], "Play audio": ["تشغيل الصوت", "آڈیو چلائیں"], "Pause": ["إيقاف مؤقت", "روکیں"], "Close": ["إغلاق", "بند کریں"], "Close audio": ["إغلاق الصوت", "آڈیو بند کریں"], "Back 10 seconds": ["رجوع ١٠ ثوانٍ", "10 سیکنڈ پیچھے"], "Forward 10 seconds": ["تقدم ١٠ ثوانٍ", "10 سیکنڈ آگے"], "Speed": ["السرعة", "رفتار"], "Narrator": ["القارئ", "قاری"], "Follow Along": ["تابع النص", "ساتھ ساتھ پڑھیں"], "Audio position": ["موضع الصوت", "آڈیو کا مقام"], "Show audio controls": ["إظهار أدوات الصوت", "آڈیو کنٹرول دکھائیں"], "Hide audio controls": ["إخفاء أدوات الصوت", "آڈیو کنٹرول چھپائیں"], "Loading…": ["جارٍ التحميل…", "لوڈ ہو رہا ہے…"], "No audio in this language": ["لا يوجد صوت بهذه اللغة", "اس زبان میں آڈیو نہیں"],
    "Highlight": ["تظليل", "نمایاں کریں"], "Highlight colour": ["لون التظليل", "نمایاں کرنے کا رنگ"], "Note": ["ملاحظة", "نوٹ"], "Notes": ["الملاحظات", "نوٹس"], "Copy": ["نسخ", "کاپی"], "Copied": ["تم النسخ", "کاپی ہو گیا"], "Copy link": ["نسخ الرابط", "لنک کاپی کریں"], "Link copied": ["تم نسخ الرابط", "لنک کاپی ہو گیا"], "Share": ["مشاركة", "شیئر کریں"], "Email": ["البريد الإلكتروني", "ای میل"], "Compare": ["مقارنة", "موازنہ"], "Save": ["حفظ", "محفوظ کریں"], "Remove from saved": ["إزالة من المحفوظات", "محفوظ سے ہٹائیں"], "Removed from saved": ["أزيل من المحفوظات", "محفوظ سے ہٹا دیا گیا"],
    "In this book": ["في هذا الكتاب", "اس کتاب میں"], "About this book": ["عن هذا الكتاب", "اس کتاب کے بارے میں"], "Your highlights": ["تظليلاتك", "آپ کی نمایاں احادیث"], "Your notes": ["ملاحظاتك", "آپ کے نوٹس"], "Saved on this device.": ["محفوظ على هذا الجهاز.", "اس آلے پر محفوظ ہے۔"], "Write a note…": ["اكتب ملاحظة…", "نوٹ لکھیں…"], "Find hadith containing…": ["ابحث عن حديث يحتوي على…", "حدیث میں الفاظ تلاش کریں…"],
    "Search results": ["نتائج البحث", "تلاش کے نتائج"], "Searching…": ["جارٍ البحث…", "تلاش جاری ہے…"], "Show more": ["عرض المزيد", "مزید دکھائیں"], "All": ["الكل", "تمام"], "Words, or a reference like Muslim 74": ["كلمات، أو مرجع مثل: صحيح مسلم 74", "الفاظ، یا حوالہ جیسے صحيح مسلم 74"], "Earlier This Week": ["سابقًا هذا الأسبوع", "اس ہفتے کے شروع میں"], "No translation is available for this hadith.": ["لا تتوفر ترجمة لهذا الحديث.", "اس حدیث کا ترجمہ دستیاب نہیں۔"], "No Urdu translation is available for this hadith.": ["لا تتوفر ترجمة أردية لهذا الحديث.", "اس حدیث کا اردو ترجمہ دستیاب نہیں۔"], "Loading translation…": ["جارٍ تحميل الترجمة…", "ترجمہ لوڈ ہو رہا ہے…"], "Not available for this hadith.": ["غير متوفر لهذا الحديث.", "اس حدیث کے لیے دستیاب نہیں۔"],
    "English and Urdu: published translations from hadith-api.": ["الإنجليزية والأردية: ترجمات منشورة من hadith-api.", "انگریزی اور اردو: hadith-api کے شائع شدہ تراجم۔"], "The recording for this hadith isn't available.": ["تسجيل هذا الحديث غير متوفر.", "اس حدیث کی ریکارڈنگ دستیاب نہیں۔"], "Read in Arabic": ["اقرأ بالعربية", "عربی میں پڑھیں"], "Read in English": ["اقرأ بالإنجليزية", "انگریزی میں پڑھیں"], "Read in Urdu": ["اقرأ بالأردية", "اردو میں پڑھیں"],
  };
  const P = [
    [/^([\d,٠-٩۰-۹٬]+) hadith in ([\d٠-٩۰-۹]+) collections?$/, ["$1 حديث في $2 مجموعة", "$2 مجموعوں میں $1 احادیث"]],
    [/^([\d,٠-٩۰-۹٬]+) hadith\. ((?:Arabic|English|Urdu)(?:, (?:English|Urdu))*)\.(?: Some hadith are not translated yet\.)?$/, (m, n, l) => [`${n} حديث: `, `${n} احادیث: `][at] + l.split(", ").map(x => L[x][at]).join("، ")],
    [/^Read in (.+)$/, ["اقرأ في: $1", "یہاں پڑھیں: $1"]], [/^Previous book: (.+)$/, ["الكتاب السابق: $1", "پچھلی کتاب: $1"]], [/^Next book: (.+)$/, ["الكتاب التالي: $1", "اگلی کتاب: $1"]],
    [/^Translation: .*$/, ["لغة النص", "متن کی زبان"]], [/^Listen in (Arabic|Urdu)$/, (m, l) => ["استمع: ", "سنیں: "][at] + L[l][at]],
    [/^([\d,٠-٩۰-۹٬]+) hadith$/, ["$1 حديث", "$1 احادیث"]], [/^([\d,٠-٩۰-۹٬]+) hadith in ([\d٠-٩۰-۹]+) collections\.$/, ["$1 حديث في $2 مجموعة.", "$2 مجموعوں میں $1 احادیث۔"]],
    [/^([\d,٠-٩۰-۹٬]+) of ([\d,٠-٩۰-۹٬]+) hadith$/, ["$1 من $2 حديث", "$2 میں سے $1 احادیث"]], [/^Hadith (\d+[a-z]?)$/, ["حديث $1", "حدیث $1"]],
    [/^The Arabic audio for hadith (\S+) is being checked\.$/, ["التسجيل العربي للحديث $1 قيد المراجعة.", "حدیث $1 کی عربی آڈیو کی جانچ جاری ہے۔"]], [/^Hadith (\S+) has no Urdu audio\.$/, ["لا يوجد صوت أردي للحديث $1.", "حدیث $1 کی اردو آڈیو نہیں ہے۔"]],
    [/^There's no Urdu audio here\. Show Arabic to listen\.$/, ["لا يوجد صوت أردي هنا. أظهر العربية للاستماع.", "یہاں اردو آڈیو نہیں ہے۔ سننے کے لیے عربی دکھائیں۔"]],
  ];
  const tr = t => {
    const k = t.trim(); if (!k) return null;
    if (Object.hasOwn(L, k)) return t.replace(k, () => L[k][at]);
    for (const [re, v] of P) if (re.test(k)) return t.replace(k, () => k.replace(re, typeof v === "function" ? v : v[at]));
    return null;
  };
  // Never look inside hadith text, names from the data, or anything the reader typed.
  const off = e => !e || !e.closest(".seek.empty") && e.closest("body [lang],[dir=auto],bdi,.c,.v:not(.none),textarea,script,style,mark");
  const text = n => { if (off(n.parentElement)) return; const v = tr(n.data); if (v != null && v !== n.data) n.data = v; };
  const attrs = ["aria-label", "title", "placeholder", "data-tip"];
  const attr = e => { for (const a of attrs) { const x = e.getAttribute(a); if (x) { const v = tr(x); if (v != null && v !== x) e.setAttribute(a, v); } } };
  const walk = n => {
    if (n.nodeType === 3) return text(n);
    if (n.nodeType !== 1) return;
    attr(n); n.querySelectorAll("[aria-label],[title],[placeholder],[data-tip]").forEach(attr);
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT, { acceptNode: x => x.parentElement.closest(".c") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    while (w.nextNode()) text(w.currentNode);
  };
  new MutationObserver(ms => ms.forEach(m => m.type === "childList" ? m.addedNodes.forEach(walk) : m.type === "characterData" ? text(m.target) : attr(m.target)))
    .observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: attrs });
  walk(document.body);
  const head = document.querySelector("title"), named = () => { const [a, ...rest] = document.title.split(" | "), v = rest.length ? tr(a) : null; if (v && v !== a) document.title = [v, ...rest].join(" | "); };
  new MutationObserver(named).observe(head, { childList: true, characterData: true, subtree: true }); named();
})();
