-- PUB-16 + PR #25 Codex Review fixes:
-- 1. Count legacy profiles with profiles.village (no village_id) in village RPCs + backfill IDs
-- 2. Restrict storage uploads in bucket 'fund-reports' to valid owned fundraiser paths & max 6 objects
-- 3. Clean up storage objects on target delete (queue table for DB-level deletes + client cleanup before delete)

-- 1. Deterministic village name resolver (generated from src/data/villages.ts, 156 villages, 1047 unambiguous keys)
CREATE OR REPLACE FUNCTION public.resolve_village_id(raw_village text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_norm text;
BEGIN
  IF raw_village IS NULL OR btrim(raw_village) = '' THEN
    RETURN NULL;
  END IF;

  v_norm := regexp_replace(
    btrim(
      lower(
        replace(
          replace(
            replace(
              replace(raw_village, 'Ё', 'е'),
              'ё', 'е'
            ),
            '’', ''''
          ),
          'ʼ', ''''
        )
      )
    ),
    '\s+', ' ', 'g'
  );
  v_norm := regexp_replace(
    v_norm,
    '^(с\.|село|пгт|г\.|город|пос\.|поселок|кой|köy)\s+',
    ''
  );
  v_norm := btrim(v_norm);

  IF v_norm = '' THEN
    RETURN NULL;
  END IF;

  RETURN CASE v_norm
    WHEN 'азиз (багъчасарай)' THEN 'aziz'
    WHEN 'азиз (бахчисарай)' THEN 'aziz'
    WHEN 'азовское' THEN 'kalay'
    WHEN 'ай-васил' THEN 'ay-vasil'
    WHEN 'ай-васил (васильевка (ялта))' THEN 'ay-vasil'
    WHEN 'ай-василь' THEN 'ay-vasil'
    WHEN 'ай-василь (васильевка (ялта))' THEN 'ay-vasil'
    WHEN 'ай-серез' THEN 'ay-serez'
    WHEN 'ай-серез (междуречье)' THEN 'ay-serez'
    WHEN 'ай-тодор' THEN 'ay-todor-bakhch'
    WHEN 'ай-тодор (байдар)' THEN 'altar'
    WHEN 'ай-тодор (гористое)' THEN 'ay-todor-bakhch'
    WHEN 'айланма' THEN 'aylan'
    WHEN 'айланма (поворотное)' THEN 'aylan'
    WHEN 'айлянма' THEN 'aylan'
    WHEN 'айлянма (поворотное)' THEN 'aylan'
    WHEN 'ак-кая' THEN 'ak-kaya'
    WHEN 'ак-кая (белая скала)' THEN 'ak-kaya'
    WHEN 'ак-мечеть' THEN 'ak-mecet'
    WHEN 'ак-мечеть (черноморское)' THEN 'ak-mecet'
    WHEN 'ак-шейх' THEN 'ak-sheyh'
    WHEN 'ак-шейх (раздольное)' THEN 'ak-sheyh'
    WHEN 'акташ' THEN 'sari-kiz'
    WHEN 'акташ (щелкино)' THEN 'sari-kiz'
    WHEN 'акъ-къая' THEN 'ak-kaya'
    WHEN 'акъ-къая (белая скала)' THEN 'ak-kaya'
    WHEN 'акъ-мечит' THEN 'ak-mecet'
    WHEN 'акъ-мечит (черноморское)' THEN 'ak-mecet'
    WHEN 'акъ-шейх' THEN 'ak-sheyh'
    WHEN 'акъ-шейх (раздольное)' THEN 'ak-sheyh'
    WHEN 'акъташ' THEN 'sari-kiz'
    WHEN 'акъташ (щелкино)' THEN 'sari-kiz'
    WHEN 'албат' THEN 'albat'
    WHEN 'албат (куйбышево)' THEN 'albat'
    WHEN 'алма-кермен' THEN 'alma-kermen'
    WHEN 'алма-кермен (заветное)' THEN 'alma-kermen'
    WHEN 'алма-тархан' THEN 'almaboy'
    WHEN 'алма-тархан (красноармейское)' THEN 'almaboy'
    WHEN 'алупка' THEN 'alupka'
    WHEN 'алупкъа' THEN 'alupka'
    WHEN 'алупкъа (алупка)' THEN 'alupka'
    WHEN 'альма-кермен' THEN 'alma-kermen'
    WHEN 'альма-кермен (заветное)' THEN 'alma-kermen'
    WHEN 'альма-тархан' THEN 'almaboy'
    WHEN 'альма-тархан (красноармейское)' THEN 'almaboy'
    WHEN 'ангара' THEN 'anqara'
    WHEN 'ангара (перевальное)' THEN 'anqara'
    WHEN 'ангъара' THEN 'anqara'
    WHEN 'ангъара (перевальное)' THEN 'anqara'
    WHEN 'арабат' THEN 'arabat'
    WHEN 'арабат (каменское)' THEN 'arabat'
    WHEN 'аргин' THEN 'argin'
    WHEN 'аргин (балки)' THEN 'argin'
    WHEN 'аргъын' THEN 'argin'
    WHEN 'аргъын (балки)' THEN 'argin'
    WHEN 'армянск' THEN 'perekop'
    WHEN 'ароматное' THEN 'burulca'
    WHEN 'арпат' THEN 'arpat'
    WHEN 'арпат (зеленогорье)' THEN 'arpat'
    WHEN 'аутка' THEN 'autka'
    WHEN 'аутка (аутка (ялта))' THEN 'autka'
    WHEN 'аутка (ялта)' THEN 'autka'
    WHEN 'ауткъа' THEN 'autka'
    WHEN 'ауткъа (аутка (ялта))' THEN 'autka'
    WHEN 'аян' THEN 'salgir-baba'
    WHEN 'аян (заречное)' THEN 'salgir-baba'
    WHEN 'багерово' THEN 'karalar'
    WHEN 'багъерово' THEN 'karalar'
    WHEN 'багъерово (багерово)' THEN 'karalar'
    WHEN 'багъчасарай' THEN 'aziz'
    WHEN 'базарчик' THEN 'bazarck'
    WHEN 'базарчик (почтовое)' THEN 'bazarck'
    WHEN 'базарчыкъ' THEN 'bazarck'
    WHEN 'базарчыкъ (почтовое)' THEN 'bazarck'
    WHEN 'байдар' THEN 'baydar'
    WHEN 'байдар (орлиное)' THEN 'baydar'
    WHEN 'балки' THEN 'argin'
    WHEN 'бахчисарай' THEN 'aziz'
    WHEN 'белая скала' THEN 'ak-kaya'
    WHEN 'белбек' THEN 'belbek'
    WHEN 'белбек (фруктовое)' THEN 'belbek'
    WHEN 'белогорск' THEN 'karasubazar'
    WHEN 'бельбек' THEN 'belbek'
    WHEN 'бельбек (фруктовое)' THEN 'belbek'
    WHEN 'беш-терек' THEN 'kazanli'
    WHEN 'беш-терек (донское)' THEN 'kazanli'
    WHEN 'биюк-алкалы' THEN 'kuru-ciltik'
    WHEN 'биюк-алкалы (косточковка)' THEN 'kuru-ciltik'
    WHEN 'биюк-ламбат' THEN 'biyuk-lambat'
    WHEN 'биюк-ламбат (малый маяк)' THEN 'biyuk-lambat'
    WHEN 'биюк-озенбаш' THEN 'biyuk-ozenbas'
    WHEN 'биюк-озенбаш (счастливое)' THEN 'biyuk-ozenbas'
    WHEN 'биюк-онлар' THEN 'biyuk-onlar'
    WHEN 'биюк-онлар (октябрьское)' THEN 'biyuk-onlar'
    WHEN 'биюк-сунак' THEN 'biyuk-sunak'
    WHEN 'биюк-сунак (чистенькое (джанкой))' THEN 'biyuk-sunak'
    WHEN 'биюк-сюйрен' THEN 'biyuk-syuyren'
    WHEN 'биюк-сюйрен (танковое)' THEN 'biyuk-syuyren'
    WHEN 'биюк-янкой' THEN 'biyuk-yankoy'
    WHEN 'биюк-янкой (мраморное)' THEN 'biyuk-yankoy'
    WHEN 'бия-сала' THEN 'biya-sala'
    WHEN 'бия-сала (верхоречье)' THEN 'biya-sala'
    WHEN 'ближнее' THEN 'sary-gol'
    WHEN 'богатовка' THEN 'tokluk'
    WHEN 'богатое' THEN 'karabay'
    WHEN 'богатырь' THEN 'bogatyr'
    WHEN 'богъатыр' THEN 'bogatyr'
    WHEN 'богъатыр (богатырь)' THEN 'bogatyr'
    WHEN 'боткей' THEN 'qurum-simf'
    WHEN 'боткей (дубки)' THEN 'qurum-simf'
    WHEN 'боткой' THEN 'qurum-simf'
    WHEN 'боткой (дубки)' THEN 'qurum-simf'
    WHEN 'булганак' THEN 'bulganak'
    WHEN 'булганак (кольчугино)' THEN 'bulganak'
    WHEN 'булгъанакъ' THEN 'bulganak'
    WHEN 'булгъанакъ (кольчугино)' THEN 'bulganak'
    WHEN 'бураш' THEN 'burash'
    WHEN 'бураш (михайловка)' THEN 'burash'
    WHEN 'бурлюк' THEN 'biyuk-karasu'
    WHEN 'бурлюк (мельничное)' THEN 'biyuk-karasu'
    WHEN 'бурулча' THEN 'burulca'
    WHEN 'бурулча (ароматное)' THEN 'burulca'
    WHEN 'бурульча' THEN 'burulca'
    WHEN 'бурульча (ароматное)' THEN 'burulca'
    WHEN 'бюрлюк' THEN 'biyuk-karasu'
    WHEN 'бюрлюк (мельничное)' THEN 'biyuk-karasu'
    WHEN 'бююк-алкъалы' THEN 'kuru-ciltik'
    WHEN 'бююк-алкъалы (косточковка)' THEN 'kuru-ciltik'
    WHEN 'бююк-къарагез' THEN 'ayvazi'
    WHEN 'бююк-къарагез (первомайское (феодосия))' THEN 'ayvazi'
    WHEN 'бююк-ламбат' THEN 'biyuk-lambat'
    WHEN 'бююк-ламбат (малый маяк)' THEN 'biyuk-lambat'
    WHEN 'бююк-озенбаш' THEN 'biyuk-ozenbas'
    WHEN 'бююк-озенбаш (счастливое)' THEN 'biyuk-ozenbas'
    WHEN 'бююк-онлар' THEN 'biyuk-onlar'
    WHEN 'бююк-онлар (октябрьское)' THEN 'biyuk-onlar'
    WHEN 'бююк-сунакъ' THEN 'biyuk-sunak'
    WHEN 'бююк-сунакъ (чистенькое (джанкой))' THEN 'biyuk-sunak'
    WHEN 'бююк-сюйрен' THEN 'biyuk-syuyren'
    WHEN 'бююк-сюйрен (танковое)' THEN 'biyuk-syuyren'
    WHEN 'бююк-янкей' THEN 'biyuk-yankoy'
    WHEN 'бююк-янкей (мраморное)' THEN 'biyuk-yankoy'
    WHEN 'варнутка' THEN 'varnutka'
    WHEN 'варнутка (гончарное)' THEN 'varnutka'
    WHEN 'варнуткъа' THEN 'varnutka'
    WHEN 'варнуткъа (гончарное)' THEN 'varnutka'
    WHEN 'васильевка (ялта)' THEN 'ay-vasil'
    WHEN 'верхняя кутузовка' THEN 'shuma'
    WHEN 'верхоречье' THEN 'biya-sala'
    WHEN 'веселое' THEN 'kutlak'
    WHEN 'вишневка' THEN 'termen-el'
    WHEN 'вольное' THEN 'sarmash'
    WHEN 'ворон' THEN 'voron'
    WHEN 'высокое' THEN 'qoca-sal'
    WHEN 'гавро' THEN 'gavro'
    WHEN 'гавро (плотинное)' THEN 'gavro'
    WHEN 'гвардейское' THEN 'sarabuz'
    WHEN 'генеральское' THEN 'ulukun'
    WHEN 'глубокий яр' THEN 'ulakli'
    WHEN 'голубинка' THEN 'foti-sala'
    WHEN 'гончарное' THEN 'varnutka'
    WHEN 'гористое' THEN 'ay-todor-bakhch'
    WHEN 'горянка' THEN 'laka'
    WHEN 'громовка' THEN 'shelen'
    WHEN 'гурзуф' THEN 'gurzuf'
    WHEN 'гъурзув' THEN 'gurzuf'
    WHEN 'гъурзув (гурзуф)' THEN 'gurzuf'
    WHEN 'дачное' THEN 'taraktas'
    WHEN 'демирджи' THEN 'demirdji'
    WHEN 'демирджи (лучистое)' THEN 'demirdji'
    WHEN 'дерекей' THEN 'derekoy'
    WHEN 'дерекей (дерекой (ялта))' THEN 'derekoy'
    WHEN 'дерекой' THEN 'derekoy'
    WHEN 'дерекой (дерекой (ялта))' THEN 'derekoy'
    WHEN 'дерекой (ялта)' THEN 'derekoy'
    WHEN 'дерменкей' THEN 'tuzlu-sheyh'
    WHEN 'дерменкей (пруды)' THEN 'tuzlu-sheyh'
    WHEN 'дерменкой' THEN 'tuzlu-sheyh'
    WHEN 'дерменкой (пруды)' THEN 'tuzlu-sheyh'
    WHEN 'джанкой' THEN 'dzhankoy'
    WHEN 'джумай-кесек' THEN 'abay-ismail'
    WHEN 'джумай-кесек (золотое поле)' THEN 'abay-ismail'
    WHEN 'джурчи' THEN 'dzhurci'
    WHEN 'джурчи (первомайское)' THEN 'dzhurci'
    WHEN 'джурчы' THEN 'dzhurci'
    WHEN 'джурчы (первомайское)' THEN 'dzhurci'
    WHEN 'доброе' THEN 'mamut-sultan'
    WHEN 'донское' THEN 'kazanli'
    WHEN 'дубки' THEN 'qurum-simf'
    WHEN 'евпатория' THEN 'kezlev'
    WHEN 'еди-кую' THEN 'yedi-kuyu'
    WHEN 'еди-кую (ленино)' THEN 'yedi-kuyu'
    WHEN 'еди-къую' THEN 'yedi-kuyu'
    WHEN 'еди-къую (ленино)' THEN 'yedi-kuyu'
    WHEN 'емельяновка' THEN 'sultan-boz'
    WHEN 'ени-кале' THEN 'yeni-kale'
    WHEN 'ени-кале (еникале (керчь))' THEN 'yeni-kale'
    WHEN 'ени-къале' THEN 'yeni-kale'
    WHEN 'ени-къале (еникале (керчь))' THEN 'yeni-kale'
    WHEN 'ени-сала' THEN 'yeni-sala'
    WHEN 'ени-сала (новополье)' THEN 'yeni-sala'
    WHEN 'еникале (керчь)' THEN 'yeni-kale'
    WHEN 'журавки' THEN 'seyt-asan'
    WHEN 'заветное' THEN 'alma-kermen'
    WHEN 'заречное' THEN 'salgir-baba'
    WHEN 'заречье' THEN 'seyit-eli'
    WHEN 'зеленогорье' THEN 'arpat'
    WHEN 'зеленое' THEN 'ulu-sala'
    WHEN 'золотое поле' THEN 'abay-ismail'
    WHEN 'зуя' THEN 'zuya'
    WHEN 'изобильное' THEN 'korbek'
    WHEN 'изюмовка' THEN 'bayras'
    WHEN 'инкерман' THEN 'inkerman'
    WHEN 'ислам-терек' THEN 'islam-terek'
    WHEN 'ислам-терек (кировское)' THEN 'islam-terek'
    WHEN 'ислям-терек' THEN 'islam-terek'
    WHEN 'ислям-терек (кировское)' THEN 'islam-terek'
    WHEN 'ички' THEN 'icki'
    WHEN 'ички (советский)' THEN 'icki'
    WHEN 'казантип' THEN 'kazantip'
    WHEN 'казантип (мысовое)' THEN 'kazantip'
    WHEN 'калай' THEN 'kalay'
    WHEN 'калай (азовское)' THEN 'kalay'
    WHEN 'календи' THEN 'kalendi'
    WHEN 'календи (подгорное)' THEN 'kalendi'
    WHEN 'каменское' THEN 'arabat'
    WHEN 'камышинка' THEN 'ciyerci'
    WHEN 'капсихор' THEN 'kapsihor'
    WHEN 'капсихор (морское)' THEN 'kapsihor'
    WHEN 'кара-кият' THEN 'seyit-eli'
    WHEN 'кара-кият (заречье)' THEN 'seyit-eli'
    WHEN 'карабай' THEN 'karabay'
    WHEN 'карабай (богатое)' THEN 'karabay'
    WHEN 'карагоз (первомайское)' THEN 'ayvazi'
    WHEN 'караджа' THEN 'olenevka'
    WHEN 'караджа (оленевка)' THEN 'olenevka'
    WHEN 'карасубазар' THEN 'karasubazar'
    WHEN 'карасубазар (белогорск)' THEN 'karasubazar'
    WHEN 'карасувбазар' THEN 'karasubazar'
    WHEN 'карач' THEN 'kuyuk-karac'
    WHEN 'карач (трудолюбово)' THEN 'kuyuk-karac'
    WHEN 'кача' THEN 'kacha'
    WHEN 'кезлев' THEN 'kezlev'
    WHEN 'кезлев (евпатория)' THEN 'kezlev'
    WHEN 'кеккоз' THEN 'kokkoz'
    WHEN 'кеккоз (соколиное)' THEN 'kokkoz'
    WHEN 'кекташ' THEN 'koktas'
    WHEN 'кекташ (синекаменка)' THEN 'koktas'
    WHEN 'кектебел' THEN 'koktebel'
    WHEN 'кектебел (коктебель)' THEN 'koktebel'
    WHEN 'кел-бурун' THEN 'altar'
    WHEN 'кел-бурун (широкое)' THEN 'altar'
    WHEN 'кербек' THEN 'korbek'
    WHEN 'кербек (изобильное)' THEN 'korbek'
    WHEN 'кербекюл' THEN 'korbek'
    WHEN 'керич' THEN 'kerch'
    WHEN 'керич (керчь)' THEN 'kerch'
    WHEN 'керменчик' THEN 'qoca-sal'
    WHEN 'керменчик (высокое)' THEN 'qoca-sal'
    WHEN 'керчь' THEN 'kerch'
    WHEN 'кизилташ (отуз)' THEN 'kiziltas-feod'
    WHEN 'кикенеиз' THEN 'kikeneiz'
    WHEN 'кикенеиз (оползневое)' THEN 'kikeneiz'
    WHEN 'кировское' THEN 'islam-terek'
    WHEN 'коз' THEN 'koz'
    WHEN 'коз (солнечная долина)' THEN 'koz'
    WHEN 'коккоз' THEN 'kokkoz'
    WHEN 'коккозь' THEN 'kokkoz'
    WHEN 'коккозь (соколиное)' THEN 'kokkoz'
    WHEN 'кокташ' THEN 'koktas'
    WHEN 'кокташ (синекаменка)' THEN 'koktas'
    WHEN 'коктебель' THEN 'koktebel'
    WHEN 'колхозное' THEN 'uzundja'
    WHEN 'кольчугино' THEN 'bulganak'
    WHEN 'корбек' THEN 'korbek'
    WHEN 'корбек (изобильное)' THEN 'korbek'
    WHEN 'корбеклы' THEN 'korbek'
    WHEN 'кореиз' THEN 'koreniz'
    WHEN 'косточковка' THEN 'kuru-ciltik'
    WHEN 'коуш' THEN 'kous'
    WHEN 'коуш (шелковичное)' THEN 'kous'
    WHEN 'красноармейское' THEN 'almaboy'
    WHEN 'красногвардейское' THEN 'kurman'
    WHEN 'красногорье' THEN 'kuyuk-karac-bil'
    WHEN 'краснокаменка' THEN 'kiziltas'
    WHEN 'краснокаменка (феодосия)' THEN 'kiziltas-feod'
    WHEN 'краснолесье' THEN 'taz-el'
    WHEN 'кудрино' THEN 'dair'
    WHEN 'куйбышево' THEN 'albat'
    WHEN 'курман-кемельчи' THEN 'kurman'
    WHEN 'курман-кемельчи (красногвардейское)' THEN 'kurman'
    WHEN 'курское' THEN 'tala'
    WHEN 'куру-узень' THEN 'kuru-uzen'
    WHEN 'куру-узень (солнечногорское)' THEN 'kuru-uzen'
    WHEN 'кутлак' THEN 'kutlak'
    WHEN 'кутлак (веселое)' THEN 'kutlak'
    WHEN 'кучук-ламбат' THEN 'kucuk-lambat'
    WHEN 'кучук-ламбат (утес)' THEN 'kucuk-lambat'
    WHEN 'кучук-озенбаш' THEN 'kucuk-ozenbas'
    WHEN 'кучук-озенбаш (многоречье)' THEN 'kucuk-ozenbas'
    WHEN 'кучук-сюйрен' THEN 'syuyren'
    WHEN 'кучук-сюйрен (малое садовое)' THEN 'syuyren'
    WHEN 'кучук-узень' THEN 'kucuk-uzen'
    WHEN 'кучук-узень (малореченское)' THEN 'kucuk-uzen'
    WHEN 'къазантип' THEN 'kazantip'
    WHEN 'къазантип (мысовое)' THEN 'kazantip'
    WHEN 'къалай' THEN 'kalay'
    WHEN 'къалай (азовское)' THEN 'kalay'
    WHEN 'къамышынкъа' THEN 'ciyerci'
    WHEN 'къамышынкъа (камышинка)' THEN 'ciyerci'
    WHEN 'къапсихор' THEN 'kapsihor'
    WHEN 'къапсихор (морское)' THEN 'kapsihor'
    WHEN 'къара-къыят' THEN 'seyit-eli'
    WHEN 'къара-къыят (заречье)' THEN 'seyit-eli'
    WHEN 'къарабай' THEN 'karabay'
    WHEN 'къарабай (богатое)' THEN 'karabay'
    WHEN 'къараджа' THEN 'olenevka'
    WHEN 'къараджа (оленевка)' THEN 'olenevka'
    WHEN 'къарасувбазар' THEN 'karasubazar'
    WHEN 'къарасувбазар (белогорск)' THEN 'karasubazar'
    WHEN 'къарач (красногорье)' THEN 'kuyuk-karac-bil'
    WHEN 'къарач (трудолюбово)' THEN 'kuyuk-karac'
    WHEN 'къача' THEN 'kacha'
    WHEN 'къача (кача)' THEN 'kacha'
    WHEN 'къоз' THEN 'koz'
    WHEN 'къоз (солнечная долина)' THEN 'koz'
    WHEN 'къоуш' THEN 'kous'
    WHEN 'къоуш (шелковичное)' THEN 'kous'
    WHEN 'къурман-кемелчи' THEN 'kurman'
    WHEN 'къурман-кемелчи (красногвардейское)' THEN 'kurman'
    WHEN 'къуру-озен' THEN 'kuru-uzen'
    WHEN 'къуру-озен (солнечногорское)' THEN 'kuru-uzen'
    WHEN 'къутлакъ' THEN 'kutlak'
    WHEN 'къутлакъ (веселое)' THEN 'kutlak'
    WHEN 'къызыл-къоба' THEN 'taz-el'
    WHEN 'къызыл-къоба (краснолесье)' THEN 'taz-el'
    WHEN 'къызылташ (краснокаменка (феодосия))' THEN 'kiziltas-feod'
    WHEN 'къызылташ (краснокаменка)' THEN 'kiziltas'
    WHEN 'къыят' THEN 'kiyat'
    WHEN 'къыят (островское)' THEN 'kiyat'
    WHEN 'кызыл-коба' THEN 'taz-el'
    WHEN 'кызыл-коба (краснолесье)' THEN 'taz-el'
    WHEN 'кызыл-сюйрен' THEN 'kuyuk-karac-bil'
    WHEN 'кызыл-сюйрен (красногорье)' THEN 'kuyuk-karac-bil'
    WHEN 'кызылташ' THEN 'kiziltas'
    WHEN 'кызылташ (краснокаменка)' THEN 'kiziltas'
    WHEN 'кыят' THEN 'kiyat'
    WHEN 'кыят (островское)' THEN 'kiyat'
    WHEN 'кючюк-ламбат' THEN 'kucuk-lambat'
    WHEN 'кючюк-ламбат (утес)' THEN 'kucuk-lambat'
    WHEN 'кючюк-озен' THEN 'kucuk-uzen'
    WHEN 'кючюк-озен (малореченское)' THEN 'kucuk-uzen'
    WHEN 'кючюк-озенбаш' THEN 'kucuk-ozenbas'
    WHEN 'кючюк-озенбаш (многоречье)' THEN 'kucuk-ozenbas'
    WHEN 'кючюк-сюйрен' THEN 'syuyren'
    WHEN 'кючюк-сюйрен (малое садовое)' THEN 'syuyren'
    WHEN 'лака' THEN 'laka'
    WHEN 'лака (горянка)' THEN 'laka'
    WHEN 'лакъа' THEN 'laka'
    WHEN 'лакъа (горянка)' THEN 'laka'
    WHEN 'ленино' THEN 'yedi-kuyu'
    WHEN 'лесниково' THEN 'stilya'
    WHEN 'лесное' THEN 'suuk-su'
    WHEN 'лозовое' THEN 'tabuldi'
    WHEN 'луговое' THEN 'cokurca'
    WHEN 'лучистое' THEN 'demirdji'
    WHEN 'майское' THEN 'ak-shora'
    WHEN 'малое садовое' THEN 'syuyren'
    WHEN 'малореченское' THEN 'kucuk-uzen'
    WHEN 'малый маяк' THEN 'biyuk-lambat'
    WHEN 'мамашай' THEN 'mamashay'
    WHEN 'мамашай (орловка)' THEN 'mamashay'
    WHEN 'мамут-султан' THEN 'mamut-sultan'
    WHEN 'мамут-султан (доброе)' THEN 'mamut-sultan'
    WHEN 'мангуш' THEN 'mangus'
    WHEN 'мангуш (прохладное)' THEN 'mangus'
    WHEN 'мангъуш' THEN 'mangus'
    WHEN 'мангъуш (прохладное)' THEN 'mangus'
    WHEN 'маркур' THEN 'markur'
    WHEN 'маркур (поляна)' THEN 'markur'
    WHEN 'массандра' THEN 'massandra'
    WHEN 'междуречье' THEN 'ay-serez'
    WHEN 'мельничное' THEN 'biyuk-karasu'
    WHEN 'михайловка' THEN 'burash'
    WHEN 'многоречье' THEN 'kucuk-ozenbas'
    WHEN 'морское' THEN 'kapsihor'
    WHEN 'мраморное' THEN 'biyuk-yankoy'
    WHEN 'мушатка' THEN 'mushkor'
    WHEN 'мушатка (санаторное)' THEN 'mushkor'
    WHEN 'мшатка' THEN 'mushkor'
    WHEN 'мшатка (санаторное)' THEN 'mushkor'
    WHEN 'мысовое' THEN 'kazantip'
    WHEN 'насипкей' THEN 'nasyb'
    WHEN 'насипкей (насыпное)' THEN 'nasyb'
    WHEN 'насыпкой' THEN 'nasyb'
    WHEN 'насыпкой (насыпное)' THEN 'nasyb'
    WHEN 'насыпное' THEN 'nasyb'
    WHEN 'нижнегорский' THEN 'seyitler'
    WHEN 'новополье' THEN 'yeni-sala'
    WHEN 'озерное' THEN 'taygan'
    WHEN 'октябрьское' THEN 'biyuk-onlar'
    WHEN 'оленевка' THEN 'olenevka'
    WHEN 'оползневое' THEN 'kikeneiz'
    WHEN 'ор-капу (перекоп)' THEN 'perekop'
    WHEN 'ор-къапу' THEN 'perekop'
    WHEN 'ор-къапу (перекоп)' THEN 'perekop'
    WHEN 'орлиное' THEN 'baydar'
    WHEN 'орловка' THEN 'mamashay'
    WHEN 'островское' THEN 'kiyat'
    WHEN 'отуз' THEN 'otuz'
    WHEN 'отуз (щебетовка)' THEN 'otuz'
    WHEN 'партенит' THEN 'partenit'
    WHEN 'партизанское' THEN 'sabla'
    WHEN 'первомайское' THEN 'dzhurci'
    WHEN 'первомайское (феодосия)' THEN 'ayvazi'
    WHEN 'перевальное' THEN 'anqara'
    WHEN 'передовое' THEN 'uykun'
    WHEN 'перекоп' THEN 'perekop'
    WHEN 'пионерское' THEN 'eski-saray'
    WHEN 'плотинное' THEN 'gavro'
    WHEN 'поворотное' THEN 'aylan'
    WHEN 'подгорное' THEN 'kalendi'
    WHEN 'поляна' THEN 'markur'
    WHEN 'почтовое' THEN 'bazarck'
    WHEN 'приветное' THEN 'uskut'
    WHEN 'приветное (кировский р-н)' THEN 'ak-muna'
    WHEN 'прохладное' THEN 'mangus'
    WHEN 'пруды' THEN 'tuzlu-sheyh'
    WHEN 'пушкино' THEN 'savat-sov'
    WHEN 'раздольное' THEN 'ak-sheyh'
    WHEN 'родниковское' THEN 'skele'
    WHEN 'россошанка' THEN 'savakta'
    WHEN 'рыбачье' THEN 'tuak'
    WHEN 'саблы' THEN 'sabla'
    WHEN 'саблы (партизанское)' THEN 'sabla'
    WHEN 'саватка' THEN 'savakta'
    WHEN 'саватка (россошанка)' THEN 'savakta'
    WHEN 'саваткъа' THEN 'savakta'
    WHEN 'саваткъа (россошанка)' THEN 'savakta'
    WHEN 'садовое' THEN 'tatar-osman'
    WHEN 'сак' THEN 'saky-village'
    WHEN 'сак (саки)' THEN 'saky-village'
    WHEN 'саки' THEN 'saky-village'
    WHEN 'сакъ' THEN 'saky-village'
    WHEN 'сакъ (саки)' THEN 'saky-village'
    WHEN 'салачик' THEN 'salacik'
    WHEN 'салачик (староселье)' THEN 'salacik'
    WHEN 'салачыкъ' THEN 'salacik'
    WHEN 'салачыкъ (староселье)' THEN 'salacik'
    WHEN 'санаторное' THEN 'mushkor'
    WHEN 'сарабуз' THEN 'sarabuz'
    WHEN 'сарабуз (гвардейское)' THEN 'sarabuz'
    WHEN 'сармаш' THEN 'sarmash'
    WHEN 'сармаш (вольное)' THEN 'sarmash'
    WHEN 'сары-су' THEN 'sari-su'
    WHEN 'сары-сув' THEN 'sari-su'
    WHEN 'сарыгел' THEN 'sary-gol'
    WHEN 'сарыгел (ближнее)' THEN 'sary-gol'
    WHEN 'сарыголь' THEN 'sary-gol'
    WHEN 'сарыголь (ближнее)' THEN 'sary-gol'
    WHEN 'сейит-асан' THEN 'seyt-asan'
    WHEN 'сейит-асан (журавки)' THEN 'seyt-asan'
    WHEN 'сейит-эли' THEN 'seyt-eli-sov'
    WHEN 'сейит-эли (урожайное)' THEN 'seyt-eli-sov'
    WHEN 'сейитлер' THEN 'seyitler'
    WHEN 'сейитлер (нижнегорский)' THEN 'seyitler'
    WHEN 'симеиз' THEN 'simeiz'
    WHEN 'синекаменка' THEN 'koktas'
    WHEN 'скалистое' THEN 'tav-badrak'
    WHEN 'скворцово' THEN 'aq-qaya-simf'
    WHEN 'скеле' THEN 'skele'
    WHEN 'скеле (родниковское)' THEN 'skele'
    WHEN 'советский' THEN 'icki'
    WHEN 'соколиное' THEN 'kokkoz'
    WHEN 'соленое озеро' THEN 'sivash-tab'
    WHEN 'солнечная долина' THEN 'koz'
    WHEN 'солнечногорское' THEN 'kuru-uzen'
    WHEN 'солхат (старый крым)' THEN 'solhat'
    WHEN 'солхат (эски къырым)' THEN 'solhat'
    WHEN 'староселье' THEN 'salacik'
    WHEN 'старый крым' THEN 'solhat'
    WHEN 'стиля' THEN 'stilya'
    WHEN 'стиля (лесниково)' THEN 'stilya'
    WHEN 'сувукъ-сув' THEN 'suuk-su'
    WHEN 'сувукъ-сув (лесное)' THEN 'suuk-su'
    WHEN 'султан-сарай' THEN 'sultan-saray'
    WHEN 'султан-сарай (ульяновка)' THEN 'sultan-saray'
    WHEN 'суук-су' THEN 'suuk-su'
    WHEN 'суук-су (лесное)' THEN 'suuk-su'
    WHEN 'счастливое' THEN 'biyuk-ozenbas'
    WHEN 'сюйрен' THEN 'biyuk-syuyren'
    WHEN 'тав-бадрак' THEN 'tav-badrak'
    WHEN 'тав-бадрак (скалистое)' THEN 'tav-badrak'
    WHEN 'тав-бадракъ' THEN 'tav-badrak'
    WHEN 'тав-бадракъ (скалистое)' THEN 'tav-badrak'
    WHEN 'тайган' THEN 'taygan'
    WHEN 'тайган (озерное)' THEN 'taygan'
    WHEN 'тайгъан' THEN 'taygan'
    WHEN 'тайгъан (озерное)' THEN 'taygan'
    WHEN 'тамгъаджы' THEN 'bayras'
    WHEN 'тамгъаджы (изюмовка)' THEN 'bayras'
    WHEN 'танковое' THEN 'biyuk-syuyren'
    WHEN 'таракташ' THEN 'taraktas'
    WHEN 'таракташ (дачное)' THEN 'taraktas'
    WHEN 'таракъташ' THEN 'taraktas'
    WHEN 'таракъташ (дачное)' THEN 'taraktas'
    WHEN 'тархан' THEN 'termen-el'
    WHEN 'тархан (вишневка)' THEN 'termen-el'
    WHEN 'татар-осман' THEN 'tatar-osman'
    WHEN 'татар-осман (садовое)' THEN 'tatar-osman'
    WHEN 'ташлы-даир' THEN 'cuyunca'
    WHEN 'ташлы-даир (янтарное)' THEN 'cuyunca'
    WHEN 'терновка' THEN 'shuli'
    WHEN 'токлук' THEN 'tokluk'
    WHEN 'токлук (богатовка)' THEN 'tokluk'
    WHEN 'токълукъ' THEN 'tokluk'
    WHEN 'токълукъ (богатовка)' THEN 'tokluk'
    WHEN 'топлы' THEN 'toply'
    WHEN 'топлы (тополевка)' THEN 'toply'
    WHEN 'топлы-кой' THEN 'tolakoy'
    WHEN 'топлы-кой (тополи)' THEN 'tolakoy'
    WHEN 'тополевка' THEN 'toply'
    WHEN 'тополи' THEN 'tolakoy'
    WHEN 'тотай' THEN 'ak-shora'
    WHEN 'тотай (майское)' THEN 'ak-shora'
    WHEN 'трудолюбово' THEN 'kuyuk-karac'
    WHEN 'туак' THEN 'tuak'
    WHEN 'туак (рыбачье)' THEN 'tuak'
    WHEN 'тувакъ' THEN 'tuak'
    WHEN 'тувакъ (рыбачье)' THEN 'tuak'
    WHEN 'узунджа' THEN 'uzundja'
    WHEN 'узунджа (колхозное)' THEN 'uzundja'
    WHEN 'улаклы' THEN 'ulakli'
    WHEN 'улаклы (глубокий яр)' THEN 'ulakli'
    WHEN 'улакълы' THEN 'ulakli'
    WHEN 'улакълы (глубокий яр)' THEN 'ulakli'
    WHEN 'улу-озен' THEN 'ulukun'
    WHEN 'улу-озен (генеральское)' THEN 'ulukun'
    WHEN 'улу-сала' THEN 'ulu-sala'
    WHEN 'улу-сала (зеленое)' THEN 'ulu-sala'
    WHEN 'улу-узень' THEN 'ulukun'
    WHEN 'улу-узень (генеральское)' THEN 'ulukun'
    WHEN 'ульяновка' THEN 'sultan-saray'
    WHEN 'уркуста' THEN 'uykun'
    WHEN 'уркуста (передовое)' THEN 'uykun'
    WHEN 'урожайное' THEN 'seyt-eli-sov'
    WHEN 'ускут' THEN 'uskut'
    WHEN 'ускут (приветное)' THEN 'uskut'
    WHEN 'ускют' THEN 'uskut'
    WHEN 'ускют (приветное)' THEN 'uskut'
    WHEN 'утес' THEN 'kucuk-lambat'
    WHEN 'уч-коз' THEN 'tala'
    WHEN 'уч-коз (курское)' THEN 'tala'
    WHEN 'фонтаны' THEN 'fontany'
    WHEN 'форос' THEN 'foros'
    WHEN 'фоти-сала' THEN 'foti-sala'
    WHEN 'фоти-сала (голубинка)' THEN 'foti-sala'
    WHEN 'фруктовое' THEN 'belbek'
    WHEN 'фуна' THEN 'demirdji'
    WHEN 'ходжа-сала' THEN 'koc-sala'
    WHEN 'чапаевка' THEN 'cherkez-tobay'
    WHEN 'черкез-тобай' THEN 'cherkez-tobay'
    WHEN 'черкез-тобай (чапаевка)' THEN 'cherkez-tobay'
    WHEN 'черноморское' THEN 'ak-mecet'
    WHEN 'черноречье' THEN 'chorgun'
    WHEN 'чистенькое (джанкой)' THEN 'biyuk-sunak'
    WHEN 'чокурча' THEN 'cokurca'
    WHEN 'чокурча (луговое)' THEN 'cokurca'
    WHEN 'чокъурча' THEN 'cokurca'
    WHEN 'чокъурча (луговое)' THEN 'cokurca'
    WHEN 'чолпан' THEN 'sultan-boz'
    WHEN 'чолпан (емельяновка)' THEN 'sultan-boz'
    WHEN 'чонгар' THEN 'sivash-tab'
    WHEN 'чонгар (соленое озеро)' THEN 'sivash-tab'
    WHEN 'чонгъар' THEN 'sivash-tab'
    WHEN 'чонгъар (соленое озеро)' THEN 'sivash-tab'
    WHEN 'чоргун' THEN 'chorgun'
    WHEN 'чоргун (черноречье)' THEN 'chorgun'
    WHEN 'чоргъун' THEN 'chorgun'
    WHEN 'чоргъун (черноречье)' THEN 'chorgun'
    WHEN 'чуфут-кале' THEN 'salacik'
    WHEN 'чуфут-къале' THEN 'salacik'
    WHEN 'шах-мурза' THEN 'ak-muna'
    WHEN 'шах-мурза (приветное (кировский р-н))' THEN 'ak-muna'
    WHEN 'шах-мырза' THEN 'ak-muna'
    WHEN 'шах-мырза (приветное (кировский р-н))' THEN 'ak-muna'
    WHEN 'шелен' THEN 'shelen'
    WHEN 'шелен (громовка)' THEN 'shelen'
    WHEN 'шелковичное' THEN 'kous'
    WHEN 'широкое' THEN 'altar'
    WHEN 'шули' THEN 'shuli'
    WHEN 'шули (терновка)' THEN 'shuli'
    WHEN 'шума' THEN 'shuma'
    WHEN 'шума (верхняя кутузовка)' THEN 'shuma'
    WHEN 'шуру' THEN 'dair'
    WHEN 'шуру (кудрино)' THEN 'dair'
    WHEN 'шюли' THEN 'shuli'
    WHEN 'шюли (терновка)' THEN 'shuli'
    WHEN 'щебетовка' THEN 'otuz'
    WHEN 'щелкино' THEN 'sari-kiz'
    WHEN 'эсен-эки' THEN 'savat-sov'
    WHEN 'эсен-эки (пушкино)' THEN 'savat-sov'
    WHEN 'эски къырым' THEN 'solhat'
    WHEN 'эски-лез' THEN 'aq-qaya-simf'
    WHEN 'эски-лез (скворцово)' THEN 'aq-qaya-simf'
    WHEN 'эски-орда' THEN 'tabuldi'
    WHEN 'эски-орда (лозовое)' THEN 'tabuldi'
    WHEN 'эски-сарай' THEN 'eski-saray'
    WHEN 'эски-сарай (пионерское)' THEN 'eski-saray'
    WHEN 'ягмурча' THEN 'fontany'
    WHEN 'ягмурча (фонтаны)' THEN 'fontany'
    WHEN 'ягъмурча' THEN 'fontany'
    WHEN 'ягъмурча (фонтаны)' THEN 'fontany'
    WHEN 'янтарное' THEN 'cuyunca'
    WHEN 'abay-ismail' THEN 'abay-ismail'
    WHEN 'ak-kaya' THEN 'ak-kaya'
    WHEN 'ak-mecet' THEN 'ak-mecet'
    WHEN 'ak-muna' THEN 'ak-muna'
    WHEN 'ak-sheyh' THEN 'ak-sheyh'
    WHEN 'ak-shora' THEN 'ak-shora'
    WHEN 'albat' THEN 'albat'
    WHEN 'albat (куйбышево)' THEN 'albat'
    WHEN 'alma-kermen' THEN 'alma-kermen'
    WHEN 'alma-kermen (заветное)' THEN 'alma-kermen'
    WHEN 'alma-tarhan' THEN 'almaboy'
    WHEN 'alma-tarhan (красноармейское)' THEN 'almaboy'
    WHEN 'almaboy' THEN 'almaboy'
    WHEN 'altar' THEN 'altar'
    WHEN 'alupka' THEN 'alupka'
    WHEN 'alupqa' THEN 'alupka'
    WHEN 'alupqa (алупка)' THEN 'alupka'
    WHEN 'anğara' THEN 'anqara'
    WHEN 'anğara (перевальное)' THEN 'anqara'
    WHEN 'anqara' THEN 'anqara'
    WHEN 'aq-meçit' THEN 'ak-mecet'
    WHEN 'aq-meçit (черноморское)' THEN 'ak-mecet'
    WHEN 'aq-qaya' THEN 'ak-kaya'
    WHEN 'aq-qaya (белая скала)' THEN 'ak-kaya'
    WHEN 'aq-qaya-simf' THEN 'aq-qaya-simf'
    WHEN 'aq-şeyh' THEN 'ak-sheyh'
    WHEN 'aq-şeyh (раздольное)' THEN 'ak-sheyh'
    WHEN 'aqtaş' THEN 'sari-kiz'
    WHEN 'aqtaş (щелкино)' THEN 'sari-kiz'
    WHEN 'arabat' THEN 'arabat'
    WHEN 'arabat (каменское)' THEN 'arabat'
    WHEN 'argin' THEN 'argin'
    WHEN 'arğın' THEN 'argin'
    WHEN 'arğın (балки)' THEN 'argin'
    WHEN 'arpat' THEN 'arpat'
    WHEN 'arpat (зеленогорье)' THEN 'arpat'
    WHEN 'autka' THEN 'autka'
    WHEN 'autqa' THEN 'autka'
    WHEN 'autqa (аутка (ялта))' THEN 'autka'
    WHEN 'ay-serez' THEN 'ay-serez'
    WHEN 'ay-serez (междуречье)' THEN 'ay-serez'
    WHEN 'ay-todor' THEN 'ay-todor-bakhch'
    WHEN 'ay-todor (гористое)' THEN 'ay-todor-bakhch'
    WHEN 'ay-todor-bakhch' THEN 'ay-todor-bakhch'
    WHEN 'ay-vasil' THEN 'ay-vasil'
    WHEN 'ay-vasil (васильевка (ялта))' THEN 'ay-vasil'
    WHEN 'ayan' THEN 'salgir-baba'
    WHEN 'ayan (заречное)' THEN 'salgir-baba'
    WHEN 'aylan' THEN 'aylan'
    WHEN 'aylanma' THEN 'aylan'
    WHEN 'aylanma (поворотное)' THEN 'aylan'
    WHEN 'ayvazi' THEN 'ayvazi'
    WHEN 'aziz' THEN 'aziz'
    WHEN 'aziz (bağçasaray)' THEN 'aziz'
    WHEN 'bağçasaray' THEN 'aziz'
    WHEN 'bağerovo' THEN 'karalar'
    WHEN 'bağerovo (багерово)' THEN 'karalar'
    WHEN 'baydar' THEN 'baydar'
    WHEN 'baydar (орлиное)' THEN 'baydar'
    WHEN 'bayras' THEN 'bayras'
    WHEN 'bazarçıq' THEN 'bazarck'
    WHEN 'bazarçıq (почтовое)' THEN 'bazarck'
    WHEN 'bazarck' THEN 'bazarck'
    WHEN 'belbek' THEN 'belbek'
    WHEN 'belbek (фруктовое)' THEN 'belbek'
    WHEN 'beş-terek' THEN 'kazanli'
    WHEN 'beş-terek (донское)' THEN 'kazanli'
    WHEN 'biya-sala' THEN 'biya-sala'
    WHEN 'biya-sala (верхоречье)' THEN 'biya-sala'
    WHEN 'biyuk-karasu' THEN 'biyuk-karasu'
    WHEN 'biyuk-lambat' THEN 'biyuk-lambat'
    WHEN 'biyuk-onlar' THEN 'biyuk-onlar'
    WHEN 'biyuk-ozenbas' THEN 'biyuk-ozenbas'
    WHEN 'biyuk-sunak' THEN 'biyuk-sunak'
    WHEN 'biyuk-syuyren' THEN 'biyuk-syuyren'
    WHEN 'biyuk-yankoy' THEN 'biyuk-yankoy'
    WHEN 'boğatır' THEN 'bogatyr'
    WHEN 'boğatır (богатырь)' THEN 'bogatyr'
    WHEN 'bogatyr' THEN 'bogatyr'
    WHEN 'botköy' THEN 'qurum-simf'
    WHEN 'botköy (дубки)' THEN 'qurum-simf'
    WHEN 'bulganak' THEN 'bulganak'
    WHEN 'bulğanaq' THEN 'bulganak'
    WHEN 'bulğanaq (кольчугино)' THEN 'bulganak'
    WHEN 'buraş' THEN 'burash'
    WHEN 'buraş (михайловка)' THEN 'burash'
    WHEN 'burash' THEN 'burash'
    WHEN 'bürlük' THEN 'biyuk-karasu'
    WHEN 'bürlük (мельничное)' THEN 'biyuk-karasu'
    WHEN 'burulca' THEN 'burulca'
    WHEN 'burulça' THEN 'burulca'
    WHEN 'burulça (ароматное)' THEN 'burulca'
    WHEN 'büyük-alqalı' THEN 'kuru-ciltik'
    WHEN 'büyük-alqalı (косточковка)' THEN 'kuru-ciltik'
    WHEN 'büyük-lambat' THEN 'biyuk-lambat'
    WHEN 'büyük-lambat (малый маяк)' THEN 'biyuk-lambat'
    WHEN 'büyük-onlar' THEN 'biyuk-onlar'
    WHEN 'büyük-onlar (октябрьское)' THEN 'biyuk-onlar'
    WHEN 'büyük-özenbaş' THEN 'biyuk-ozenbas'
    WHEN 'büyük-özenbaş (счастливое)' THEN 'biyuk-ozenbas'
    WHEN 'büyük-qaragöz' THEN 'ayvazi'
    WHEN 'büyük-qaragöz (первомайское (феодосия))' THEN 'ayvazi'
    WHEN 'büyük-sunaq' THEN 'biyuk-sunak'
    WHEN 'büyük-sunaq (чистенькое (джанкой))' THEN 'biyuk-sunak'
    WHEN 'büyük-süyren' THEN 'biyuk-syuyren'
    WHEN 'büyük-süyren (танковое)' THEN 'biyuk-syuyren'
    WHEN 'büyük-yanköy' THEN 'biyuk-yankoy'
    WHEN 'büyük-yanköy (мраморное)' THEN 'biyuk-yankoy'
    WHEN 'canköy' THEN 'dzhankoy'
    WHEN 'canköy (джанкой)' THEN 'dzhankoy'
    WHEN 'çerkez-tobay' THEN 'cherkez-tobay'
    WHEN 'çerkez-tobay (чапаевка)' THEN 'cherkez-tobay'
    WHEN 'cherkez-tobay' THEN 'cherkez-tobay'
    WHEN 'chorgun' THEN 'chorgun'
    WHEN 'ciyerci' THEN 'ciyerci'
    WHEN 'cokurca' THEN 'cokurca'
    WHEN 'çolpan' THEN 'sultan-boz'
    WHEN 'çolpan (емельяновка)' THEN 'sultan-boz'
    WHEN 'çonğar' THEN 'sivash-tab'
    WHEN 'çonğar (соленое озеро)' THEN 'sivash-tab'
    WHEN 'çoqurça' THEN 'cokurca'
    WHEN 'çoqurça (луговое)' THEN 'cokurca'
    WHEN 'çorğun' THEN 'chorgun'
    WHEN 'çorğun (черноречье)' THEN 'chorgun'
    WHEN 'çufut-qale' THEN 'salacik'
    WHEN 'cumay-kesek' THEN 'abay-ismail'
    WHEN 'cumay-kesek (золотое поле)' THEN 'abay-ismail'
    WHEN 'curçı' THEN 'dzhurci'
    WHEN 'curçı (первомайское)' THEN 'dzhurci'
    WHEN 'cuyunca' THEN 'cuyunca'
    WHEN 'dair' THEN 'dair'
    WHEN 'demirci' THEN 'demirdji'
    WHEN 'demirci (лучистое)' THEN 'demirdji'
    WHEN 'demirdji' THEN 'demirdji'
    WHEN 'derekoy' THEN 'derekoy'
    WHEN 'dereköy' THEN 'derekoy'
    WHEN 'dereköy (дерекой (ялта))' THEN 'derekoy'
    WHEN 'dermenköy' THEN 'tuzlu-sheyh'
    WHEN 'dermenköy (пруды)' THEN 'tuzlu-sheyh'
    WHEN 'dzhankoy' THEN 'dzhankoy'
    WHEN 'dzhurci' THEN 'dzhurci'
    WHEN 'esen-eki' THEN 'savat-sov'
    WHEN 'esen-eki (пушкино)' THEN 'savat-sov'
    WHEN 'eski qırım' THEN 'solhat'
    WHEN 'eski-lez' THEN 'aq-qaya-simf'
    WHEN 'eski-lez (скворцово)' THEN 'aq-qaya-simf'
    WHEN 'eski-orda' THEN 'tabuldi'
    WHEN 'eski-orda (лозовое)' THEN 'tabuldi'
    WHEN 'eski-saray' THEN 'eski-saray'
    WHEN 'eski-saray (пионерское)' THEN 'eski-saray'
    WHEN 'fontany' THEN 'fontany'
    WHEN 'foros' THEN 'foros'
    WHEN 'foros (форос)' THEN 'foros'
    WHEN 'foti-sala' THEN 'foti-sala'
    WHEN 'foti-sala (голубинка)' THEN 'foti-sala'
    WHEN 'gavro' THEN 'gavro'
    WHEN 'gavro (плотинное)' THEN 'gavro'
    WHEN 'gurzuf' THEN 'gurzuf'
    WHEN 'ğurzuv' THEN 'gurzuf'
    WHEN 'ğurzuv (гурзуф)' THEN 'gurzuf'
    WHEN 'hoca-sala' THEN 'koc-sala'
    WHEN 'hoca-sala (ходжа-сала)' THEN 'koc-sala'
    WHEN 'icki' THEN 'icki'
    WHEN 'i̇çki' THEN 'icki'
    WHEN 'i̇çki (советский)' THEN 'icki'
    WHEN 'inkerman' THEN 'inkerman'
    WHEN 'i̇nkerman' THEN 'inkerman'
    WHEN 'i̇nkerman (инкерман)' THEN 'inkerman'
    WHEN 'islam-terek' THEN 'islam-terek'
    WHEN 'i̇slâm-terek' THEN 'islam-terek'
    WHEN 'i̇slâm-terek (кировское)' THEN 'islam-terek'
    WHEN 'kacha' THEN 'kacha'
    WHEN 'kalay' THEN 'kalay'
    WHEN 'kalendi' THEN 'kalendi'
    WHEN 'kalendi (подгорное)' THEN 'kalendi'
    WHEN 'kapsihor' THEN 'kapsihor'
    WHEN 'karabay' THEN 'karabay'
    WHEN 'karalar' THEN 'karalar'
    WHEN 'karasubazar' THEN 'karasubazar'
    WHEN 'kazanli' THEN 'kazanli'
    WHEN 'kazantip' THEN 'kazantip'
    WHEN 'kerch' THEN 'kerch'
    WHEN 'keriç' THEN 'kerch'
    WHEN 'keriç (керчь)' THEN 'kerch'
    WHEN 'kermençik' THEN 'qoca-sal'
    WHEN 'kermençik (высокое)' THEN 'qoca-sal'
    WHEN 'kezlev' THEN 'kezlev'
    WHEN 'kezlev (евпатория)' THEN 'kezlev'
    WHEN 'kikeneiz' THEN 'kikeneiz'
    WHEN 'kikeneiz (оползневое)' THEN 'kikeneiz'
    WHEN 'kiyat' THEN 'kiyat'
    WHEN 'kiziltas' THEN 'kiziltas'
    WHEN 'kiziltas-feod' THEN 'kiziltas-feod'
    WHEN 'koc-sala' THEN 'koc-sala'
    WHEN 'kokkoz' THEN 'kokkoz'
    WHEN 'kökkoz' THEN 'kokkoz'
    WHEN 'kökkoz (соколиное)' THEN 'kokkoz'
    WHEN 'koktas' THEN 'koktas'
    WHEN 'köktaş' THEN 'koktas'
    WHEN 'köktaş (синекаменка)' THEN 'koktas'
    WHEN 'koktebel' THEN 'koktebel'
    WHEN 'köktebel' THEN 'koktebel'
    WHEN 'köktebel (коктебель)' THEN 'koktebel'
    WHEN 'köl-burun' THEN 'altar'
    WHEN 'köl-burun (широкое)' THEN 'altar'
    WHEN 'korbek' THEN 'korbek'
    WHEN 'körbek' THEN 'korbek'
    WHEN 'körbek (изобильное)' THEN 'korbek'
    WHEN 'körbekül' THEN 'korbek'
    WHEN 'koreiz' THEN 'koreniz'
    WHEN 'koreiz (кореиз)' THEN 'koreniz'
    WHEN 'koreniz' THEN 'koreniz'
    WHEN 'kous' THEN 'kous'
    WHEN 'koz' THEN 'koz'
    WHEN 'kucuk-lambat' THEN 'kucuk-lambat'
    WHEN 'küçük-lambat' THEN 'kucuk-lambat'
    WHEN 'küçük-lambat (утес)' THEN 'kucuk-lambat'
    WHEN 'küçük-özen' THEN 'kucuk-uzen'
    WHEN 'küçük-özen (малореченское)' THEN 'kucuk-uzen'
    WHEN 'kucuk-ozenbas' THEN 'kucuk-ozenbas'
    WHEN 'küçük-özenbaş' THEN 'kucuk-ozenbas'
    WHEN 'küçük-özenbaş (многоречье)' THEN 'kucuk-ozenbas'
    WHEN 'küçük-süyren' THEN 'syuyren'
    WHEN 'küçük-süyren (малое садовое)' THEN 'syuyren'
    WHEN 'kucuk-uzen' THEN 'kucuk-uzen'
    WHEN 'kurman' THEN 'kurman'
    WHEN 'kuru-ciltik' THEN 'kuru-ciltik'
    WHEN 'kuru-uzen' THEN 'kuru-uzen'
    WHEN 'kutlak' THEN 'kutlak'
    WHEN 'kuyuk-karac' THEN 'kuyuk-karac'
    WHEN 'kuyuk-karac-bil' THEN 'kuyuk-karac-bil'
    WHEN 'laka' THEN 'laka'
    WHEN 'laqa' THEN 'laka'
    WHEN 'laqa (горянка)' THEN 'laka'
    WHEN 'mamaşay' THEN 'mamashay'
    WHEN 'mamaşay (орловка)' THEN 'mamashay'
    WHEN 'mamashay' THEN 'mamashay'
    WHEN 'mamut-sultan' THEN 'mamut-sultan'
    WHEN 'mamut-sultan (доброе)' THEN 'mamut-sultan'
    WHEN 'mangus' THEN 'mangus'
    WHEN 'manğuş' THEN 'mangus'
    WHEN 'manğuş (прохладное)' THEN 'mangus'
    WHEN 'markur' THEN 'markur'
    WHEN 'markur (поляна)' THEN 'markur'
    WHEN 'massandra' THEN 'massandra'
    WHEN 'massandra (массандра)' THEN 'massandra'
    WHEN 'mşatka' THEN 'mushkor'
    WHEN 'mşatka (санаторное)' THEN 'mushkor'
    WHEN 'mushkor' THEN 'mushkor'
    WHEN 'nasipköy' THEN 'nasyb'
    WHEN 'nasipköy (насыпное)' THEN 'nasyb'
    WHEN 'nasyb' THEN 'nasyb'
    WHEN 'olenevka' THEN 'olenevka'
    WHEN 'or-qapu' THEN 'perekop'
    WHEN 'or-qapu (перекоп)' THEN 'perekop'
    WHEN 'otuz' THEN 'otuz'
    WHEN 'otuz (щебетовка)' THEN 'otuz'
    WHEN 'partenit' THEN 'partenit'
    WHEN 'partenit (партенит)' THEN 'partenit'
    WHEN 'perekop' THEN 'perekop'
    WHEN 'qaça' THEN 'kacha'
    WHEN 'qaça (кача)' THEN 'kacha'
    WHEN 'qalay' THEN 'kalay'
    WHEN 'qalay (азовское)' THEN 'kalay'
    WHEN 'qamışınqa' THEN 'ciyerci'
    WHEN 'qamışınqa (камышинка)' THEN 'ciyerci'
    WHEN 'qapsihor' THEN 'kapsihor'
    WHEN 'qapsihor (морское)' THEN 'kapsihor'
    WHEN 'qara-qıyat' THEN 'seyit-eli'
    WHEN 'qara-qıyat (заречье)' THEN 'seyit-eli'
    WHEN 'qarabay' THEN 'karabay'
    WHEN 'qarabay (богатое)' THEN 'karabay'
    WHEN 'qaraç (красногорье)' THEN 'kuyuk-karac-bil'
    WHEN 'qaraç (трудолюбово)' THEN 'kuyuk-karac'
    WHEN 'qaraca' THEN 'olenevka'
    WHEN 'qaraca (оленевка)' THEN 'olenevka'
    WHEN 'qarasuvbazar' THEN 'karasubazar'
    WHEN 'qarasuvbazar (белогорск)' THEN 'karasubazar'
    WHEN 'qazantip' THEN 'kazantip'
    WHEN 'qazantip (мысовое)' THEN 'kazantip'
    WHEN 'qıyat' THEN 'kiyat'
    WHEN 'qıyat (островское)' THEN 'kiyat'
    WHEN 'qızıl-qoba' THEN 'taz-el'
    WHEN 'qızıl-qoba (краснолесье)' THEN 'taz-el'
    WHEN 'qızıltaş (краснокаменка (феодосия))' THEN 'kiziltas-feod'
    WHEN 'qızıltaş (краснокаменка)' THEN 'kiziltas'
    WHEN 'qoca-sal' THEN 'qoca-sal'
    WHEN 'qouş' THEN 'kous'
    WHEN 'qouş (шелковичное)' THEN 'kous'
    WHEN 'qoz' THEN 'koz'
    WHEN 'qoz (солнечная долина)' THEN 'koz'
    WHEN 'qurman-kemelçi' THEN 'kurman'
    WHEN 'qurman-kemelçi (красногвардейское)' THEN 'kurman'
    WHEN 'quru-özen' THEN 'kuru-uzen'
    WHEN 'quru-özen (солнечногорское)' THEN 'kuru-uzen'
    WHEN 'qurum-simf' THEN 'qurum-simf'
    WHEN 'qutlaq' THEN 'kutlak'
    WHEN 'qutlaq (веселое)' THEN 'kutlak'
    WHEN 'sabla' THEN 'sabla'
    WHEN 'sablı' THEN 'sabla'
    WHEN 'sablı (партизанское)' THEN 'sabla'
    WHEN 'şah-mırza' THEN 'ak-muna'
    WHEN 'şah-mırza (приветное (кировский р-н))' THEN 'ak-muna'
    WHEN 'saky-village' THEN 'saky-village'
    WHEN 'salacik' THEN 'salacik'
    WHEN 'salaçıq' THEN 'salacik'
    WHEN 'salaçıq (староселье)' THEN 'salacik'
    WHEN 'salgir-baba' THEN 'salgir-baba'
    WHEN 'saq' THEN 'saky-village'
    WHEN 'saq (саки)' THEN 'saky-village'
    WHEN 'sarabuz' THEN 'sarabuz'
    WHEN 'sarabuz (гвардейское)' THEN 'sarabuz'
    WHEN 'sari-kiz' THEN 'sari-kiz'
    WHEN 'sari-su' THEN 'sari-su'
    WHEN 'sarı-suv' THEN 'sari-su'
    WHEN 'sarı-suv (сары-су)' THEN 'sari-su'
    WHEN 'sarıgöl' THEN 'sary-gol'
    WHEN 'sarıgöl (ближнее)' THEN 'sary-gol'
    WHEN 'sarmaş' THEN 'sarmash'
    WHEN 'sarmaş (вольное)' THEN 'sarmash'
    WHEN 'sarmash' THEN 'sarmash'
    WHEN 'sary-gol' THEN 'sary-gol'
    WHEN 'savakta' THEN 'savakta'
    WHEN 'savat-sov' THEN 'savat-sov'
    WHEN 'savatqa' THEN 'savakta'
    WHEN 'savatqa (россошанка)' THEN 'savakta'
    WHEN 'şelen' THEN 'shelen'
    WHEN 'şelen (громовка)' THEN 'shelen'
    WHEN 'seyit-asan' THEN 'seyt-asan'
    WHEN 'seyit-asan (журавки)' THEN 'seyt-asan'
    WHEN 'seyit-eli (урожайное)' THEN 'seyt-eli-sov'
    WHEN 'seyitler' THEN 'seyitler'
    WHEN 'seyitler (нижнегорский)' THEN 'seyitler'
    WHEN 'seyt-asan' THEN 'seyt-asan'
    WHEN 'seyt-eli-sov' THEN 'seyt-eli-sov'
    WHEN 'shelen' THEN 'shelen'
    WHEN 'shuli' THEN 'shuli'
    WHEN 'shuma' THEN 'shuma'
    WHEN 'simeiz' THEN 'simeiz'
    WHEN 'simeiz (симеиз)' THEN 'simeiz'
    WHEN 'sivash-tab' THEN 'sivash-tab'
    WHEN 'skele' THEN 'skele'
    WHEN 'skele (родниковское)' THEN 'skele'
    WHEN 'solhat' THEN 'solhat'
    WHEN 'solhat (eski qırım)' THEN 'solhat'
    WHEN 'stilâ' THEN 'stilya'
    WHEN 'stilâ (лесниково)' THEN 'stilya'
    WHEN 'stilya' THEN 'stilya'
    WHEN 'şüli' THEN 'shuli'
    WHEN 'şüli (терновка)' THEN 'shuli'
    WHEN 'sultan-boz' THEN 'sultan-boz'
    WHEN 'sultan-saray' THEN 'sultan-saray'
    WHEN 'sultan-saray (ульяновка)' THEN 'sultan-saray'
    WHEN 'şuma' THEN 'shuma'
    WHEN 'şuma (верхняя кутузовка)' THEN 'shuma'
    WHEN 'şuru' THEN 'dair'
    WHEN 'şuru (кудрино)' THEN 'dair'
    WHEN 'suuk-su' THEN 'suuk-su'
    WHEN 'suvuq-suv' THEN 'suuk-su'
    WHEN 'suvuq-suv (лесное)' THEN 'suuk-su'
    WHEN 'syuyren' THEN 'syuyren'
    WHEN 'tabuldi' THEN 'tabuldi'
    WHEN 'tala' THEN 'tala'
    WHEN 'tamğacı' THEN 'bayras'
    WHEN 'tamğacı (изюмовка)' THEN 'bayras'
    WHEN 'taraktas' THEN 'taraktas'
    WHEN 'taraqtaş' THEN 'taraktas'
    WHEN 'taraqtaş (дачное)' THEN 'taraktas'
    WHEN 'tarhan' THEN 'termen-el'
    WHEN 'tarhan (вишневка)' THEN 'termen-el'
    WHEN 'taşlı-dair' THEN 'cuyunca'
    WHEN 'taşlı-dair (янтарное)' THEN 'cuyunca'
    WHEN 'tatar-osman' THEN 'tatar-osman'
    WHEN 'tatar-osman (садовое)' THEN 'tatar-osman'
    WHEN 'tav-badrak' THEN 'tav-badrak'
    WHEN 'tav-badraq' THEN 'tav-badrak'
    WHEN 'tav-badraq (скалистое)' THEN 'tav-badrak'
    WHEN 'taygan' THEN 'taygan'
    WHEN 'tayğan' THEN 'taygan'
    WHEN 'tayğan (озерное)' THEN 'taygan'
    WHEN 'taz-el' THEN 'taz-el'
    WHEN 'termen-el' THEN 'termen-el'
    WHEN 'tokluk' THEN 'tokluk'
    WHEN 'tolakoy' THEN 'tolakoy'
    WHEN 'toplı' THEN 'toply'
    WHEN 'toplı (тополевка)' THEN 'toply'
    WHEN 'toplı-köy' THEN 'tolakoy'
    WHEN 'toplı-köy (тополи)' THEN 'tolakoy'
    WHEN 'toply' THEN 'toply'
    WHEN 'toqluq' THEN 'tokluk'
    WHEN 'toqluq (богатовка)' THEN 'tokluk'
    WHEN 'totay' THEN 'ak-shora'
    WHEN 'totay (майское)' THEN 'ak-shora'
    WHEN 'tuak' THEN 'tuak'
    WHEN 'tuvaq' THEN 'tuak'
    WHEN 'tuvaq (рыбачье)' THEN 'tuak'
    WHEN 'tuzlu-sheyh' THEN 'tuzlu-sheyh'
    WHEN 'üç-koz' THEN 'tala'
    WHEN 'üç-koz (курское)' THEN 'tala'
    WHEN 'ulakli' THEN 'ulakli'
    WHEN 'ulaqlı' THEN 'ulakli'
    WHEN 'ulaqlı (глубокий яр)' THEN 'ulakli'
    WHEN 'ulu-özen' THEN 'ulukun'
    WHEN 'ulu-özen (генеральское)' THEN 'ulukun'
    WHEN 'ulu-sala' THEN 'ulu-sala'
    WHEN 'ulu-sala (зеленое)' THEN 'ulu-sala'
    WHEN 'ulukun' THEN 'ulukun'
    WHEN 'urkusta' THEN 'uykun'
    WHEN 'urkusta (передовое)' THEN 'uykun'
    WHEN 'uskut' THEN 'uskut'
    WHEN 'üsküt' THEN 'uskut'
    WHEN 'üsküt (приветное)' THEN 'uskut'
    WHEN 'uykun' THEN 'uykun'
    WHEN 'uzunca' THEN 'uzundja'
    WHEN 'uzunca (колхозное)' THEN 'uzundja'
    WHEN 'uzundja' THEN 'uzundja'
    WHEN 'varnutka' THEN 'varnutka'
    WHEN 'varnutqa' THEN 'varnutka'
    WHEN 'varnutqa (гончарное)' THEN 'varnutka'
    WHEN 'voron' THEN 'voron'
    WHEN 'voron (ворон)' THEN 'voron'
    WHEN 'yağmurça' THEN 'fontany'
    WHEN 'yağmurça (фонтаны)' THEN 'fontany'
    WHEN 'yedi-kuyu' THEN 'yedi-kuyu'
    WHEN 'yedi-quyu' THEN 'yedi-kuyu'
    WHEN 'yedi-quyu (ленино)' THEN 'yedi-kuyu'
    WHEN 'yeni-kale' THEN 'yeni-kale'
    WHEN 'yeni-qale' THEN 'yeni-kale'
    WHEN 'yeni-qale (еникале (керчь))' THEN 'yeni-kale'
    WHEN 'yeni-sala' THEN 'yeni-sala'
    WHEN 'yeni-sala (новополье)' THEN 'yeni-sala'
    WHEN 'zuya' THEN 'zuya'
    WHEN 'zuya (зуя)' THEN 'zuya'
    ELSE NULL
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_village_id(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_village_id(text) TO anon, authenticated;

-- Idempotent backfill of legacy village_id values on profiles and meetings
UPDATE public.profiles
SET village_id = public.resolve_village_id(village)
WHERE (village_id IS NULL OR btrim(village_id) = '')
  AND village IS NOT NULL
  AND btrim(village) <> ''
  AND public.resolve_village_id(village) IS NOT NULL;

UPDATE public.meetings
SET village_id = public.resolve_village_id(village)
WHERE (village_id IS NULL OR btrim(village_id) = '')
  AND village IS NOT NULL
  AND btrim(village) <> ''
  AND public.resolve_village_id(village) IS NOT NULL;

-- Update anonymized village member count RPCs to include legacy village-only profiles
CREATE OR REPLACE FUNCTION public.get_village_counts()
RETURNS TABLE (village_id text, members_count integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH resolved AS (
    SELECT COALESCE(NULLIF(btrim(p.village_id), ''), public.resolve_village_id(p.village)) AS vid
    FROM public.profiles p
  )
  SELECT r.vid AS village_id, count(*)::integer AS members_count
  FROM resolved r
  WHERE r.vid IS NOT NULL
    AND r.vid <> ''
  GROUP BY r.vid;
$$;

REVOKE ALL ON FUNCTION public.get_village_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_village_counts() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_village_members_count(
  p_village_id text DEFAULT NULL,
  p_village_name text DEFAULT NULL
)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_village_id IS NOT NULL AND btrim(p_village_id) <> '' THEN (
      SELECT count(*)::integer
      FROM public.profiles p
      WHERE COALESCE(NULLIF(btrim(p.village_id), ''), public.resolve_village_id(p.village)) = btrim(p_village_id)
    )
    WHEN p_village_name IS NOT NULL AND btrim(p_village_name) <> '' THEN (
      SELECT CASE
        WHEN public.resolve_village_id(p_village_name) IS NOT NULL THEN (
          SELECT count(*)::integer
          FROM public.profiles p
          WHERE COALESCE(NULLIF(btrim(p.village_id), ''), public.resolve_village_id(p.village)) = public.resolve_village_id(p_village_name)
        )
        ELSE (
          SELECT count(*)::integer
          FROM public.profiles p
          WHERE p.village IS NOT NULL
            AND lower(btrim(p.village)) = lower(btrim(p_village_name))
        )
      END
    )
    ELSE 0
  END;
$$;

REVOKE ALL ON FUNCTION public.get_village_members_count(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_village_members_count(text, text) TO anon, authenticated;

-- 2. Strict Storage RLS guards for bucket 'fund-reports'
CREATE OR REPLACE FUNCTION public.can_upload_fund_report_object(p_name text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_segs text[];
  v_target_type text;
  v_target_id_text text;
  v_target_id uuid;
  v_filename text;
  v_is_allowed_owner boolean := false;
  v_reports_count integer := 0;
  v_objects_count integer := 0;
BEGIN
  IF v_uid IS NULL OR p_name IS NULL THEN
    RETURN false;
  END IF;

  v_segs := string_to_array(p_name, '/');
  IF array_length(v_segs, 1) IS DISTINCT FROM 4 THEN
    RETURN false;
  END IF;

  IF v_segs[1] IS DISTINCT FROM v_uid::text THEN
    RETURN false;
  END IF;

  v_target_type := v_segs[2];
  v_target_id_text := v_segs[3];
  v_filename := v_segs[4];

  IF v_target_type NOT IN ('meeting', 'help_request') THEN
    RETURN false;
  END IF;

  IF v_target_id_text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN false;
  END IF;

  IF v_filename !~ '^[0-9a-f-]+\.(jpg|jpeg|png|webp)$' THEN
    RETURN false;
  END IF;

  v_target_id := v_target_id_text::uuid;

  IF v_target_type = 'meeting' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.meetings m
      WHERE m.id = v_target_id
        AND (m.author_id = v_uid OR public.is_staff())
    ) INTO v_is_allowed_owner;
  ELSE
    SELECT EXISTS (
      SELECT 1 FROM public.help_requests hr
      WHERE hr.id = v_target_id
        AND (hr.author_id = v_uid OR public.is_staff())
    ) INTO v_is_allowed_owner;
  END IF;

  IF NOT v_is_allowed_owner THEN
    RETURN false;
  END IF;

  -- Serialize concurrent uploads for the same target fundraiser
  PERFORM pg_advisory_xact_lock(hashtext('fund_report_upload:' || v_target_type || ':' || v_target_id_text));

  SELECT count(*)::integer
    INTO v_reports_count
  FROM public.fund_photo_reports fpr
  WHERE fpr.target_type = v_target_type
    AND fpr.target_id = v_target_id;

  IF v_reports_count >= 6 THEN
    RETURN false;
  END IF;

  SELECT count(*)::integer
    INTO v_objects_count
  FROM storage.objects o
  WHERE o.bucket_id = 'fund-reports'
    AND split_part(o.name, '/', 2) = v_target_type
    AND lower(split_part(o.name, '/', 3)) = v_target_id_text
    AND o.name <> p_name;

  IF v_objects_count >= 6 THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.can_upload_fund_report_object(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_upload_fund_report_object(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_delete_fund_report_object(p_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_segs text[];
  v_target_id uuid;
BEGIN
  IF v_uid IS NULL OR p_name IS NULL THEN
    RETURN false;
  END IF;

  IF public.is_staff() THEN
    RETURN true;
  END IF;

  IF (storage.foldername(p_name))[1] = v_uid::text THEN
    RETURN true;
  END IF;

  v_segs := string_to_array(p_name, '/');
  IF array_length(v_segs, 1) IS DISTINCT FROM 4 THEN
    RETURN false;
  END IF;

  IF v_segs[2] NOT IN ('meeting', 'help_request') THEN
    RETURN false;
  END IF;

  IF v_segs[3] !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
    RETURN false;
  END IF;

  v_target_id := v_segs[3]::uuid;

  IF v_segs[2] = 'meeting' THEN
    RETURN EXISTS (
      SELECT 1 FROM public.meetings m
      WHERE m.id = v_target_id AND m.author_id = v_uid
    );
  ELSE
    RETURN EXISTS (
      SELECT 1 FROM public.help_requests hr
      WHERE hr.id = v_target_id AND hr.author_id = v_uid
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.can_delete_fund_report_object(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_delete_fund_report_object(text) TO authenticated;

DROP POLICY IF EXISTS "Users upload own fund reports" ON storage.objects;
CREATE POLICY "Users upload own fund reports"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'fund-reports'
    AND public.can_upload_fund_report_object(name)
  );

DROP POLICY IF EXISTS "Owners and staff delete fund reports" ON storage.objects;
CREATE POLICY "Owners and staff delete fund reports"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'fund-reports'
    AND public.can_delete_fund_report_object(name)
  );

-- Allow fundraiser owners (as well as report authors and staff) to remove reports before target deletion
DROP POLICY IF EXISTS "Authors and staff can delete fund photo reports" ON public.fund_photo_reports;
CREATE POLICY "Authors and staff can delete fund photo reports"
  ON public.fund_photo_reports FOR DELETE
  USING (
    auth.uid() = author_id
    OR public.is_staff()
    OR (target_type = 'meeting' AND EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = target_id AND m.author_id = auth.uid()))
    OR (target_type = 'help_request' AND EXISTS (SELECT 1 FROM public.help_requests hr WHERE hr.id = target_id AND hr.author_id = auth.uid()))
  );

-- 3. Cleanup queue for orphaned fund-reports Storage objects when a target is deleted directly in DB
-- (Supabase protects storage.objects against direct SQL DELETE inside triggers.)
CREATE TABLE IF NOT EXISTS public.fund_report_storage_cleanup_queue (
  storage_path text PRIMARY KEY,
  target_type text NOT NULL CHECK (target_type IN ('meeting', 'help_request')),
  target_id uuid NOT NULL,
  queued_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.fund_report_storage_cleanup_queue FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.fund_report_storage_cleanup_queue TO authenticated;

ALTER TABLE public.fund_report_storage_cleanup_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff can view cleanup queue" ON public.fund_report_storage_cleanup_queue;
CREATE POLICY "Staff can view cleanup queue"
  ON public.fund_report_storage_cleanup_queue FOR SELECT
  TO authenticated
  USING (public.is_staff());

DROP POLICY IF EXISTS "Staff can clear cleanup queue" ON public.fund_report_storage_cleanup_queue;
CREATE POLICY "Staff can clear cleanup queue"
  ON public.fund_report_storage_cleanup_queue FOR DELETE
  TO authenticated
  USING (public.is_staff());

CREATE OR REPLACE FUNCTION public.cleanup_fund_photo_reports_on_target_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.fund_report_storage_cleanup_queue (storage_path, target_type, target_id)
  SELECT fpr.storage_path, fpr.target_type, fpr.target_id
  FROM public.fund_photo_reports fpr
  WHERE fpr.target_type = TG_ARGV[0]
    AND fpr.target_id = OLD.id
    AND fpr.storage_path IS NOT NULL
    AND btrim(fpr.storage_path) <> ''
  ON CONFLICT (storage_path) DO NOTHING;

  DELETE FROM public.fund_photo_reports
  WHERE target_type = TG_ARGV[0]
    AND target_id = OLD.id;

  RETURN OLD;
END;
$$;

-- Self-test assertions
DO $$
BEGIN
  IF public.resolve_village_id('Ускут') IS DISTINCT FROM 'uskut' THEN
    RAISE EXCEPTION 'Self-test failed: resolve_village_id(Ускут) = %', public.resolve_village_id('Ускут');
  END IF;
  IF public.resolve_village_id('Ускут (Приветное)') IS DISTINCT FROM 'uskut' THEN
    RAISE EXCEPTION 'Self-test failed: resolve_village_id(Ускут (Приветное)) = %', public.resolve_village_id('Ускут (Приветное)');
  END IF;
  IF public.resolve_village_id('с. Ускют') IS DISTINCT FROM 'uskut' THEN
    RAISE EXCEPTION 'Self-test failed: resolve_village_id(с. Ускют) = %', public.resolve_village_id('с. Ускют');
  END IF;
  IF public.can_upload_fund_report_object('bad/path') THEN
    RAISE EXCEPTION 'Self-test failed: can_upload_fund_report_object(bad/path) returned true';
  END IF;
  IF public.can_delete_fund_report_object('bad/path') THEN
    RAISE EXCEPTION 'Self-test failed: can_delete_fund_report_object(bad/path) returned true';
  END IF;

  SET LOCAL ROLE authenticated;
  PERFORM * FROM public.get_village_counts() LIMIT 5;
  PERFORM public.get_village_members_count('uskut', NULL);
  RESET ROLE;

  SET LOCAL ROLE anon;
  PERFORM * FROM public.get_village_counts() LIMIT 5;
  PERFORM public.get_village_members_count('uskut', NULL);
  RESET ROLE;
END $$;

NOTIFY pgrst, 'reload schema';
