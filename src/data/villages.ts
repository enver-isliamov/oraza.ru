import { getCrhScript, toCrhScript, normalizeAppLanguage } from '../lib/crhTranslit'
import { CRIMEA_DISTRICT_DRAW_ORDER, CRIMEA_DISTRICT_POLYGONS, CRIMEA_PENINSULA_RINGS } from './crimeaMapGeometry'

export type CrimeaDistrictId =
  | 'bakhchysarai'
  | 'simferopol'
  | 'bilohirsk'
  | 'alushta'
  | 'yalta'
  | 'sevastopol'
  | 'sudak'
  | 'feodosia'
  | 'kirovske'
  | 'sovietskyi'
  | 'nyzhnohirskyi'
  | 'dzhankoi'
  | 'krasnohvardiiske'
  | 'lenine'
  | 'saky'
  | 'yevpatoria'
  | 'chornomorske'
  | 'rozdolne'
  | 'pervomaiske'
  | 'krasnoperekopsk'

export interface CrimeaDistrict {
  id: CrimeaDistrictId
  nameRu: string
  nameCrh: string
}

export interface CrimeanVillage {
  id: string
  districtId: CrimeaDistrictId
  historicalRu: string
  historicalCrh: string
  nameRu: string
  lat: number
  lng: number
  aliases?: readonly string[]
}

export const CRIMEA_DISTRICTS: readonly CrimeaDistrict[] = [
  { id: 'bakhchysarai', nameRu: 'Бахчисарайский район', nameCrh: 'Bağçasaray rayonı' },
  { id: 'simferopol', nameRu: 'Симферопольский район', nameCrh: 'Aqmescit rayonı' },
  { id: 'bilohirsk', nameRu: 'Белогорский район', nameCrh: 'Qarasuvbazar rayonı' },
  { id: 'alushta', nameRu: 'Алуштинский регион', nameCrh: 'Aluşta bölgesi' },
  { id: 'yalta', nameRu: 'Ялтинский регион', nameCrh: 'Yalta bölgesi' },
  { id: 'sevastopol', nameRu: 'Севастопольский регион', nameCrh: 'Aqyar bölgesi' },
  { id: 'sudak', nameRu: 'Судакский регион', nameCrh: 'Sudaq bölgesi' },
  { id: 'feodosia', nameRu: 'Феодосийский регион', nameCrh: 'Kefe bölgesi' },
  { id: 'kirovske', nameRu: 'Кировский район', nameCrh: 'İslâm-Terek rayonı' },
  { id: 'sovietskyi', nameRu: 'Советский район', nameCrh: 'İçki rayonı' },
  { id: 'nyzhnohirskyi', nameRu: 'Нижнегорский район', nameCrh: 'Seyitler rayonı' },
  { id: 'dzhankoi', nameRu: 'Джанкойский район', nameCrh: 'Canköy rayonı' },
  { id: 'krasnohvardiiske', nameRu: 'Красногвардейский район', nameCrh: 'Qurman rayonı' },
  { id: 'lenine', nameRu: 'Ленинский и Керченский регионы', nameCrh: 'Yedi-Quyu ve Keriç bölgesi' },
  { id: 'saky', nameRu: 'Сакский район', nameCrh: 'Saq rayonı' },
  { id: 'yevpatoria', nameRu: 'Евпаторийский регион', nameCrh: 'Kezlev bölgesi' },
  { id: 'chornomorske', nameRu: 'Черноморский район', nameCrh: 'Aqmeçit rayonı' },
  { id: 'rozdolne', nameRu: 'Раздольненский район', nameCrh: 'Aqşeyh rayonı' },
  { id: 'pervomaiske', nameRu: 'Первомайский район', nameCrh: 'Curçı rayonı' },
  { id: 'krasnoperekopsk', nameRu: 'Красноперекопский и Армянский регионы', nameCrh: 'Or Qapı bölgesi' },
] as const

export const CRIMEAN_VILLAGES: readonly CrimeanVillage[] = [
  // 1. Бахчисарайский район (Bağçasaray)
  { id: 'aziz', districtId: 'bakhchysarai', historicalRu: 'Азиз (Бахчисарай)', historicalCrh: 'Aziz (Bağçasaray)', nameRu: 'Бахчисарай', lat: 44.7528, lng: 33.8608, aliases: ['Бахчисарай', 'Bağçasaray'] },
  { id: 'salacik', districtId: 'bakhchysarai', historicalRu: 'Салачик', historicalCrh: 'Salaçıq', nameRu: 'Староселье', lat: 44.7503, lng: 33.9032, aliases: ['Чуфут-Кале', 'Çufut-Qale'] },
  { id: 'kokkoz', districtId: 'bakhchysarai', historicalRu: 'Коккозь', historicalCrh: 'Kökkoz', nameRu: 'Соколиное', lat: 44.5494, lng: 33.9547, aliases: ['Коккоз', 'Kokkoz'] },
  { id: 'albat', districtId: 'bakhchysarai', historicalRu: 'Албат', historicalCrh: 'Albat', nameRu: 'Куйбышево', lat: 44.6214, lng: 33.8736 },
  { id: 'foti-sala', districtId: 'bakhchysarai', historicalRu: 'Фоти-Сала', historicalCrh: 'Foti-Sala', nameRu: 'Голубинка', lat: 44.5906, lng: 33.9203 },
  { id: 'biyuk-ozenbas', districtId: 'bakhchysarai', historicalRu: 'Биюк-Озенбаш', historicalCrh: 'Büyük-Özenbaş', nameRu: 'Счастливое', lat: 44.5738, lng: 34.0697 },
  { id: 'kucuk-ozenbas', districtId: 'bakhchysarai', historicalRu: 'Кучук-Озенбаш', historicalCrh: 'Küçük-Özenbaş', nameRu: 'Многоречье', lat: 44.5608, lng: 34.0539 },
  { id: 'gavro', districtId: 'bakhchysarai', historicalRu: 'Гавро', historicalCrh: 'Gavro', nameRu: 'Плотинное', lat: 44.5819, lng: 34.0003 },
  { id: 'biya-sala', districtId: 'bakhchysarai', historicalRu: 'Бия-Сала', historicalCrh: 'Biya-Sala', nameRu: 'Верхоречье', lat: 44.6967, lng: 34.0044 },
  { id: 'kous', districtId: 'bakhchysarai', historicalRu: 'Коуш', historicalCrh: 'Qouş', nameRu: 'Шелковичное', lat: 44.6669, lng: 34.0692 },
  { id: 'stilya', districtId: 'bakhchysarai', historicalRu: 'Стиля', historicalCrh: 'Stilâ', nameRu: 'Лесниково', lat: 44.6225, lng: 34.0650 },
  { id: 'mangus', districtId: 'bakhchysarai', historicalRu: 'Мангуш', historicalCrh: 'Manğuş', nameRu: 'Прохладное', lat: 44.7964, lng: 33.9894 },
  { id: 'tav-badrak', districtId: 'bakhchysarai', historicalRu: 'Тав-Бадрак', historicalCrh: 'Tav-Badraq', nameRu: 'Скалистое', lat: 44.8128, lng: 33.9836 },
  { id: 'syuyren', districtId: 'bakhchysarai', historicalRu: 'Кучук-Сюйрен', historicalCrh: 'Küçük-Süyren', nameRu: 'Малое Садовое', lat: 44.6367, lng: 33.8350 },
  { id: 'ulu-sala', districtId: 'bakhchysarai', historicalRu: 'Улу-Сала', historicalCrh: 'Ulu-Sala', nameRu: 'Зелёное', lat: 44.5853, lng: 33.9831 },
  { id: 'yeni-sala', districtId: 'bakhchysarai', historicalRu: 'Ени-Сала', historicalCrh: 'Yeni-Sala', nameRu: 'Новополье', lat: 44.5681, lng: 33.8906 },
  { id: 'bogatyr', districtId: 'bakhchysarai', historicalRu: 'Богатырь', historicalCrh: 'Boğatır', nameRu: 'Богатырь', lat: 44.5761, lng: 33.9978 },
  { id: 'markur', districtId: 'bakhchysarai', historicalRu: 'Маркур', historicalCrh: 'Markur', nameRu: 'Поляна', lat: 44.5586, lng: 33.9139 },
  { id: 'koc-sala', districtId: 'bakhchysarai', historicalRu: 'Ходжа-Сала', historicalCrh: 'Hoca-Sala', nameRu: 'Ходжа-Сала', lat: 44.6025, lng: 33.7972 },
  { id: 'ay-todor-bakhch', districtId: 'bakhchysarai', historicalRu: 'Ай-Тодор', historicalCrh: 'Ay-Todor', nameRu: 'Гористое', lat: 44.6211, lng: 33.7433 },
  { id: 'almaboy', districtId: 'bakhchysarai', historicalRu: 'Альма-Тархан', historicalCrh: 'Alma-Tarhan', nameRu: 'Красноармейское', lat: 44.8411, lng: 33.7586 },
  { id: 'alma-kermen', districtId: 'bakhchysarai', historicalRu: 'Альма-Кермен', historicalCrh: 'Alma-Kermen', nameRu: 'Заветное', lat: 44.8358, lng: 33.8906 },
  { id: 'bazarck', districtId: 'bakhchysarai', historicalRu: 'Базарчик', historicalCrh: 'Bazarçıq', nameRu: 'Почтовое', lat: 44.8386, lng: 33.9469 },
  { id: 'tolakoy', districtId: 'bakhchysarai', historicalRu: 'Топлы-Кой', historicalCrh: 'Toplı-Köy', nameRu: 'Тополи', lat: 44.8194, lng: 33.9175 },
  { id: 'biyuk-syuyren', districtId: 'bakhchysarai', historicalRu: 'Биюк-Сюйрен', historicalCrh: 'Büyük-Süyren', nameRu: 'Танковое', lat: 44.6514, lng: 33.8208, aliases: ['Сюйрен', 'Танковое'] },
  { id: 'ulakli', districtId: 'bakhchysarai', historicalRu: 'Улаклы', historicalCrh: 'Ulaqlı', nameRu: 'Глубокий Яр', lat: 44.7867, lng: 33.8964 },
  { id: 'qoca-sal', districtId: 'bakhchysarai', historicalRu: 'Керменчик', historicalCrh: 'Kermençik', nameRu: 'Высокое', lat: 44.6144, lng: 33.9781 },
  { id: 'laka', districtId: 'bakhchysarai', historicalRu: 'Лака', historicalCrh: 'Laqa', nameRu: 'Горянка', lat: 44.6489, lng: 33.9436 },
  { id: 'dair', districtId: 'bakhchysarai', historicalRu: 'Шуру', historicalCrh: 'Şuru', nameRu: 'Кудрино', lat: 44.6967, lng: 33.9508 },

  // 2. Симферопольский район (Aqmescit)
  { id: 'mamut-sultan', districtId: 'simferopol', historicalRu: 'Мамут-Султан', historicalCrh: 'Mamut-Sultan', nameRu: 'Доброе', lat: 44.8706, lng: 34.2344 },
  { id: 'eski-saray', districtId: 'simferopol', historicalRu: 'Эски-Сарай', historicalCrh: 'Eski-Saray', nameRu: 'Пионерское', lat: 44.8858, lng: 34.1983 },
  { id: 'cokurca', districtId: 'simferopol', historicalRu: 'Чокурча', historicalCrh: 'Çoqurça', nameRu: 'Луговое', lat: 44.9417, lng: 34.1517 },
  { id: 'sarabuz', districtId: 'simferopol', historicalRu: 'Сарабуз', historicalCrh: 'Sarabuz', nameRu: 'Гвардейское', lat: 45.1183, lng: 34.0189 },
  { id: 'bulganak', districtId: 'simferopol', historicalRu: 'Булганак', historicalCrh: 'Bulğanaq', nameRu: 'Кольчугино', lat: 44.9444, lng: 33.7972 },
  { id: 'salgir-baba', districtId: 'simferopol', historicalRu: 'Аян', historicalCrh: 'Ayan', nameRu: 'Заречное', lat: 44.8475, lng: 34.2683 },
  { id: 'anqara', districtId: 'simferopol', historicalRu: 'Ангара', historicalCrh: 'Anğara', nameRu: 'Перевальное', lat: 44.8350, lng: 34.3311 },
  { id: 'taz-el', districtId: 'simferopol', historicalRu: 'Кызыл-Коба', historicalCrh: 'Qızıl-Qoba', nameRu: 'Краснолесье', lat: 44.8328, lng: 34.2300 },
  { id: 'biyuk-yankoy', districtId: 'simferopol', historicalRu: 'Биюк-Янкой', historicalCrh: 'Büyük-Yanköy', nameRu: 'Мраморное', lat: 44.8197, lng: 34.2733 },
  { id: 'termen-el', districtId: 'simferopol', historicalRu: 'Тархан', historicalCrh: 'Tarhan', nameRu: 'Вишнёвка', lat: 44.9967, lng: 34.1853 },
  { id: 'sabla', districtId: 'simferopol', historicalRu: 'Саблы', historicalCrh: 'Sablı', nameRu: 'Партизанское', lat: 44.8356, lng: 34.0750 },
  { id: 'tabuldi', districtId: 'simferopol', historicalRu: 'Эски-Орда', historicalCrh: 'Eski-Orda', nameRu: 'Лозовое', lat: 44.8975, lng: 34.1708 },
  { id: 'kazanli', districtId: 'simferopol', historicalRu: 'Беш-Терек', historicalCrh: 'Beş-Terek', nameRu: 'Донское', lat: 45.0197, lng: 34.2122 },
  { id: 'aq-qaya-simf', districtId: 'simferopol', historicalRu: 'Эски-Лез', historicalCrh: 'Eski-Lez', nameRu: 'Скворцово', lat: 45.0753, lng: 33.8350 },
  { id: 'seyit-eli', districtId: 'simferopol', historicalRu: 'Кара-Кият', historicalCrh: 'Qara-Qıyat', nameRu: 'Заречье', lat: 45.0311, lng: 33.9994 },
  { id: 'ciyerci', districtId: 'simferopol', historicalRu: 'Камышинка', historicalCrh: 'Qamışınqa', nameRu: 'Камышинка', lat: 44.9600, lng: 33.9033 },
  { id: 'qurum-simf', districtId: 'simferopol', historicalRu: 'Боткой', historicalCrh: 'Botköy', nameRu: 'Дубки', lat: 44.9564, lng: 34.0278 },
  { id: 'fontany', districtId: 'simferopol', historicalRu: 'Ягмурча', historicalCrh: 'Yağmurça', nameRu: 'Фонтаны', lat: 44.9186, lng: 34.0619 },
  { id: 'kuyuk-karac', districtId: 'simferopol', historicalRu: 'Карач', historicalCrh: 'Qaraç', nameRu: 'Трудолюбово', lat: 44.8906, lng: 34.0178 },

  // 3. Белогорский район (Qarasuvbazar)
  { id: 'karasubazar', districtId: 'bilohirsk', historicalRu: 'Карасубазар', historicalCrh: 'Qarasuvbazar', nameRu: 'Белогорск', lat: 45.0545, lng: 34.6020, aliases: ['Белогорск', 'Карасувбазар'] },
  { id: 'argin', districtId: 'bilohirsk', historicalRu: 'Аргин', historicalCrh: 'Arğın', nameRu: 'Балки', lat: 45.0511, lng: 34.5019 },
  { id: 'zuya', districtId: 'bilohirsk', historicalRu: 'Зуя', historicalCrh: 'Zuya', nameRu: 'Зуя', lat: 45.0528, lng: 34.3164 },
  { id: 'taygan', districtId: 'bilohirsk', historicalRu: 'Тайган', historicalCrh: 'Tayğan', nameRu: 'Озёрное', lat: 45.0022, lng: 34.5444 },
  { id: 'biyuk-karasu', districtId: 'bilohirsk', historicalRu: 'Бурлюк', historicalCrh: 'Bürlük', nameRu: 'Мельничное', lat: 45.1072, lng: 34.4875 },
  { id: 'ak-kaya', districtId: 'bilohirsk', historicalRu: 'Ак-Кая', historicalCrh: 'Aq-Qaya', nameRu: 'Белая Скала', lat: 45.0956, lng: 34.6231 },
  { id: 'sari-su', districtId: 'bilohirsk', historicalRu: 'Сары-Су', historicalCrh: 'Sarı-Suv', nameRu: 'Сары-Су', lat: 45.0608, lng: 34.5653 },
  { id: 'koktas', districtId: 'bilohirsk', historicalRu: 'Кокташ', historicalCrh: 'Köktaş', nameRu: 'Синекаменка', lat: 44.9967, lng: 34.7253 },
  { id: 'sultan-saray', districtId: 'bilohirsk', historicalRu: 'Султан-Сарай', historicalCrh: 'Sultan-Saray', nameRu: 'Ульяновка', lat: 45.0197, lng: 34.7658 },
  { id: 'toply', districtId: 'bilohirsk', historicalRu: 'Топлы', historicalCrh: 'Toplı', nameRu: 'Тополёвка', lat: 45.0014, lng: 34.8617 },
  { id: 'tala', districtId: 'bilohirsk', historicalRu: 'Уч-Коз', historicalCrh: 'Üç-Koz', nameRu: 'Курское', lat: 45.0258, lng: 34.9183 },
  { id: 'karabay', districtId: 'bilohirsk', historicalRu: 'Карабай', historicalCrh: 'Qarabay', nameRu: 'Богатое', lat: 45.0272, lng: 34.7564 },
  { id: 'kuyuk-karac-bil', districtId: 'bilohirsk', historicalRu: 'Нейзац', historicalCrh: 'Çuqurça', nameRu: 'Красногорье', lat: 44.9708, lng: 34.5133 },
  { id: 'burulca', districtId: 'bilohirsk', historicalRu: 'Бурульча', historicalCrh: 'Burulça', nameRu: 'Ароматное', lat: 45.0033, lng: 34.3958 },
  { id: 'aylan', districtId: 'bilohirsk', historicalRu: 'Айлянма', historicalCrh: 'Aylanma', nameRu: 'Поворотное', lat: 44.9922, lng: 34.6778 },

  // 4. Алуштинский регион (Aluşta)
  { id: 'uskut', districtId: 'alushta', historicalRu: 'Ускут', historicalCrh: 'Üsküt', nameRu: 'Приветное', lat: 44.8253, lng: 34.6567, aliases: ['Uskut', 'Üsküt', 'Приветное'] },
  { id: 'korbek', districtId: 'alushta', historicalRu: 'Корбек', historicalCrh: 'Körbek', nameRu: 'Изобильное', lat: 44.7047, lng: 34.3519, aliases: ['Корбеклы', 'Körbekül'] },
  { id: 'demirdji', districtId: 'alushta', historicalRu: 'Демирджи', historicalCrh: 'Demirci', nameRu: 'Лучистое', lat: 44.7458, lng: 34.4028, aliases: ['Фуна'] },
  { id: 'tuak', districtId: 'alushta', historicalRu: 'Туак', historicalCrh: 'Tuvaq', nameRu: 'Рыбачье', lat: 44.7703, lng: 34.5944 },
  { id: 'kuru-uzen', districtId: 'alushta', historicalRu: 'Куру-Узень', historicalCrh: 'Quru-Özen', nameRu: 'Солнечногорское', lat: 44.7475, lng: 34.5594 },
  { id: 'kucuk-uzen', districtId: 'alushta', historicalRu: 'Кучук-Узень', historicalCrh: 'Küçük-Özen', nameRu: 'Малореченское', lat: 44.7567, lng: 34.5736 },
  { id: 'biyuk-lambat', districtId: 'alushta', historicalRu: 'Биюк-Ламбат', historicalCrh: 'Büyük-Lambat', nameRu: 'Малый Маяк', lat: 44.6147, lng: 34.3672 },
  { id: 'kucuk-lambat', districtId: 'alushta', historicalRu: 'Кучук-Ламбат', historicalCrh: 'Küçük-Lambat', nameRu: 'Утёс', lat: 44.5964, lng: 34.3711 },
  { id: 'partenit', districtId: 'alushta', historicalRu: 'Партенит', historicalCrh: 'Partenit', nameRu: 'Партенит', lat: 44.5767, lng: 34.3422 },
  { id: 'shuma', districtId: 'alushta', historicalRu: 'Шума', historicalCrh: 'Şuma', nameRu: 'Верхняя Кутузовка', lat: 44.7322, lng: 34.3747 },
  { id: 'ulukun', districtId: 'alushta', historicalRu: 'Улу-Узень', historicalCrh: 'Ulu-Özen', nameRu: 'Генеральское', lat: 44.7819, lng: 34.5194 },

  // 5. Ялтинский регион (Yalta)
  { id: 'derekoy', districtId: 'yalta', historicalRu: 'Дерекой', historicalCrh: 'Dereköy', nameRu: 'Дерекой (Ялта)', lat: 44.5064, lng: 34.1603 },
  { id: 'ay-vasil', districtId: 'yalta', historicalRu: 'Ай-Василь', historicalCrh: 'Ay-Vasil', nameRu: 'Васильевка (Ялта)', lat: 44.5150, lng: 34.1700 },
  { id: 'autka', districtId: 'yalta', historicalRu: 'Аутка', historicalCrh: 'Autqa', nameRu: 'Аутка (Ялта)', lat: 44.4969, lng: 34.1422 },
  { id: 'gurzuf', districtId: 'yalta', historicalRu: 'Гурзуф', historicalCrh: 'Ğurzuv', nameRu: 'Гурзуф', lat: 44.5444, lng: 34.2814 },
  { id: 'kiziltas', districtId: 'yalta', historicalRu: 'Кызылташ', historicalCrh: 'Qızıltaş', nameRu: 'Краснокаменка', lat: 44.5606, lng: 34.2947 },
  { id: 'koreniz', districtId: 'yalta', historicalRu: 'Кореиз', historicalCrh: 'Koreiz', nameRu: 'Кореиз', lat: 44.4328, lng: 34.0906 },
  { id: 'alupka', districtId: 'yalta', historicalRu: 'Алупка', historicalCrh: 'Alupqa', nameRu: 'Алупка', lat: 44.4197, lng: 34.0431 },
  { id: 'simeiz', districtId: 'yalta', historicalRu: 'Симеиз', historicalCrh: 'Simeiz', nameRu: 'Симеиз', lat: 44.4044, lng: 34.0006 },
  { id: 'kikeneiz', districtId: 'yalta', historicalRu: 'Кикенеиз', historicalCrh: 'Kikeneiz', nameRu: 'Оползневое', lat: 44.4067, lng: 33.9467 },
  { id: 'mushkor', districtId: 'yalta', historicalRu: 'Мушатка', historicalCrh: 'Mşatka', nameRu: 'Санаторное', lat: 44.3958, lng: 33.8358 },
  { id: 'foros', districtId: 'yalta', historicalRu: 'Форос', historicalCrh: 'Foros', nameRu: 'Форос', lat: 44.3908, lng: 33.7889 },
  { id: 'massandra', districtId: 'yalta', historicalRu: 'Массандра', historicalCrh: 'Massandra', nameRu: 'Массандра', lat: 44.5139, lng: 34.1872 },

  // 6. Севастопольский регион (Aqyar)
  { id: 'baydar', districtId: 'sevastopol', historicalRu: 'Байдар', historicalCrh: 'Baydar', nameRu: 'Орлиное', lat: 44.4422, lng: 33.7764 },
  { id: 'skele', districtId: 'sevastopol', historicalRu: 'Скеле', historicalCrh: 'Skele', nameRu: 'Родниковское', lat: 44.4628, lng: 33.8469 },
  { id: 'uzundja', districtId: 'sevastopol', historicalRu: 'Узунджа', historicalCrh: 'Uzunca', nameRu: 'Колхозное', lat: 44.4767, lng: 33.8903 },
  { id: 'shuli', districtId: 'sevastopol', historicalRu: 'Шули', historicalCrh: 'Şüli', nameRu: 'Терновка', lat: 44.5767, lng: 33.7586 },
  { id: 'chorgun', districtId: 'sevastopol', historicalRu: 'Чоргун', historicalCrh: 'Çorğun', nameRu: 'Черноречье', lat: 44.5447, lng: 33.6639 },
  { id: 'mamashay', districtId: 'sevastopol', historicalRu: 'Мамашай', historicalCrh: 'Mamaşay', nameRu: 'Орловка', lat: 44.7253, lng: 33.5539 },
  { id: 'belbek', districtId: 'sevastopol', historicalRu: 'Бельбек', historicalCrh: 'Belbek', nameRu: 'Фруктовое', lat: 44.6822, lng: 33.6214 },
  { id: 'kacha', districtId: 'sevastopol', historicalRu: 'Кача', historicalCrh: 'Qaça', nameRu: 'Кача', lat: 44.7778, lng: 33.5494 },
  { id: 'uykun', districtId: 'sevastopol', historicalRu: 'Уркуста', historicalCrh: 'Urkusta', nameRu: 'Передовое', lat: 44.5131, lng: 33.8225 },
  { id: 'savakta', districtId: 'sevastopol', historicalRu: 'Саватка', historicalCrh: 'Savatqa', nameRu: 'Россошанка', lat: 44.4847, lng: 33.8467 },
  { id: 'altar', districtId: 'sevastopol', historicalRu: 'Биюк-Мускомья', historicalCrh: 'Büyük-Muskomiya', nameRu: 'Широкое', lat: 44.4875, lng: 33.7486 },
  { id: 'varnutka', districtId: 'sevastopol', historicalRu: 'Варнутка', historicalCrh: 'Varnutqa', nameRu: 'Гончарное', lat: 44.4628, lng: 33.7042 },
  { id: 'kalendi', districtId: 'sevastopol', historicalRu: 'Календи', historicalCrh: 'Kalendi', nameRu: 'Подгорное', lat: 44.4425, lng: 33.8286 },
  { id: 'inkerman', districtId: 'sevastopol', historicalRu: 'Инкерман', historicalCrh: 'İnkerman', nameRu: 'Инкерман', lat: 44.6144, lng: 33.6083 },

  // 7. Судакский регион (Sudaq)
  { id: 'taraktas', districtId: 'sudak', historicalRu: 'Таракташ', historicalCrh: 'Taraqtaş', nameRu: 'Дачное', lat: 44.8808, lng: 34.9964 },
  { id: 'koz', districtId: 'sudak', historicalRu: 'Коз', historicalCrh: 'Qoz', nameRu: 'Солнечная Долина', lat: 44.8722, lng: 35.1061 },
  { id: 'ay-serez', districtId: 'sudak', historicalRu: 'Ай-Серез', historicalCrh: 'Ay-Serez', nameRu: 'Междуречье', lat: 44.8858, lng: 34.8647 },
  { id: 'kapsihor', districtId: 'sudak', historicalRu: 'Капсихор', historicalCrh: 'Qapsihor', nameRu: 'Морское', lat: 44.8256, lng: 34.8017 },
  { id: 'suuk-su', districtId: 'sudak', historicalRu: 'Суук-Су', historicalCrh: 'Suvuq-Suv', nameRu: 'Лесное', lat: 44.9467, lng: 34.9564 },
  { id: 'voron', districtId: 'sudak', historicalRu: 'Ворон', historicalCrh: 'Voron', nameRu: 'Ворон', lat: 44.8906, lng: 34.8194 },
  { id: 'shelen', districtId: 'sudak', historicalRu: 'Шелен', historicalCrh: 'Şelen', nameRu: 'Громовка', lat: 44.8642, lng: 34.7736 },
  { id: 'arpat', districtId: 'sudak', historicalRu: 'Арпат', historicalCrh: 'Arpat', nameRu: 'Зеленогорье', lat: 44.8744, lng: 34.7169 },
  { id: 'tokluk', districtId: 'sudak', historicalRu: 'Токлук', historicalCrh: 'Toqluq', nameRu: 'Богатовка', lat: 44.8856, lng: 35.0608 },
  { id: 'kutlak', districtId: 'sudak', historicalRu: 'Кутлак', historicalCrh: 'Qutlaq', nameRu: 'Весёлое', lat: 44.8539, lng: 34.8850 },

  // 8. Феодосийский регион (Kefe)
  { id: 'otuz', districtId: 'feodosia', historicalRu: 'Отуз', historicalCrh: 'Otuz', nameRu: 'Щебетовка', lat: 44.9369, lng: 35.1583 },
  { id: 'koktebel', districtId: 'feodosia', historicalRu: 'Коктебель', historicalCrh: 'Köktebel', nameRu: 'Коктебель', lat: 44.9578, lng: 35.2422 },
  { id: 'sary-gol', districtId: 'feodosia', historicalRu: 'Сарыголь', historicalCrh: 'Sarıgöl', nameRu: 'Ближнее', lat: 45.0567, lng: 35.3311 },
  { id: 'nasyb', districtId: 'feodosia', historicalRu: 'Насыпкой', historicalCrh: 'Nasipköy', nameRu: 'Насыпное', lat: 45.0419, lng: 35.2917 },
  { id: 'kiziltas-feod', districtId: 'feodosia', historicalRu: 'Кизилташ (Отуз)', historicalCrh: 'Qızıltaş', nameRu: 'Краснокаменка (Феодосия)', lat: 44.9528, lng: 35.1117 },
  { id: 'ayvazi', districtId: 'kirovske', historicalRu: 'Карагоз (Первомайское)', historicalCrh: 'Büyük-Qaragöz', nameRu: 'Первомайское (Кир.)', lat: 45.0472, lng: 35.1972 },

  // 9. Кировский район (İslâm-Terek)
  { id: 'solhat', districtId: 'kirovske', historicalRu: 'Солхат (Старый Крым)', historicalCrh: 'Solhat (Eski Qırım)', nameRu: 'Старый Крым', lat: 45.0289, lng: 35.0919, aliases: ['Старый Крым', 'Eski Qırım'] },
  { id: 'islam-terek', districtId: 'kirovske', historicalRu: 'Ислам-Терек', historicalCrh: 'İslâm-Terek', nameRu: 'Кировское', lat: 45.2225, lng: 35.2036 },
  { id: 'bayras', districtId: 'kirovske', historicalRu: 'Тамгаджи', historicalCrh: 'Tamğacı', nameRu: 'Изюмовка', lat: 45.0608, lng: 35.1067 },
  { id: 'abay-ismail', districtId: 'kirovske', historicalRu: 'Джумай-Кесек', historicalCrh: 'Cumay-Kesek', nameRu: 'Золотое Поле', lat: 45.1467, lng: 35.0267 },
  { id: 'seyt-asan', districtId: 'kirovske', historicalRu: 'Сейит-Асан', historicalCrh: 'Seyit-Asan', nameRu: 'Журавки', lat: 45.1253, lng: 35.2175 },
  { id: 'ak-muna', districtId: 'kirovske', historicalRu: 'Шах-Мурза', historicalCrh: 'Şah-Mırza', nameRu: 'Приветное (Кировский р-н)', lat: 45.1342, lng: 35.1333 },

  // 10. Советский район (İçki)
  { id: 'icki', districtId: 'sovietskyi', historicalRu: 'Ички', historicalCrh: 'İçki', nameRu: 'Советский', lat: 45.3469, lng: 34.9336 },
  { id: 'seyt-eli-sov', districtId: 'sovietskyi', historicalRu: 'Сейит-Эли', historicalCrh: 'Seyit-Eli', nameRu: 'Урожайное', lat: 45.2806, lng: 34.8647 },
  { id: 'cherkez-tobay', districtId: 'sovietskyi', historicalRu: 'Черкез-Тобай', historicalCrh: 'Çerkez-Tobay', nameRu: 'Чапаевка', lat: 45.2914, lng: 34.9822 },
  { id: 'savat-sov', districtId: 'sovietskyi', historicalRu: 'Эсен-Эки', historicalCrh: 'Esen-Eki', nameRu: 'Пушкино', lat: 45.2422, lng: 34.9489 },
  { id: 'tuzlu-sheyh', districtId: 'sovietskyi', historicalRu: 'Дерменкой', historicalCrh: 'Dermenköy', nameRu: 'Пруды', lat: 45.2219, lng: 34.8894 },

  // 11. Нижнегорский район (Seyitler)
  { id: 'seyitler', districtId: 'nyzhnohirskyi', historicalRu: 'Сейитлер', historicalCrh: 'Seyitler', nameRu: 'Нижнегорский', lat: 45.4439, lng: 34.7397 },
  { id: 'sultan-boz', districtId: 'nyzhnohirskyi', historicalRu: 'Чолпан', historicalCrh: 'Çolpan', nameRu: 'Емельяновка', lat: 45.4200, lng: 34.8222 },
  { id: 'kuru-ciltik', districtId: 'nyzhnohirskyi', historicalRu: 'Биюк-Алкалы', historicalCrh: 'Büyük-Alqalı', nameRu: 'Косточковка', lat: 45.3497, lng: 34.7600 },
  { id: 'tatar-osman', districtId: 'nyzhnohirskyi', historicalRu: 'Татар-Осман', historicalCrh: 'Tatar-Osman', nameRu: 'Садовое', lat: 45.3256, lng: 34.6214 },
  { id: 'burash', districtId: 'nyzhnohirskyi', historicalRu: 'Бураш', historicalCrh: 'Buraş', nameRu: 'Михайловка', lat: 45.4958, lng: 34.7000 },

  // 12. Джанкойский район (Canköy)
  { id: 'dzhankoy', districtId: 'dzhankoi', historicalRu: 'Джанкой', historicalCrh: 'Canköy', nameRu: 'Джанкой', lat: 45.7086, lng: 34.3933 },
  { id: 'kalay', districtId: 'dzhankoi', historicalRu: 'Калай', historicalCrh: 'Qalay', nameRu: 'Азовское', lat: 45.5886, lng: 34.5656 },
  { id: 'biyuk-sunak', districtId: 'dzhankoi', historicalRu: 'Биюк-Сунак', historicalCrh: 'Büyük-Sunaq', nameRu: 'Чистенькое (Джанкой)', lat: 45.7986, lng: 34.4800 },
  { id: 'ak-shora', districtId: 'dzhankoi', historicalRu: 'Тотай', historicalCrh: 'Totay', nameRu: 'Майское', lat: 45.6478, lng: 34.6022 },
  { id: 'sarmash', districtId: 'dzhankoi', historicalRu: 'Сармаш', historicalCrh: 'Sarmaş', nameRu: 'Вольное', lat: 45.5611, lng: 34.4622 },
  { id: 'perekop', districtId: 'krasnoperekopsk', historicalRu: 'Ор-Капу (Перекоп)', historicalCrh: 'Or-Qapu', nameRu: 'Перекоп', lat: 46.1619, lng: 33.6939, aliases: ['Армянск'] },
  { id: 'sivash-tab', districtId: 'dzhankoi', historicalRu: 'Чонгар', historicalCrh: 'Çonğar', nameRu: 'Солёное Озеро', lat: 45.8878, lng: 34.4847 },

  // 13. Красногвардейский район (Qurman)
  { id: 'kurman', districtId: 'krasnohvardiiske', historicalRu: 'Курман-Кемельчи', historicalCrh: 'Qurman-Kemelçi', nameRu: 'Красногвардейское', lat: 45.4956, lng: 34.2947 },
  { id: 'biyuk-onlar', districtId: 'krasnohvardiiske', historicalRu: 'Биюк-Онлар', historicalCrh: 'Büyük-Onlar', nameRu: 'Октябрьское', lat: 45.2914, lng: 34.1289 },
  { id: 'kiyat', districtId: 'krasnohvardiiske', historicalRu: 'Кыят', historicalCrh: 'Qıyat', nameRu: 'Островское', lat: 45.5525, lng: 34.0414 },
  { id: 'cuyunca', districtId: 'krasnohvardiiske', historicalRu: 'Ташлы-Даир', historicalCrh: 'Taşlı-Dair', nameRu: 'Янтарное', lat: 45.4242, lng: 34.2878 },
  { id: 'ak-sheyh', districtId: 'rozdolne', historicalRu: 'Ак-Шейх', historicalCrh: 'Aq-Şeyh', nameRu: 'Раздольное', lat: 45.7703, lng: 33.4878 },
  { id: 'ak-mecet', districtId: 'chornomorske', historicalRu: 'Ак-Мечеть', historicalCrh: 'Aq-Meçit', nameRu: 'Черноморское', lat: 45.5050, lng: 32.7044 },
  { id: 'dzhurci', districtId: 'pervomaiske', historicalRu: 'Джурчи', historicalCrh: 'Curçı', nameRu: 'Первомайское', lat: 45.7128, lng: 33.8589 },
  { id: 'saky-village', districtId: 'saky', historicalRu: 'Сак', historicalCrh: 'Saq', nameRu: 'Саки', lat: 45.1336, lng: 33.6000 },
  { id: 'kezlev', districtId: 'yevpatoria', historicalRu: 'Кезлев (Евпатория)', historicalCrh: 'Kezlev', nameRu: 'Евпатория', lat: 45.1904, lng: 33.3669 },
  { id: 'olenevka', districtId: 'chornomorske', historicalRu: 'Караджа', historicalCrh: 'Qaraca', nameRu: 'Оленевка', lat: 45.3833, lng: 32.5333 },

  // 14. Ленинский и Керченский регионы (Yedi-Quyu ve Keriç)
  { id: 'yedi-kuyu', districtId: 'lenine', historicalRu: 'Еди-Кую', historicalCrh: 'Yedi-Quyu', nameRu: 'Ленино', lat: 45.2975, lng: 35.7764 },
  { id: 'kerch', districtId: 'lenine', historicalRu: 'Керич (Керчь)', historicalCrh: 'Keriç', nameRu: 'Керчь', lat: 45.3562, lng: 36.4674 },
  { id: 'kazantip', districtId: 'lenine', historicalRu: 'Казантип', historicalCrh: 'Qazantip', nameRu: 'Мысовое', lat: 45.4481, lng: 35.8539 },
  { id: 'arabat', districtId: 'lenine', historicalRu: 'Арабат', historicalCrh: 'Arabat', nameRu: 'Каменское', lat: 45.2842, lng: 35.5344 },
  { id: 'sari-kiz', districtId: 'lenine', historicalRu: 'Акташ', historicalCrh: 'Aqtaş', nameRu: 'Щёлкино', lat: 45.4292, lng: 35.8222 },
  { id: 'karalar', districtId: 'lenine', historicalRu: 'Багерово', historicalCrh: 'Bağerovo', nameRu: 'Багерово', lat: 45.3767, lng: 36.2983 },
  { id: 'yeni-kale', districtId: 'lenine', historicalRu: 'Ени-Кале', historicalCrh: 'Yeni-Qale', nameRu: 'Еникале (Керчь)', lat: 45.3497, lng: 36.6050 },

  // 15. Сакский район (Saq)
  { id: 'saq-mikhaylovka', districtId: 'saky', historicalRu: 'Кара-Тобе', historicalCrh: 'Qara-Töbe', nameRu: 'Михайловка', lat: 45.1258, lng: 33.5881 },
  { id: 'saq-tuzla', districtId: 'saky', historicalRu: 'Орехово', historicalCrh: 'Orehovo', nameRu: 'Орехово', lat: 45.1186, lng: 33.6350 },
  { id: 'saq-kyzyl-yar', districtId: 'saky', historicalRu: 'Кызыл-Яр', historicalCrh: 'Qızıl-Yar', nameRu: 'Ивановка', lat: 45.0608, lng: 33.6300 },
  { id: 'saq-ak-koz', districtId: 'saky', historicalRu: 'Ак-Коз', historicalCrh: 'Aq-Köz', nameRu: 'Митяево', lat: 45.2067, lng: 33.6942 },
  { id: 'saq-mamay', districtId: 'saky', historicalRu: 'Мамай', historicalCrh: 'Mamay', nameRu: 'Каменоломня', lat: 45.2172, lng: 33.4281 },
  { id: 'saq-novofedorovka', districtId: 'saky', historicalRu: 'Кызыл-Яр (Новофёдоровка)', historicalCrh: 'Qızıl-Yar (Novofödorovka)', nameRu: 'Новофёдоровка', lat: 45.0956, lng: 33.5750 },
  { id: 'saq-sasyk', districtId: 'saky', historicalRu: 'Сасык-Сиваш', historicalCrh: 'Sasıq-Sivaş', nameRu: 'Листовое', lat: 45.1619, lng: 33.5269 },
  { id: 'saq-suvorovskoe', districtId: 'saky', historicalRu: 'Богай', historicalCrh: 'Boğay', nameRu: 'Суворовское', lat: 45.2583, lng: 33.3686 },
  { id: 'saq-uyutnoe', districtId: 'saky', historicalRu: 'Отар-Мойнак', historicalCrh: 'Otar-Moynaq', nameRu: 'Уютное', lat: 45.1972, lng: 33.3108 },
  { id: 'saq-shtormovoe', districtId: 'saky', historicalRu: 'Фрунзе (Карлав)', historicalCrh: 'Qarlav', nameRu: 'Штормовое', lat: 45.2636, lng: 33.0894 },
  { id: 'saq-popovka', districtId: 'saky', historicalRu: 'Ойбур', historicalCrh: 'Oybur', nameRu: 'Поповка', lat: 45.2975, lng: 33.0358 },
  { id: 'saq-molocnoe', districtId: 'saky', historicalRu: 'Тереклы-Конрат', historicalCrh: 'Terekli-Qonrat', nameRu: 'Молочное', lat: 45.1967, lng: 33.2186 },
  { id: 'saq-frunze', districtId: 'saky', historicalRu: 'Багайлы', historicalCrh: 'Bağaylı', nameRu: 'Фрунзе', lat: 45.0264, lng: 33.6358 },
  { id: 'saq-krymskoe', districtId: 'saky', historicalRu: 'Авель', historicalCrh: 'Avel', nameRu: 'Крымское', lat: 45.1100, lng: 33.8000 },
  { id: 'saq-geykova', districtId: 'saky', historicalRu: 'Орта-Мамай', historicalCrh: 'Orta-Mamay', nameRu: 'Трудовое', lat: 45.2119, lng: 33.5419 },
  { id: 'saq-veselovka', districtId: 'saky', historicalRu: 'Отар', historicalCrh: 'Otar', nameRu: 'Весёловка', lat: 45.3292, lng: 33.2683 },
  { id: 'saq-vorobyevo', districtId: 'saky', historicalRu: 'Курулу', historicalCrh: 'Qurulu', nameRu: 'Воробьёво', lat: 45.3028, lng: 33.1922 },
  { id: 'saq-kraynee', districtId: 'saky', historicalRu: 'Теший', historicalCrh: 'Teşiy', nameRu: 'Крайнее', lat: 45.1656, lng: 33.7606 },
  { id: 'saq-zerno', districtId: 'saky', historicalRu: 'Яны-Карагурт', historicalCrh: 'Yañı-Qarağurt', nameRu: 'Зерновое', lat: 45.2650, lng: 33.6250 },
  { id: 'saq-stolkovo', districtId: 'saky', historicalRu: 'Кара-Кият (Сак)', historicalCrh: 'Qara-Qıyat (Saq)', nameRu: 'Столбовое', lat: 45.2806, lng: 33.5106 },

  // 16. Евпаторийский регион (Kezlev)
  { id: 'kezlev-zaozer', districtId: 'yevpatoria', historicalRu: 'Ялы-Мойнак', historicalCrh: 'Yalı-Moynaq', nameRu: 'Заозёрное', lat: 45.1628, lng: 33.2856 },
  { id: 'kezlev-mirny', districtId: 'yevpatoria', historicalRu: 'Донузлав', historicalCrh: 'Doñuzlav', nameRu: 'Мирный', lat: 45.3053, lng: 33.0389 },
  { id: 'kezlev-novooz', districtId: 'yevpatoria', historicalRu: 'Чокрак (Новоозёрное)', historicalCrh: 'Çoqraq', nameRu: 'Новоозёрное', lat: 45.3886, lng: 33.1167 },
  { id: 'kezlev-ismai', districtId: 'yevpatoria', historicalRu: 'Исмаил-Бей', historicalCrh: 'İsmail-Bey', nameRu: 'Исмаил-Бей', lat: 45.2175, lng: 33.3469 },
  { id: 'kezlev-sputnik', districtId: 'yevpatoria', historicalRu: 'Спутник (Кезлев)', historicalCrh: 'Sputnik (Kezlev)', nameRu: 'Спутник-2', lat: 45.2283, lng: 33.3328 },
  { id: 'kezlev-gagar', districtId: 'saky', historicalRu: 'Тарпанчи', historicalCrh: 'Tarpançı', nameRu: 'Колоски', lat: 45.2200, lng: 33.2683 },
  { id: 'kezlev-romash', districtId: 'saky', historicalRu: 'Сокур-Кую', historicalCrh: 'Soqur-Quyu', nameRu: 'Ромашкино', lat: 45.2528, lng: 33.2861 },

  // 17. Черноморский район (Aqmeçit)
  { id: 'aqm-mezhvod', districtId: 'chornomorske', historicalRu: 'Ярылгач', historicalCrh: 'Yarılğaç', nameRu: 'Межводное', lat: 45.5819, lng: 32.8456 },
  { id: 'aqm-kirovsk', districtId: 'chornomorske', historicalRu: 'Тарханкут (Кировское)', historicalCrh: 'Tarhanqut', nameRu: 'Кировское (Черн.)', lat: 45.4586, lng: 32.8111 },
  { id: 'aqm-novosel', districtId: 'chornomorske', historicalRu: 'Кара-Джанай', historicalCrh: 'Qara-Canay', nameRu: 'Новосельское', lat: 45.5122, lng: 32.7350 },
  { id: 'aqm-krasnoy', districtId: 'chornomorske', historicalRu: 'Донузлав-Кыпчак', historicalCrh: 'Doñuzlav-Qıpçaq', nameRu: 'Красноярское', lat: 45.4683, lng: 33.2550 },
  { id: 'aqm-okunev', districtId: 'chornomorske', historicalRu: 'Тарпанчи (Окунёвка)', historicalCrh: 'Tarpançı (Okunövka)', nameRu: 'Окунёвка', lat: 45.3711, lng: 32.7556 },
  { id: 'aqm-maryino', districtId: 'chornomorske', historicalRu: 'Джан-Баба', historicalCrh: 'Can-Baba', nameRu: 'Марьино', lat: 45.3442, lng: 32.6811 },
  { id: 'aqm-medved', districtId: 'chornomorske', historicalRu: 'Балла', historicalCrh: 'Balla', nameRu: 'Медведево', lat: 45.4242, lng: 33.0472 },
  { id: 'aqm-daln', districtId: 'chornomorske', historicalRu: 'Баят', historicalCrh: 'Bayat', nameRu: 'Далёкое', lat: 45.6561, lng: 33.0586 },
  { id: 'aqm-novoivan', districtId: 'chornomorske', historicalRu: 'Кенегез', historicalCrh: 'Kenegez', nameRu: 'Новоивановка', lat: 45.4750, lng: 33.1056 },
  { id: 'aqm-vodo', districtId: 'chornomorske', historicalRu: 'Чонгурчи', historicalCrh: 'Çonğurçı', nameRu: 'Водопойное', lat: 45.5544, lng: 32.9125 },
  { id: 'aqm-krasnopol', districtId: 'chornomorske', historicalRu: 'Кызыл-Чонрав', historicalCrh: 'Qızıl-Çonrav', nameRu: 'Краснополье', lat: 45.4783, lng: 32.9278 },
  { id: 'aqm-kuzn', districtId: 'chornomorske', historicalRu: 'Чегелек', historicalCrh: 'Çegelek', nameRu: 'Кузнецкое', lat: 45.5028, lng: 32.7942 },
  { id: 'aqm-kalin', districtId: 'chornomorske', historicalRu: 'Отар-Актачи', historicalCrh: 'Otar-Aqtaçı', nameRu: 'Калиновка', lat: 45.4150, lng: 32.6156 },
  { id: 'aqm-artem', districtId: 'chornomorske', historicalRu: 'Тока', historicalCrh: 'Toqa', nameRu: 'Артёмовка', lat: 45.4422, lng: 32.9611 },
  { id: 'aqm-sev', districtId: 'chornomorske', historicalRu: 'Джайлав', historicalCrh: 'Caylav', nameRu: 'Северное', lat: 45.6228, lng: 33.0819 },
  { id: 'aqm-lens', districtId: 'chornomorske', historicalRu: 'Бурлюк (Черн.)', historicalCrh: 'Bürlük', nameRu: 'Ленское', lat: 45.4194, lng: 33.1783 },

  // 18. Раздольненский район (Aqşeyh)
  { id: 'aqs-novoselov', districtId: 'rozdolne', historicalRu: 'Фрайдорф (Ак-Шейх)', historicalCrh: 'Fraydorf', nameRu: 'Новосёловское', lat: 45.4428, lng: 33.6114 },
  { id: 'aqs-slavnoe', districtId: 'rozdolne', historicalRu: 'Бакал', historicalCrh: 'Baqal', nameRu: 'Славное', lat: 45.7358, lng: 33.2458 },
  { id: 'aqs-stereg', districtId: 'rozdolne', historicalRu: 'Бакал-Коса', historicalCrh: 'Baqal-Qosa', nameRu: 'Стерегущее', lat: 45.7528, lng: 33.2375 },
  { id: 'aqs-portovoe', districtId: 'rozdolne', historicalRu: 'Сары-Болат', historicalCrh: 'Sarı-Bolat', nameRu: 'Портовое', lat: 45.8506, lng: 33.5419 },
  { id: 'aqs-kovyl', districtId: 'rozdolne', historicalRu: 'Манай', historicalCrh: 'Manay', nameRu: 'Ковыльное', lat: 45.6806, lng: 33.5294 },
  { id: 'aqs-kukush', districtId: 'rozdolne', historicalRu: 'Кара-Меркит', historicalCrh: 'Qara-Merkit', nameRu: 'Кукушкино', lat: 45.7200, lng: 33.3683 },
  { id: 'aqs-berez', districtId: 'rozdolne', historicalRu: 'Смидович', historicalCrh: 'Smidoviç', nameRu: 'Берёзовка', lat: 45.6111, lng: 33.5450 },
  { id: 'aqs-ruchy', districtId: 'rozdolne', historicalRu: 'Коп-Кары', historicalCrh: 'Köp-Qarı', nameRu: 'Ручьи', lat: 45.7306, lng: 33.6431 },
  { id: 'aqs-botan', districtId: 'rozdolne', historicalRu: 'Агай', historicalCrh: 'Ağay', nameRu: 'Ботаническое', lat: 45.7928, lng: 33.5625 },
  { id: 'aqs-sereb', districtId: 'rozdolne', historicalRu: 'Октябрь (Ак-Шейх)', historicalCrh: 'Oktâbr (Aq-Şeyh)', nameRu: 'Серебрянка', lat: 45.6306, lng: 33.4283 },
  { id: 'aqs-chernysh', districtId: 'rozdolne', historicalRu: 'Огуз-Оглу', historicalCrh: 'Oğuz-Oğlu', nameRu: 'Чернышёво', lat: 45.7911, lng: 33.4214 },
  { id: 'aqs-zimino', districtId: 'rozdolne', historicalRu: 'Перецфельд', historicalCrh: 'Peretsfeld', nameRu: 'Зимино', lat: 45.5456, lng: 33.4525 },
  { id: 'aqs-kropot', districtId: 'rozdolne', historicalRu: 'Ток-Шейх', historicalCrh: 'Toq-Şeyh', nameRu: 'Кропоткино', lat: 45.7644, lng: 33.3442 },
  { id: 'aqs-orlovka', districtId: 'rozdolne', historicalRu: 'Биюк-Асс', historicalCrh: 'Büyük-Ass', nameRu: 'Орловка (Раздольн.)', lat: 45.6675, lng: 33.3569 },
  { id: 'aqs-sever', districtId: 'rozdolne', historicalRu: 'Садыр', historicalCrh: 'Sadır', nameRu: 'Северное (Раздольн.)', lat: 45.6914, lng: 33.3081 },

  // 19. Первомайский район (Curçı)
  { id: 'cur-grishin', districtId: 'pervomaiske', historicalRu: 'Ток-Саба', historicalCrh: 'Toq-Saba', nameRu: 'Гришино', lat: 45.6761, lng: 33.9136 },
  { id: 'cur-kormov', districtId: 'pervomaiske', historicalRu: 'Тогайлы', historicalCrh: 'Toğaylı', nameRu: 'Кормовое', lat: 45.6050, lng: 33.6628 },
  { id: 'cur-krestyan', districtId: 'pervomaiske', historicalRu: 'Улу-Куль', historicalCrh: 'Ulu-Kül', nameRu: 'Крестьяновка', lat: 45.6850, lng: 33.7606 },
  { id: 'cur-oktyabr', districtId: 'pervomaiske', historicalRu: 'Кучук-Бораш', historicalCrh: 'Küçük-Boraş', nameRu: 'Октябрьское (Перв.)', lat: 45.5522, lng: 33.7611 },
  { id: 'cur-ostrov', districtId: 'pervomaiske', historicalRu: 'Кият-Первомай', historicalCrh: 'Qıyat-Curçı', nameRu: 'Островское (Перв.)', lat: 45.7753, lng: 33.9636 },
  { id: 'cur-pravda', districtId: 'pervomaiske', historicalRu: 'Ак-Чора', historicalCrh: 'Aq-Çora', nameRu: 'Правда', lat: 45.7764, lng: 33.8414 },
  { id: 'cur-sarybash', districtId: 'pervomaiske', historicalRu: 'Сары-Баш', historicalCrh: 'Sarı-Baş', nameRu: 'Сары-Баш', lat: 45.6431, lng: 33.9614 },
  { id: 'cur-stahan', districtId: 'pervomaiske', historicalRu: 'Бешуй-Эли', historicalCrh: 'Beşüy-Eli', nameRu: 'Стахановка', lat: 45.4150, lng: 33.9114 },
  { id: 'cur-stepn', districtId: 'pervomaiske', historicalRu: 'Муний', historicalCrh: 'Muniy', nameRu: 'Степное', lat: 45.6106, lng: 33.8617 },
  { id: 'cur-susan', districtId: 'pervomaiske', historicalRu: 'Биюк-Бузав', historicalCrh: 'Büyük-Buzav', nameRu: 'Сусанино', lat: 45.5394, lng: 33.7222 },
  { id: 'cur-voykov', districtId: 'pervomaiske', historicalRu: 'Айбар', historicalCrh: 'Aybar', nameRu: 'Войково', lat: 45.5886, lng: 33.9658 },
  { id: 'cur-gvardey', districtId: 'pervomaiske', historicalRu: 'Ак-Кую-Битак', historicalCrh: 'Aq-Quyu-Bitaq', nameRu: 'Гвардейское (Перв.)', lat: 45.6278, lng: 33.8167 },
  { id: 'cur-kalin', districtId: 'pervomaiske', historicalRu: 'Орман-Аджи', historicalCrh: 'Orman-Acı', nameRu: 'Калинино', lat: 45.7528, lng: 33.7703 },
  { id: 'cur-abrikos', districtId: 'pervomaiske', historicalRu: 'Айгыр-Аджи', historicalCrh: 'Ayğır-Acı', nameRu: 'Абрикосово', lat: 45.6631, lng: 34.0419 },
  { id: 'cur-aleksey', districtId: 'pervomaiske', historicalRu: 'Эски-Али-Кеч', historicalCrh: 'Eski-Ali-Keç', nameRu: 'Алексеевка', lat: 45.5811, lng: 33.5914 },

  // 20. Красноперекопский и Армянский регионы (Or Qapı)
  { id: 'orq-armyansk', districtId: 'krasnoperekopsk', historicalRu: 'Эрмени-Базар (Армянск)', historicalCrh: 'Ermeni-Bazar', nameRu: 'Армянск', lat: 46.1069, lng: 33.6911 },
  { id: 'orq-krasnoperek', districtId: 'krasnoperekopsk', historicalRu: 'Яны-Капу (Красноперекопск)', historicalCrh: 'Yañı-Qapu', nameRu: 'Красноперекопск', lat: 45.9553, lng: 33.7917 },
  { id: 'orq-ishun', districtId: 'krasnoperekopsk', historicalRu: 'Ишунь', historicalCrh: 'İşün', nameRu: 'Ишунь', lat: 45.9222, lng: 33.8294 },
  { id: 'orq-voyinka', districtId: 'krasnoperekopsk', historicalRu: 'Воинка', historicalCrh: 'Voyinka', nameRu: 'Воинка', lat: 45.8714, lng: 33.9878 },
  { id: 'orq-bratskoe', districtId: 'krasnoperekopsk', historicalRu: 'Ялан-Туш', historicalCrh: 'Yalan-Tuş', nameRu: 'Братское', lat: 45.8478, lng: 33.8006 },
  { id: 'orq-ilyinka', districtId: 'krasnoperekopsk', historicalRu: 'Биюк-Кият (Ильинка)', historicalCrh: 'Büyük-Qıyat', nameRu: 'Ильинка', lat: 45.8489, lng: 33.7294 },
  { id: 'orq-magaz', districtId: 'krasnoperekopsk', historicalRu: 'Магазинка', historicalCrh: 'Mağazinka', nameRu: 'Магазинка', lat: 45.8550, lng: 34.0322 },
  { id: 'orq-orlovsk', districtId: 'krasnoperekopsk', historicalRu: 'Карача-Орлов', historicalCrh: 'Qaraça-Orlov', nameRu: 'Орловское', lat: 45.8856, lng: 33.9308 },
  { id: 'orq-pochet', districtId: 'krasnoperekopsk', historicalRu: 'Тархан (Почётное)', historicalCrh: 'Tarhan (Poçötnoye)', nameRu: 'Почётное', lat: 46.0128, lng: 33.7606 },
  { id: 'orq-sovhoz', districtId: 'krasnoperekopsk', historicalRu: 'Совхозное (Ишунь)', historicalCrh: 'Sovhoznoye', nameRu: 'Совхозное', lat: 45.9756, lng: 33.8350 },
  { id: 'orq-filat', districtId: 'krasnoperekopsk', historicalRu: 'Филатовка', historicalCrh: 'Filatovka', nameRu: 'Филатовка', lat: 46.0858, lng: 33.9414 },
  { id: 'orq-suvorov', districtId: 'krasnoperekopsk', historicalRu: 'Джангара', historicalCrh: 'Canğara', nameRu: 'Суворово', lat: 46.0289, lng: 33.6881 },
  { id: 'orq-volosh', districtId: 'krasnoperekopsk', historicalRu: 'Волошино', historicalCrh: 'Voloşino', nameRu: 'Волошино', lat: 46.0828, lng: 33.7028 },
  { id: 'orq-krasnoarm', districtId: 'krasnoperekopsk', historicalRu: 'Мирза-Кояш', historicalCrh: 'Mirza-Qoyaş', nameRu: 'Красноармейское (Красн.)', lat: 45.9869, lng: 34.0172 },
  { id: 'orq-vishnevka', districtId: 'krasnoperekopsk', historicalRu: 'Тархан-Сунак', historicalCrh: 'Tarhan-Sunaq', nameRu: 'Вишнёвка (Красн.)', lat: 45.9467, lng: 33.9308 },

  // Дополнительные сёла — Джанкойский район (Canköy)
  { id: 'dzh-loba', districtId: 'dzhankoi', historicalRu: 'Джадра-Шейх-Эли', historicalCrh: 'Cadra-Şeyh-Eli', nameRu: 'Лобаново', lat: 45.7750, lng: 34.2500 },
  { id: 'dzh-yark', districtId: 'dzhankoi', historicalRu: 'Биюк-Алкалы', historicalCrh: 'Büyük-Alqalı', nameRu: 'Яркое', lat: 45.6472, lng: 34.2736 },
  { id: 'dzh-yarkopol', districtId: 'dzhankoi', historicalRu: 'Немец-Каракч', historicalCrh: 'Qaraqç', nameRu: 'Яркое Поле', lat: 45.6114, lng: 34.3311 },
  { id: 'dzh-pobed', districtId: 'dzhankoi', historicalRu: 'Тархан-Джанкой', historicalCrh: 'Tarhan-Canköy', nameRu: 'Победное', lat: 45.7069, lng: 34.5028 },
  { id: 'dzh-zavet', districtId: 'dzhankoi', historicalRu: 'Кучук-Алкалы', historicalCrh: 'Küçük-Alqalı', nameRu: 'Завет-Ленинский', lat: 45.8406, lng: 34.3894 },
  { id: 'dzh-kondr', districtId: 'dzhankoi', historicalRu: 'Кондратьево', historicalCrh: 'Qondratyevo', nameRu: 'Кондратьево', lat: 45.6761, lng: 34.4328 },
  { id: 'dzh-staln', districtId: 'dzhankoi', historicalRu: 'Барын', historicalCrh: 'Barın', nameRu: 'Стальное', lat: 45.7244, lng: 34.6214 },
  { id: 'dzh-prostor', districtId: 'dzhankoi', historicalRu: 'Нейман', historicalCrh: 'Neyman', nameRu: 'Просторное', lat: 45.6611, lng: 34.7250 },
  { id: 'dzh-roskosh', districtId: 'dzhankoi', historicalRu: 'Сейт-Булат', historicalCrh: 'Seyit-Bulat', nameRu: 'Роскошное', lat: 45.6056, lng: 34.2128 },
  { id: 'dzh-maslovo', districtId: 'dzhankoi', historicalRu: 'Таганашмин', historicalCrh: 'Tağanaşmin', nameRu: 'Маслово', lat: 45.7764, lng: 34.3711 },
  { id: 'dzh-medved', districtId: 'dzhankoi', historicalRu: 'Авлу', historicalCrh: 'Avlu', nameRu: 'Медведевка', lat: 45.8756, lng: 34.5686 },
  { id: 'dzh-lugan', districtId: 'dzhankoi', historicalRu: 'Карадж', historicalCrh: 'Qarac', nameRu: 'Луганское', lat: 45.8183, lng: 34.2528 },
  { id: 'dzh-tchaik', districtId: 'dzhankoi', historicalRu: 'Таганаш', historicalCrh: 'Tağanaş', nameRu: 'Чайкино', lat: 45.8022, lng: 34.6211 },
  { id: 'dzh-svetl', districtId: 'dzhankoi', historicalRu: 'Тама-Тюбе', historicalCrh: 'Tama-Töbe', nameRu: 'Светлое', lat: 45.6228, lng: 34.6914 },

  // Дополнительные сёла — Нижнегорский, Советский и Кировский районы
  { id: 'nyz-zhelyab', districtId: 'nyzhnohirskyi', historicalRu: 'Андреевка (Сейитлер)', historicalCrh: 'Andreyevka (Seyitler)', nameRu: 'Желябовка', lat: 45.3886, lng: 34.7492 },
  { id: 'nyz-zorkino', districtId: 'nyzhnohirskyi', historicalRu: 'Дулдур', historicalCrh: 'Duldur', nameRu: 'Зоркино', lat: 45.4850, lng: 34.6914 },
  { id: 'nyz-listven', districtId: 'nyzhnohirskyi', historicalRu: 'Сеткин', historicalCrh: 'Setkin', nameRu: 'Лиственное', lat: 45.4328, lng: 34.6611 },
  { id: 'nyz-chkalovo', districtId: 'nyzhnohirskyi', historicalRu: 'Биюк-Кой', historicalCrh: 'Büyük-Köy', nameRu: 'Чкалово', lat: 45.5419, lng: 34.8350 },
  { id: 'nyz-pshenich', districtId: 'nyzhnohirskyi', historicalRu: 'Сеит-Асан', historicalCrh: 'Seyit-Asan', nameRu: 'Пшеничное', lat: 45.6431, lng: 34.7778 },
  { id: 'nyz-drofino', districtId: 'nyzhnohirskyi', historicalRu: 'Дрофино', historicalCrh: 'Drofino', nameRu: 'Дрофино', lat: 45.2528, lng: 34.7250 },
  { id: 'sov-dmitrov', districtId: 'sovietskyi', historicalRu: 'Кара-Кият (Ички)', historicalCrh: 'Qara-Qıyat (İçki)', nameRu: 'Дмитровка', lat: 45.3886, lng: 34.9906 },
  { id: 'sov-ilich', districtId: 'sovietskyi', historicalRu: 'Кырк-Ички', historicalCrh: 'Qırq-İçki', nameRu: 'Ильичёво (Сов.)', lat: 45.2806, lng: 35.0222 },
  { id: 'sov-krasnofl', districtId: 'sovietskyi', historicalRu: 'Кайнаш', historicalCrh: 'Qaynaş', nameRu: 'Краснофлотское', lat: 45.3350, lng: 34.8478 },
  { id: 'sov-nekras', districtId: 'sovietskyi', historicalRu: 'Куль-Чора', historicalCrh: 'Kül-Çora', nameRu: 'Некрасовка', lat: 45.4128, lng: 34.9250 },
  { id: 'sov-zavet', districtId: 'sovietskyi', historicalRu: 'Колай-Ички', historicalCrh: 'Qolay-İçki', nameRu: 'Заветное (Сов.)', lat: 45.2528, lng: 34.9850 },
  { id: 'kir-abrikos', districtId: 'kirovske', historicalRu: 'Найманы', historicalCrh: 'Nayman', nameRu: 'Абрикосовка', lat: 45.0914, lng: 35.0750 },
  { id: 'kir-zhemch', districtId: 'kirovske', historicalRu: 'Жемчужина Крыма', historicalCrh: 'Cemçujina Qırıma', nameRu: 'Жемчужина Крыма', lat: 45.0836, lng: 35.0281 },
  { id: 'kir-tokarev', districtId: 'kirovske', historicalRu: 'Ташлы-Яр', historicalCrh: 'Taşlı-Yar', nameRu: 'Токарево', lat: 45.2450, lng: 35.2222 },
  { id: 'kir-yarkopol', districtId: 'kirovske', historicalRu: 'Кызыл-Терчек', historicalCrh: 'Qızıl-Terçek', nameRu: 'Яркое Поле (Кир.)', lat: 45.1904, lng: 35.2028 },

  // Дополнительные сёла — Красногвардейский район (Qurman)
  { id: 'kur-krasnozn', districtId: 'krasnohvardiiske', historicalRu: 'Карангит', historicalCrh: 'Qaranğıt', nameRu: 'Краснознаменка', lat: 45.2914, lng: 33.9978 },
  { id: 'kur-kalinino', districtId: 'krasnohvardiiske', historicalRu: 'Казан-Пир', historicalCrh: 'Qazan-Pir', nameRu: 'Калинино (Курм.)', lat: 45.5525, lng: 34.2300 },
  { id: 'kur-petrovka', districtId: 'krasnohvardiiske', historicalRu: 'Биюк-Кой (Курм.)', historicalCrh: 'Petrovka', nameRu: 'Петровка', lat: 45.5028, lng: 34.2450 },
  { id: 'kur-voshod', districtId: 'krasnohvardiiske', historicalRu: 'Найлебен', historicalCrh: 'Nayleben', nameRu: 'Восход', lat: 45.5122, lng: 34.3778 },
  { id: 'kur-poltavka', districtId: 'krasnohvardiiske', historicalRu: 'Отар-Болак', historicalCrh: 'Otar-Bolaq', nameRu: 'Полтавка', lat: 45.3562, lng: 34.2014 },
  { id: 'kur-amurskoe', districtId: 'krasnohvardiiske', historicalRu: 'Алатай', historicalCrh: 'Alatay', nameRu: 'Амурское', lat: 45.2806, lng: 34.1228 },
  { id: 'kur-maryanovka', districtId: 'krasnohvardiiske', historicalRu: 'Марьяновка', historicalCrh: 'Maryanovka', nameRu: 'Марьяновка', lat: 45.4586, lng: 34.4214 },
  { id: 'kur-pyatihat', districtId: 'krasnohvardiiske', historicalRu: 'Бешуйли', historicalCrh: 'Beşüyli', nameRu: 'Пятихатка', lat: 45.3350, lng: 34.2528 },
  { id: 'kur-rovnoye', districtId: 'krasnohvardiiske', historicalRu: 'Кара-Асан', historicalCrh: 'Qara-Asan', nameRu: 'Ровное', lat: 45.3683, lng: 34.3350 },
  { id: 'kur-nayden', districtId: 'krasnohvardiiske', historicalRu: 'Табулды', historicalCrh: 'Tabuldı', nameRu: 'Найдёновка', lat: 45.2528, lng: 34.3111 },

  // Дополнительные сёла — Ленинский район и Керченский полуостров
  { id: 'len-kalin', districtId: 'lenine', historicalRu: 'Кой-Асан', historicalCrh: 'Qoy-Asan', nameRu: 'Калиновка (Лен.)', lat: 45.3208, lng: 35.7222 },
  { id: 'len-semisot', districtId: 'lenine', historicalRu: 'Еди-Кую-Семисотка', historicalCrh: 'Semisotka', nameRu: 'Семисотка', lat: 45.2450, lng: 35.5686 },
  { id: 'len-bataln', districtId: 'lenine', historicalRu: 'Арма-Эли', historicalCrh: 'Arma-Eli', nameRu: 'Батальное', lat: 45.1904, lng: 35.6114 },
  { id: 'len-ostan', districtId: 'lenine', historicalRu: 'Астанин', historicalCrh: 'Qız-Avul', nameRu: 'Останино', lat: 45.3562, lng: 35.9136 },
  { id: 'len-zavetn', districtId: 'lenine', historicalRu: 'Яныш-Такыл', historicalCrh: 'Yanış-Taqıl', nameRu: 'Заветное (Лен.)', lat: 45.1258, lng: 36.3850 },
  { id: 'len-marfov', districtId: 'lenine', historicalRu: 'Марфовка', historicalCrh: 'Marfovka', nameRu: 'Марфовка', lat: 45.1972, lng: 36.0750 },
  { id: 'len-gornost', districtId: 'lenine', historicalRu: 'Аккоз (Лен.)', historicalCrh: 'Aqköz', nameRu: 'Горностаевка', lat: 45.2806, lng: 36.1972 },
  { id: 'len-oktyabr', districtId: 'lenine', historicalRu: 'Октябрьское (Керич)', historicalCrh: 'Oktâbr (Keriç)', nameRu: 'Октябрьское (Лен.)', lat: 45.2806, lng: 36.3350 },
  { id: 'len-chistop', districtId: 'lenine', historicalRu: 'Дере-Сал', historicalCrh: 'Dere-Sal', nameRu: 'Чистополье', lat: 45.3683, lng: 36.1783 },
  { id: 'len-glazov', districtId: 'lenine', historicalRu: 'Баксы', historicalCrh: 'Baqsı', nameRu: 'Глазовка', lat: 45.3911, lng: 36.5222 },
  { id: 'len-voykovo', districtId: 'lenine', historicalRu: 'Катерлез', historicalCrh: 'Qaterlez', nameRu: 'Войково (Керчь)', lat: 45.3833, lng: 36.4450 },
  { id: 'len-kirovo', districtId: 'lenine', historicalRu: 'Карса', historicalCrh: 'Qarsa', nameRu: 'Кирово', lat: 45.2328, lng: 35.8539 },
  { id: 'len-lenin', districtId: 'lenine', historicalRu: 'Кенегез (Лен.)', historicalCrh: 'Kenegez (Yedi-Quyu)', nameRu: 'Ленинское', lat: 45.2528, lng: 35.8972 },
  { id: 'len-novon', districtId: 'lenine', historicalRu: 'Новониколаевка', historicalCrh: 'Novonikolayevka', nameRu: 'Новониколаевка', lat: 45.3111, lng: 36.0586 },

  // Дополнительные сёла — Симферопольский, Белогорский, Феодосийский и Бахчисарайский районы
  { id: 'simf-mirnoe', districtId: 'simferopol', historicalRu: 'Сарайлы-Кият', historicalCrh: 'Saraylı-Qıyat', nameRu: 'Мирное', lat: 44.9972, lng: 34.0419 },
  { id: 'simf-molod', districtId: 'simferopol', historicalRu: 'Молодёжное', historicalCrh: 'Molodöjnoye', nameRu: 'Молодёжное', lat: 44.9972, lng: 34.0886 },
  { id: 'simf-mazanka', districtId: 'simferopol', historicalRu: 'Мазанка', historicalCrh: 'Mazanka', nameRu: 'Мазанка', lat: 45.0086, lng: 34.2528 },
  { id: 'simf-trudov', districtId: 'simferopol', historicalRu: 'Трудовое (Акмесджит)', historicalCrh: 'Trudovoye', nameRu: 'Трудовое', lat: 44.9906, lng: 34.1972 },
  { id: 'simf-nikolaev', districtId: 'simferopol', historicalRu: 'Николаевка', historicalCrh: 'Nikolayevka', nameRu: 'Николаевка', lat: 44.9614, lng: 33.6114 },
  { id: 'simf-chisten', districtId: 'simferopol', historicalRu: 'Аджи-Кал', historicalCrh: 'Acı-Qal', nameRu: 'Чистенькое', lat: 44.8906, lng: 34.0419 },
  { id: 'simf-urozh', districtId: 'simferopol', historicalRu: 'Чоюнчи', historicalCrh: 'Çoyunçı', nameRu: 'Урожайное (Симф.)', lat: 45.0419, lng: 34.1028 },
  { id: 'simf-ukrom', districtId: 'simferopol', historicalRu: 'Яны-Сарабуз', historicalCrh: 'Yañı-Sarabuz', nameRu: 'Укромное', lat: 45.0586, lng: 34.0172 },
  { id: 'simf-perovo', districtId: 'simferopol', historicalRu: 'Бадана', historicalCrh: 'Badana', nameRu: 'Перово', lat: 44.9222, lng: 34.0419 },
  { id: 'simf-rodnik', districtId: 'simferopol', historicalRu: 'Кульчук', historicalCrh: 'Külçük', nameRu: 'Родниково', lat: 45.0358, lng: 33.9414 },
  { id: 'bil-michur', districtId: 'bilohirsk', historicalRu: 'Кабурчак', historicalCrh: 'Qaburçaq', nameRu: 'Мичуринское', lat: 45.0836, lng: 34.7250 },
  { id: 'bil-chernop', districtId: 'bilohirsk', historicalRu: 'Карачоль', historicalCrh: 'Qaraçöl', nameRu: 'Чернополье', lat: 45.0358, lng: 34.6778 },
  { id: 'bil-zemlyan', districtId: 'bilohirsk', historicalRu: 'Орталан', historicalCrh: 'Ortalan', nameRu: 'Земляничное', lat: 45.0172, lng: 34.8111 },
  { id: 'bil-novozh', districtId: 'bilohirsk', historicalRu: 'Кой-Аран', historicalCrh: 'Qoy-Aran', nameRu: 'Новожиловка', lat: 45.1489, lng: 34.2300 },
  { id: 'bil-litvin', districtId: 'bilohirsk', historicalRu: 'Кен-Тогай', historicalCrh: 'Keñ-Toğay', nameRu: 'Литвиненково', lat: 45.0836, lng: 34.3350 },
  { id: 'bil-krinich', districtId: 'bilohirsk', historicalRu: 'Бурундук', historicalCrh: 'Burunduq', nameRu: 'Криничное', lat: 45.0114, lng: 34.5972 },
  { id: 'bil-pchel', districtId: 'bilohirsk', historicalRu: 'Куртлук', historicalCrh: 'Qurtluq', nameRu: 'Пчелиное', lat: 44.9521, lng: 34.5419 },
  { id: 'feo-ordzhon', districtId: 'feodosia', historicalRu: 'Кайгадор', historicalCrh: 'Qayğador', nameRu: 'Орджоникидзе', lat: 44.9614, lng: 35.3683 },
  { id: 'feo-primor', districtId: 'feodosia', historicalRu: 'Дальние Камыши', historicalCrh: 'Qamış', nameRu: 'Приморский', lat: 45.1186, lng: 35.4750 },
  { id: 'feo-beregov', districtId: 'feodosia', historicalRu: 'Коран-Эли', historicalCrh: 'Qoran-Eli', nameRu: 'Береговое (Феод.)', lat: 45.0836, lng: 35.4281 },
  { id: 'feo-kurort', districtId: 'feodosia', historicalRu: 'Нижний Отуз', historicalCrh: 'Aşağı-Otuz', nameRu: 'Курортное (Феод.)', lat: 44.9114, lng: 35.1950 },
  { id: 'feo-yuriev', districtId: 'feodosia', historicalRu: 'Юрьевка (Кефе)', historicalCrh: 'Yüryevka', nameRu: 'Южное', lat: 45.0172, lng: 35.2914 },
  { id: 'bakh-vilino', districtId: 'bakhchysarai', historicalRu: 'Бурлюк', historicalCrh: 'Burlük', nameRu: 'Вилино', lat: 44.8489, lng: 33.6586 },
  { id: 'bakh-peschan', districtId: 'bakhchysarai', historicalRu: 'Алма-Тамак', historicalCrh: 'Alma-Tamaq', nameRu: 'Песчаное', lat: 44.8489, lng: 33.6000 },
  { id: 'bakh-uglovoe', districtId: 'bakhchysarai', historicalRu: 'Аджи-Булат', historicalCrh: 'Acı-Bulat', nameRu: 'Угловое', lat: 44.8281, lng: 33.6050 },
  { id: 'bakh-tenist', districtId: 'bakhchysarai', historicalRu: 'Калымтай', historicalCrh: 'Qalımtay', nameRu: 'Тенистое', lat: 44.7867, lng: 33.7250 },
  { id: 'bakh-kashtan', districtId: 'bakhchysarai', historicalRu: 'Кок-Таш (Бахч.)', historicalCrh: 'Kök-Taş', nameRu: 'Каштаны', lat: 44.8358, lng: 33.8222 },
  { id: 'bakh-tabachn', districtId: 'bakhchysarai', historicalRu: 'Кишмиш', historicalCrh: 'Kişmiş', nameRu: 'Табачное', lat: 44.8975, lng: 33.6942 },
  { id: 'bakh-holmov', districtId: 'bakhchysarai', historicalRu: 'Заланкой', historicalCrh: 'Zalanköy', nameRu: 'Холмовка', lat: 44.6611, lng: 33.7586 },
  { id: 'bakh-krasnom', districtId: 'bakhchysarai', historicalRu: 'Черкез-Кермен', historicalCrh: 'Çerkez-Kermen', nameRu: 'Красный Мак', lat: 44.6431, lng: 33.7867 },
  { id: 'bakh-turgen', districtId: 'bakhchysarai', historicalRu: 'Теберти', historicalCrh: 'Teberti', nameRu: 'Тургеневка', lat: 44.6967, lng: 33.8222 },
  { id: 'bakh-zhelez', districtId: 'bakhchysarai', historicalRu: 'Азек', historicalCrh: 'Azek', nameRu: 'Железнодорожное', lat: 44.7069, lng: 33.8414 },
  { id: 'bakh-dolin', districtId: 'bakhchysarai', historicalRu: 'Топчикой', historicalCrh: 'Topçıköy', nameRu: 'Долинное', lat: 44.7528, lng: 33.7703 },
  { id: 'bakh-aromat', districtId: 'bakhchysarai', historicalRu: 'Витим (Аромат)', historicalCrh: 'Vitim (Aromat)', nameRu: 'Аромат', lat: 44.5819, lng: 33.9414 },
  { id: 'bakh-novopav', districtId: 'bakhchysarai', historicalRu: 'Новопавловка', historicalCrh: 'Novopavlovka', nameRu: 'Новопавловка', lat: 44.8411, lng: 33.9614 },
  { id: 'bakh-plodov', districtId: 'bakhchysarai', historicalRu: 'Азберди', historicalCrh: 'Azberdi', nameRu: 'Плодовое', lat: 44.8631, lng: 33.8736 },
] as const

// SVG map projection keeping true geographic aspect ratio of Crimea (~1.55)
export const CRIMEA_SVG_WIDTH = 620
export const CRIMEA_SVG_HEIGHT = 400

const MAP_LNG_MIN = 32.35
const MAP_LNG_MAX = 36.75
const MAP_LAT_MIN = 44.30
const MAP_LAT_MAX = 46.28
const MAP_PAD_X = 24
const MAP_PAD_Y = 20

// Simplified real-coordinate outline of the Crimean Peninsula
export const CRIMEA_COASTLINE_COORDS: readonly (readonly [number, number])[] = [
  [46.16, 33.66], // Perekop west
  [46.18, 33.78], // Perekop east
  [46.06, 34.05], // Sivash north-west
  [46.00, 34.42], // Chongar area
  [45.88, 34.58], // Sivash central
  [45.78, 34.82], // Arabat spit north
  [45.58, 35.03], // Arabat middle
  [45.36, 35.35], // Arabat south / Kamenskoye
  [45.34, 35.58], // Kazantip west bay
  [45.47, 35.85], // Cape Kazantip
  [45.42, 36.02], // Azov coast
  [45.47, 36.32], // Chokrak / Karalar
  [45.38, 36.63], // Cape Fonar
  [45.28, 36.44], // Kerch strait
  [45.14, 36.41], // Cape Takil
  [45.02, 36.12], // Opuk
  [45.04, 35.82], // Cape Chauda
  [45.09, 35.56], // Feodosia bay east
  [45.03, 35.38], // Feodosia
  [44.95, 35.24], // Koktebel
  [44.88, 35.15], // Meganom east
  [44.79, 35.08], // Cape Meganom
  [44.84, 34.97], // Sudak
  [44.82, 34.80], // Morskoye
  [44.77, 34.59], // Rybachye
  [44.67, 34.41], // Alushta
  [44.57, 34.34], // Ayu-Dag
  [44.50, 34.17], // Yalta
  [44.42, 34.04], // Alupka
  [44.39, 33.78], // Foros / Sarych
  [44.48, 33.58], // Balaklava
  [44.58, 33.39], // Cape Chersonese
  [44.62, 33.52], // Sevastopol bay
  [44.84, 33.55], // Alma mouth
  [45.09, 33.55], // Saky coast
  [45.19, 33.36], // Yevpatoria
  [45.29, 33.12], // Donuzlav
  [45.34, 32.51], // Cape Tarkhankut south
  [45.42, 32.53], // Cape Tarkhankut north
  [45.52, 32.72], // Chernomorskoye
  [45.65, 33.18], // Bakal spit
  [45.79, 33.48], // Razdolnoye coast
  [45.92, 33.52], // Karkinit east
  [46.06, 33.61], // Armyansk coast
] as const

export function projectCrimeaCoords(lat: number, lng: number): { x: number; y: number } {
  const clampedLng = Math.min(MAP_LNG_MAX, Math.max(MAP_LNG_MIN, lng))
  const clampedLat = Math.min(MAP_LAT_MAX, Math.max(MAP_LAT_MIN, lat))
  const x =
    MAP_PAD_X + ((clampedLng - MAP_LNG_MIN) / (MAP_LNG_MAX - MAP_LNG_MIN)) * (CRIMEA_SVG_WIDTH - MAP_PAD_X * 2)
  const y =
    MAP_PAD_Y + ((MAP_LAT_MAX - clampedLat) / (MAP_LAT_MAX - MAP_LAT_MIN)) * (CRIMEA_SVG_HEIGHT - MAP_PAD_Y * 2)
  return {
    x: Number(x.toFixed(1)),
    y: Number(y.toFixed(1)),
  }
}

function ringsToSvgPath(rings: readonly (readonly (readonly [number, number])[])[]): string {
  return rings
    .map((ring) =>
      ring
        .map(([lat, lng], idx) => {
          const { x, y } = projectCrimeaCoords(lat, lng)
          return `${idx === 0 ? 'M' : 'L'}${x} ${y}`
        })
        .join(' ') + ' Z'
    )
    .join(' ')
}

export { CRIMEA_DISTRICT_DRAW_ORDER, CRIMEA_DISTRICT_POLYGONS }

export function getCrimeaCoastlinePath(): string {
  return ringsToSvgPath(CRIMEA_PENINSULA_RINGS)
}

export function getDistrictSvgPath(districtId: CrimeaDistrictId): string {
  const poly = CRIMEA_DISTRICT_POLYGONS[districtId]
  return poly ? ringsToSvgPath(poly.rings) : ''
}

export function getDistrictBounds(districtId: CrimeaDistrictId): {
  minX: number
  maxX: number
  minY: number
  maxY: number
  labelX: number
  labelY: number
} | null {
  const poly = CRIMEA_DISTRICT_POLYGONS[districtId]
  if (!poly) return null
  const nw = projectCrimeaCoords(poly.bbox.maxLat, poly.bbox.minLng)
  const se = projectCrimeaCoords(poly.bbox.minLat, poly.bbox.maxLng)
  const lbl = projectCrimeaCoords(poly.labelLat, poly.labelLng)
  return {
    minX: Math.min(nw.x, se.x),
    maxX: Math.max(nw.x, se.x),
    minY: Math.min(nw.y, se.y),
    maxY: Math.max(nw.y, se.y),
    labelX: lbl.x,
    labelY: lbl.y,
  }
}

export const MAP_REFERENCE_CITIES: readonly {
  id: string
  nameRu: string
  nameCrh: string
  lat: number
  lng: number
  dx?: number
  dy?: number
}[] = [
  { id: 'simferopol', nameRu: 'Симферополь', nameCrh: 'Aqmescit', lat: 44.9521, lng: 34.1024, dx: 0, dy: -8 },
  { id: 'bakhchysarai', nameRu: 'Бахчисарай', nameCrh: 'Bağçasaray', lat: 44.7528, lng: 33.8608, dx: -30, dy: -6 },
  { id: 'yalta', nameRu: 'Ялта', nameCrh: 'Yalta', lat: 44.4952, lng: 34.1663, dx: 12, dy: 11 },
  { id: 'yevpatoria', nameRu: 'Евпатория', nameCrh: 'Kezlev', lat: 45.1904, lng: 33.3669, dx: -22, dy: 17 },
  { id: 'dzhankoi', nameRu: 'Джанкой', nameCrh: 'Canköy', lat: 45.7086, lng: 34.3933, dx: 0, dy: -9 },
  { id: 'kerch', nameRu: 'Керчь', nameCrh: 'Keriç', lat: 45.3562, lng: 36.4674, dx: -18, dy: 13 },
]

export function getVillageById(id?: string | null): CrimeanVillage | undefined {
  if (!id) return undefined
  return CRIMEAN_VILLAGES.find((v) => v.id === id)
}

export function getDistrictById(id?: string | null): CrimeaDistrict | undefined {
  if (!id) return undefined
  return CRIMEA_DISTRICTS.find((d) => d.id === id)
}

export function normalizeSearchText(text: string): string {
  return text
    .trim()
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ñ/g, 'n')
    .replace(/ı/g, 'i')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/û/g, 'u')
    .replace(/[\-–—']/g, ' ')
    .replace(/\s+/g, ' ')
}

export function formatDistrictName(district: CrimeaDistrict, lang?: string | null): string {
  const script = getCrhScript(lang)
  if (!script) return district.nameRu
  return toCrhScript(district.nameCrh, script)
}

export function formatVillagePrimaryName(village: CrimeanVillage, lang?: string | null): string {
  const script = getCrhScript(lang)
  if (!script) return village.historicalRu
  return toCrhScript(village.historicalCrh, script)
}

export function formatVillageDisplayName(village: CrimeanVillage, lang?: string | null): string {
  const normalized = normalizeAppLanguage(lang)
  const primary = formatVillagePrimaryName(village, normalized)
  const primaryNorm = normalizeSearchText(primary)
  const modernNorm = normalizeSearchText(village.nameRu)
  const modernBase = normalizeSearchText(village.nameRu.replace(/\s*\([^)]*\)\s*$/g, ''))
  if (
    !modernNorm ||
    primaryNorm.includes(modernNorm) ||
    (modernBase && primaryNorm.includes(modernBase)) ||
    primary.includes('(')
  ) {
    return primary
  }
  return `${primary} (${village.nameRu})`
}

export function formatVillageSubtitle(village: CrimeanVillage, lang?: string | null): string {
  const district = getDistrictById(village.districtId)
  const districtName = district ? formatDistrictName(district, lang) : ''
  const normalized = normalizeAppLanguage(lang)
  const parts: string[] = []
  if (normalized === 'ru') {
    const primary = formatVillagePrimaryName(village, normalized)
    if (village.historicalCrh && normalizeSearchText(village.historicalCrh) !== normalizeSearchText(primary)) {
      parts.push(village.historicalCrh)
    }
  }
  if (districtName) {
    parts.push(districtName)
  }
  return parts.join(' · ')
}

export function searchVillages(
  query: string,
  districtId: CrimeaDistrictId | 'all' = 'all'
): CrimeanVillage[] {
  const q = normalizeSearchText(query)
  return CRIMEAN_VILLAGES.filter((village) => {
    if (districtId !== 'all' && village.districtId !== districtId) {
      return false
    }
    if (!q) return true
    const district = getDistrictById(village.districtId)
    const haystack = [
      village.historicalRu,
      village.historicalCrh,
      toCrhScript(village.historicalCrh, 'cyrl'),
      village.nameRu,
      district?.nameRu ?? '',
      district?.nameCrh ?? '',
      ...(village.aliases ?? []),
    ]
      .map(normalizeSearchText)
      .join(' ')
    return haystack.includes(q)
  })
}

function stripPlacePrefix(raw: string): string {
  return raw
    .trim()
    .replace(/^(с\.|село|пгт\.?|г\.|город|пос\.|посёлок|поселок|кой|koy|köy|къой)\s+/iu, '')
    .trim()
}

function splitVillageQueryParts(text: string): string[] {
  const base = stripPlacePrefix(text)
  const parts = new Set<string>()
  const normFull = normalizeSearchText(base)
  if (normFull.length >= 3) parts.add(normFull)

  const parenMatch = base.match(/^(.+?)\s*\(([^)]+)\)\s*$/)
  if (parenMatch) {
    const left = normalizeSearchText(stripPlacePrefix(parenMatch[1]))
    const right = normalizeSearchText(stripPlacePrefix(parenMatch[2]))
    if (left.length >= 3) parts.add(left)
    if (right.length >= 3) parts.add(right)
  }
  return Array.from(parts)
}

type VillageMatchIndexEntry = {
  v: CrimeanVillage
  rawLower: string[]
  normalized: string[]
}

let villageMatchIndex: VillageMatchIndexEntry[] | null = null

function getVillageMatchIndex(): VillageMatchIndexEntry[] {
  if (villageMatchIndex) return villageMatchIndex
  villageMatchIndex = CRIMEAN_VILLAGES.map((v) => {
    const rawExact = [
      v.historicalRu,
      v.historicalCrh,
      toCrhScript(v.historicalCrh, 'cyrl'),
      v.nameRu,
      ...(v.aliases ?? []),
    ].filter(Boolean)
    const raw = [
      ...rawExact,
      v.nameRu.replace(/\s*\([^)]*\)\s*$/g, '').trim(),
      v.historicalRu.replace(/\s*\([^)]*\)\s*$/g, '').trim(),
      v.historicalCrh.replace(/\s*\([^)]*\)\s*$/g, '').trim(),
      formatVillageDisplayName(v, 'ru'),
      formatVillageDisplayName(v, 'crh-Latn'),
      formatVillageDisplayName(v, 'crh-Cyrl'),
    ].filter(Boolean)
    return {
      v,
      rawLower: rawExact.map((c) => c.toLowerCase().replace(/ё/g, 'е').trim()),
      normalized: Array.from(new Set(raw.map(normalizeSearchText).filter((c) => c.length >= 3))),
    }
  })
  return villageMatchIndex
}

export function matchVillageByText(text?: string | null): CrimeanVillage | undefined {
  if (!text) return undefined
  const trimmed = stripPlacePrefix(text)
  if (!trimmed || trimmed.length < 3) return undefined

  const rawLower = trimmed.toLowerCase().replace(/ё/g, 'е').trim()
  const parts = splitVillageQueryParts(trimmed)
  if (parts.length === 0) return undefined

  const indexed = getVillageMatchIndex()

  // Pass 0: exact match preserving hyphens (distinguishes Кой-Аран vs Кой-Асан)
  const hyphenExact = indexed.find((item) => item.rawLower.includes(rawLower))
  if (hyphenExact) return hyphenExact.v

  // Pass 1: exact normalized match on full input or parenthetical parts
  for (const part of parts) {
    const exact = indexed.find((item) => item.normalized.includes(part))
    if (exact) return exact.v
  }

  // Pass 2: best substring match (prefer shortest candidate containing the part, or word-boundary match)
  const primaryQuery = parts[0]
  if (primaryQuery.length >= 4) {
    let best: { v: CrimeanVillage; score: number } | null = null
    for (const item of indexed) {
      for (const c of item.normalized) {
        if (!c.includes(primaryQuery)) continue
        const isBoundary = c.startsWith(primaryQuery + ' ') || c.endsWith(' ' + primaryQuery) || c.includes(' ' + primaryQuery + ' ')
        const score = (isBoundary ? 0 : 100) + Math.abs(c.length - primaryQuery.length)
        if (!best || score < best.score) {
          best = { v: item.v, score }
        }
      }
    }
    if (best) return best.v
  }
  return undefined
}

export function getYandexMapsVillageUrl(village: CrimeanVillage): string {
  return `https://yandex.ru/maps/?ll=${village.lng},${village.lat}&z=13&pt=${village.lng},${village.lat},pm2gnm`
}
