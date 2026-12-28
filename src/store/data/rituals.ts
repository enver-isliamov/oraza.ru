import { Ritual } from '../../types';

export const rituals: Ritual[] = [
  {
    id: 'nikah',
    title: 'Никях',
    titleCrh: 'Nikâh',
    subtitle: 'Брак',
    subtitleCrh: 'Evlenüv',
    icon: 'ring',
    steps: [
      {
        title: 'Сёз кесым (Помолвка)',
        titleCrh: 'Söz kesim',
        description: 'Родители жениха направляют сватов в дом невесты. Обсуждается дата свадьбы, девушке преподносится подарок — нишан.',
        descriptionCrh: 'Kiyevniñ ana-babası qudalarnı kelin evine yollaylar. Toy künü muzakere etile ve qızğa nişan bahşışı berile.',
      },
      {
        title: 'Агъыр нишан',
        titleCrh: 'Ağır nişan',
        description: 'За 2–3 недели до свадьбы заключается окончательный договор, освящённый молитвой.',
        descriptionCrh: 'Toydan 2–3 afta evel dua ile pekitilgen soñki añlaşma yapıla.',
      },
      {
        title: 'Ночь хны',
        titleCrh: 'Qına gecesi',
        description: 'Ночь перед свадьбой. Нанесение хной узоров — символ достатка (берекет).',
        descriptionCrh: 'Toydan evelki gece. Qına yaquv — bereket ve baht timsalidir.',
      },
      {
        title: 'Обряд Никях',
        titleCrh: 'Nikâh merasimi',
        description: 'Мусульманский обряд бракосочетания. Имам спрашивает согласие жениха и невесты при свидетелях.',
        descriptionCrh: 'Musulman evlenüv merasimi. İmam şaatlarnıñ közü ögünde kiyev ve kelinniñ razılığını soray.',
      },
      {
        title: 'Свадебное застолье',
        titleCrh: 'Toy aşı',
        description: 'Традиционное застолье с пловом, чебуреками, сармой, долмой и мясными блюдами.',
        descriptionCrh: 'Ananeviy toy sofrası ve cemaatnıñ hayır duası.',
      },
    ],
  },
  {
    id: 'djenaze',
    title: 'Дженазе',
    titleCrh: 'Cenaze',
    subtitle: 'Похороны',
    subtitleCrh: 'Defin',
    icon: 'users',
    steps: [
      {
        title: 'Подготовка',
        titleCrh: 'Ölümlik',
        description: 'С определённого возраста человек заранее готовит необходимое для обряда погребения.',
        descriptionCrh: 'Belli yaştan soñ insan defin merasimi içün kerekli azırlıqnı evelden köre.',
      },
      {
        title: 'Извещение о смерти',
        titleCrh: 'Ölüm haberi',
        description: 'Печальное известие бережно передают близкие и родные умершего.',
        descriptionCrh: 'Acı haberni merhumnıñ yaqınları ve soyları bildire.',
      },
      {
        title: 'Обмывание покойного',
        titleCrh: 'Merhumnı yuvuv',
        description: 'Покойного обмывают специально приглашённые люди с соблюдением всех правил омовения.',
        descriptionCrh: 'Merhumnı qaidelerge riayet etip, mahsus adamlar yuvay.',
      },
      {
        title: 'Кафан',
        titleCrh: 'Kefen',
        description: 'Покойного облачают в белый кафан. Мужчин — в три, женщин — в пять кусков ткани.',
        descriptionCrh: 'Merhumnı beyaz kefenge saralar: aqaylarnı üç, qadınlarnı beş parça bezge.',
      },
      {
        title: 'Джаназе намаз',
        titleCrh: 'Cenaze namazı',
        description: 'Специальный коллективный намаз за усопшего перед погребением.',
        descriptionCrh: 'Definden evel merhum içün qılınğan mahsus cemaat namazı.',
      },
      {
        title: 'Погребение',
        titleCrh: 'Defin',
        description: 'Покойного кладут лицом к Кибле (Мекке). Могила оформляется скромно, в соответствии с традицией.',
        descriptionCrh: 'Merhumnı yüzü Qıblağa (Mekkege) baqacaq şekilde defin eteler.',
      },
    ],
  },
  {
    id: 'sunnat',
    title: 'Суннат той',
    titleCrh: 'Sünnet toy',
    subtitle: 'Обрезание',
    subtitleCrh: 'Sünnet',
    icon: 'heart',
    steps: [
      {
        title: 'Подготовка к обряду',
        titleCrh: 'Azırlıq',
        description: 'Родители готовятся к обряду, приглашают родственников, соседей и друзей.',
        descriptionCrh: 'Ana-baba merasimge azırlana, soy-soplarını, qomşularını ve dostlarını davet ete.',
      },
      {
        title: 'Обряд Суннат',
        titleCrh: 'Sünnet merasimi',
        description: 'Обряд проводит опытный специалист (суннетчи). После обряда мальчику дарят подарки и желают здоровья.',
        descriptionCrh: 'Merasimni tecribeli sünnetçi keçire. Soñra oğlanğa bahşışlar berilip, sağ-selâmetlik tilene.',
      },
      {
        title: 'Празднование',
        titleCrh: 'Toy',
        description: 'Традиционное угощение, дуа за здоровье ребёнка и поздравления семье.',
        descriptionCrh: 'Ananeviy sofra, balanıñ sağlığı içün dua ve qorantağa hayırlav.',
      },
    ],
  },
];

export function getRitualById(id: string): Ritual | undefined {
  return rituals.find(r => r.id === id);
}
