export interface RamadanDua {
  id: 'suhur_niyyah' | 'iftar_classic' | 'iftar_sunnah' | 'qadr_dua'
  category: 'suhur' | 'iftar' | 'qadr'
  titleRu: string
  titleCrh: string
  arabic: string
  transcriptionRu: string
  transcriptionCrh: string
  translationRu: string
  translationCrh: string
  sourceRu: string
  sourceCrh: string
}

export const RAMADAN_DUAS: readonly RamadanDua[] = [
  {
    id: 'suhur_niyyah',
    category: 'suhur',
    titleRu: 'Намерение на пост (Сухур)',
    titleCrh: 'Oraza niyeti (Sahur)',
    arabic: 'نَوَيْتُ أَنْ أَصُومَ صَوْمَ شَهْرِ رَمَضَانَ مِنَ الْفَجْرِ إِلَى الْمَغْرِبِ خَالِصًا لِلَّهِ تَعَالَى',
    transcriptionRu: 'Навайту ан асума савма шахри рамадана миналь-фаджри иляль-магриби халисан лилляхи тааля',
    transcriptionCrh: 'Naveytu en esume savme şehri Ramazane minel-fecri ilel-mağribi halisan lillâhi teâlâ',
    translationRu: 'Я намереваюсь соблюдать пост месяца Рамазан от рассвета до заката искренне ради Всевышнего Аллаха.',
    translationCrh: 'Allah rızası içün Ramazan ayınıñ bugünki orazasını sabadan aqşamğa qadar tutmağa niyet ettim.',
    sourceRu: 'Традиционное намерение (ният)',
    sourceCrh: 'Ananeviy niyet',
  },
  {
    id: 'iftar_classic',
    category: 'iftar',
    titleRu: 'Дуа при разговении (Ифтар)',
    titleCrh: 'İftar duası',
    arabic: 'اللَّهُمَّ لَكَ صُمْتُ وَبِكَ آمَنْتُ وَعَلَيْكَ تَوَكَّلْتُ وَعَلَى رِزْقِكَ أَفْطَرْتُ',
    transcriptionRu: 'Аллахумма лякя сумту ва бикя аманту ва аляйкя таваккальту ва аля ризкыкя афтарту',
    transcriptionCrh: 'Allâhumme leke sumtu ve bike âmentu ve aleyke tevekkeltu ve alâ rızqıke eftartu',
    translationRu: 'О Аллах, ради Тебя я постился, в Тебя уверовал, на Тебя уповаю и Твоим уделом разговляюсь.',
    translationCrh: 'Allahım, Seniñ içün orazamı tuttum, Saña iman ettim, Saña güvendim ve Seniñ rızqıñ ile oraza açtım.',
    sourceRu: 'Передано у Абу Дауда (смысл и традиционная форма)',
    sourceCrh: 'Ebû Dâvud rivayetine köre ananeviy dua',
  },
  {
    id: 'iftar_sunnah',
    category: 'iftar',
    titleRu: 'Пророческое дуа после разговения',
    titleCrh: 'İftardan soñ sünnet dua',
    arabic: 'ذَهَبَ الظَّمَأُ وَابْتَلَّتِ الْعُرُوقُ وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللَّهُ',
    transcriptionRu: 'Захабаз-замау вабталлятиль-уруку ва сабаталь-аджру ин шаа Аллах',
    transcriptionCrh: 'Zehebez-zameu vebtelletil-urûqu ve sebetel-ecru inşallâh',
    translationRu: 'Ушла жажда, наполнились жилы влагой, и утвердилась награда, если пожелает Аллах.',
    translationCrh: 'Susuzlıq ketti, tamırlar ıslanıp tazelendi ve inşallah ecir sabit oldı.',
    sourceRu: 'Сунан Абу Дауд, 2357',
    sourceCrh: 'Sunen Ebû Dâvud, 2357',
  },
  {
    id: 'qadr_dua',
    category: 'qadr',
    titleRu: 'Дуа в Ночь Предопределения (Къадир геджеси)',
    titleCrh: 'Qadir gecesi duası',
    arabic: 'اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي',
    transcriptionRu: 'Аллахумма иннакя Афуввун тухиббуль-афва фа‘фу анни',
    transcriptionCrh: 'Allâhumme inneke Afuvvun tuhibbul-afve fa‘fu annî',
    translationRu: 'О Аллах, поистине Ты — Прощающий, любишь прощение, так прости же меня.',
    translationCrh: 'Allahım, Sen af eticisiñ, af etmege sevesiñ, meni de af et.',
    sourceRu: 'Джами ат-Тирмизи, 3513',
    sourceCrh: 'Câmiu-t-Tirmizî, 3513',
  },
] as const

export interface ChecklistItem {
  id: string
  ru: string
  crh: string
}

export const LAST_TEN_CHECKLIST: readonly ChecklistItem[] = [
  {
    id: 'dua_qadr',
    ru: 'Повторять дуа Прощения («Аллахумма иннакя Афуввун…») в каждую нечётную ночь',
    crh: 'Er bir tek gecede af duasını («Allâhumme inneke Afuvvun…») tekrarlamaq',
  },
  {
    id: 'tahajjud',
    ru: 'Выделить время на таравих или ночной намаз (тахаджуд) хотя бы на 2 ракаата',
    crh: 'Teravih ya da gece namazına (teheccüd) eñ az 2 rekât ayırmaq',
  },
  {
    id: 'quran',
    ru: 'Прочитать несколько аятов или суру Корана с переводом и размышлением',
    crh: 'Qısa bir süre ya da bir qaç ayet oqup, manasını tüşünmek',
  },
  {
    id: 'sadaqah',
    ru: 'Дать садака или поддержать нуждающуюся семью (можно в разделе «Микро-Ярдым»)',
    crh: 'Sadaqa bermek ya da muhtac qorantağa yardım etmek («Mikro-Yardım» bölüginde)',
  },
  {
    id: 'fitr',
    ru: 'Подготовить и выплатить фитр-садака до праздничного намаза Ураза-байрам',
    crh: 'Fitre sadaqasını Oraza Bayram namazına qadar eda etmek',
  },
  {
    id: 'family',
    ru: 'Сделать искреннее дуа за родителей, близких, народ и тех, кого уже нет рядом',
    crh: 'Ana-babamız, yaqınlarımız, halqımız ve dünyadan ketkenler içün dua etmek',
  },
] as const
