import { getCrhScript, toCrhScript, normalizeAppLanguage } from '../lib/crhTranslit'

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
  { id: 'kuyuk-karac-bil', districtId: 'bilohirsk', historicalRu: 'Кызыл-Сюйрен', historicalCrh: 'Qaraç', nameRu: 'Красногорье', lat: 44.9708, lng: 34.5133 },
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
  { id: 'altar', districtId: 'sevastopol', historicalRu: 'Ай-Тодор (Байдар)', historicalCrh: 'Köl-Burun', nameRu: 'Широкое', lat: 44.4875, lng: 33.7486 },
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
  { id: 'ayvazi', districtId: 'feodosia', historicalRu: 'Карагоз (Первомайское)', historicalCrh: 'Büyük-Qaragöz', nameRu: 'Первомайское (Феодосия)', lat: 45.0472, lng: 35.1972 },

  // 9. Кировский район (İslâm-Terek)
  { id: 'solhat', districtId: 'kirovske', historicalRu: 'Солхат (Старый Крым)', historicalCrh: 'Solhat (Eski Qırım)', nameRu: 'Старый Крым', lat: 45.0289, lng: 35.0919, aliases: ['Старый Крым', 'Eski Qırım'] },
  { id: 'islam-terek', districtId: 'kirovske', historicalRu: 'Ислам-Терек', historicalCrh: 'İslâm-Terek', nameRu: 'Кировское', lat: 45.2225, lng: 35.2036 },
  { id: 'bayras', districtId: 'kirovske', historicalRu: 'Изюмовка', historicalCrh: 'Tamğacı', nameRu: 'Изюмовка', lat: 45.0608, lng: 35.1067 },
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
  { id: 'perekop', districtId: 'dzhankoi', historicalRu: 'Ор-Капу (Перекоп)', historicalCrh: 'Or-Qapu', nameRu: 'Перекоп', lat: 46.1619, lng: 33.6939, aliases: ['Армянск'] },
  { id: 'sivash-tab', districtId: 'dzhankoi', historicalRu: 'Чонгар', historicalCrh: 'Çonğar', nameRu: 'Солёное Озеро', lat: 45.8878, lng: 34.4847 },

  // 13. Красногвардейский район (Qurman)
  { id: 'kurman', districtId: 'krasnohvardiiske', historicalRu: 'Курман-Кемельчи', historicalCrh: 'Qurman-Kemelçi', nameRu: 'Красногвардейское', lat: 45.4956, lng: 34.2947 },
  { id: 'biyuk-onlar', districtId: 'krasnohvardiiske', historicalRu: 'Биюк-Онлар', historicalCrh: 'Büyük-Onlar', nameRu: 'Октябрьское', lat: 45.2914, lng: 34.1289 },
  { id: 'kiyat', districtId: 'krasnohvardiiske', historicalRu: 'Кыят', historicalCrh: 'Qıyat', nameRu: 'Островское', lat: 45.5525, lng: 34.0414 },
  { id: 'cuyunca', districtId: 'krasnohvardiiske', historicalRu: 'Ташлы-Даир', historicalCrh: 'Taşlı-Dair', nameRu: 'Янтарное', lat: 45.4242, lng: 34.2878 },
  { id: 'ak-sheyh', districtId: 'krasnohvardiiske', historicalRu: 'Ак-Шейх', historicalCrh: 'Aq-Şeyh', nameRu: 'Раздольное', lat: 45.7703, lng: 33.4878 },
  { id: 'ak-mecet', districtId: 'krasnohvardiiske', historicalRu: 'Ак-Мечеть', historicalCrh: 'Aq-Meçit', nameRu: 'Черноморское', lat: 45.5050, lng: 32.7044 },
  { id: 'dzhurci', districtId: 'krasnohvardiiske', historicalRu: 'Джурчи', historicalCrh: 'Curçı', nameRu: 'Первомайское', lat: 45.7128, lng: 33.8589 },
  { id: 'saky-village', districtId: 'krasnohvardiiske', historicalRu: 'Сак', historicalCrh: 'Saq', nameRu: 'Саки', lat: 45.1336, lng: 33.6000 },
  { id: 'kezlev', districtId: 'krasnohvardiiske', historicalRu: 'Кезлев (Евпатория)', historicalCrh: 'Kezlev', nameRu: 'Евпатория', lat: 45.1904, lng: 33.3669 },
  { id: 'olenevka', districtId: 'krasnohvardiiske', historicalRu: 'Караджа', historicalCrh: 'Qaraca', nameRu: 'Оленевка', lat: 45.3833, lng: 32.5333 },

  // 14. Ленинский и Керченский регионы (Yedi-Quyu ve Keriç)
  { id: 'yedi-kuyu', districtId: 'lenine', historicalRu: 'Еди-Кую', historicalCrh: 'Yedi-Quyu', nameRu: 'Ленино', lat: 45.2975, lng: 35.7764 },
  { id: 'kerch', districtId: 'lenine', historicalRu: 'Керич (Керчь)', historicalCrh: 'Keriç', nameRu: 'Керчь', lat: 45.3562, lng: 36.4674 },
  { id: 'kazantip', districtId: 'lenine', historicalRu: 'Казантип', historicalCrh: 'Qazantip', nameRu: 'Мысовое', lat: 45.4481, lng: 35.8539 },
  { id: 'arabat', districtId: 'lenine', historicalRu: 'Арабат', historicalCrh: 'Arabat', nameRu: 'Каменское', lat: 45.2842, lng: 35.5344 },
  { id: 'sari-kiz', districtId: 'lenine', historicalRu: 'Акташ', historicalCrh: 'Aqtaş', nameRu: 'Щёлкино', lat: 45.4292, lng: 35.8222 },
  { id: 'karalar', districtId: 'lenine', historicalRu: 'Багерово', historicalCrh: 'Bağerovo', nameRu: 'Багерово', lat: 45.3767, lng: 36.2983 },
  { id: 'yeni-kale', districtId: 'lenine', historicalRu: 'Ени-Кале', historicalCrh: 'Yeni-Qale', nameRu: 'Еникале (Керчь)', lat: 45.3497, lng: 36.6050 },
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

export function getCrimeaCoastlinePath(): string {
  return (
    CRIMEA_COASTLINE_COORDS.map(([lat, lng], idx) => {
      const { x, y } = projectCrimeaCoords(lat, lng)
      return `${idx === 0 ? 'M' : 'L'}${x} ${y}`
    }).join(' ') + ' Z'
  )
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
  if (!modernNorm || primaryNorm.includes(modernNorm) || primary.includes('(')) {
    return primary
  }
  return `${primary} (${village.nameRu})`
}

export function formatVillageSubtitle(village: CrimeanVillage, lang?: string | null): string {
  const district = getDistrictById(village.districtId)
  const districtName = district ? formatDistrictName(district, lang) : ''
  const normalized = normalizeAppLanguage(lang)
  const other =
    normalized === 'ru'
      ? village.historicalCrh
      : village.historicalRu
  const parts: string[] = []
  if (other && normalizeSearchText(other) !== normalizeSearchText(formatVillagePrimaryName(village, lang))) {
    parts.push(other)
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

export function matchVillageByText(text?: string | null): CrimeanVillage | undefined {
  if (!text) return undefined
  const clean = normalizeSearchText(text)
    .replace(/^(с\.|село|пгт|г\.|город|пос\.|посёлок|кой|köy)\s+/i, '')
    .trim()
  if (!clean || clean.length < 3) return undefined

  return CRIMEAN_VILLAGES.find((v) => {
    const candidates = [
      v.historicalRu,
      v.historicalCrh,
      toCrhScript(v.historicalCrh, 'cyrl'),
      v.nameRu,
      ...(v.aliases ?? []),
    ].map(normalizeSearchText)
    return candidates.some((c) => c === clean || (clean.length >= 4 && c.includes(clean)))
  })
}

export function getYandexMapsVillageUrl(village: CrimeanVillage): string {
  return `https://yandex.ru/maps/?ll=${village.lng},${village.lat}&z=13&pt=${village.lng},${village.lat},pm2gnm`
}
