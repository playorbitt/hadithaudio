// Copied unchanged from the reader in public/index.html, so words and timings match the same way.
function normalizeArabicWord(text){
  return (text || "").replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06edـ]/g, "")
    .replace(/[^\u0621-\u063a\u0641-\u064a\u0671\u067e\u0686\u0698\u06a9\u06af\u06be\u06c0\u06cc]/g, "")
    .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
}
function matchArabicTokens(originalTokens, syncedTokens, onMatch){
  const source = (originalTokens || [])
    .map((token, index) => ({ token, index, norm: normalizeArabicWord(token.text) }))
    .filter(item => item.norm);
  const target = (syncedTokens || [])
    .map((token, index) => ({ token, index, norm: normalizeArabicWord(token.text) }))
    .filter(item => item.norm);
  const rows = source.length + 1;
  const cols = target.length + 1;
  const score = Array.from({ length: rows }, () => new Uint16Array(cols));
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      score[i][j] = source[i - 1].norm === target[j - 1].norm
        ? score[i - 1][j - 1] + 1
        : Math.max(score[i - 1][j], score[i][j - 1]);
    }
  }
  let i = source.length, j = target.length;
  while (i && j) {
    if (source[i - 1].norm === target[j - 1].norm) {
      onMatch(source[i - 1].index, target[j - 1].index);
      i--; j--;
    } else if (score[i - 1][j] >= score[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }
}
const BOOK_NAMES = {
  1:"Revelation",2:"Belief",3:"Knowledge",4:"Ablutions (Wudu')",5:"Bathing (Ghusl)",6:"Menstrual Periods",7:"Dry Ablution (Tayammum)",8:"Prayers (Salat)",9:"Times of Prayer",10:"Call to Prayer (Adhaan)",11:"Friday Prayer",12:"Fear Prayer",13:"The Two Festivals (Eids)",14:"Witr Prayer",15:"Prayer for Rain (Istisqaa)",16:"Eclipses",17:"Prostration during Qur'an Recital",18:"Shortening the Prayers",19:"Night Prayer (Tahajjud)",20:"Virtues of the Mosques of Makkah and Madinah",21:"Actions while Praying",22:"Forgetfulness in Prayer",23:"Funerals",24:"Zakat",25:"Hajj",26:"Umrah",27:"Pilgrims Prevented from Completing Hajj",28:"Hunting while on Pilgrimage",29:"Virtues of Madinah",30:"Fasting",31:"Night Prayer in Ramadan (Taraweeh)",32:"Virtues of the Night of Qadr",33:"Retreat in the Mosque (I'tikaf)",34:"Sales and Trade",35:"Advance Payment (Salam)",36:"Pre-emption (Shuf'a)",37:"Hiring",38:"Transfer of Debt (Hawala)",39:"Guarantees (Kafalah)",40:"Representation and Agency",41:"Agriculture",42:"Distribution of Water",43:"Loans and Bankruptcy",44:"Disputes",45:"Lost Property",46:"Oppressions",47:"Partnership",48:"Mortgaging",49:"Manumission of Slaves",50:"Contracts of Manumission",51:"Gifts",52:"Witnesses",53:"Peacemaking",54:"Conditions",55:"Wills and Testaments",56:"Striving in Allah's Cause (Jihad)",57:"One-fifth of Booty (Khumus)",58:"Jizyah and Treaties",59:"Beginning of Creation",60:"Prophets",61:"Virtues of the Prophet and Companions",62:"Companions of the Prophet",63:"Merits of the Ansar",64:"Military Expeditions",65:"Prophetic Commentary on the Qur'an",66:"Virtues of the Qur'an",67:"Marriage",68:"Divorce",69:"Supporting the Family",70:"Food and Meals",71:"Aqiqah",72:"Hunting and Slaughtering",73:"Eid Sacrifice",74:"Drinks",75:"Patients",76:"Medicine",77:"Dress",78:"Good Manners (Adab)",79:"Asking Permission",80:"Supplications",81:"Heart-Softening Narrations (Riqaq)",82:"Divine Will (Qadar)",83:"Oaths and Vows",84:"Expiation for Broken Oaths",85:"Inheritance",86:"Legal Punishments",87:"Blood Money",88:"Apostates",89:"Coercion",90:"Legal Stratagems",91:"Interpretation of Dreams",92:"Afflictions and the End of the World",93:"Judgments",94:"Wishes",95:"Accepting Reliable Reports",96:"Holding Fast to Qur'an and Sunnah",97:"Oneness of Allah (Tawheed)"
};
