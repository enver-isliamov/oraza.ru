-- Bug audit fixes, complete rituals seed (12 rituals + steps), moderation/review trigger bypass,
-- subscriber count RPC, help_requests SELECT policy, notification trigger fixes, staff alerts,
-- security advisor hardening, and regenerated resolve_village_id() for all 333 cleaned villages.

-- ============================================================
-- 1. Seed all 12 rituals and missing ritual_steps (idempotent)
-- ============================================================
INSERT INTO public.rituals (id, title, title_crh, subtitle, subtitle_crh, icon, sort_order)
VALUES
  ('nikah', 'Никях', 'Nikâh', 'Мусульманское бракосочетание', 'Evlenüv merasimi', 'ring', 1),
  ('djenaze', 'Дженазе', 'Cenaze', 'Обряд погребения', 'Defin merasimi', 'users', 2),
  ('sunnat', 'Суннат той', 'Sünnet toy', 'Традиционное обрезание', 'Sünnet merasimi', 'heart', 3),
  ('beshik-toy', 'Бешик той', 'Beşik toy', 'Наречение имени и праздник колыбели', 'Ad qoyuv ve beşik merasimi', 'baby', 4),
  ('aqiqah', 'Акика', 'Aqîqa', 'Благодарственное жертвоприношение за ребёнка', 'Bala içün şükür qurbanı', 'gift', 5),
  ('memorial-dua', 'Дуа по усопшим (Къыркъ, Йыл)', 'Qırq ve Yıl duası', '7, 40 дней и годовщина памяти', '7, 40 kün ve yıl hatıra duası', 'flame', 6),
  ('kurban', 'Курбан-байрам', 'Qurban Bayramı', 'Праздник жертвоприношения', 'Qurban kesüv ve bayram', 'moon', 7),
  ('oraza-iftar', 'Ифтар и Ораза-байрам', 'İftar ve Oraza Bayramı', 'Вечернее разговение и завершение поста', 'Ağız açuv ve bayram azırlığı', 'sunset', 8),
  ('mevlid', 'Мевлид', 'Mevlid', 'Вечер памяти и благословений Пророку ﷺ', 'Peyğamberimizni ﷺ añuv aqşamı', 'book', 9),
  ('ev-duasy', 'Эв дуасы (Новоселье)', 'Ev duası', 'Освящение нового дома молитвой', 'Yañı evge hayır dua', 'home', 10),
  ('khydyrlez', 'Хыдырлез', 'Hıdırlez', 'Весенний праздник обновления и урожая', 'Baar ve bereket bayramı', 'sun', 11),
  ('derviza', 'Дервиза', 'Derviza', 'Осенний праздник урожая и единства', 'Küz ve bereket bayramı', 'wheat', 12)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.ritual_steps WHERE ritual_id = 'nikah') THEN
    INSERT INTO public.ritual_steps (ritual_id, step_order, title, title_crh, description, description_crh)
    VALUES
      ('nikah', 1, 'Сёз кесым (Помолвка)', 'Söz kesim', 'Родители жениха направляют сватов в дом невесты. Обсуждается дата свадьбы, девушке преподносится подарок — нишан.', 'Kiyevniñ ana-babası qudalarnı kelin evine yollaylar. Toy künü muzakere etile ve qızğa nişan bahşışı berile.'),
      ('nikah', 2, 'Агъыр нишан', 'Ağır nişan', 'За 2–3 недели до свадьбы семьи согласовывают все детали торжества и закрепляют договор молитвой.', 'Toydan 2–3 afta evel qorantalar toy tafsilâtlarını kelişe ve añlaşmanı dua ile pekite.'),
      ('nikah', 3, 'Ночь хны (Къына геджеси)', 'Qına gecesi', 'Тёплый семейный вечер перед свадьбой. Нанесение хной узоров символизирует достаток и благословение (берекет).', 'Toydan evelki sıcaq qoranta aqşamı. Qına yaquv — bereket ve baht timsalidir.'),
      ('nikah', 4, 'Обряд Никях', 'Nikâh merasimi', 'Имам уточняет размер махра и спрашивает взаимное согласие жениха и невесты при двух мужчинах-свидетелях (или одном мужчине и двух женщинах).', 'İmam mehrni belgiley ve şaatlarnıñ közü ögünde kiyevnen kelinniñ razılığını soray.'),
      ('nikah', 5, 'Свадебное застолье (Той ашы)', 'Toy aşı', 'Общий стол с традиционными блюдами (плов, сарма, янтык, чебуреки), поздравления и дуа за новую семью.', 'Ananeviy toy sofrası, hayırlavlar ve yañı qoranta içün cemaat duası.');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.ritual_steps WHERE ritual_id = 'djenaze') THEN
    INSERT INTO public.ritual_steps (ritual_id, step_order, title, title_crh, description, description_crh)
    VALUES
      ('djenaze', 1, 'Подготовка (Олюмлик)', 'Ölümlik', 'Заблаговременная подготовка необходимых вещей и оповещение имама и близких.', 'Kerekli şeylerni azırlav ve imamnen yaqınlarğa haber berüv.'),
      ('djenaze', 2, 'Извещение о смерти', 'Ölüm haberi', 'Бережное оповещение родственников, соседей и общины села.', 'Soy-soplarğa, qomşularğa ve cemaatqa acı haberni bildirmektir.'),
      ('djenaze', 3, 'Обмывание покойного (Гъусуль)', 'Merhumnı yuvuv', 'Выполняется знающими мужчинами (для мужчины) или женщинами (для женщины) с соблюдением всех норм.', 'Merhumnı qaidelerge riayet etip, mahsus adamlar yuvay.'),
      ('djenaze', 4, 'Облачение в кафан (Кефен)', 'Kefen', 'Белая натуральная ткань: три полотна для мужчины, пять — для женщины.', 'Merhumnı beyaz bezge saralar: aqaylarnı üç, qadınlarnı beş parça.'),
      ('djenaze', 5, 'Дженазе-намаз', 'Cenaze namazı', 'Коллективный поминальный намаз стоя (4 такбира, без поясных и земных поклонов).', 'Definden evel cemaat ile ayaq üstü qılınğan mahsus namaz.'),
      ('djenaze', 6, 'Погребение и дуа', 'Defin ve dua', 'Покойного кладут на правый бок лицом в сторону Киблы; после захоронения читают дуа и талькин.', 'Merhumnı yüzü Qıblağa baqacaq şekilde defin eteler ve dua oquylar.');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.ritual_steps WHERE ritual_id = 'sunnat') THEN
    INSERT INTO public.ritual_steps (ritual_id, step_order, title, title_crh, description, description_crh)
    VALUES
      ('sunnat', 1, 'Выбор специалиста и даты', 'Sünnetçi ve kün saylav', 'Семья заранее выбирает опытного врача/суннетчи и удобный день, чтобы ребёнок спокойно восстановился.', 'Qoranta tecribeli hekimni (sünnetçini) ve uyğun künni evelden saylay.'),
      ('sunnat', 2, 'Чтение дуа', 'Hayır dua', 'Перед началом обряда и после него родители и близкие желают мальчику крепкого здоровья и благой судьбы.', 'Merasimden evel ve soñra oğlanğa sağ-selâmetlik ve yahşı taqdir tilene.'),
      ('sunnat', 3, 'Обряд Суннат', 'Sünnet merasimi', 'Проводится с соблюдением всех медицинских и гигиенических требований.', 'Bütün tibbiy ve gigiyena qaidelerine riayet etip keçirile.'),
      ('sunnat', 4, 'Праздничное застолье', 'Toy sofrası', 'Подарки мальчику, тёплые поздравления семье и общее угощение.', 'Oğlanğa bahşışlar, qorantağa hayırlav ve ananeviy sofra.');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.ritual_steps WHERE ritual_id = 'beshik-toy') THEN
    INSERT INTO public.ritual_steps (ritual_id, step_order, title, title_crh, description, description_crh)
    VALUES
      ('beshik-toy', 1, 'Азан и наречение имени (Ад къоюв)', 'Ezan ve ad qoyuv', 'Имам или старший в роду читает азан в правое ухо и камат в левое ухо младенца, произнося выбранное благое имя.', 'İmam ya da ulu ağa balanıñ oñ qulağına ezan, sol qulağına qamet oqup adını ayta.'),
      ('beshik-toy', 2, 'Укладывание в колыбель (Бешик)', 'Beşikke qoyuv', 'Старшие женщины семьи с добрыми пожеланиями готовят колыбель и пеленают малыша.', 'Qorantadaki ulu qadınlar yahşı tiliklernen beşikni azırlay ve balanı qoyalar.'),
      ('beshik-toy', 3, 'Семейное чаепитие и дуа', 'Qoranta sofrası ve dua', 'Родные собираются за столом, читают дуа о долгой и светлой жизни ребёнка.', 'Aqrabalar sofra başına toplanıp balağa bereketli ömür tileyler.');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.ritual_steps WHERE ritual_id = 'aqiqah') THEN
    INSERT INTO public.ritual_steps (ritual_id, step_order, title, title_crh, description, description_crh)
    VALUES
      ('aqiqah', 1, 'Срок проведения', 'Vaqıt saylav', 'По Сунне желательно провести на 7-й, 14-й или 21-й день после рождения (либо в любое удобное время позже).', 'Sünnetke köre 7-nci, 14-ünci ya da 21-inci künü yapılsa yahşıdır.'),
      ('aqiqah', 2, 'Намерение и закалывание', 'Niyet ve qurban kesüv', 'За мальчика приносят в жертву двух баранов, за девочку — одного (по возможности семьи).', 'Oğlan içün eki, qız içün bir qoy kesile (imkânğa köre).'),
      ('aqiqah', 3, 'Угощение и садака', 'Sadaka ve sofra', 'Часть мяса раздают нуждающимся, из остальной готовят угощение для родных и соседей.', 'Etniñ bir qısmı muhtaclarğa tarqatıla, qalğanından sofra azırlana.');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.ritual_steps WHERE ritual_id = 'memorial-dua') THEN
    INSERT INTO public.ritual_steps (ritual_id, step_order, title, title_crh, description, description_crh)
    VALUES
      ('memorial-dua', 1, 'Сбор родных и соседей', 'Cemaat toplanuvı', 'Семья скромно приглашает близких, соседей и имама для совместного чтения Корана и дуа.', 'Qoranta imam, soy-soplar ve qomşularnı Quran ve dua oqumaq içün davet ete.'),
      ('memorial-dua', 2, 'Чтение Корана (Хатм / Ясин)', 'Quran tilâveti', 'Читаются суры Корана (чаще Ясин, аль-Мульк, Фатиха, Ихляс), награда от чтения посвящается душе усопшего.', 'Quran sureleri oqulıp, savabı merhumnıñ ruhuna bağışlana.'),
      ('memorial-dua', 3, 'Коллективная дуа (Багъышлама)', 'Bağışlama duası', 'Имам произносит дуа о прощении грехов и мире для души усопшего и всех предков.', 'İmam merhumnıñ ve bütün ecdatlarnıñ ruhuna rahmet dua ete.'),
      ('memorial-dua', 4, 'Скромное угощение (Эльва / Хайырат)', 'Hayır sofrası', 'По традиции готовят халву (эльва), чай и простые блюда; главное — искренность и милостыня, а не пышность.', 'Ananege köre elva, çay ve sade yemekler berile; esas maqsat — dua ve hayır.');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.ritual_steps WHERE ritual_id = 'kurban') THEN
    INSERT INTO public.ritual_steps (ritual_id, step_order, title, title_crh, description, description_crh)
    VALUES
      ('kurban', 1, 'Праздничный намаз (Байрам намазы)', 'Bayram namazı', 'Утром мужчины совершают праздничный коллективный намаз в мечети, звучат такбиры ташрик.', 'Sabâ camide cemaat ile bayram namazı qılına ve tekbirler aytıla.'),
      ('kurban', 2, 'Обряд жертвоприношения', 'Qurban kesüv', 'Выполняется после байрам-намаза в течение трёх дней праздника с произнесением имени Аллаха.', 'Bayram namazından soñ üç kün içinde Allah adı ile yerine ketirile.'),
      ('kurban', 3, 'Деление мяса на три части', 'Etni üçke bölüşüv', 'По Сунне одну треть раздают нуждающимся, вторую — родным и соседям, третью оставляют семье.', 'Bir qısmı muhtaclarğa, bir qısmı qomşu-soylarğa, bir qısmı qorantağa qaldırıla.'),
      ('kurban', 4, 'Навещание старших (Байрамлашув)', 'Bayramlaşuv', 'Младшие посещают родителей и пожилых родственников, целуют руку (эль опюв) и просят благословения.', 'Yaşlar ana-baba ve qartlarnı ziyaret etip ellerini öpe ve hayır dua ala.');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.ritual_steps WHERE ritual_id = 'oraza-iftar') THEN
    INSERT INTO public.ritual_steps (ritual_id, step_order, title, title_crh, description, description_crh)
    VALUES
      ('oraza-iftar', 1, 'Подготовка стола до Магриба', 'Aqşamdan evel sofra', 'По Сунне ставят финики и воду, приглашают родных, друзей и нуждающихся.', 'Hurma ve suv qoyula, yaqınlar ve muhtaclar davet etile.'),
      ('oraza-iftar', 2, 'Разговение и дуа', 'Ağız açuv ve dua', 'С наступлением азана Магриб произносят дуа и разговляются фиником или водой.', 'Aqşam ezanınen dua oqulıp, hurma ya da suv ile oraza açıla.'),
      ('oraza-iftar', 3, 'Выплата фитр-садака', 'Fıtır sadakası', 'Выплачивается до праздничного намаза Ораза-байрам за каждого члена семьи.', 'Bayram namazından evel er bir qoranta azası içün berile.'),
      ('oraza-iftar', 4, 'Байрам-намаз и визиты к старшим', 'Bayram namazı ve ziyaret', 'Утренний намаз, поздравления соседей, подарки детям и праздничный стол.', 'Bayram namazı, qomşularnı hayırlav ve balalarğa quvanç.');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.ritual_steps WHERE ritual_id = 'mevlid') THEN
    INSERT INTO public.ritual_steps (ritual_id, step_order, title, title_crh, description, description_crh)
    VALUES
      ('mevlid', 1, 'Сбор в доме или мечети', 'Evde ya da camide toplanuv', 'Семья или сельская община приглашает гостей для чтения Мевлида и благих наставлений.', 'Qoranta ya da köy cemaatı Mevlid oqumaq içün toplanıp salaavat aytalar.'),
      ('mevlid', 2, 'Чтение Корана и Мевлида', 'Quran ve Mevlid oquv', 'Читаются аяты Корана, строки о жизни Пророка Мухаммада ﷺ и салаваты.', 'Quran ayetleri, Mevlid beyitleri ve salâvatlar oqula.'),
      ('mevlid', 3, 'Общая дуа и угощение', 'Dua ve sofra', 'Благодарственная дуа за мир и единство, затем тёплое угощение (шербет, плов, сладости).', 'Birlik ve barışıq duası, soñra şerbet ve tatlı sofra.');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.ritual_steps WHERE ritual_id = 'ev-duasy') THEN
    INSERT INTO public.ritual_steps (ritual_id, step_order, title, title_crh, description, description_crh)
    VALUES
      ('ev-duasy', 1, 'Подготовка и уборка нового дома', 'Ev temizligi', 'Перед приглашением гостей приводят дом в чистоту и накрывают тёплый семейный стол.', 'Musafirlerden evel ev temizlene ve sofra azırlana.'),
      ('ev-duasy', 2, 'Чтение Корана и азана (по желанию)', 'Quran tilâveti', 'Приглашённый имам или старший читает суры Корана и просит берекета и мира для жильцов.', 'İmam ya da ulu ağa Quran oqup evge bereket ve tınçlıq tiley.'),
      ('ev-duasy', 3, 'Угощение соседей и родных', 'Qomşu ve soy sofrası', 'Знакомство с соседями и благодарность за помощь при переезде и строительстве.', 'Qomşularnen tanışuv ve köçüvde yardım etkenlerge teşekkür.');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.ritual_steps WHERE ritual_id = 'khydyrlez') THEN
    INSERT INTO public.ritual_steps (ritual_id, step_order, title, title_crh, description, description_crh)
    VALUES
      ('khydyrlez', 1, 'Подготовка дома и кухни', 'Ev ve aş azırlığı', 'Генеральная уборка дома, выпечка традиционных калакаев и подготовка угощений на выезд.', 'Ev temizligi, qalaqay pişirüv ve bayram sofrası azırlığı.'),
      ('khydyrlez', 2, 'Встреча сёл и семейный выезд', 'Köydeşler körüşüvi', 'Общий выезд на природу, игры, народные песни и традиционная борьба куреш.', 'Tabiatqa çıquv, oyunlar, yırlar ve küreş yarışları.'),
      ('khydyrlez', 3, 'Благодарность и добрые пожелания', 'Bereket duası', 'Пожелания мира, доброго урожая и здоровья всему народу.', 'Tınçlıq, bol bereket ve sağlıq tilikleri.');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.ritual_steps WHERE ritual_id = 'derviza') THEN
    INSERT INTO public.ritual_steps (ritual_id, step_order, title, title_crh, description, description_crh)
    VALUES
      ('derviza', 1, 'Осеннее очищение и благодарность', 'Şükür ve azırlıq', 'Семьи приводят в порядок дворы и сады, благодарят Всевышнего за собранный урожай.', 'Qorantalar azbarlarını temizlep, alınğan bereket içün şükür eteler.'),
      ('derviza', 2, 'Ярмарка и общая трапеза', 'Köz bayramı sofrası', 'Выставки ремёсел, угощение осенними плодами, пирогами с тыквой (къабакъ) и пловом.', 'Zenaat sergileri, qabaqlı köbete ve aş sofrası.'),
      ('derviza', 3, 'Наставления детям и память предков', 'Nesiller bağı', 'Старшие рассказывают молодёжи об истории села и учат бережному отношению к земле.', 'Qartlar yaşlarğa köy tarihını añlatıp topraqqa ürmetni ögrete.');
  END IF;
END $$;

-- ============================================================
-- 2. Fix guard_community_master_moderation() and guard_master_review()
--    Allow postgres / supabase_admin / service_role via session_user
--    (NOT current_user, because SECURITY DEFINER switches current_user).
-- ============================================================
CREATE OR REPLACE FUNCTION public.guard_community_master_moderation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_privileged boolean :=
    public.is_staff()
    OR session_user IN ('postgres', 'supabase_admin')
    OR current_setting('request.jwt.claim.role', true) = 'service_role';
  v_count integer := 0;
BEGIN
  -- Allow internal nested aggregate sync triggers without resetting moderation status
  IF TG_OP = 'UPDATE'
     AND pg_trigger_depth() > 1
     AND current_setting('oraza.sync_master_aggregates', true) = 'on'
     AND NEW.author_id IS NOT DISTINCT FROM OLD.author_id
     AND NEW.title IS NOT DISTINCT FROM OLD.title
     AND NEW.category IS NOT DISTINCT FROM OLD.category
     AND NEW.city IS NOT DISTINCT FROM OLD.city
     AND NEW.village_id IS NOT DISTINCT FROM OLD.village_id
     AND NEW.description IS NOT DISTINCT FROM OLD.description
     AND NEW.price_hint IS NOT DISTINCT FROM OLD.price_hint
     AND NEW.contact_phone IS NOT DISTINCT FROM OLD.contact_phone
     AND NEW.telegram_handle IS NOT DISTINCT FROM OLD.telegram_handle
     AND NEW.website_url IS NOT DISTINCT FROM OLD.website_url
     AND NEW.ritual_tags IS NOT DISTINCT FROM OLD.ritual_tags
     AND NEW.status IS NOT DISTINCT FROM OLD.status
     AND NEW.is_verified IS NOT DISTINCT FROM OLD.is_verified
     AND NEW.halal_verified IS NOT DISTINCT FROM OLD.halal_verified
     AND NEW.is_featured IS NOT DISTINCT FROM OLD.is_featured
     AND NEW.verification_note IS NOT DISTINCT FROM OLD.verification_note
     AND NEW.verified_by IS NOT DISTINCT FROM OLD.verified_by
     AND NEW.verified_at IS NOT DISTINCT FROM OLD.verified_at THEN
    RETURN NEW;
  END IF;

  NEW.updated_at := now();

  IF TG_OP = 'INSERT' THEN
    IF NOT v_is_privileged THEN
      IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
      END IF;
      NEW.author_id := auth.uid();
      IF NEW.is_verified OR NEW.halal_verified OR NEW.is_featured OR NEW.status <> 'pending' THEN
        NEW.is_verified := false;
        NEW.halal_verified := false;
        NEW.is_featured := false;
        NEW.status := 'pending';
      END IF;
      NEW.verification_note := NULL;
      NEW.verified_by := NULL;
      NEW.verified_at := NULL;
      NEW.rating_avg := 0;
      NEW.reviews_count := 0;
      NEW.photos_count := 0;

      PERFORM pg_advisory_xact_lock(hashtext('community_master_limit:' || auth.uid()::text));
      SELECT count(*)::integer INTO v_count
      FROM public.community_masters cm
      WHERE cm.author_id = auth.uid()
        AND cm.status IN ('pending', 'approved');
      IF v_count >= 5 THEN
        RAISE EXCEPTION 'Maximum 5 active or pending master listings allowed per account'
          USING ERRCODE = '22023';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE guard
  IF NOT v_is_privileged THEN
    IF NEW.is_verified IS DISTINCT FROM OLD.is_verified
       OR NEW.halal_verified IS DISTINCT FROM OLD.halal_verified
       OR NEW.is_featured IS DISTINCT FROM OLD.is_featured
       OR NEW.verified_by IS DISTINCT FROM OLD.verified_by
       OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
       OR NEW.verification_note IS DISTINCT FROM OLD.verification_note
       OR NEW.rating_avg IS DISTINCT FROM OLD.rating_avg
       OR NEW.reviews_count IS DISTINCT FROM OLD.reviews_count
       OR NEW.photos_count IS DISTINCT FROM OLD.photos_count
       OR (NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'pending')
       OR NEW.author_id IS DISTINCT FROM OLD.author_id THEN
      RAISE EXCEPTION 'Forbidden: only staff may modify moderation, verification, or aggregate fields'
        USING ERRCODE = '42501';
    END IF;

    -- Editing an approved or rejected card sends it back to moderation and resets verification
    IF OLD.status IN ('approved', 'rejected') THEN
      NEW.status := 'pending';
      NEW.is_verified := false;
      NEW.halal_verified := false;
      NEW.is_featured := false;
      NEW.verified_by := NULL;
      NEW.verified_at := NULL;
      NEW.verification_note := NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_master_review()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_privileged boolean :=
    public.is_staff()
    OR session_user IN ('postgres', 'supabase_admin')
    OR current_setting('request.jwt.claim.role', true) = 'service_role';
  v_master_author_id uuid;
  v_master_status text;
BEGIN
  SELECT cm.author_id, cm.status
    INTO v_master_author_id, v_master_status
  FROM public.community_masters cm
  WHERE cm.id = NEW.master_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Master listing not found' USING ERRCODE = 'P0002';
  END IF;

  NEW.updated_at := now();

  IF TG_OP = 'INSERT' THEN
    IF v_master_status IS DISTINCT FROM 'approved' THEN
      RAISE EXCEPTION 'Reviews can only be submitted for approved masters'
        USING ERRCODE = '22023';
    END IF;

    IF NOT v_is_privileged THEN
      IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
      END IF;
      NEW.author_id := auth.uid();
      NEW.status := 'pending';
      NEW.moderator_note := NULL;
      NEW.moderated_by := NULL;
      NEW.moderated_at := NULL;
    END IF;

    -- Self-review ban applies to everyone including staff
    IF v_master_author_id IS NOT NULL AND v_master_author_id = NEW.author_id THEN
      RAISE EXCEPTION 'Forbidden: master owner cannot review own listing'
        USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
  END IF;

  -- UPDATE guard
  IF NOT v_is_privileged THEN
    IF NEW.master_id IS DISTINCT FROM OLD.master_id
       OR NEW.author_id IS DISTINCT FROM OLD.author_id
       OR NEW.moderator_note IS DISTINCT FROM OLD.moderator_note
       OR NEW.moderated_by IS DISTINCT FROM OLD.moderated_by
       OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
       OR (NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'pending') THEN
      RAISE EXCEPTION 'Forbidden: only staff may modify review moderation fields'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.status IN ('approved', 'rejected')
       AND (NEW.rating IS DISTINCT FROM OLD.rating OR NEW.comment IS DISTINCT FROM OLD.comment) THEN
      NEW.status := 'pending';
      NEW.moderator_note := NULL;
      NEW.moderated_by := NULL;
      NEW.moderated_at := NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ============================================================
-- 3. Fix meetings_with_stats subscriber count under security_invoker
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_meeting_subscribers_count(p_meeting_id uuid)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(DISTINCT user_id)
  FROM public.meeting_subscriptions
  WHERE meeting_id = p_meeting_id;
$$;

REVOKE ALL ON FUNCTION public.get_meeting_subscribers_count(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_meeting_subscribers_count(uuid) TO anon, authenticated;

DROP VIEW IF EXISTS public.meetings_with_stats;
CREATE VIEW public.meetings_with_stats
WITH (security_invoker = on) AS
SELECT
  m.id,
  m.author_id,
  m.village,
  m.village_crh,
  m.organizer,
  m.location,
  m.meeting_date,
  m.meeting_time,
  m.description,
  m.fund_purpose,
  m.fund_goal,
  m.fund_current,
  m.status,
  m.created_at,
  m.organizer_phone,
  m.organizer_email,
  m.fund_cloudtips_url,
  m.fund_instructions,
  m.cover_image_url,
  m.is_public,
  m.village_id,
  m.fund_verified,
  m.fund_verified_by,
  m.fund_verified_at,
  m.fund_verification_note,
  COUNT(DISTINCT ma.user_id) AS attendees_count,
  public.get_meeting_subscribers_count(m.id) AS subscribers_count,
  CASE
    WHEN m.fund_goal IS NOT NULL AND m.fund_goal > 0::numeric
      THEN ROUND((COALESCE(m.fund_current, 0::numeric) / m.fund_goal::numeric) * 100::numeric)::integer
    ELSE NULL::integer
  END AS fund_progress,
  (SELECT COUNT(*)::integer FROM public.fund_photo_reports fpr WHERE fpr.target_type = 'meeting'::text AND fpr.target_id = m.id) AS photo_reports_count,
  public.is_verified_organizer(m.author_id) AS organizer_verified
FROM public.meetings m
LEFT JOIN public.meeting_attendees ma ON ma.meeting_id = m.id
GROUP BY m.id;

GRANT SELECT ON public.meetings_with_stats TO anon, authenticated;

-- ============================================================
-- 4. Allow public/donors to view completed help_requests (and photo reports)
-- ============================================================
DROP POLICY IF EXISTS "Help requests are viewable by everyone" ON public.help_requests;
CREATE POLICY "Help requests are viewable by everyone"
  ON public.help_requests FOR SELECT
  USING (status IN ('active', 'completed') OR auth.uid() = author_id OR public.is_staff());

-- ============================================================
-- 5. Fix notification triggers (links, self-exclusion, deduplication)
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_help_author()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_notifications (user_id, type, title, body, link)
  SELECT hr.author_id,
         'help_response',
         'Новый отклик на ваше обращение',
         'Кто-то откликнулся на вашу просьбу о помощи',
         '/yardym/' || NEW.request_id
  FROM public.help_requests hr
  WHERE hr.id = NEW.request_id
    AND hr.author_id IS NOT NULL
    AND hr.author_id IS DISTINCT FROM NEW.user_id;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_help_request_author()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  req record;
  responder_name text;
BEGIN
  SELECT id, author_id, title INTO req
  FROM public.help_requests
  WHERE id = NEW.request_id;

  IF req.author_id IS NULL OR req.author_id IS NOT DISTINCT FROM NEW.user_id THEN
    RETURN NEW;
  END IF;

  SELECT name INTO responder_name FROM public.profiles WHERE id = NEW.user_id;

  INSERT INTO public.user_notifications (user_id, type, title, body, link)
  VALUES (
    req.author_id,
    'help_response',
    'Новый отклик на ваше обращение',
    COALESCE(NULLIF(btrim(responder_name), ''), 'Пользователь') || ' откликнулся на: «' || COALESCE(req.title, '') || '»',
    '/yardym/' || NEW.request_id
  );
  RETURN NEW;
END;
$$;

-- Deduplicate and attach a single canonical notification trigger on help_responses
-- (clean migration runs start with on_help_response from 20260327_init.sql;
-- live DB also had trg_notify_help_response)
DROP TRIGGER IF EXISTS on_help_response ON public.help_responses;
DROP TRIGGER IF EXISTS trg_notify_help_response ON public.help_responses;
CREATE TRIGGER trg_notify_help_response
  AFTER INSERT ON public.help_responses
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_help_request_author();

CREATE OR REPLACE FUNCTION public.notify_meeting_subscribers()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  notif_type text;
  notif_title text;
  notif_body text;
BEGIN
  IF OLD.meeting_time IS DISTINCT FROM NEW.meeting_time AND NEW.meeting_time IS NOT NULL THEN
    notif_type  := 'meeting_date_set';
    notif_title := 'Дата встречи подтверждена: ' || COALESCE(NEW.village, '');
    notif_body  := 'Встреча состоится ' ||
                   to_char(NEW.meeting_date, 'DD.MM.YYYY') || ' в ' ||
                   to_char(NEW.meeting_time, 'HH24:MI');
  ELSIF OLD.meeting_date IS DISTINCT FROM NEW.meeting_date
     OR OLD.location IS DISTINCT FROM NEW.location
     OR OLD.description IS DISTINCT FROM NEW.description THEN
    notif_type  := 'meeting_update';
    notif_title := 'Обновление встречи: ' || COALESCE(NEW.village, '');
    notif_body  := 'Организатор обновил информацию.';
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO public.user_notifications (user_id, type, title, body, link)
  SELECT DISTINCT subs.user_id, notif_type, notif_title, notif_body, '/meetings/' || NEW.id
  FROM (
    SELECT user_id FROM public.meeting_subscriptions WHERE meeting_id = NEW.id
    UNION
    SELECT user_id FROM public.meeting_attendees WHERE meeting_id = NEW.id
  ) AS subs
  WHERE subs.user_id IS NOT NULL
    AND (NEW.author_id IS NULL OR subs.user_id <> NEW.author_id);

  RETURN NEW;
END;
$$;

-- Comment notification functions (triggers attached conditionally if comment tables exist)
CREATE OR REPLACE FUNCTION public.notify_comment_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  parent_author_id uuid;
  notification_title text;
  target_link text;
BEGIN
  IF NEW.parent_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'help_request_comments' THEN
    SELECT author_id INTO parent_author_id FROM public.help_request_comments WHERE id = NEW.parent_id;
    target_link := '/yardym/' || NEW.request_id;
    notification_title := 'Новый ответ на ваш комментарий в Ярдым';
  ELSIF TG_TABLE_NAME = 'meeting_comments' THEN
    SELECT author_id INTO parent_author_id FROM public.meeting_comments WHERE id = NEW.parent_id;
    target_link := '/meetings/' || NEW.meeting_id;
    notification_title := 'Новый ответ на ваш комментарий к встрече';
  ELSE
    RETURN NEW;
  END IF;

  IF parent_author_id IS NOT NULL AND parent_author_id IS DISTINCT FROM NEW.author_id THEN
    INSERT INTO public.user_notifications (user_id, type, title, body, link)
    VALUES (
      parent_author_id,
      'comment_reply',
      notification_title,
      substring(COALESCE(NEW.content, '') FROM 1 FOR 100),
      target_link
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_mentions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_link text;
  notification_title text;
BEGIN
  IF TG_TABLE_NAME = 'help_request_comments' THEN
    target_link := '/yardym/' || NEW.request_id;
    notification_title := 'Вас упомянули в обсуждении Ярдым';
  ELSIF TG_TABLE_NAME = 'meeting_comments' THEN
    target_link := '/meetings/' || NEW.meeting_id;
    notification_title := 'Вас упомянули в обсуждении встречи';
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO public.user_notifications (user_id, type, title, body, link)
  SELECT DISTINCT p.id, 'mention', notification_title, substring(COALESCE(NEW.content, '') FROM 1 FOR 100), target_link
  FROM regexp_matches(COALESCE(NEW.content, ''), '@([a-zA-Z0-9_]+)', 'g') AS m(arr)
  JOIN public.profiles p ON lower(p.username) = lower(m.arr[1])
  WHERE p.id IS DISTINCT FROM NEW.author_id;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_thread_author_on_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_author_id uuid;
  v_title text;
  v_link text;
  v_type text;
BEGIN
  IF NEW.parent_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'help_request_comments' THEN
    SELECT author_id INTO v_author_id FROM public.help_requests WHERE id = NEW.request_id;
    v_title := 'Новый комментарий к вашему обращению в Ярдым';
    v_link := '/yardym/' || NEW.request_id;
    v_type := 'help_response';
  ELSIF TG_TABLE_NAME = 'meeting_comments' THEN
    SELECT author_id INTO v_author_id FROM public.meetings WHERE id = NEW.meeting_id;
    v_title := 'Новый комментарий к вашей встрече';
    v_link := '/meetings/' || NEW.meeting_id;
    v_type := 'meeting_update';
  ELSE
    RETURN NEW;
  END IF;

  IF v_author_id IS NOT NULL AND v_author_id IS DISTINCT FROM NEW.author_id THEN
    INSERT INTO public.user_notifications (user_id, type, title, body, link)
    VALUES (
      v_author_id,
      v_type,
      v_title,
      substring(COALESCE(NEW.content, '') FROM 1 FOR 100),
      v_link
    );
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.help_request_comments') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS on_help_comment_reply ON public.help_request_comments;
    CREATE TRIGGER on_help_comment_reply
      AFTER INSERT ON public.help_request_comments
      FOR EACH ROW EXECUTE FUNCTION public.notify_comment_reply();

    DROP TRIGGER IF EXISTS on_help_comment_mention ON public.help_request_comments;
    CREATE TRIGGER on_help_comment_mention
      AFTER INSERT ON public.help_request_comments
      FOR EACH ROW EXECUTE FUNCTION public.notify_mentions();

    DROP TRIGGER IF EXISTS on_help_comment_notify_author ON public.help_request_comments;
    CREATE TRIGGER on_help_comment_notify_author
      AFTER INSERT ON public.help_request_comments
      FOR EACH ROW EXECUTE FUNCTION public.notify_thread_author_on_comment();
  END IF;

  IF to_regclass('public.meeting_comments') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS on_meeting_comment_reply ON public.meeting_comments;
    CREATE TRIGGER on_meeting_comment_reply
      AFTER INSERT ON public.meeting_comments
      FOR EACH ROW EXECUTE FUNCTION public.notify_comment_reply();

    DROP TRIGGER IF EXISTS on_meeting_comment_mention ON public.meeting_comments;
    CREATE TRIGGER on_meeting_comment_mention
      AFTER INSERT ON public.meeting_comments
      FOR EACH ROW EXECUTE FUNCTION public.notify_mentions();

    DROP TRIGGER IF EXISTS on_meeting_comment_notify_author ON public.meeting_comments;
    CREATE TRIGGER on_meeting_comment_notify_author
      AFTER INSERT ON public.meeting_comments
      FOR EACH ROW EXECUTE FUNCTION public.notify_thread_author_on_comment();
  END IF;
END $$;

-- ============================================================
-- 6. Staff alerts & help_requests active/pending limit
-- ============================================================
CREATE OR REPLACE FUNCTION public.alert_staff_on_master_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'pending'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'pending') THEN
    PERFORM public.notify_staff_event(
      'Новая заявка мастера',
      left(COALESCE(NEW.title, 'Мастер') || ' — ' || COALESCE(NEW.city, ''), 200),
      '/admin',
      NEW.author_id
    );
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.community_masters') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS on_community_master_pending_alert ON public.community_masters;
    CREATE TRIGGER on_community_master_pending_alert
      AFTER INSERT OR UPDATE OF status ON public.community_masters
      FOR EACH ROW
      EXECUTE FUNCTION public.alert_staff_on_master_insert();
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.alert_staff_on_help_request_fund()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(btrim(NEW.cloudtips_url), '') <> ''
     AND NOT COALESCE(NEW.fund_verified, false)
     AND (TG_OP = 'INSERT' OR NEW.cloudtips_url IS DISTINCT FROM OLD.cloudtips_url) THEN
    PERFORM public.notify_staff_event(
      'Сбор в Ярдым на проверку',
      left(COALESCE(NEW.title, 'Обращение') || ' (' || COALESCE(NEW.location, '') || ')', 200),
      '/admin',
      NEW.author_id
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_help_request_fund_staff_alert ON public.help_requests;
CREATE TRIGGER on_help_request_fund_staff_alert
  AFTER INSERT OR UPDATE OF cloudtips_url ON public.help_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.alert_staff_on_help_request_fund();

CREATE OR REPLACE FUNCTION public.check_help_request_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (
    SELECT COUNT(*)
    FROM public.help_requests
    WHERE author_id = NEW.author_id
      AND status IN ('active', 'pending')
  ) >= 3 THEN
    RAISE EXCEPTION 'Вы не можете иметь более 3 активных обращений одновременно.'
      USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;

-- ============================================================
-- 7. Security advisor hardening (revokes & search_path)
-- ============================================================
DO $$
DECLARE
  v_fn text;
BEGIN
  IF to_regclass('public.prayer_reminder_settings') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.prayer_reminder_settings FROM PUBLIC, anon';
  END IF;

  IF to_regprocedure('public.update_push_subscription_timestamp()') IS NOT NULL THEN
    EXECUTE 'ALTER FUNCTION public.update_push_subscription_timestamp() SET search_path = public';
  END IF;

  FOREACH v_fn IN ARRAY ARRAY[
    'public.notify_help_author()',
    'public.notify_help_request_author()',
    'public.notify_meeting_subscribers()',
    'public.notify_comment_reply()',
    'public.notify_mentions()',
    'public.notify_thread_author_on_comment()',
    'public.guard_community_master_moderation()',
    'public.guard_master_review()',
    'public.alert_staff_on_master_insert()',
    'public.alert_staff_on_help_request_fund()',
    'public.check_help_request_limit()',
    'public.update_push_subscription_timestamp()'
  ]
  LOOP
    IF to_regprocedure(v_fn) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
    END IF;
  END LOOP;

  IF to_regprocedure('public.update_user_badges(uuid)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.update_user_badges(uuid) FROM PUBLIC, anon, authenticated';
  END IF;
END $$;

-- ============================================================
-- 8. Regenerate resolve_village_id(text) for all 333 cleaned villages
-- ============================================================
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
              replace(
                replace(raw_village, 'Ё', 'е'),
                'ё', 'е'
              ),
              'İ', 'i'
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
    '^(с\.|село|пгт\.?|г\.|город|пос\.|поселок|кой|koy|köy|къой)\s+',
    ''
  );
  v_norm := btrim(v_norm);

  IF v_norm = '' THEN
    RETURN NULL;
  END IF;

  RETURN CASE v_norm
    WHEN 'абрикосовка' THEN 'kir-abrikos'
    WHEN 'абрикосово' THEN 'cur-abrikos'
    WHEN 'авел' THEN 'saq-krymskoe'
    WHEN 'авел (крымское)' THEN 'saq-krymskoe'
    WHEN 'авель' THEN 'saq-krymskoe'
    WHEN 'авель (крымское)' THEN 'saq-krymskoe'
    WHEN 'авлу' THEN 'dzh-medved'
    WHEN 'авлу (медведевка)' THEN 'dzh-medved'
    WHEN 'агай' THEN 'aqs-botan'
    WHEN 'агай (ботаническое)' THEN 'aqs-botan'
    WHEN 'агъай' THEN 'aqs-botan'
    WHEN 'агъай (ботаническое)' THEN 'aqs-botan'
    WHEN 'аджи-булат' THEN 'bakh-uglovoe'
    WHEN 'аджи-булат (угловое)' THEN 'bakh-uglovoe'
    WHEN 'аджи-кал' THEN 'simf-chisten'
    WHEN 'аджи-кал (чистенькое)' THEN 'simf-chisten'
    WHEN 'аджы-булат' THEN 'bakh-uglovoe'
    WHEN 'аджы-булат (угловое)' THEN 'bakh-uglovoe'
    WHEN 'аджы-къал' THEN 'simf-chisten'
    WHEN 'аджы-къал (чистенькое)' THEN 'simf-chisten'
    WHEN 'азберди' THEN 'bakh-plodov'
    WHEN 'азберди (плодовое)' THEN 'bakh-plodov'
    WHEN 'азек' THEN 'bakh-zhelez'
    WHEN 'азек (железнодорожное)' THEN 'bakh-zhelez'
    WHEN 'азиз' THEN 'aziz'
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
    WHEN 'ай-тодор (гористое)' THEN 'ay-todor-bakhch'
    WHEN 'айбар' THEN 'cur-voykov'
    WHEN 'айбар (войково)' THEN 'cur-voykov'
    WHEN 'айгъыр-аджы' THEN 'cur-abrikos'
    WHEN 'айгъыр-аджы (абрикосово)' THEN 'cur-abrikos'
    WHEN 'айгыр-аджи' THEN 'cur-abrikos'
    WHEN 'айгыр-аджи (абрикосово)' THEN 'cur-abrikos'
    WHEN 'айланма' THEN 'aylan'
    WHEN 'айланма (поворотное)' THEN 'aylan'
    WHEN 'айлянма' THEN 'aylan'
    WHEN 'айлянма (поворотное)' THEN 'aylan'
    WHEN 'ак-кая' THEN 'ak-kaya'
    WHEN 'ак-кая (белая скала)' THEN 'ak-kaya'
    WHEN 'ак-коз' THEN 'saq-ak-koz'
    WHEN 'ак-коз (митяево)' THEN 'saq-ak-koz'
    WHEN 'ак-кую-битак' THEN 'cur-gvardey'
    WHEN 'ак-кую-битак (гвардейское (перв.))' THEN 'cur-gvardey'
    WHEN 'ак-мечеть' THEN 'ak-mecet'
    WHEN 'ак-мечеть (черноморское)' THEN 'ak-mecet'
    WHEN 'ак-чора' THEN 'cur-pravda'
    WHEN 'ак-чора (правда)' THEN 'cur-pravda'
    WHEN 'ак-шейх' THEN 'ak-sheyh'
    WHEN 'ак-шейх (раздольное)' THEN 'ak-sheyh'
    WHEN 'аккоз' THEN 'len-gornost'
    WHEN 'аккоз (лен.)' THEN 'len-gornost'
    WHEN 'акташ' THEN 'sari-kiz'
    WHEN 'акташ (щелкино)' THEN 'sari-kiz'
    WHEN 'акъ-кез' THEN 'saq-ak-koz'
    WHEN 'акъ-кез (митяево)' THEN 'saq-ak-koz'
    WHEN 'акъ-къая' THEN 'ak-kaya'
    WHEN 'акъ-къая (белая скала)' THEN 'ak-kaya'
    WHEN 'акъ-къую-битакъ' THEN 'cur-gvardey'
    WHEN 'акъ-къую-битакъ (гвардейское (перв.))' THEN 'cur-gvardey'
    WHEN 'акъ-мечит' THEN 'ak-mecet'
    WHEN 'акъ-мечит (черноморское)' THEN 'ak-mecet'
    WHEN 'акъ-чора' THEN 'cur-pravda'
    WHEN 'акъ-чора (правда)' THEN 'cur-pravda'
    WHEN 'акъ-шейх' THEN 'ak-sheyh'
    WHEN 'акъ-шейх (раздольное)' THEN 'ak-sheyh'
    WHEN 'акъкез' THEN 'len-gornost'
    WHEN 'акъкез (горностаевка)' THEN 'len-gornost'
    WHEN 'акъташ' THEN 'sari-kiz'
    WHEN 'акъташ (щелкино)' THEN 'sari-kiz'
    WHEN 'алатай' THEN 'kur-amurskoe'
    WHEN 'алатай (амурское)' THEN 'kur-amurskoe'
    WHEN 'албат' THEN 'albat'
    WHEN 'албат (куйбышево)' THEN 'albat'
    WHEN 'алексеевка' THEN 'cur-aleksey'
    WHEN 'алма-кермен' THEN 'alma-kermen'
    WHEN 'алма-кермен (заветное)' THEN 'alma-kermen'
    WHEN 'алма-тамак' THEN 'bakh-peschan'
    WHEN 'алма-тамак (песчаное)' THEN 'bakh-peschan'
    WHEN 'алма-тамакъ' THEN 'bakh-peschan'
    WHEN 'алма-тамакъ (песчаное)' THEN 'bakh-peschan'
    WHEN 'алма-тархан' THEN 'almaboy'
    WHEN 'алма-тархан (красноармейское)' THEN 'almaboy'
    WHEN 'алупка' THEN 'alupka'
    WHEN 'алупка (алупка)' THEN 'alupka'
    WHEN 'алупкъа' THEN 'alupka'
    WHEN 'алупкъа (алупка)' THEN 'alupka'
    WHEN 'альма-кермен' THEN 'alma-kermen'
    WHEN 'альма-кермен (заветное)' THEN 'alma-kermen'
    WHEN 'альма-тархан' THEN 'almaboy'
    WHEN 'альма-тархан (красноармейское)' THEN 'almaboy'
    WHEN 'амурское' THEN 'kur-amurskoe'
    WHEN 'ангара' THEN 'anqara'
    WHEN 'ангара (перевальное)' THEN 'anqara'
    WHEN 'ангъара' THEN 'anqara'
    WHEN 'ангъара (перевальное)' THEN 'anqara'
    WHEN 'андреевка' THEN 'nyz-zhelyab'
    WHEN 'андреевка (сейитлер)' THEN 'nyz-zhelyab'
    WHEN 'арабат' THEN 'arabat'
    WHEN 'арабат (каменское)' THEN 'arabat'
    WHEN 'аргин' THEN 'argin'
    WHEN 'аргин (балки)' THEN 'argin'
    WHEN 'аргъын' THEN 'argin'
    WHEN 'аргъын (балки)' THEN 'argin'
    WHEN 'арма-эли' THEN 'len-bataln'
    WHEN 'арма-эли (батальное)' THEN 'len-bataln'
    WHEN 'аромат' THEN 'bakh-aromat'
    WHEN 'ароматное' THEN 'burulca'
    WHEN 'арпат' THEN 'arpat'
    WHEN 'арпат (зеленогорье)' THEN 'arpat'
    WHEN 'артемовка' THEN 'aqm-artem'
    WHEN 'астанин' THEN 'len-ostan'
    WHEN 'астанин (останино)' THEN 'len-ostan'
    WHEN 'аутка' THEN 'autka'
    WHEN 'аутка (аутка (ялта))' THEN 'autka'
    WHEN 'аутка (ялта)' THEN 'autka'
    WHEN 'ауткъа' THEN 'autka'
    WHEN 'ауткъа (аутка (ялта))' THEN 'autka'
    WHEN 'ашагъы-отуз' THEN 'feo-kurort'
    WHEN 'ашагъы-отуз (курортное (феод.))' THEN 'feo-kurort'
    WHEN 'аян' THEN 'salgir-baba'
    WHEN 'аян (заречное)' THEN 'salgir-baba'
    WHEN 'багайлы' THEN 'saq-frunze'
    WHEN 'багайлы (фрунзе)' THEN 'saq-frunze'
    WHEN 'багерово' THEN 'karalar'
    WHEN 'багерово (багерово)' THEN 'karalar'
    WHEN 'багъайлы' THEN 'saq-frunze'
    WHEN 'багъайлы (фрунзе)' THEN 'saq-frunze'
    WHEN 'багъерово' THEN 'karalar'
    WHEN 'багъерово (багерово)' THEN 'karalar'
    WHEN 'бадана' THEN 'simf-perovo'
    WHEN 'бадана (перово)' THEN 'simf-perovo'
    WHEN 'базарчик' THEN 'bazarck'
    WHEN 'базарчик (почтовое)' THEN 'bazarck'
    WHEN 'базарчыкъ' THEN 'bazarck'
    WHEN 'базарчыкъ (почтовое)' THEN 'bazarck'
    WHEN 'байдар' THEN 'baydar'
    WHEN 'байдар (орлиное)' THEN 'baydar'
    WHEN 'бакал' THEN 'aqs-slavnoe'
    WHEN 'бакал (славное)' THEN 'aqs-slavnoe'
    WHEN 'бакал-коса' THEN 'aqs-stereg'
    WHEN 'бакал-коса (стерегущее)' THEN 'aqs-stereg'
    WHEN 'баксы' THEN 'len-glazov'
    WHEN 'баксы (глазовка)' THEN 'len-glazov'
    WHEN 'бакъал' THEN 'aqs-slavnoe'
    WHEN 'бакъал (славное)' THEN 'aqs-slavnoe'
    WHEN 'бакъал-къоса' THEN 'aqs-stereg'
    WHEN 'бакъал-къоса (стерегущее)' THEN 'aqs-stereg'
    WHEN 'бакъсы' THEN 'len-glazov'
    WHEN 'бакъсы (глазовка)' THEN 'len-glazov'
    WHEN 'балки' THEN 'argin'
    WHEN 'балла' THEN 'aqm-medved'
    WHEN 'балла (медведево)' THEN 'aqm-medved'
    WHEN 'барын' THEN 'dzh-staln'
    WHEN 'барын (стальное)' THEN 'dzh-staln'
    WHEN 'батальное' THEN 'len-bataln'
    WHEN 'бахчисарай' THEN 'aziz'
    WHEN 'баят' THEN 'aqm-daln'
    WHEN 'баят (далекое)' THEN 'aqm-daln'
    WHEN 'белая скала' THEN 'ak-kaya'
    WHEN 'белбек' THEN 'belbek'
    WHEN 'белбек (фруктовое)' THEN 'belbek'
    WHEN 'белогорск' THEN 'karasubazar'
    WHEN 'бельбек' THEN 'belbek'
    WHEN 'бельбек (фруктовое)' THEN 'belbek'
    WHEN 'береговое' THEN 'feo-beregov'
    WHEN 'береговое (феод.)' THEN 'feo-beregov'
    WHEN 'березовка' THEN 'aqs-berez'
    WHEN 'беш-терек' THEN 'kazanli'
    WHEN 'беш-терек (донское)' THEN 'kazanli'
    WHEN 'бешуй-эли' THEN 'cur-stahan'
    WHEN 'бешуй-эли (стахановка)' THEN 'cur-stahan'
    WHEN 'бешуйли' THEN 'kur-pyatihat'
    WHEN 'бешуйли (пятихатка)' THEN 'kur-pyatihat'
    WHEN 'бешюй-эли' THEN 'cur-stahan'
    WHEN 'бешюй-эли (стахановка)' THEN 'cur-stahan'
    WHEN 'бешюйли' THEN 'kur-pyatihat'
    WHEN 'бешюйли (пятихатка)' THEN 'kur-pyatihat'
    WHEN 'биюк-алкалы (косточковка)' THEN 'kuru-ciltik'
    WHEN 'биюк-алкалы (яркое)' THEN 'dzh-yark'
    WHEN 'биюк-асс' THEN 'aqs-orlovka'
    WHEN 'биюк-асс (орловка (раздольн.))' THEN 'aqs-orlovka'
    WHEN 'биюк-бузав' THEN 'cur-susan'
    WHEN 'биюк-бузав (сусанино)' THEN 'cur-susan'
    WHEN 'биюк-кият' THEN 'orq-ilyinka'
    WHEN 'биюк-кият (ильинка)' THEN 'orq-ilyinka'
    WHEN 'биюк-кой (курм.)' THEN 'kur-petrovka'
    WHEN 'биюк-кой (чкалово)' THEN 'nyz-chkalovo'
    WHEN 'биюк-ламбат' THEN 'biyuk-lambat'
    WHEN 'биюк-ламбат (малый маяк)' THEN 'biyuk-lambat'
    WHEN 'биюк-мускомья' THEN 'altar'
    WHEN 'биюк-мускомья (широкое)' THEN 'altar'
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
    WHEN 'богай' THEN 'saq-suvorovskoe'
    WHEN 'богай (суворовское)' THEN 'saq-suvorovskoe'
    WHEN 'богатовка' THEN 'tokluk'
    WHEN 'богатое' THEN 'karabay'
    WHEN 'богатырь' THEN 'bogatyr'
    WHEN 'богатырь (богатырь)' THEN 'bogatyr'
    WHEN 'богъай' THEN 'saq-suvorovskoe'
    WHEN 'богъай (суворовское)' THEN 'saq-suvorovskoe'
    WHEN 'богъатыр' THEN 'bogatyr'
    WHEN 'богъатыр (богатырь)' THEN 'bogatyr'
    WHEN 'ботаническое' THEN 'aqs-botan'
    WHEN 'боткей' THEN 'qurum-simf'
    WHEN 'боткей (дубки)' THEN 'qurum-simf'
    WHEN 'боткой' THEN 'qurum-simf'
    WHEN 'боткой (дубки)' THEN 'qurum-simf'
    WHEN 'братское' THEN 'orq-bratskoe'
    WHEN 'булганак' THEN 'bulganak'
    WHEN 'булганак (кольчугино)' THEN 'bulganak'
    WHEN 'булгъанакъ' THEN 'bulganak'
    WHEN 'булгъанакъ (кольчугино)' THEN 'bulganak'
    WHEN 'бураш' THEN 'burash'
    WHEN 'бураш (михайловка)' THEN 'burash'
    WHEN 'бурлюк (вилино)' THEN 'bakh-vilino'
    WHEN 'бурлюк (мельничное)' THEN 'biyuk-karasu'
    WHEN 'бурлюк (черн.)' THEN 'aqm-lens'
    WHEN 'бурулча' THEN 'burulca'
    WHEN 'бурулча (ароматное)' THEN 'burulca'
    WHEN 'бурульча' THEN 'burulca'
    WHEN 'бурульча (ароматное)' THEN 'burulca'
    WHEN 'бурундук' THEN 'bil-krinich'
    WHEN 'бурундук (криничное)' THEN 'bil-krinich'
    WHEN 'бурундукъ' THEN 'bil-krinich'
    WHEN 'бурундукъ (криничное)' THEN 'bil-krinich'
    WHEN 'бюрлюк (ленское)' THEN 'aqm-lens'
    WHEN 'бюрлюк (мельничное)' THEN 'biyuk-karasu'
    WHEN 'бююк-алкъалы (косточковка)' THEN 'kuru-ciltik'
    WHEN 'бююк-алкъалы (яркое)' THEN 'dzh-yark'
    WHEN 'бююк-асс' THEN 'aqs-orlovka'
    WHEN 'бююк-асс (орловка (раздольн.))' THEN 'aqs-orlovka'
    WHEN 'бююк-бузав' THEN 'cur-susan'
    WHEN 'бююк-бузав (сусанино)' THEN 'cur-susan'
    WHEN 'бююк-кой' THEN 'nyz-chkalovo'
    WHEN 'бююк-кой (чкалово)' THEN 'nyz-chkalovo'
    WHEN 'бююк-къарагез' THEN 'ayvazi'
    WHEN 'бююк-къарагез (первомайское (кир.))' THEN 'ayvazi'
    WHEN 'бююк-къыят' THEN 'orq-ilyinka'
    WHEN 'бююк-къыят (ильинка)' THEN 'orq-ilyinka'
    WHEN 'бююк-ламбат' THEN 'biyuk-lambat'
    WHEN 'бююк-ламбат (малый маяк)' THEN 'biyuk-lambat'
    WHEN 'бююк-мускомия' THEN 'altar'
    WHEN 'бююк-мускомия (широкое)' THEN 'altar'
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
    WHEN 'васильевка' THEN 'ay-vasil'
    WHEN 'васильевка (ялта)' THEN 'ay-vasil'
    WHEN 'верхняя кутузовка' THEN 'shuma'
    WHEN 'верхоречье' THEN 'biya-sala'
    WHEN 'веселовка' THEN 'saq-veselovka'
    WHEN 'веселое' THEN 'kutlak'
    WHEN 'вилино' THEN 'bakh-vilino'
    WHEN 'витим' THEN 'bakh-aromat'
    WHEN 'витим (аромат)' THEN 'bakh-aromat'
    WHEN 'вишневка (красн.)' THEN 'orq-vishnevka'
    WHEN 'водопойное' THEN 'aqm-vodo'
    WHEN 'воинка' THEN 'orq-voyinka'
    WHEN 'воинка (воинка)' THEN 'orq-voyinka'
    WHEN 'войинка' THEN 'orq-voyinka'
    WHEN 'войинка (воинка)' THEN 'orq-voyinka'
    WHEN 'войково (керчь)' THEN 'len-voykovo'
    WHEN 'волошино' THEN 'orq-volosh'
    WHEN 'волошино (волошино)' THEN 'orq-volosh'
    WHEN 'вольное' THEN 'sarmash'
    WHEN 'воробьево' THEN 'saq-vorobyevo'
    WHEN 'ворон' THEN 'voron'
    WHEN 'ворон (ворон)' THEN 'voron'
    WHEN 'восход' THEN 'kur-voshod'
    WHEN 'высокое' THEN 'qoca-sal'
    WHEN 'гавро' THEN 'gavro'
    WHEN 'гавро (плотинное)' THEN 'gavro'
    WHEN 'гвардейское (перв.)' THEN 'cur-gvardey'
    WHEN 'генеральское' THEN 'ulukun'
    WHEN 'глазовка' THEN 'len-glazov'
    WHEN 'глубокий яр' THEN 'ulakli'
    WHEN 'голубинка' THEN 'foti-sala'
    WHEN 'гончарное' THEN 'varnutka'
    WHEN 'гористое' THEN 'ay-todor-bakhch'
    WHEN 'горностаевка' THEN 'len-gornost'
    WHEN 'горянка' THEN 'laka'
    WHEN 'гришино' THEN 'cur-grishin'
    WHEN 'громовка' THEN 'shelen'
    WHEN 'гурзуф' THEN 'gurzuf'
    WHEN 'гурзуф (гурзуф)' THEN 'gurzuf'
    WHEN 'гъурзув' THEN 'gurzuf'
    WHEN 'гъурзув (гурзуф)' THEN 'gurzuf'
    WHEN 'далекое' THEN 'aqm-daln'
    WHEN 'дальние камыши' THEN 'feo-primor'
    WHEN 'дальние камыши (приморский)' THEN 'feo-primor'
    WHEN 'дачное' THEN 'taraktas'
    WHEN 'демирджи' THEN 'demirdji'
    WHEN 'демирджи (лучистое)' THEN 'demirdji'
    WHEN 'дере-сал' THEN 'len-chistop'
    WHEN 'дере-сал (чистополье)' THEN 'len-chistop'
    WHEN 'дерекей' THEN 'derekoy'
    WHEN 'дерекей (дерекой (ялта))' THEN 'derekoy'
    WHEN 'дерекой' THEN 'derekoy'
    WHEN 'дерекой (дерекой (ялта))' THEN 'derekoy'
    WHEN 'дерекой (ялта)' THEN 'derekoy'
    WHEN 'дерменкей' THEN 'tuzlu-sheyh'
    WHEN 'дерменкей (пруды)' THEN 'tuzlu-sheyh'
    WHEN 'дерменкой' THEN 'tuzlu-sheyh'
    WHEN 'дерменкой (пруды)' THEN 'tuzlu-sheyh'
    WHEN 'джадра-шейх-эли' THEN 'dzh-loba'
    WHEN 'джадра-шейх-эли (лобаново)' THEN 'dzh-loba'
    WHEN 'джайлав' THEN 'aqm-sev'
    WHEN 'джайлав (северное)' THEN 'aqm-sev'
    WHEN 'джан-баба' THEN 'aqm-maryino'
    WHEN 'джан-баба (марьино)' THEN 'aqm-maryino'
    WHEN 'джангара' THEN 'orq-suvorov'
    WHEN 'джангара (суворово)' THEN 'orq-suvorov'
    WHEN 'джангъара' THEN 'orq-suvorov'
    WHEN 'джангъара (суворово)' THEN 'orq-suvorov'
    WHEN 'джанкой' THEN 'dzhankoy'
    WHEN 'джанкой (джанкой)' THEN 'dzhankoy'
    WHEN 'джемчужина къырыма' THEN 'kir-zhemch'
    WHEN 'джемчужина къырыма (жемчужина крыма)' THEN 'kir-zhemch'
    WHEN 'джумай-кесек' THEN 'abay-ismail'
    WHEN 'джумай-кесек (золотое поле)' THEN 'abay-ismail'
    WHEN 'джурчи' THEN 'dzhurci'
    WHEN 'джурчи (первомайское)' THEN 'dzhurci'
    WHEN 'джурчы' THEN 'dzhurci'
    WHEN 'джурчы (первомайское)' THEN 'dzhurci'
    WHEN 'дмитровка' THEN 'sov-dmitrov'
    WHEN 'доброе' THEN 'mamut-sultan'
    WHEN 'долинное' THEN 'bakh-dolin'
    WHEN 'донское' THEN 'kazanli'
    WHEN 'донузлав' THEN 'kezlev-mirny'
    WHEN 'донузлав (мирный)' THEN 'kezlev-mirny'
    WHEN 'донузлав-кыпчак' THEN 'aqm-krasnoy'
    WHEN 'донузлав-кыпчак (красноярское)' THEN 'aqm-krasnoy'
    WHEN 'донъузлав' THEN 'kezlev-mirny'
    WHEN 'донъузлав (мирный)' THEN 'kezlev-mirny'
    WHEN 'донъузлав-къыпчакъ' THEN 'aqm-krasnoy'
    WHEN 'донъузлав-къыпчакъ (красноярское)' THEN 'aqm-krasnoy'
    WHEN 'дрофино' THEN 'nyz-drofino'
    WHEN 'дрофино (дрофино)' THEN 'nyz-drofino'
    WHEN 'дубки' THEN 'qurum-simf'
    WHEN 'дулдур' THEN 'nyz-zorkino'
    WHEN 'дулдур (зоркино)' THEN 'nyz-zorkino'
    WHEN 'евпатория' THEN 'kezlev'
    WHEN 'еди-кую' THEN 'yedi-kuyu'
    WHEN 'еди-кую (ленино)' THEN 'yedi-kuyu'
    WHEN 'еди-кую-семисотка' THEN 'len-semisot'
    WHEN 'еди-кую-семисотка (семисотка)' THEN 'len-semisot'
    WHEN 'еди-къую' THEN 'yedi-kuyu'
    WHEN 'еди-къую (ленино)' THEN 'yedi-kuyu'
    WHEN 'емельяновка' THEN 'sultan-boz'
    WHEN 'ени-кале' THEN 'yeni-kale'
    WHEN 'ени-кале (еникале (керчь))' THEN 'yeni-kale'
    WHEN 'ени-къале' THEN 'yeni-kale'
    WHEN 'ени-къале (еникале (керчь))' THEN 'yeni-kale'
    WHEN 'ени-сала' THEN 'yeni-sala'
    WHEN 'ени-сала (новополье)' THEN 'yeni-sala'
    WHEN 'еникале' THEN 'yeni-kale'
    WHEN 'еникале (керчь)' THEN 'yeni-kale'
    WHEN 'железнодорожное' THEN 'bakh-zhelez'
    WHEN 'желябовка' THEN 'nyz-zhelyab'
    WHEN 'жемчужина крыма' THEN 'kir-zhemch'
    WHEN 'жемчужина крыма (жемчужина крыма)' THEN 'kir-zhemch'
    WHEN 'журавки' THEN 'seyt-asan'
    WHEN 'завет-ленинский' THEN 'dzh-zavet'
    WHEN 'заветное (лен.)' THEN 'len-zavetn'
    WHEN 'заветное (сов.)' THEN 'sov-zavet'
    WHEN 'заланкей' THEN 'bakh-holmov'
    WHEN 'заланкей (холмовка)' THEN 'bakh-holmov'
    WHEN 'заланкой' THEN 'bakh-holmov'
    WHEN 'заланкой (холмовка)' THEN 'bakh-holmov'
    WHEN 'заозерное' THEN 'kezlev-zaozer'
    WHEN 'заречное' THEN 'salgir-baba'
    WHEN 'заречье' THEN 'seyit-eli'
    WHEN 'зеленогорье' THEN 'arpat'
    WHEN 'зеленое' THEN 'ulu-sala'
    WHEN 'земляничное' THEN 'bil-zemlyan'
    WHEN 'зерновое' THEN 'saq-zerno'
    WHEN 'зимино' THEN 'aqs-zimino'
    WHEN 'золотое поле' THEN 'abay-ismail'
    WHEN 'зоркино' THEN 'nyz-zorkino'
    WHEN 'зуя' THEN 'zuya'
    WHEN 'зуя (зуя)' THEN 'zuya'
    WHEN 'ивановка' THEN 'saq-kyzyl-yar'
    WHEN 'изобильное' THEN 'korbek'
    WHEN 'изюмовка' THEN 'bayras'
    WHEN 'ильинка' THEN 'orq-ilyinka'
    WHEN 'ильичево' THEN 'sov-ilich'
    WHEN 'ильичево (сов.)' THEN 'sov-ilich'
    WHEN 'инкерман' THEN 'inkerman'
    WHEN 'инкерман (инкерман)' THEN 'inkerman'
    WHEN 'ислам-терек' THEN 'islam-terek'
    WHEN 'ислам-терек (кировское)' THEN 'islam-terek'
    WHEN 'ислям-терек' THEN 'islam-terek'
    WHEN 'ислям-терек (кировское)' THEN 'islam-terek'
    WHEN 'исмаил-бей' THEN 'kezlev-ismai'
    WHEN 'исмаил-бей (исмаил-бей)' THEN 'kezlev-ismai'
    WHEN 'ички' THEN 'icki'
    WHEN 'ички (советский)' THEN 'icki'
    WHEN 'ишунь' THEN 'orq-ishun'
    WHEN 'ишунь (ишунь)' THEN 'orq-ishun'
    WHEN 'ишюн' THEN 'orq-ishun'
    WHEN 'ишюн (ишунь)' THEN 'orq-ishun'
    WHEN 'кабурчак' THEN 'bil-michur'
    WHEN 'кабурчак (мичуринское)' THEN 'bil-michur'
    WHEN 'казан-пир' THEN 'kur-kalinino'
    WHEN 'казан-пир (калинино (курм.))' THEN 'kur-kalinino'
    WHEN 'казантип' THEN 'kazantip'
    WHEN 'казантип (мысовое)' THEN 'kazantip'
    WHEN 'кайгадор' THEN 'feo-ordzhon'
    WHEN 'кайгадор (орджоникидзе)' THEN 'feo-ordzhon'
    WHEN 'кайнаш' THEN 'sov-krasnofl'
    WHEN 'кайнаш (краснофлотское)' THEN 'sov-krasnofl'
    WHEN 'калай' THEN 'kalay'
    WHEN 'калай (азовское)' THEN 'kalay'
    WHEN 'календи' THEN 'kalendi'
    WHEN 'календи (подгорное)' THEN 'kalendi'
    WHEN 'калинино (курм.)' THEN 'kur-kalinino'
    WHEN 'калиновка (лен.)' THEN 'len-kalin'
    WHEN 'калымтай' THEN 'bakh-tenist'
    WHEN 'калымтай (тенистое)' THEN 'bakh-tenist'
    WHEN 'каменоломня' THEN 'saq-mamay'
    WHEN 'каменское' THEN 'arabat'
    WHEN 'камышинка' THEN 'ciyerci'
    WHEN 'камышинка (камышинка)' THEN 'ciyerci'
    WHEN 'капсихор' THEN 'kapsihor'
    WHEN 'капсихор (морское)' THEN 'kapsihor'
    WHEN 'кара-асан' THEN 'kur-rovnoye'
    WHEN 'кара-асан (ровное)' THEN 'kur-rovnoye'
    WHEN 'кара-джанай' THEN 'aqm-novosel'
    WHEN 'кара-джанай (новосельское)' THEN 'aqm-novosel'
    WHEN 'кара-кият (заречье)' THEN 'seyit-eli'
    WHEN 'кара-кият (ички)' THEN 'sov-dmitrov'
    WHEN 'кара-кият (сак)' THEN 'saq-stolkovo'
    WHEN 'кара-меркит' THEN 'aqs-kukush'
    WHEN 'кара-меркит (кукушкино)' THEN 'aqs-kukush'
    WHEN 'кара-тобе' THEN 'saq-mikhaylovka'
    WHEN 'кара-тобе (михайловка)' THEN 'saq-mikhaylovka'
    WHEN 'карабай' THEN 'karabay'
    WHEN 'карабай (богатое)' THEN 'karabay'
    WHEN 'карагоз' THEN 'ayvazi'
    WHEN 'карагоз (первомайское)' THEN 'ayvazi'
    WHEN 'карадж' THEN 'dzh-lugan'
    WHEN 'карадж (луганское)' THEN 'dzh-lugan'
    WHEN 'караджа' THEN 'olenevka'
    WHEN 'караджа (оленевка)' THEN 'olenevka'
    WHEN 'карангит' THEN 'kur-krasnozn'
    WHEN 'карангит (краснознаменка)' THEN 'kur-krasnozn'
    WHEN 'карасубазар' THEN 'karasubazar'
    WHEN 'карасубазар (белогорск)' THEN 'karasubazar'
    WHEN 'карасувбазар' THEN 'karasubazar'
    WHEN 'карач' THEN 'kuyuk-karac'
    WHEN 'карач (трудолюбово)' THEN 'kuyuk-karac'
    WHEN 'карача-орлов' THEN 'orq-orlovsk'
    WHEN 'карача-орлов (орловское)' THEN 'orq-orlovsk'
    WHEN 'карачоль' THEN 'bil-chernop'
    WHEN 'карачоль (чернополье)' THEN 'bil-chernop'
    WHEN 'карса' THEN 'len-kirovo'
    WHEN 'карса (кирово)' THEN 'len-kirovo'
    WHEN 'катерлез' THEN 'len-voykovo'
    WHEN 'катерлез (войково (керчь))' THEN 'len-voykovo'
    WHEN 'кача' THEN 'kacha'
    WHEN 'кача (кача)' THEN 'kacha'
    WHEN 'каштаны' THEN 'bakh-kashtan'
    WHEN 'кезлев' THEN 'kezlev'
    WHEN 'кезлев (евпатория)' THEN 'kezlev'
    WHEN 'кек-таш' THEN 'bakh-kashtan'
    WHEN 'кек-таш (каштаны)' THEN 'bakh-kashtan'
    WHEN 'кеккоз' THEN 'kokkoz'
    WHEN 'кеккоз (соколиное)' THEN 'kokkoz'
    WHEN 'кекташ' THEN 'koktas'
    WHEN 'кекташ (синекаменка)' THEN 'koktas'
    WHEN 'кектебел' THEN 'koktebel'
    WHEN 'кектебел (коктебель)' THEN 'koktebel'
    WHEN 'кен-тогай' THEN 'bil-litvin'
    WHEN 'кен-тогай (литвиненково)' THEN 'bil-litvin'
    WHEN 'кенегез (еди-къую)' THEN 'len-lenin'
    WHEN 'кенегез (лен.)' THEN 'len-lenin'
    WHEN 'кенегез (новоивановка)' THEN 'aqm-novoivan'
    WHEN 'кенъ-тогъай' THEN 'bil-litvin'
    WHEN 'кенъ-тогъай (литвиненково)' THEN 'bil-litvin'
    WHEN 'кеп-къары' THEN 'aqs-ruchy'
    WHEN 'кеп-къары (ручьи)' THEN 'aqs-ruchy'
    WHEN 'кербек' THEN 'korbek'
    WHEN 'кербек (изобильное)' THEN 'korbek'
    WHEN 'керич' THEN 'kerch'
    WHEN 'керич (керчь)' THEN 'kerch'
    WHEN 'керменчик' THEN 'qoca-sal'
    WHEN 'керменчик (высокое)' THEN 'qoca-sal'
    WHEN 'керчь' THEN 'kerch'
    WHEN 'кизилташ' THEN 'kiziltas-feod'
    WHEN 'кизилташ (отуз)' THEN 'kiziltas-feod'
    WHEN 'кикенеиз' THEN 'kikeneiz'
    WHEN 'кикенеиз (оползневое)' THEN 'kikeneiz'
    WHEN 'кирово' THEN 'len-kirovo'
    WHEN 'кировское (черн.)' THEN 'aqm-kirovsk'
    WHEN 'кишмиш' THEN 'bakh-tabachn'
    WHEN 'кишмиш (табачное)' THEN 'bakh-tabachn'
    WHEN 'кият-первомай' THEN 'cur-ostrov'
    WHEN 'кият-первомай (островское (перв.))' THEN 'cur-ostrov'
    WHEN 'ковыльное' THEN 'aqs-kovyl'
    WHEN 'коз' THEN 'koz'
    WHEN 'коз (солнечная долина)' THEN 'koz'
    WHEN 'кой-аран' THEN 'bil-novozh'
    WHEN 'кой-аран (новожиловка)' THEN 'bil-novozh'
    WHEN 'кой-асан' THEN 'len-kalin'
    WHEN 'кой-асан (калиновка (лен.))' THEN 'len-kalin'
    WHEN 'кок-таш' THEN 'bakh-kashtan'
    WHEN 'кок-таш (бахч.)' THEN 'bakh-kashtan'
    WHEN 'коккоз' THEN 'kokkoz'
    WHEN 'коккозь' THEN 'kokkoz'
    WHEN 'коккозь (соколиное)' THEN 'kokkoz'
    WHEN 'кокташ' THEN 'koktas'
    WHEN 'кокташ (синекаменка)' THEN 'koktas'
    WHEN 'коктебель' THEN 'koktebel'
    WHEN 'коктебель (коктебель)' THEN 'koktebel'
    WHEN 'колай-ички' THEN 'sov-zavet'
    WHEN 'колай-ички (заветное (сов.))' THEN 'sov-zavet'
    WHEN 'колоски' THEN 'kezlev-gagar'
    WHEN 'колхозное' THEN 'uzundja'
    WHEN 'кольчугино' THEN 'bulganak'
    WHEN 'кондратьево' THEN 'dzh-kondr'
    WHEN 'кондратьево (кондратьево)' THEN 'dzh-kondr'
    WHEN 'коп-кары' THEN 'aqs-ruchy'
    WHEN 'коп-кары (ручьи)' THEN 'aqs-ruchy'
    WHEN 'коран-эли' THEN 'feo-beregov'
    WHEN 'коран-эли (береговое (феод.))' THEN 'feo-beregov'
    WHEN 'корбек' THEN 'korbek'
    WHEN 'корбек (изобильное)' THEN 'korbek'
    WHEN 'корбеклы' THEN 'korbek'
    WHEN 'кореиз' THEN 'koreniz'
    WHEN 'кореиз (кореиз)' THEN 'koreniz'
    WHEN 'кормовое' THEN 'cur-kormov'
    WHEN 'косточковка' THEN 'kuru-ciltik'
    WHEN 'коуш' THEN 'kous'
    WHEN 'коуш (шелковичное)' THEN 'kous'
    WHEN 'крайнее' THEN 'saq-kraynee'
    WHEN 'красноармейское (красн.)' THEN 'orq-krasnoarm'
    WHEN 'красногвардейское' THEN 'kurman'
    WHEN 'красногорье' THEN 'kuyuk-karac-bil'
    WHEN 'краснознаменка' THEN 'kur-krasnozn'
    WHEN 'краснокаменка (феодосия)' THEN 'kiziltas-feod'
    WHEN 'краснолесье' THEN 'taz-el'
    WHEN 'красноперекопск' THEN 'orq-krasnoperek'
    WHEN 'краснополье' THEN 'aqm-krasnopol'
    WHEN 'краснофлотское' THEN 'sov-krasnofl'
    WHEN 'красноярское' THEN 'aqm-krasnoy'
    WHEN 'красный мак' THEN 'bakh-krasnom'
    WHEN 'крестьяновка' THEN 'cur-krestyan'
    WHEN 'криничное' THEN 'bil-krinich'
    WHEN 'кропоткино' THEN 'aqs-kropot'
    WHEN 'крымское' THEN 'saq-krymskoe'
    WHEN 'кудрино' THEN 'dair'
    WHEN 'кузнецкое' THEN 'aqm-kuzn'
    WHEN 'куйбышево' THEN 'albat'
    WHEN 'кукушкино' THEN 'aqs-kukush'
    WHEN 'куль-чора' THEN 'sov-nekras'
    WHEN 'куль-чора (некрасовка)' THEN 'sov-nekras'
    WHEN 'кульчук' THEN 'simf-rodnik'
    WHEN 'кульчук (родниково)' THEN 'simf-rodnik'
    WHEN 'курман-кемельчи' THEN 'kurman'
    WHEN 'курман-кемельчи (красногвардейское)' THEN 'kurman'
    WHEN 'курортное' THEN 'feo-kurort'
    WHEN 'курортное (феод.)' THEN 'feo-kurort'
    WHEN 'курское' THEN 'tala'
    WHEN 'куртлук' THEN 'bil-pchel'
    WHEN 'куртлук (пчелиное)' THEN 'bil-pchel'
    WHEN 'куру-узень' THEN 'kuru-uzen'
    WHEN 'куру-узень (солнечногорское)' THEN 'kuru-uzen'
    WHEN 'курулу' THEN 'saq-vorobyevo'
    WHEN 'курулу (воробьево)' THEN 'saq-vorobyevo'
    WHEN 'кутлак' THEN 'kutlak'
    WHEN 'кутлак (веселое)' THEN 'kutlak'
    WHEN 'кучук-алкалы' THEN 'dzh-zavet'
    WHEN 'кучук-алкалы (завет-ленинский)' THEN 'dzh-zavet'
    WHEN 'кучук-бораш' THEN 'cur-oktyabr'
    WHEN 'кучук-бораш (октябрьское (перв.))' THEN 'cur-oktyabr'
    WHEN 'кучук-ламбат' THEN 'kucuk-lambat'
    WHEN 'кучук-ламбат (утес)' THEN 'kucuk-lambat'
    WHEN 'кучук-озенбаш' THEN 'kucuk-ozenbas'
    WHEN 'кучук-озенбаш (многоречье)' THEN 'kucuk-ozenbas'
    WHEN 'кучук-сюйрен' THEN 'syuyren'
    WHEN 'кучук-сюйрен (малое садовое)' THEN 'syuyren'
    WHEN 'кучук-узень' THEN 'kucuk-uzen'
    WHEN 'кучук-узень (малореченское)' THEN 'kucuk-uzen'
    WHEN 'къабурчакъ' THEN 'bil-michur'
    WHEN 'къабурчакъ (мичуринское)' THEN 'bil-michur'
    WHEN 'къазан-пир' THEN 'kur-kalinino'
    WHEN 'къазан-пир (калинино (курм.))' THEN 'kur-kalinino'
    WHEN 'къазантип' THEN 'kazantip'
    WHEN 'къазантип (мысовое)' THEN 'kazantip'
    WHEN 'къайгъадор' THEN 'feo-ordzhon'
    WHEN 'къайгъадор (орджоникидзе)' THEN 'feo-ordzhon'
    WHEN 'къайнаш' THEN 'sov-krasnofl'
    WHEN 'къайнаш (краснофлотское)' THEN 'sov-krasnofl'
    WHEN 'къалай' THEN 'kalay'
    WHEN 'къалай (азовское)' THEN 'kalay'
    WHEN 'къалымтай' THEN 'bakh-tenist'
    WHEN 'къалымтай (тенистое)' THEN 'bakh-tenist'
    WHEN 'къамыш' THEN 'feo-primor'
    WHEN 'къамыш (приморский)' THEN 'feo-primor'
    WHEN 'къамышынкъа' THEN 'ciyerci'
    WHEN 'къамышынкъа (камышинка)' THEN 'ciyerci'
    WHEN 'къапсихор' THEN 'kapsihor'
    WHEN 'къапсихор (морское)' THEN 'kapsihor'
    WHEN 'къара-асан' THEN 'kur-rovnoye'
    WHEN 'къара-асан (ровное)' THEN 'kur-rovnoye'
    WHEN 'къара-джанай' THEN 'aqm-novosel'
    WHEN 'къара-джанай (новосельское)' THEN 'aqm-novosel'
    WHEN 'къара-къыят (заречье)' THEN 'seyit-eli'
    WHEN 'къара-къыят (ички)' THEN 'sov-dmitrov'
    WHEN 'къара-къыят (сакъ)' THEN 'saq-stolkovo'
    WHEN 'къара-меркит' THEN 'aqs-kukush'
    WHEN 'къара-меркит (кукушкино)' THEN 'aqs-kukush'
    WHEN 'къара-тебе' THEN 'saq-mikhaylovka'
    WHEN 'къара-тебе (михайловка)' THEN 'saq-mikhaylovka'
    WHEN 'къарабай' THEN 'karabay'
    WHEN 'къарабай (богатое)' THEN 'karabay'
    WHEN 'къарадж' THEN 'dzh-lugan'
    WHEN 'къарадж (луганское)' THEN 'dzh-lugan'
    WHEN 'къараджа' THEN 'olenevka'
    WHEN 'къараджа (оленевка)' THEN 'olenevka'
    WHEN 'къаракъч' THEN 'dzh-yarkopol'
    WHEN 'къаракъч (яркое поле)' THEN 'dzh-yarkopol'
    WHEN 'къарангъыт' THEN 'kur-krasnozn'
    WHEN 'къарангъыт (краснознаменка)' THEN 'kur-krasnozn'
    WHEN 'къарасувбазар' THEN 'karasubazar'
    WHEN 'къарасувбазар (белогорск)' THEN 'karasubazar'
    WHEN 'къарач' THEN 'kuyuk-karac'
    WHEN 'къарач (трудолюбово)' THEN 'kuyuk-karac'
    WHEN 'къарача-орлов' THEN 'orq-orlovsk'
    WHEN 'къарача-орлов (орловское)' THEN 'orq-orlovsk'
    WHEN 'къарачел' THEN 'bil-chernop'
    WHEN 'къарачел (чернополье)' THEN 'bil-chernop'
    WHEN 'къарлав' THEN 'saq-shtormovoe'
    WHEN 'къарлав (штормовое)' THEN 'saq-shtormovoe'
    WHEN 'къарса' THEN 'len-kirovo'
    WHEN 'къарса (кирово)' THEN 'len-kirovo'
    WHEN 'къатерлез' THEN 'len-voykovo'
    WHEN 'къатерлез (войково (керчь))' THEN 'len-voykovo'
    WHEN 'къача' THEN 'kacha'
    WHEN 'къача (кача)' THEN 'kacha'
    WHEN 'къоз' THEN 'koz'
    WHEN 'къоз (солнечная долина)' THEN 'koz'
    WHEN 'къой-аран' THEN 'bil-novozh'
    WHEN 'къой-аран (новожиловка)' THEN 'bil-novozh'
    WHEN 'къой-асан' THEN 'len-kalin'
    WHEN 'къой-асан (калиновка (лен.))' THEN 'len-kalin'
    WHEN 'къолай-ички' THEN 'sov-zavet'
    WHEN 'къолай-ички (заветное (сов.))' THEN 'sov-zavet'
    WHEN 'къондратево' THEN 'dzh-kondr'
    WHEN 'къондратево (кондратьево)' THEN 'dzh-kondr'
    WHEN 'къоран-эли' THEN 'feo-beregov'
    WHEN 'къоран-эли (береговое (феод.))' THEN 'feo-beregov'
    WHEN 'къоуш' THEN 'kous'
    WHEN 'къоуш (шелковичное)' THEN 'kous'
    WHEN 'къурман-кемелчи' THEN 'kurman'
    WHEN 'къурман-кемелчи (красногвардейское)' THEN 'kurman'
    WHEN 'къуртлукъ' THEN 'bil-pchel'
    WHEN 'къуртлукъ (пчелиное)' THEN 'bil-pchel'
    WHEN 'къуру-озен' THEN 'kuru-uzen'
    WHEN 'къуру-озен (солнечногорское)' THEN 'kuru-uzen'
    WHEN 'къурулу' THEN 'saq-vorobyevo'
    WHEN 'къурулу (воробьево)' THEN 'saq-vorobyevo'
    WHEN 'къутлакъ' THEN 'kutlak'
    WHEN 'къутлакъ (веселое)' THEN 'kutlak'
    WHEN 'къыз-авул' THEN 'len-ostan'
    WHEN 'къыз-авул (останино)' THEN 'len-ostan'
    WHEN 'къызыл-къоба' THEN 'taz-el'
    WHEN 'къызыл-къоба (краснолесье)' THEN 'taz-el'
    WHEN 'къызыл-терчек' THEN 'kir-yarkopol'
    WHEN 'къызыл-терчек (яркое поле (кир.))' THEN 'kir-yarkopol'
    WHEN 'къызыл-чонрав' THEN 'aqm-krasnopol'
    WHEN 'къызыл-чонрав (краснополье)' THEN 'aqm-krasnopol'
    WHEN 'къызыл-яр (ивановка)' THEN 'saq-kyzyl-yar'
    WHEN 'къызыл-яр (новофедоровка)' THEN 'saq-novofedorovka'
    WHEN 'къызылташ (краснокаменка (феодосия))' THEN 'kiziltas-feod'
    WHEN 'къызылташ (краснокаменка)' THEN 'kiziltas'
    WHEN 'къыркъ-ички' THEN 'sov-ilich'
    WHEN 'къыркъ-ички (ильичево (сов.))' THEN 'sov-ilich'
    WHEN 'къыят' THEN 'kiyat'
    WHEN 'къыят (островское)' THEN 'kiyat'
    WHEN 'къыят-джурчы' THEN 'cur-ostrov'
    WHEN 'къыят-джурчы (островское (перв.))' THEN 'cur-ostrov'
    WHEN 'кызыл-коба' THEN 'taz-el'
    WHEN 'кызыл-коба (краснолесье)' THEN 'taz-el'
    WHEN 'кызыл-терчек' THEN 'kir-yarkopol'
    WHEN 'кызыл-терчек (яркое поле (кир.))' THEN 'kir-yarkopol'
    WHEN 'кызыл-чонрав' THEN 'aqm-krasnopol'
    WHEN 'кызыл-чонрав (краснополье)' THEN 'aqm-krasnopol'
    WHEN 'кызыл-яр (ивановка)' THEN 'saq-kyzyl-yar'
    WHEN 'кызыл-яр (новофедоровка)' THEN 'saq-novofedorovka'
    WHEN 'кызылташ' THEN 'kiziltas'
    WHEN 'кызылташ (краснокаменка)' THEN 'kiziltas'
    WHEN 'кырк-ички' THEN 'sov-ilich'
    WHEN 'кырк-ички (ильичево (сов.))' THEN 'sov-ilich'
    WHEN 'кыят' THEN 'kiyat'
    WHEN 'кыят (островское)' THEN 'kiyat'
    WHEN 'кюл-чора' THEN 'sov-nekras'
    WHEN 'кюл-чора (некрасовка)' THEN 'sov-nekras'
    WHEN 'кюлчюк' THEN 'simf-rodnik'
    WHEN 'кюлчюк (родниково)' THEN 'simf-rodnik'
    WHEN 'кючюк-алкъалы' THEN 'dzh-zavet'
    WHEN 'кючюк-алкъалы (завет-ленинский)' THEN 'dzh-zavet'
    WHEN 'кючюк-бораш' THEN 'cur-oktyabr'
    WHEN 'кючюк-бораш (октябрьское (перв.))' THEN 'cur-oktyabr'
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
    WHEN 'ленинское' THEN 'len-lenin'
    WHEN 'ленское' THEN 'aqm-lens'
    WHEN 'лесниково' THEN 'stilya'
    WHEN 'лесное' THEN 'suuk-su'
    WHEN 'лиственное' THEN 'nyz-listven'
    WHEN 'листовое' THEN 'saq-sasyk'
    WHEN 'литвиненково' THEN 'bil-litvin'
    WHEN 'лобаново' THEN 'dzh-loba'
    WHEN 'лозовое' THEN 'tabuldi'
    WHEN 'луганское' THEN 'dzh-lugan'
    WHEN 'луговое' THEN 'cokurca'
    WHEN 'лучистое' THEN 'demirdji'
    WHEN 'магазинка' THEN 'orq-magaz'
    WHEN 'магазинка (магазинка)' THEN 'orq-magaz'
    WHEN 'магъазинка' THEN 'orq-magaz'
    WHEN 'магъазинка (магазинка)' THEN 'orq-magaz'
    WHEN 'мазанка' THEN 'simf-mazanka'
    WHEN 'мазанка (мазанка)' THEN 'simf-mazanka'
    WHEN 'майское' THEN 'ak-shora'
    WHEN 'малое садовое' THEN 'syuyren'
    WHEN 'малореченское' THEN 'kucuk-uzen'
    WHEN 'малый маяк' THEN 'biyuk-lambat'
    WHEN 'мамай' THEN 'saq-mamay'
    WHEN 'мамай (каменоломня)' THEN 'saq-mamay'
    WHEN 'мамашай' THEN 'mamashay'
    WHEN 'мамашай (орловка)' THEN 'mamashay'
    WHEN 'мамут-султан' THEN 'mamut-sultan'
    WHEN 'мамут-султан (доброе)' THEN 'mamut-sultan'
    WHEN 'манай' THEN 'aqs-kovyl'
    WHEN 'манай (ковыльное)' THEN 'aqs-kovyl'
    WHEN 'мангуш' THEN 'mangus'
    WHEN 'мангуш (прохладное)' THEN 'mangus'
    WHEN 'мангъуш' THEN 'mangus'
    WHEN 'мангъуш (прохладное)' THEN 'mangus'
    WHEN 'маркур' THEN 'markur'
    WHEN 'маркур (поляна)' THEN 'markur'
    WHEN 'марфовка' THEN 'len-marfov'
    WHEN 'марфовка (марфовка)' THEN 'len-marfov'
    WHEN 'марьино' THEN 'aqm-maryino'
    WHEN 'марьяновка' THEN 'kur-maryanovka'
    WHEN 'марьяновка (марьяновка)' THEN 'kur-maryanovka'
    WHEN 'маряновка' THEN 'kur-maryanovka'
    WHEN 'маряновка (марьяновка)' THEN 'kur-maryanovka'
    WHEN 'маслово' THEN 'dzh-maslovo'
    WHEN 'массандра' THEN 'massandra'
    WHEN 'массандра (массандра)' THEN 'massandra'
    WHEN 'медведевка' THEN 'dzh-medved'
    WHEN 'медведево' THEN 'aqm-medved'
    WHEN 'межводное' THEN 'aqm-mezhvod'
    WHEN 'междуречье' THEN 'ay-serez'
    WHEN 'мельничное' THEN 'biyuk-karasu'
    WHEN 'мирза-кояш' THEN 'orq-krasnoarm'
    WHEN 'мирза-кояш (красноармейское (красн.))' THEN 'orq-krasnoarm'
    WHEN 'мирза-къояш' THEN 'orq-krasnoarm'
    WHEN 'мирза-къояш (красноармейское (красн.))' THEN 'orq-krasnoarm'
    WHEN 'мирное' THEN 'simf-mirnoe'
    WHEN 'мирный' THEN 'kezlev-mirny'
    WHEN 'митяево' THEN 'saq-ak-koz'
    WHEN 'мичуринское' THEN 'bil-michur'
    WHEN 'многоречье' THEN 'kucuk-ozenbas'
    WHEN 'молодежное' THEN 'simf-molod'
    WHEN 'молодежное (молодежное)' THEN 'simf-molod'
    WHEN 'молочное' THEN 'saq-molocnoe'
    WHEN 'морское' THEN 'kapsihor'
    WHEN 'мраморное' THEN 'biyuk-yankoy'
    WHEN 'муний' THEN 'cur-stepn'
    WHEN 'муний (степное)' THEN 'cur-stepn'
    WHEN 'мушатка' THEN 'mushkor'
    WHEN 'мушатка (санаторное)' THEN 'mushkor'
    WHEN 'мшатка' THEN 'mushkor'
    WHEN 'мшатка (санаторное)' THEN 'mushkor'
    WHEN 'мысовое' THEN 'kazantip'
    WHEN 'найденовка' THEN 'kur-nayden'
    WHEN 'найлебен' THEN 'kur-voshod'
    WHEN 'найлебен (восход)' THEN 'kur-voshod'
    WHEN 'найман' THEN 'kir-abrikos'
    WHEN 'найман (абрикосовка)' THEN 'kir-abrikos'
    WHEN 'найманы' THEN 'kir-abrikos'
    WHEN 'найманы (абрикосовка)' THEN 'kir-abrikos'
    WHEN 'насипкей' THEN 'nasyb'
    WHEN 'насипкей (насыпное)' THEN 'nasyb'
    WHEN 'насыпкой' THEN 'nasyb'
    WHEN 'насыпкой (насыпное)' THEN 'nasyb'
    WHEN 'насыпное' THEN 'nasyb'
    WHEN 'нейзац' THEN 'kuyuk-karac-bil'
    WHEN 'нейзац (красногорье)' THEN 'kuyuk-karac-bil'
    WHEN 'нейман' THEN 'dzh-prostor'
    WHEN 'нейман (просторное)' THEN 'dzh-prostor'
    WHEN 'некрасовка' THEN 'sov-nekras'
    WHEN 'немец-каракч' THEN 'dzh-yarkopol'
    WHEN 'немец-каракч (яркое поле)' THEN 'dzh-yarkopol'
    WHEN 'нижнегорский' THEN 'seyitler'
    WHEN 'нижний отуз' THEN 'feo-kurort'
    WHEN 'нижний отуз (курортное (феод.))' THEN 'feo-kurort'
    WHEN 'николаевка' THEN 'simf-nikolaev'
    WHEN 'николаевка (николаевка)' THEN 'simf-nikolaev'
    WHEN 'новожиловка' THEN 'bil-novozh'
    WHEN 'новоивановка' THEN 'aqm-novoivan'
    WHEN 'новониколаевка' THEN 'len-novon'
    WHEN 'новониколаевка (новониколаевка)' THEN 'len-novon'
    WHEN 'новоозерное' THEN 'kezlev-novooz'
    WHEN 'новопавловка' THEN 'bakh-novopav'
    WHEN 'новопавловка (новопавловка)' THEN 'bakh-novopav'
    WHEN 'новополье' THEN 'yeni-sala'
    WHEN 'новоселовское' THEN 'aqs-novoselov'
    WHEN 'новосельское' THEN 'aqm-novosel'
    WHEN 'новофедоровка' THEN 'saq-novofedorovka'
    WHEN 'огуз-оглу' THEN 'aqs-chernysh'
    WHEN 'огуз-оглу (чернышево)' THEN 'aqs-chernysh'
    WHEN 'огъуз-огълу' THEN 'aqs-chernysh'
    WHEN 'огъуз-огълу (чернышево)' THEN 'aqs-chernysh'
    WHEN 'озерное' THEN 'taygan'
    WHEN 'ойбур' THEN 'saq-popovka'
    WHEN 'ойбур (поповка)' THEN 'saq-popovka'
    WHEN 'октябрь (ак-шейх)' THEN 'aqs-sereb'
    WHEN 'октябрь (акъ-шейх)' THEN 'aqs-sereb'
    WHEN 'октябрь (керич)' THEN 'len-oktyabr'
    WHEN 'октябрьское (керич)' THEN 'len-oktyabr'
    WHEN 'октябрьское (лен.)' THEN 'len-oktyabr'
    WHEN 'октябрьское (перв.)' THEN 'cur-oktyabr'
    WHEN 'окуневка' THEN 'aqm-okunev'
    WHEN 'оленевка' THEN 'olenevka'
    WHEN 'оползневое' THEN 'kikeneiz'
    WHEN 'ор-капу' THEN 'perekop'
    WHEN 'ор-капу (перекоп)' THEN 'perekop'
    WHEN 'ор-къапу' THEN 'perekop'
    WHEN 'ор-къапу (перекоп)' THEN 'perekop'
    WHEN 'орджоникидзе' THEN 'feo-ordzhon'
    WHEN 'орехово' THEN 'saq-tuzla'
    WHEN 'орехово (орехово)' THEN 'saq-tuzla'
    WHEN 'орлиное' THEN 'baydar'
    WHEN 'орловка (раздольн.)' THEN 'aqs-orlovka'
    WHEN 'орловское' THEN 'orq-orlovsk'
    WHEN 'орман-аджи' THEN 'cur-kalin'
    WHEN 'орман-аджи (калинино)' THEN 'cur-kalin'
    WHEN 'орман-аджы' THEN 'cur-kalin'
    WHEN 'орман-аджы (калинино)' THEN 'cur-kalin'
    WHEN 'орта-мамай' THEN 'saq-geykova'
    WHEN 'орта-мамай (трудовое)' THEN 'saq-geykova'
    WHEN 'орталан' THEN 'bil-zemlyan'
    WHEN 'орталан (земляничное)' THEN 'bil-zemlyan'
    WHEN 'останино' THEN 'len-ostan'
    WHEN 'островское (перв.)' THEN 'cur-ostrov'
    WHEN 'отар' THEN 'saq-veselovka'
    WHEN 'отар (веселовка)' THEN 'saq-veselovka'
    WHEN 'отар-актачи' THEN 'aqm-kalin'
    WHEN 'отар-актачи (калиновка)' THEN 'aqm-kalin'
    WHEN 'отар-акътачы' THEN 'aqm-kalin'
    WHEN 'отар-акътачы (калиновка)' THEN 'aqm-kalin'
    WHEN 'отар-болак' THEN 'kur-poltavka'
    WHEN 'отар-болак (полтавка)' THEN 'kur-poltavka'
    WHEN 'отар-болакъ' THEN 'kur-poltavka'
    WHEN 'отар-болакъ (полтавка)' THEN 'kur-poltavka'
    WHEN 'отар-мойнак' THEN 'saq-uyutnoe'
    WHEN 'отар-мойнак (уютное)' THEN 'saq-uyutnoe'
    WHEN 'отар-мойнакъ' THEN 'saq-uyutnoe'
    WHEN 'отар-мойнакъ (уютное)' THEN 'saq-uyutnoe'
    WHEN 'отуз' THEN 'otuz'
    WHEN 'отуз (щебетовка)' THEN 'otuz'
    WHEN 'партенит' THEN 'partenit'
    WHEN 'партенит (партенит)' THEN 'partenit'
    WHEN 'партизанское' THEN 'sabla'
    WHEN 'первомайское (кир.)' THEN 'ayvazi'
    WHEN 'перевальное' THEN 'anqara'
    WHEN 'передовое' THEN 'uykun'
    WHEN 'перекоп' THEN 'perekop'
    WHEN 'перетсфелд' THEN 'aqs-zimino'
    WHEN 'перетсфелд (зимино)' THEN 'aqs-zimino'
    WHEN 'перецфельд' THEN 'aqs-zimino'
    WHEN 'перецфельд (зимино)' THEN 'aqs-zimino'
    WHEN 'перово' THEN 'simf-perovo'
    WHEN 'песчаное' THEN 'bakh-peschan'
    WHEN 'петровка' THEN 'kur-petrovka'
    WHEN 'петровка (петровка)' THEN 'kur-petrovka'
    WHEN 'пионерское' THEN 'eski-saray'
    WHEN 'плодовое' THEN 'bakh-plodov'
    WHEN 'плотинное' THEN 'gavro'
    WHEN 'победное' THEN 'dzh-pobed'
    WHEN 'поворотное' THEN 'aylan'
    WHEN 'подгорное' THEN 'kalendi'
    WHEN 'полтавка' THEN 'kur-poltavka'
    WHEN 'поляна' THEN 'markur'
    WHEN 'поповка' THEN 'saq-popovka'
    WHEN 'портовое' THEN 'aqs-portovoe'
    WHEN 'почетное' THEN 'orq-pochet'
    WHEN 'почтовое' THEN 'bazarck'
    WHEN 'правда' THEN 'cur-pravda'
    WHEN 'приветное (кировский р-н)' THEN 'ak-muna'
    WHEN 'приморский' THEN 'feo-primor'
    WHEN 'просторное' THEN 'dzh-prostor'
    WHEN 'прохладное' THEN 'mangus'
    WHEN 'пруды' THEN 'tuzlu-sheyh'
    WHEN 'пушкино' THEN 'savat-sov'
    WHEN 'пчелиное' THEN 'bil-pchel'
    WHEN 'пшеничное' THEN 'nyz-pshenich'
    WHEN 'пятихатка' THEN 'kur-pyatihat'
    WHEN 'раздольное' THEN 'ak-sheyh'
    WHEN 'ровное' THEN 'kur-rovnoye'
    WHEN 'родниково' THEN 'simf-rodnik'
    WHEN 'родниковское' THEN 'skele'
    WHEN 'ромашкино' THEN 'kezlev-romash'
    WHEN 'роскошное' THEN 'dzh-roskosh'
    WHEN 'россошанка' THEN 'savakta'
    WHEN 'ручьи' THEN 'aqs-ruchy'
    WHEN 'рыбачье' THEN 'tuak'
    WHEN 'саблы' THEN 'sabla'
    WHEN 'саблы (партизанское)' THEN 'sabla'
    WHEN 'саватка' THEN 'savakta'
    WHEN 'саватка (россошанка)' THEN 'savakta'
    WHEN 'саваткъа' THEN 'savakta'
    WHEN 'саваткъа (россошанка)' THEN 'savakta'
    WHEN 'садовое' THEN 'tatar-osman'
    WHEN 'садыр' THEN 'aqs-sever'
    WHEN 'садыр (северное (раздольн.))' THEN 'aqs-sever'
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
    WHEN 'сарайлы-кият' THEN 'simf-mirnoe'
    WHEN 'сарайлы-кият (мирное)' THEN 'simf-mirnoe'
    WHEN 'сарайлы-къыят' THEN 'simf-mirnoe'
    WHEN 'сарайлы-къыят (мирное)' THEN 'simf-mirnoe'
    WHEN 'сармаш' THEN 'sarmash'
    WHEN 'сармаш (вольное)' THEN 'sarmash'
    WHEN 'сары-баш' THEN 'cur-sarybash'
    WHEN 'сары-баш (сары-баш)' THEN 'cur-sarybash'
    WHEN 'сары-болат' THEN 'aqs-portovoe'
    WHEN 'сары-болат (портовое)' THEN 'aqs-portovoe'
    WHEN 'сары-су' THEN 'sari-su'
    WHEN 'сары-су (сары-су)' THEN 'sari-su'
    WHEN 'сары-сув' THEN 'sari-su'
    WHEN 'сары-сув (сары-су)' THEN 'sari-su'
    WHEN 'сарыгел' THEN 'sary-gol'
    WHEN 'сарыгел (ближнее)' THEN 'sary-gol'
    WHEN 'сарыголь' THEN 'sary-gol'
    WHEN 'сарыголь (ближнее)' THEN 'sary-gol'
    WHEN 'сасык-сиваш' THEN 'saq-sasyk'
    WHEN 'сасык-сиваш (листовое)' THEN 'saq-sasyk'
    WHEN 'сасыкъ-сиваш' THEN 'saq-sasyk'
    WHEN 'сасыкъ-сиваш (листовое)' THEN 'saq-sasyk'
    WHEN 'светлое' THEN 'dzh-svetl'
    WHEN 'северное (раздольн.)' THEN 'aqs-sever'
    WHEN 'сеит-асан' THEN 'nyz-pshenich'
    WHEN 'сеит-асан (пшеничное)' THEN 'nyz-pshenich'
    WHEN 'сейит-асан (журавки)' THEN 'seyt-asan'
    WHEN 'сейит-асан (пшеничное)' THEN 'nyz-pshenich'
    WHEN 'сейит-булат' THEN 'dzh-roskosh'
    WHEN 'сейит-булат (роскошное)' THEN 'dzh-roskosh'
    WHEN 'сейит-эли' THEN 'seyt-eli-sov'
    WHEN 'сейит-эли (урожайное)' THEN 'seyt-eli-sov'
    WHEN 'сейитлер' THEN 'seyitler'
    WHEN 'сейитлер (нижнегорский)' THEN 'seyitler'
    WHEN 'сейт-булат' THEN 'dzh-roskosh'
    WHEN 'сейт-булат (роскошное)' THEN 'dzh-roskosh'
    WHEN 'семисотка' THEN 'len-semisot'
    WHEN 'семисотка (семисотка)' THEN 'len-semisot'
    WHEN 'серебрянка' THEN 'aqs-sereb'
    WHEN 'сеткин' THEN 'nyz-listven'
    WHEN 'сеткин (лиственное)' THEN 'nyz-listven'
    WHEN 'симеиз' THEN 'simeiz'
    WHEN 'симеиз (симеиз)' THEN 'simeiz'
    WHEN 'синекаменка' THEN 'koktas'
    WHEN 'скалистое' THEN 'tav-badrak'
    WHEN 'скворцово' THEN 'aq-qaya-simf'
    WHEN 'скеле' THEN 'skele'
    WHEN 'скеле (родниковское)' THEN 'skele'
    WHEN 'славное' THEN 'aqs-slavnoe'
    WHEN 'смидович' THEN 'aqs-berez'
    WHEN 'смидович (березовка)' THEN 'aqs-berez'
    WHEN 'советский' THEN 'icki'
    WHEN 'совхозное' THEN 'orq-sovhoz'
    WHEN 'совхозное (ишунь)' THEN 'orq-sovhoz'
    WHEN 'совхозное (совхозное)' THEN 'orq-sovhoz'
    WHEN 'соколиное' THEN 'kokkoz'
    WHEN 'сокур-кую' THEN 'kezlev-romash'
    WHEN 'сокур-кую (ромашкино)' THEN 'kezlev-romash'
    WHEN 'сокъур-къую' THEN 'kezlev-romash'
    WHEN 'сокъур-къую (ромашкино)' THEN 'kezlev-romash'
    WHEN 'соленое озеро' THEN 'sivash-tab'
    WHEN 'солнечная долина' THEN 'koz'
    WHEN 'солнечногорское' THEN 'kuru-uzen'
    WHEN 'солхат' THEN 'solhat'
    WHEN 'солхат (старый крым)' THEN 'solhat'
    WHEN 'солхат (эски къырым)' THEN 'solhat'
    WHEN 'спутник' THEN 'kezlev-sputnik'
    WHEN 'спутник (кезлев)' THEN 'kezlev-sputnik'
    WHEN 'спутник-2' THEN 'kezlev-sputnik'
    WHEN 'стальное' THEN 'dzh-staln'
    WHEN 'староселье' THEN 'salacik'
    WHEN 'старый крым' THEN 'solhat'
    WHEN 'стахановка' THEN 'cur-stahan'
    WHEN 'степное' THEN 'cur-stepn'
    WHEN 'стерегущее' THEN 'aqs-stereg'
    WHEN 'стиля' THEN 'stilya'
    WHEN 'стиля (лесниково)' THEN 'stilya'
    WHEN 'столбовое' THEN 'saq-stolkovo'
    WHEN 'суворово' THEN 'orq-suvorov'
    WHEN 'суворовское' THEN 'saq-suvorovskoe'
    WHEN 'сувукъ-сув' THEN 'suuk-su'
    WHEN 'сувукъ-сув (лесное)' THEN 'suuk-su'
    WHEN 'султан-сарай' THEN 'sultan-saray'
    WHEN 'султан-сарай (ульяновка)' THEN 'sultan-saray'
    WHEN 'сусанино' THEN 'cur-susan'
    WHEN 'суук-су' THEN 'suuk-su'
    WHEN 'суук-су (лесное)' THEN 'suuk-su'
    WHEN 'счастливое' THEN 'biyuk-ozenbas'
    WHEN 'сюйрен' THEN 'biyuk-syuyren'
    WHEN 'табачное' THEN 'bakh-tabachn'
    WHEN 'табулды' THEN 'kur-nayden'
    WHEN 'табулды (найденовка)' THEN 'kur-nayden'
    WHEN 'тав-бадрак' THEN 'tav-badrak'
    WHEN 'тав-бадрак (скалистое)' THEN 'tav-badrak'
    WHEN 'тав-бадракъ' THEN 'tav-badrak'
    WHEN 'тав-бадракъ (скалистое)' THEN 'tav-badrak'
    WHEN 'таганаш' THEN 'dzh-tchaik'
    WHEN 'таганаш (чайкино)' THEN 'dzh-tchaik'
    WHEN 'таганашмин' THEN 'dzh-maslovo'
    WHEN 'таганашмин (маслово)' THEN 'dzh-maslovo'
    WHEN 'тагъанаш' THEN 'dzh-tchaik'
    WHEN 'тагъанаш (чайкино)' THEN 'dzh-tchaik'
    WHEN 'тагъанашмин' THEN 'dzh-maslovo'
    WHEN 'тагъанашмин (маслово)' THEN 'dzh-maslovo'
    WHEN 'тайган' THEN 'taygan'
    WHEN 'тайган (озерное)' THEN 'taygan'
    WHEN 'тайгъан' THEN 'taygan'
    WHEN 'тайгъан (озерное)' THEN 'taygan'
    WHEN 'тама-тебе' THEN 'dzh-svetl'
    WHEN 'тама-тебе (светлое)' THEN 'dzh-svetl'
    WHEN 'тама-тюбе' THEN 'dzh-svetl'
    WHEN 'тама-тюбе (светлое)' THEN 'dzh-svetl'
    WHEN 'тамгаджи' THEN 'bayras'
    WHEN 'тамгаджи (изюмовка)' THEN 'bayras'
    WHEN 'тамгъаджы' THEN 'bayras'
    WHEN 'тамгъаджы (изюмовка)' THEN 'bayras'
    WHEN 'танковое' THEN 'biyuk-syuyren'
    WHEN 'таракташ' THEN 'taraktas'
    WHEN 'таракташ (дачное)' THEN 'taraktas'
    WHEN 'таракъташ' THEN 'taraktas'
    WHEN 'таракъташ (дачное)' THEN 'taraktas'
    WHEN 'тарпанчи (колоски)' THEN 'kezlev-gagar'
    WHEN 'тарпанчи (окуневка)' THEN 'aqm-okunev'
    WHEN 'тарпанчы (колоски)' THEN 'kezlev-gagar'
    WHEN 'тарпанчы (окуневка)' THEN 'aqm-okunev'
    WHEN 'тархан (вишневка)' THEN 'termen-el'
    WHEN 'тархан (почетное)' THEN 'orq-pochet'
    WHEN 'тархан-джанкой' THEN 'dzh-pobed'
    WHEN 'тархан-джанкой (победное)' THEN 'dzh-pobed'
    WHEN 'тархан-сунак' THEN 'orq-vishnevka'
    WHEN 'тархан-сунак (вишневка (красн.))' THEN 'orq-vishnevka'
    WHEN 'тархан-сунакъ' THEN 'orq-vishnevka'
    WHEN 'тархан-сунакъ (вишневка (красн.))' THEN 'orq-vishnevka'
    WHEN 'тарханкут' THEN 'aqm-kirovsk'
    WHEN 'тарханкут (кировское)' THEN 'aqm-kirovsk'
    WHEN 'тарханкъут' THEN 'aqm-kirovsk'
    WHEN 'тарханкъут (кировское (черн.))' THEN 'aqm-kirovsk'
    WHEN 'татар-осман' THEN 'tatar-osman'
    WHEN 'татар-осман (садовое)' THEN 'tatar-osman'
    WHEN 'ташлы-даир' THEN 'cuyunca'
    WHEN 'ташлы-даир (янтарное)' THEN 'cuyunca'
    WHEN 'ташлы-яр' THEN 'kir-tokarev'
    WHEN 'ташлы-яр (токарево)' THEN 'kir-tokarev'
    WHEN 'теберти' THEN 'bakh-turgen'
    WHEN 'теберти (тургеневка)' THEN 'bakh-turgen'
    WHEN 'тенистое' THEN 'bakh-tenist'
    WHEN 'терекли-къонрат' THEN 'saq-molocnoe'
    WHEN 'терекли-къонрат (молочное)' THEN 'saq-molocnoe'
    WHEN 'тереклы-конрат' THEN 'saq-molocnoe'
    WHEN 'тереклы-конрат (молочное)' THEN 'saq-molocnoe'
    WHEN 'терновка' THEN 'shuli'
    WHEN 'теший' THEN 'saq-kraynee'
    WHEN 'теший (крайнее)' THEN 'saq-kraynee'
    WHEN 'тогайлы' THEN 'cur-kormov'
    WHEN 'тогайлы (кормовое)' THEN 'cur-kormov'
    WHEN 'тогъайлы' THEN 'cur-kormov'
    WHEN 'тогъайлы (кормовое)' THEN 'cur-kormov'
    WHEN 'ток-саба' THEN 'cur-grishin'
    WHEN 'ток-саба (гришино)' THEN 'cur-grishin'
    WHEN 'ток-шейх' THEN 'aqs-kropot'
    WHEN 'ток-шейх (кропоткино)' THEN 'aqs-kropot'
    WHEN 'тока' THEN 'aqm-artem'
    WHEN 'тока (артемовка)' THEN 'aqm-artem'
    WHEN 'токарево' THEN 'kir-tokarev'
    WHEN 'токлук' THEN 'tokluk'
    WHEN 'токлук (богатовка)' THEN 'tokluk'
    WHEN 'токъ-саба' THEN 'cur-grishin'
    WHEN 'токъ-саба (гришино)' THEN 'cur-grishin'
    WHEN 'токъ-шейх' THEN 'aqs-kropot'
    WHEN 'токъ-шейх (кропоткино)' THEN 'aqs-kropot'
    WHEN 'токъа' THEN 'aqm-artem'
    WHEN 'токъа (артемовка)' THEN 'aqm-artem'
    WHEN 'токълукъ' THEN 'tokluk'
    WHEN 'токълукъ (богатовка)' THEN 'tokluk'
    WHEN 'топлы' THEN 'toply'
    WHEN 'топлы (тополевка)' THEN 'toply'
    WHEN 'топлы-кой' THEN 'tolakoy'
    WHEN 'топлы-кой (тополи)' THEN 'tolakoy'
    WHEN 'тополевка' THEN 'toply'
    WHEN 'тополи' THEN 'tolakoy'
    WHEN 'топчикой' THEN 'bakh-dolin'
    WHEN 'топчикой (долинное)' THEN 'bakh-dolin'
    WHEN 'топчыкей' THEN 'bakh-dolin'
    WHEN 'топчыкей (долинное)' THEN 'bakh-dolin'
    WHEN 'тотай' THEN 'ak-shora'
    WHEN 'тотай (майское)' THEN 'ak-shora'
    WHEN 'трудовое (акмесджит)' THEN 'simf-trudov'
    WHEN 'трудовое (трудовое)' THEN 'simf-trudov'
    WHEN 'трудолюбово' THEN 'kuyuk-karac'
    WHEN 'туак' THEN 'tuak'
    WHEN 'туак (рыбачье)' THEN 'tuak'
    WHEN 'тувакъ' THEN 'tuak'
    WHEN 'тувакъ (рыбачье)' THEN 'tuak'
    WHEN 'тургеневка' THEN 'bakh-turgen'
    WHEN 'угловое' THEN 'bakh-uglovoe'
    WHEN 'узунджа' THEN 'uzundja'
    WHEN 'узунджа (колхозное)' THEN 'uzundja'
    WHEN 'укромное' THEN 'simf-ukrom'
    WHEN 'улаклы' THEN 'ulakli'
    WHEN 'улаклы (глубокий яр)' THEN 'ulakli'
    WHEN 'улакълы' THEN 'ulakli'
    WHEN 'улакълы (глубокий яр)' THEN 'ulakli'
    WHEN 'улу-куль' THEN 'cur-krestyan'
    WHEN 'улу-куль (крестьяновка)' THEN 'cur-krestyan'
    WHEN 'улу-кюл' THEN 'cur-krestyan'
    WHEN 'улу-кюл (крестьяновка)' THEN 'cur-krestyan'
    WHEN 'улу-озен' THEN 'ulukun'
    WHEN 'улу-озен (генеральское)' THEN 'ulukun'
    WHEN 'улу-сала' THEN 'ulu-sala'
    WHEN 'улу-сала (зеленое)' THEN 'ulu-sala'
    WHEN 'улу-узень' THEN 'ulukun'
    WHEN 'улу-узень (генеральское)' THEN 'ulukun'
    WHEN 'ульяновка' THEN 'sultan-saray'
    WHEN 'уркуста' THEN 'uykun'
    WHEN 'уркуста (передовое)' THEN 'uykun'
    WHEN 'урожайное (симф.)' THEN 'simf-urozh'
    WHEN 'ускут' THEN 'uskut'
    WHEN 'ускут (приветное)' THEN 'uskut'
    WHEN 'ускют' THEN 'uskut'
    WHEN 'ускют (приветное)' THEN 'uskut'
    WHEN 'утес' THEN 'kucuk-lambat'
    WHEN 'уч-коз' THEN 'tala'
    WHEN 'уч-коз (курское)' THEN 'tala'
    WHEN 'уютное' THEN 'saq-uyutnoe'
    WHEN 'филатовка' THEN 'orq-filat'
    WHEN 'филатовка (филатовка)' THEN 'orq-filat'
    WHEN 'фонтаны' THEN 'fontany'
    WHEN 'форос' THEN 'foros'
    WHEN 'форос (форос)' THEN 'foros'
    WHEN 'фоти-сала' THEN 'foti-sala'
    WHEN 'фоти-сала (голубинка)' THEN 'foti-sala'
    WHEN 'фрайдорф' THEN 'aqs-novoselov'
    WHEN 'фрайдорф (ак-шейх)' THEN 'aqs-novoselov'
    WHEN 'фрайдорф (новоселовское)' THEN 'aqs-novoselov'
    WHEN 'фруктовое' THEN 'belbek'
    WHEN 'фрунзе (карлав)' THEN 'saq-shtormovoe'
    WHEN 'фуна' THEN 'demirdji'
    WHEN 'ходжа-сала' THEN 'koc-sala'
    WHEN 'ходжа-сала (ходжа-сала)' THEN 'koc-sala'
    WHEN 'холмовка' THEN 'bakh-holmov'
    WHEN 'чайкино' THEN 'dzh-tchaik'
    WHEN 'чапаевка' THEN 'cherkez-tobay'
    WHEN 'чегелек' THEN 'aqm-kuzn'
    WHEN 'чегелек (кузнецкое)' THEN 'aqm-kuzn'
    WHEN 'черкез-кермен' THEN 'bakh-krasnom'
    WHEN 'черкез-кермен (красный мак)' THEN 'bakh-krasnom'
    WHEN 'черкез-тобай' THEN 'cherkez-tobay'
    WHEN 'черкез-тобай (чапаевка)' THEN 'cherkez-tobay'
    WHEN 'черноморское' THEN 'ak-mecet'
    WHEN 'чернополье' THEN 'bil-chernop'
    WHEN 'черноречье' THEN 'chorgun'
    WHEN 'чернышево' THEN 'aqs-chernysh'
    WHEN 'чистенькое (джанкой)' THEN 'biyuk-sunak'
    WHEN 'чистополье' THEN 'len-chistop'
    WHEN 'чкалово' THEN 'nyz-chkalovo'
    WHEN 'чокрак' THEN 'kezlev-novooz'
    WHEN 'чокрак (новоозерное)' THEN 'kezlev-novooz'
    WHEN 'чокурча' THEN 'cokurca'
    WHEN 'чокурча (луговое)' THEN 'cokurca'
    WHEN 'чокъракъ' THEN 'kezlev-novooz'
    WHEN 'чокъракъ (новоозерное)' THEN 'kezlev-novooz'
    WHEN 'чокъурча' THEN 'cokurca'
    WHEN 'чокъурча (луговое)' THEN 'cokurca'
    WHEN 'чолпан' THEN 'sultan-boz'
    WHEN 'чолпан (емельяновка)' THEN 'sultan-boz'
    WHEN 'чонгар' THEN 'sivash-tab'
    WHEN 'чонгар (соленое озеро)' THEN 'sivash-tab'
    WHEN 'чонгурчи' THEN 'aqm-vodo'
    WHEN 'чонгурчи (водопойное)' THEN 'aqm-vodo'
    WHEN 'чонгъар' THEN 'sivash-tab'
    WHEN 'чонгъар (соленое озеро)' THEN 'sivash-tab'
    WHEN 'чонгъурчы' THEN 'aqm-vodo'
    WHEN 'чонгъурчы (водопойное)' THEN 'aqm-vodo'
    WHEN 'чоргун' THEN 'chorgun'
    WHEN 'чоргун (черноречье)' THEN 'chorgun'
    WHEN 'чоргъун' THEN 'chorgun'
    WHEN 'чоргъун (черноречье)' THEN 'chorgun'
    WHEN 'чоюнчи' THEN 'simf-urozh'
    WHEN 'чоюнчи (урожайное (симф.))' THEN 'simf-urozh'
    WHEN 'чоюнчы' THEN 'simf-urozh'
    WHEN 'чоюнчы (урожайное (симф.))' THEN 'simf-urozh'
    WHEN 'чукъурча' THEN 'kuyuk-karac-bil'
    WHEN 'чукъурча (красногорье)' THEN 'kuyuk-karac-bil'
    WHEN 'чуфут-кале' THEN 'salacik'
    WHEN 'шах-мурза' THEN 'ak-muna'
    WHEN 'шах-мурза (приветное (кировский р-н))' THEN 'ak-muna'
    WHEN 'шах-мырза' THEN 'ak-muna'
    WHEN 'шах-мырза (приветное (кировский р-н))' THEN 'ak-muna'
    WHEN 'шелен' THEN 'shelen'
    WHEN 'шелен (громовка)' THEN 'shelen'
    WHEN 'шелковичное' THEN 'kous'
    WHEN 'широкое' THEN 'altar'
    WHEN 'штормовое' THEN 'saq-shtormovoe'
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
    WHEN 'эрмени-базар' THEN 'orq-armyansk'
    WHEN 'эрмени-базар (армянск)' THEN 'orq-armyansk'
    WHEN 'эсен-эки' THEN 'savat-sov'
    WHEN 'эсен-эки (пушкино)' THEN 'savat-sov'
    WHEN 'эски-али-кеч' THEN 'cur-aleksey'
    WHEN 'эски-али-кеч (алексеевка)' THEN 'cur-aleksey'
    WHEN 'эски-лез' THEN 'aq-qaya-simf'
    WHEN 'эски-лез (скворцово)' THEN 'aq-qaya-simf'
    WHEN 'эски-орда' THEN 'tabuldi'
    WHEN 'эски-орда (лозовое)' THEN 'tabuldi'
    WHEN 'эски-сарай' THEN 'eski-saray'
    WHEN 'эски-сарай (пионерское)' THEN 'eski-saray'
    WHEN 'южное' THEN 'feo-yuriev'
    WHEN 'юревка' THEN 'feo-yuriev'
    WHEN 'юревка (южное)' THEN 'feo-yuriev'
    WHEN 'юрьевка' THEN 'feo-yuriev'
    WHEN 'юрьевка (кефе)' THEN 'feo-yuriev'
    WHEN 'ягмурча' THEN 'fontany'
    WHEN 'ягмурча (фонтаны)' THEN 'fontany'
    WHEN 'ягъмурча' THEN 'fontany'
    WHEN 'ягъмурча (фонтаны)' THEN 'fontany'
    WHEN 'ялан-туш' THEN 'orq-bratskoe'
    WHEN 'ялан-туш (братское)' THEN 'orq-bratskoe'
    WHEN 'ялы-мойнак' THEN 'kezlev-zaozer'
    WHEN 'ялы-мойнак (заозерное)' THEN 'kezlev-zaozer'
    WHEN 'ялы-мойнакъ' THEN 'kezlev-zaozer'
    WHEN 'ялы-мойнакъ (заозерное)' THEN 'kezlev-zaozer'
    WHEN 'янтарное' THEN 'cuyunca'
    WHEN 'янъы-къапу' THEN 'orq-krasnoperek'
    WHEN 'янъы-къапу (красноперекопск)' THEN 'orq-krasnoperek'
    WHEN 'янъы-къарагъурт' THEN 'saq-zerno'
    WHEN 'янъы-къарагъурт (зерновое)' THEN 'saq-zerno'
    WHEN 'янъы-сарабуз' THEN 'simf-ukrom'
    WHEN 'янъы-сарабуз (укромное)' THEN 'simf-ukrom'
    WHEN 'яны-капу' THEN 'orq-krasnoperek'
    WHEN 'яны-капу (красноперекопск)' THEN 'orq-krasnoperek'
    WHEN 'яны-карагурт' THEN 'saq-zerno'
    WHEN 'яны-карагурт (зерновое)' THEN 'saq-zerno'
    WHEN 'яны-сарабуз' THEN 'simf-ukrom'
    WHEN 'яны-сарабуз (укромное)' THEN 'simf-ukrom'
    WHEN 'яныш-такъыл' THEN 'len-zavetn'
    WHEN 'яныш-такъыл (заветное (лен.))' THEN 'len-zavetn'
    WHEN 'яныш-такыл' THEN 'len-zavetn'
    WHEN 'яныш-такыл (заветное (лен.))' THEN 'len-zavetn'
    WHEN 'яркое' THEN 'dzh-yark'
    WHEN 'яркое поле (кир.)' THEN 'kir-yarkopol'
    WHEN 'ярылгач' THEN 'aqm-mezhvod'
    WHEN 'ярылгач (межводное)' THEN 'aqm-mezhvod'
    WHEN 'ярылгъач' THEN 'aqm-mezhvod'
    WHEN 'ярылгъач (межводное)' THEN 'aqm-mezhvod'
    WHEN 'abay-ismail' THEN 'abay-ismail'
    WHEN 'acı-bulat' THEN 'bakh-uglovoe'
    WHEN 'acı-bulat (угловое)' THEN 'bakh-uglovoe'
    WHEN 'acı-qal' THEN 'simf-chisten'
    WHEN 'acı-qal (чистенькое)' THEN 'simf-chisten'
    WHEN 'ağay' THEN 'aqs-botan'
    WHEN 'ağay (ботаническое)' THEN 'aqs-botan'
    WHEN 'ak-kaya' THEN 'ak-kaya'
    WHEN 'ak-mecet' THEN 'ak-mecet'
    WHEN 'ak-muna' THEN 'ak-muna'
    WHEN 'ak-sheyh' THEN 'ak-sheyh'
    WHEN 'ak-shora' THEN 'ak-shora'
    WHEN 'alatay' THEN 'kur-amurskoe'
    WHEN 'alatay (амурское)' THEN 'kur-amurskoe'
    WHEN 'albat' THEN 'albat'
    WHEN 'albat (куйбышево)' THEN 'albat'
    WHEN 'alma-kermen' THEN 'alma-kermen'
    WHEN 'alma-kermen (заветное)' THEN 'alma-kermen'
    WHEN 'alma-tamaq' THEN 'bakh-peschan'
    WHEN 'alma-tamaq (песчаное)' THEN 'bakh-peschan'
    WHEN 'alma-tarhan' THEN 'almaboy'
    WHEN 'alma-tarhan (красноармейское)' THEN 'almaboy'
    WHEN 'almaboy' THEN 'almaboy'
    WHEN 'altar' THEN 'altar'
    WHEN 'alupka' THEN 'alupka'
    WHEN 'alupqa' THEN 'alupka'
    WHEN 'alupqa (алупка)' THEN 'alupka'
    WHEN 'andreyevka' THEN 'nyz-zhelyab'
    WHEN 'andreyevka (seyitler)' THEN 'nyz-zhelyab'
    WHEN 'anğara' THEN 'anqara'
    WHEN 'anğara (перевальное)' THEN 'anqara'
    WHEN 'anqara' THEN 'anqara'
    WHEN 'aq-çora' THEN 'cur-pravda'
    WHEN 'aq-çora (правда)' THEN 'cur-pravda'
    WHEN 'aq-köz' THEN 'saq-ak-koz'
    WHEN 'aq-köz (митяево)' THEN 'saq-ak-koz'
    WHEN 'aq-meçit' THEN 'ak-mecet'
    WHEN 'aq-meçit (черноморское)' THEN 'ak-mecet'
    WHEN 'aq-qaya' THEN 'ak-kaya'
    WHEN 'aq-qaya (белая скала)' THEN 'ak-kaya'
    WHEN 'aq-qaya-simf' THEN 'aq-qaya-simf'
    WHEN 'aq-quyu-bitaq' THEN 'cur-gvardey'
    WHEN 'aq-quyu-bitaq (гвардейское (перв.))' THEN 'cur-gvardey'
    WHEN 'aq-şeyh' THEN 'ak-sheyh'
    WHEN 'aq-şeyh (раздольное)' THEN 'ak-sheyh'
    WHEN 'aqköz' THEN 'len-gornost'
    WHEN 'aqköz (горностаевка)' THEN 'len-gornost'
    WHEN 'aqm-artem' THEN 'aqm-artem'
    WHEN 'aqm-daln' THEN 'aqm-daln'
    WHEN 'aqm-kalin' THEN 'aqm-kalin'
    WHEN 'aqm-kirovsk' THEN 'aqm-kirovsk'
    WHEN 'aqm-krasnopol' THEN 'aqm-krasnopol'
    WHEN 'aqm-krasnoy' THEN 'aqm-krasnoy'
    WHEN 'aqm-kuzn' THEN 'aqm-kuzn'
    WHEN 'aqm-lens' THEN 'aqm-lens'
    WHEN 'aqm-maryino' THEN 'aqm-maryino'
    WHEN 'aqm-medved' THEN 'aqm-medved'
    WHEN 'aqm-mezhvod' THEN 'aqm-mezhvod'
    WHEN 'aqm-novoivan' THEN 'aqm-novoivan'
    WHEN 'aqm-novosel' THEN 'aqm-novosel'
    WHEN 'aqm-okunev' THEN 'aqm-okunev'
    WHEN 'aqm-sev' THEN 'aqm-sev'
    WHEN 'aqm-vodo' THEN 'aqm-vodo'
    WHEN 'aqs-berez' THEN 'aqs-berez'
    WHEN 'aqs-botan' THEN 'aqs-botan'
    WHEN 'aqs-chernysh' THEN 'aqs-chernysh'
    WHEN 'aqs-kovyl' THEN 'aqs-kovyl'
    WHEN 'aqs-kropot' THEN 'aqs-kropot'
    WHEN 'aqs-kukush' THEN 'aqs-kukush'
    WHEN 'aqs-novoselov' THEN 'aqs-novoselov'
    WHEN 'aqs-orlovka' THEN 'aqs-orlovka'
    WHEN 'aqs-portovoe' THEN 'aqs-portovoe'
    WHEN 'aqs-ruchy' THEN 'aqs-ruchy'
    WHEN 'aqs-sereb' THEN 'aqs-sereb'
    WHEN 'aqs-sever' THEN 'aqs-sever'
    WHEN 'aqs-slavnoe' THEN 'aqs-slavnoe'
    WHEN 'aqs-stereg' THEN 'aqs-stereg'
    WHEN 'aqs-zimino' THEN 'aqs-zimino'
    WHEN 'aqtaş' THEN 'sari-kiz'
    WHEN 'aqtaş (щелкино)' THEN 'sari-kiz'
    WHEN 'arabat' THEN 'arabat'
    WHEN 'arabat (каменское)' THEN 'arabat'
    WHEN 'argin' THEN 'argin'
    WHEN 'arğın' THEN 'argin'
    WHEN 'arğın (балки)' THEN 'argin'
    WHEN 'arma-eli' THEN 'len-bataln'
    WHEN 'arma-eli (батальное)' THEN 'len-bataln'
    WHEN 'arpat' THEN 'arpat'
    WHEN 'arpat (зеленогорье)' THEN 'arpat'
    WHEN 'aşağı-otuz' THEN 'feo-kurort'
    WHEN 'aşağı-otuz (курортное (феод.))' THEN 'feo-kurort'
    WHEN 'autka' THEN 'autka'
    WHEN 'autqa' THEN 'autka'
    WHEN 'autqa (аутка (ялта))' THEN 'autka'
    WHEN 'avel' THEN 'saq-krymskoe'
    WHEN 'avel (крымское)' THEN 'saq-krymskoe'
    WHEN 'avlu' THEN 'dzh-medved'
    WHEN 'avlu (медведевка)' THEN 'dzh-medved'
    WHEN 'ay-serez' THEN 'ay-serez'
    WHEN 'ay-serez (междуречье)' THEN 'ay-serez'
    WHEN 'ay-todor' THEN 'ay-todor-bakhch'
    WHEN 'ay-todor (гористое)' THEN 'ay-todor-bakhch'
    WHEN 'ay-todor-bakhch' THEN 'ay-todor-bakhch'
    WHEN 'ay-vasil' THEN 'ay-vasil'
    WHEN 'ay-vasil (васильевка (ялта))' THEN 'ay-vasil'
    WHEN 'ayan' THEN 'salgir-baba'
    WHEN 'ayan (заречное)' THEN 'salgir-baba'
    WHEN 'aybar' THEN 'cur-voykov'
    WHEN 'aybar (войково)' THEN 'cur-voykov'
    WHEN 'ayğır-acı' THEN 'cur-abrikos'
    WHEN 'ayğır-acı (абрикосово)' THEN 'cur-abrikos'
    WHEN 'aylan' THEN 'aylan'
    WHEN 'aylanma' THEN 'aylan'
    WHEN 'aylanma (поворотное)' THEN 'aylan'
    WHEN 'ayvazi' THEN 'ayvazi'
    WHEN 'azberdi' THEN 'bakh-plodov'
    WHEN 'azberdi (плодовое)' THEN 'bakh-plodov'
    WHEN 'azek' THEN 'bakh-zhelez'
    WHEN 'azek (железнодорожное)' THEN 'bakh-zhelez'
    WHEN 'aziz' THEN 'aziz'
    WHEN 'aziz (bağçasaray)' THEN 'aziz'
    WHEN 'badana' THEN 'simf-perovo'
    WHEN 'badana (перово)' THEN 'simf-perovo'
    WHEN 'bağaylı' THEN 'saq-frunze'
    WHEN 'bağaylı (фрунзе)' THEN 'saq-frunze'
    WHEN 'bağçasaray' THEN 'aziz'
    WHEN 'bağerovo' THEN 'karalar'
    WHEN 'bağerovo (багерово)' THEN 'karalar'
    WHEN 'bakh-aromat' THEN 'bakh-aromat'
    WHEN 'bakh-dolin' THEN 'bakh-dolin'
    WHEN 'bakh-holmov' THEN 'bakh-holmov'
    WHEN 'bakh-kashtan' THEN 'bakh-kashtan'
    WHEN 'bakh-krasnom' THEN 'bakh-krasnom'
    WHEN 'bakh-novopav' THEN 'bakh-novopav'
    WHEN 'bakh-peschan' THEN 'bakh-peschan'
    WHEN 'bakh-plodov' THEN 'bakh-plodov'
    WHEN 'bakh-tabachn' THEN 'bakh-tabachn'
    WHEN 'bakh-tenist' THEN 'bakh-tenist'
    WHEN 'bakh-turgen' THEN 'bakh-turgen'
    WHEN 'bakh-uglovoe' THEN 'bakh-uglovoe'
    WHEN 'bakh-vilino' THEN 'bakh-vilino'
    WHEN 'bakh-zhelez' THEN 'bakh-zhelez'
    WHEN 'balla' THEN 'aqm-medved'
    WHEN 'balla (медведево)' THEN 'aqm-medved'
    WHEN 'baqal' THEN 'aqs-slavnoe'
    WHEN 'baqal (славное)' THEN 'aqs-slavnoe'
    WHEN 'baqal-qosa' THEN 'aqs-stereg'
    WHEN 'baqal-qosa (стерегущее)' THEN 'aqs-stereg'
    WHEN 'baqsı' THEN 'len-glazov'
    WHEN 'baqsı (глазовка)' THEN 'len-glazov'
    WHEN 'barın' THEN 'dzh-staln'
    WHEN 'barın (стальное)' THEN 'dzh-staln'
    WHEN 'bayat' THEN 'aqm-daln'
    WHEN 'bayat (далекое)' THEN 'aqm-daln'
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
    WHEN 'beşüy-eli' THEN 'cur-stahan'
    WHEN 'beşüy-eli (стахановка)' THEN 'cur-stahan'
    WHEN 'beşüyli' THEN 'kur-pyatihat'
    WHEN 'beşüyli (пятихатка)' THEN 'kur-pyatihat'
    WHEN 'bil-chernop' THEN 'bil-chernop'
    WHEN 'bil-krinich' THEN 'bil-krinich'
    WHEN 'bil-litvin' THEN 'bil-litvin'
    WHEN 'bil-michur' THEN 'bil-michur'
    WHEN 'bil-novozh' THEN 'bil-novozh'
    WHEN 'bil-pchel' THEN 'bil-pchel'
    WHEN 'bil-zemlyan' THEN 'bil-zemlyan'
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
    WHEN 'boğay' THEN 'saq-suvorovskoe'
    WHEN 'boğay (суворовское)' THEN 'saq-suvorovskoe'
    WHEN 'botköy' THEN 'qurum-simf'
    WHEN 'botköy (дубки)' THEN 'qurum-simf'
    WHEN 'bulganak' THEN 'bulganak'
    WHEN 'bulğanaq' THEN 'bulganak'
    WHEN 'bulğanaq (кольчугино)' THEN 'bulganak'
    WHEN 'buraş' THEN 'burash'
    WHEN 'buraş (михайловка)' THEN 'burash'
    WHEN 'burash' THEN 'burash'
    WHEN 'burlük' THEN 'bakh-vilino'
    WHEN 'burlük (вилино)' THEN 'bakh-vilino'
    WHEN 'bürlük (ленское)' THEN 'aqm-lens'
    WHEN 'bürlük (мельничное)' THEN 'biyuk-karasu'
    WHEN 'burulca' THEN 'burulca'
    WHEN 'burulça' THEN 'burulca'
    WHEN 'burulça (ароматное)' THEN 'burulca'
    WHEN 'burunduq' THEN 'bil-krinich'
    WHEN 'burunduq (криничное)' THEN 'bil-krinich'
    WHEN 'büyük-alqalı (косточковка)' THEN 'kuru-ciltik'
    WHEN 'büyük-alqalı (яркое)' THEN 'dzh-yark'
    WHEN 'büyük-ass' THEN 'aqs-orlovka'
    WHEN 'büyük-ass (орловка (раздольн.))' THEN 'aqs-orlovka'
    WHEN 'büyük-buzav' THEN 'cur-susan'
    WHEN 'büyük-buzav (сусанино)' THEN 'cur-susan'
    WHEN 'büyük-köy' THEN 'nyz-chkalovo'
    WHEN 'büyük-köy (чкалово)' THEN 'nyz-chkalovo'
    WHEN 'büyük-lambat' THEN 'biyuk-lambat'
    WHEN 'büyük-lambat (малый маяк)' THEN 'biyuk-lambat'
    WHEN 'büyük-muskomiya' THEN 'altar'
    WHEN 'büyük-muskomiya (широкое)' THEN 'altar'
    WHEN 'büyük-onlar' THEN 'biyuk-onlar'
    WHEN 'büyük-onlar (октябрьское)' THEN 'biyuk-onlar'
    WHEN 'büyük-özenbaş' THEN 'biyuk-ozenbas'
    WHEN 'büyük-özenbaş (счастливое)' THEN 'biyuk-ozenbas'
    WHEN 'büyük-qaragöz' THEN 'ayvazi'
    WHEN 'büyük-qaragöz (первомайское (кир.))' THEN 'ayvazi'
    WHEN 'büyük-qıyat' THEN 'orq-ilyinka'
    WHEN 'büyük-qıyat (ильинка)' THEN 'orq-ilyinka'
    WHEN 'büyük-sunaq' THEN 'biyuk-sunak'
    WHEN 'büyük-sunaq (чистенькое (джанкой))' THEN 'biyuk-sunak'
    WHEN 'büyük-süyren' THEN 'biyuk-syuyren'
    WHEN 'büyük-süyren (танковое)' THEN 'biyuk-syuyren'
    WHEN 'büyük-yanköy' THEN 'biyuk-yankoy'
    WHEN 'büyük-yanköy (мраморное)' THEN 'biyuk-yankoy'
    WHEN 'cadra-şeyh-eli' THEN 'dzh-loba'
    WHEN 'cadra-şeyh-eli (лобаново)' THEN 'dzh-loba'
    WHEN 'can-baba' THEN 'aqm-maryino'
    WHEN 'can-baba (марьино)' THEN 'aqm-maryino'
    WHEN 'canğara' THEN 'orq-suvorov'
    WHEN 'canğara (суворово)' THEN 'orq-suvorov'
    WHEN 'canköy' THEN 'dzhankoy'
    WHEN 'canköy (джанкой)' THEN 'dzhankoy'
    WHEN 'caylav' THEN 'aqm-sev'
    WHEN 'caylav (северное)' THEN 'aqm-sev'
    WHEN 'çegelek' THEN 'aqm-kuzn'
    WHEN 'çegelek (кузнецкое)' THEN 'aqm-kuzn'
    WHEN 'cemçujina qırıma' THEN 'kir-zhemch'
    WHEN 'cemçujina qırıma (жемчужина крыма)' THEN 'kir-zhemch'
    WHEN 'çerkez-kermen' THEN 'bakh-krasnom'
    WHEN 'çerkez-kermen (красный мак)' THEN 'bakh-krasnom'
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
    WHEN 'çonğurçı' THEN 'aqm-vodo'
    WHEN 'çonğurçı (водопойное)' THEN 'aqm-vodo'
    WHEN 'çoqraq' THEN 'kezlev-novooz'
    WHEN 'çoqraq (новоозерное)' THEN 'kezlev-novooz'
    WHEN 'çoqurça' THEN 'cokurca'
    WHEN 'çoqurça (луговое)' THEN 'cokurca'
    WHEN 'çorğun' THEN 'chorgun'
    WHEN 'çorğun (черноречье)' THEN 'chorgun'
    WHEN 'çoyunçı' THEN 'simf-urozh'
    WHEN 'çoyunçı (урожайное (симф.))' THEN 'simf-urozh'
    WHEN 'çufut-qale' THEN 'salacik'
    WHEN 'cumay-kesek' THEN 'abay-ismail'
    WHEN 'cumay-kesek (золотое поле)' THEN 'abay-ismail'
    WHEN 'çuqurça' THEN 'kuyuk-karac-bil'
    WHEN 'çuqurça (красногорье)' THEN 'kuyuk-karac-bil'
    WHEN 'cur-abrikos' THEN 'cur-abrikos'
    WHEN 'cur-aleksey' THEN 'cur-aleksey'
    WHEN 'cur-grishin' THEN 'cur-grishin'
    WHEN 'cur-gvardey' THEN 'cur-gvardey'
    WHEN 'cur-kalin' THEN 'cur-kalin'
    WHEN 'cur-kormov' THEN 'cur-kormov'
    WHEN 'cur-krestyan' THEN 'cur-krestyan'
    WHEN 'cur-oktyabr' THEN 'cur-oktyabr'
    WHEN 'cur-ostrov' THEN 'cur-ostrov'
    WHEN 'cur-pravda' THEN 'cur-pravda'
    WHEN 'cur-sarybash' THEN 'cur-sarybash'
    WHEN 'cur-stahan' THEN 'cur-stahan'
    WHEN 'cur-stepn' THEN 'cur-stepn'
    WHEN 'cur-susan' THEN 'cur-susan'
    WHEN 'cur-voykov' THEN 'cur-voykov'
    WHEN 'curçı' THEN 'dzhurci'
    WHEN 'curçı (первомайское)' THEN 'dzhurci'
    WHEN 'cuyunca' THEN 'cuyunca'
    WHEN 'dair' THEN 'dair'
    WHEN 'demirci' THEN 'demirdji'
    WHEN 'demirci (лучистое)' THEN 'demirdji'
    WHEN 'demirdji' THEN 'demirdji'
    WHEN 'dere-sal' THEN 'len-chistop'
    WHEN 'dere-sal (чистополье)' THEN 'len-chistop'
    WHEN 'derekoy' THEN 'derekoy'
    WHEN 'dereköy' THEN 'derekoy'
    WHEN 'dereköy (дерекой (ялта))' THEN 'derekoy'
    WHEN 'dermenköy' THEN 'tuzlu-sheyh'
    WHEN 'dermenköy (пруды)' THEN 'tuzlu-sheyh'
    WHEN 'doñuzlav' THEN 'kezlev-mirny'
    WHEN 'doñuzlav (мирный)' THEN 'kezlev-mirny'
    WHEN 'doñuzlav-qıpçaq' THEN 'aqm-krasnoy'
    WHEN 'doñuzlav-qıpçaq (красноярское)' THEN 'aqm-krasnoy'
    WHEN 'drofino' THEN 'nyz-drofino'
    WHEN 'drofino (дрофино)' THEN 'nyz-drofino'
    WHEN 'duldur' THEN 'nyz-zorkino'
    WHEN 'duldur (зоркино)' THEN 'nyz-zorkino'
    WHEN 'dzh-kondr' THEN 'dzh-kondr'
    WHEN 'dzh-loba' THEN 'dzh-loba'
    WHEN 'dzh-lugan' THEN 'dzh-lugan'
    WHEN 'dzh-maslovo' THEN 'dzh-maslovo'
    WHEN 'dzh-medved' THEN 'dzh-medved'
    WHEN 'dzh-pobed' THEN 'dzh-pobed'
    WHEN 'dzh-prostor' THEN 'dzh-prostor'
    WHEN 'dzh-roskosh' THEN 'dzh-roskosh'
    WHEN 'dzh-staln' THEN 'dzh-staln'
    WHEN 'dzh-svetl' THEN 'dzh-svetl'
    WHEN 'dzh-tchaik' THEN 'dzh-tchaik'
    WHEN 'dzh-yark' THEN 'dzh-yark'
    WHEN 'dzh-yarkopol' THEN 'dzh-yarkopol'
    WHEN 'dzh-zavet' THEN 'dzh-zavet'
    WHEN 'dzhankoy' THEN 'dzhankoy'
    WHEN 'dzhurci' THEN 'dzhurci'
    WHEN 'ermeni-bazar' THEN 'orq-armyansk'
    WHEN 'ermeni-bazar (армянск)' THEN 'orq-armyansk'
    WHEN 'esen-eki' THEN 'savat-sov'
    WHEN 'esen-eki (пушкино)' THEN 'savat-sov'
    WHEN 'eski qırım' THEN 'solhat'
    WHEN 'eski-ali-keç' THEN 'cur-aleksey'
    WHEN 'eski-ali-keç (алексеевка)' THEN 'cur-aleksey'
    WHEN 'eski-lez' THEN 'aq-qaya-simf'
    WHEN 'eski-lez (скворцово)' THEN 'aq-qaya-simf'
    WHEN 'eski-orda' THEN 'tabuldi'
    WHEN 'eski-orda (лозовое)' THEN 'tabuldi'
    WHEN 'eski-saray' THEN 'eski-saray'
    WHEN 'eski-saray (пионерское)' THEN 'eski-saray'
    WHEN 'feo-beregov' THEN 'feo-beregov'
    WHEN 'feo-kurort' THEN 'feo-kurort'
    WHEN 'feo-ordzhon' THEN 'feo-ordzhon'
    WHEN 'feo-primor' THEN 'feo-primor'
    WHEN 'feo-yuriev' THEN 'feo-yuriev'
    WHEN 'filatovka' THEN 'orq-filat'
    WHEN 'filatovka (филатовка)' THEN 'orq-filat'
    WHEN 'fontany' THEN 'fontany'
    WHEN 'foros' THEN 'foros'
    WHEN 'foros (форос)' THEN 'foros'
    WHEN 'foti-sala' THEN 'foti-sala'
    WHEN 'foti-sala (голубинка)' THEN 'foti-sala'
    WHEN 'fraydorf' THEN 'aqs-novoselov'
    WHEN 'fraydorf (новоселовское)' THEN 'aqs-novoselov'
    WHEN 'gavro' THEN 'gavro'
    WHEN 'gavro (плотинное)' THEN 'gavro'
    WHEN 'gurzuf' THEN 'gurzuf'
    WHEN 'ğurzuv' THEN 'gurzuf'
    WHEN 'ğurzuv (гурзуф)' THEN 'gurzuf'
    WHEN 'hoca-sala' THEN 'koc-sala'
    WHEN 'hoca-sala (ходжа-сала)' THEN 'koc-sala'
    WHEN 'icki' THEN 'icki'
    WHEN 'içki' THEN 'icki'
    WHEN 'içki (советский)' THEN 'icki'
    WHEN 'inkerman' THEN 'inkerman'
    WHEN 'inkerman (инкерман)' THEN 'inkerman'
    WHEN 'islam-terek' THEN 'islam-terek'
    WHEN 'islâm-terek' THEN 'islam-terek'
    WHEN 'islâm-terek (кировское)' THEN 'islam-terek'
    WHEN 'ismail-bey' THEN 'kezlev-ismai'
    WHEN 'ismail-bey (исмаил-бей)' THEN 'kezlev-ismai'
    WHEN 'işün' THEN 'orq-ishun'
    WHEN 'işün (ишунь)' THEN 'orq-ishun'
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
    WHEN 'keñ-toğay' THEN 'bil-litvin'
    WHEN 'keñ-toğay (литвиненково)' THEN 'bil-litvin'
    WHEN 'kenegez (новоивановка)' THEN 'aqm-novoivan'
    WHEN 'kenegez (yedi-quyu)' THEN 'len-lenin'
    WHEN 'kerch' THEN 'kerch'
    WHEN 'keriç' THEN 'kerch'
    WHEN 'keriç (керчь)' THEN 'kerch'
    WHEN 'kermençik' THEN 'qoca-sal'
    WHEN 'kermençik (высокое)' THEN 'qoca-sal'
    WHEN 'kezlev' THEN 'kezlev'
    WHEN 'kezlev (евпатория)' THEN 'kezlev'
    WHEN 'kezlev-gagar' THEN 'kezlev-gagar'
    WHEN 'kezlev-ismai' THEN 'kezlev-ismai'
    WHEN 'kezlev-mirny' THEN 'kezlev-mirny'
    WHEN 'kezlev-novooz' THEN 'kezlev-novooz'
    WHEN 'kezlev-romash' THEN 'kezlev-romash'
    WHEN 'kezlev-sputnik' THEN 'kezlev-sputnik'
    WHEN 'kezlev-zaozer' THEN 'kezlev-zaozer'
    WHEN 'kikeneiz' THEN 'kikeneiz'
    WHEN 'kikeneiz (оползневое)' THEN 'kikeneiz'
    WHEN 'kir-abrikos' THEN 'kir-abrikos'
    WHEN 'kir-tokarev' THEN 'kir-tokarev'
    WHEN 'kir-yarkopol' THEN 'kir-yarkopol'
    WHEN 'kir-zhemch' THEN 'kir-zhemch'
    WHEN 'kişmiş' THEN 'bakh-tabachn'
    WHEN 'kişmiş (табачное)' THEN 'bakh-tabachn'
    WHEN 'kiyat' THEN 'kiyat'
    WHEN 'kiziltas' THEN 'kiziltas'
    WHEN 'kiziltas-feod' THEN 'kiziltas-feod'
    WHEN 'koc-sala' THEN 'koc-sala'
    WHEN 'kök-taş' THEN 'bakh-kashtan'
    WHEN 'kök-taş (каштаны)' THEN 'bakh-kashtan'
    WHEN 'kokkoz' THEN 'kokkoz'
    WHEN 'kökkoz' THEN 'kokkoz'
    WHEN 'kökkoz (соколиное)' THEN 'kokkoz'
    WHEN 'koktas' THEN 'koktas'
    WHEN 'köktaş' THEN 'koktas'
    WHEN 'köktaş (синекаменка)' THEN 'koktas'
    WHEN 'koktebel' THEN 'koktebel'
    WHEN 'köktebel' THEN 'koktebel'
    WHEN 'köktebel (коктебель)' THEN 'koktebel'
    WHEN 'köp-qarı' THEN 'aqs-ruchy'
    WHEN 'köp-qarı (ручьи)' THEN 'aqs-ruchy'
    WHEN 'korbek' THEN 'korbek'
    WHEN 'körbek' THEN 'korbek'
    WHEN 'körbek (изобильное)' THEN 'korbek'
    WHEN 'körbekül' THEN 'korbek'
    WHEN 'koreiz' THEN 'koreniz'
    WHEN 'koreiz (кореиз)' THEN 'koreniz'
    WHEN 'koreniz' THEN 'koreniz'
    WHEN 'kous' THEN 'kous'
    WHEN 'koz' THEN 'koz'
    WHEN 'küçük-alqalı' THEN 'dzh-zavet'
    WHEN 'küçük-alqalı (завет-ленинский)' THEN 'dzh-zavet'
    WHEN 'küçük-boraş' THEN 'cur-oktyabr'
    WHEN 'küçük-boraş (октябрьское (перв.))' THEN 'cur-oktyabr'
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
    WHEN 'kül-çora' THEN 'sov-nekras'
    WHEN 'kül-çora (некрасовка)' THEN 'sov-nekras'
    WHEN 'külçük' THEN 'simf-rodnik'
    WHEN 'külçük (родниково)' THEN 'simf-rodnik'
    WHEN 'kur-amurskoe' THEN 'kur-amurskoe'
    WHEN 'kur-kalinino' THEN 'kur-kalinino'
    WHEN 'kur-krasnozn' THEN 'kur-krasnozn'
    WHEN 'kur-maryanovka' THEN 'kur-maryanovka'
    WHEN 'kur-nayden' THEN 'kur-nayden'
    WHEN 'kur-petrovka' THEN 'kur-petrovka'
    WHEN 'kur-poltavka' THEN 'kur-poltavka'
    WHEN 'kur-pyatihat' THEN 'kur-pyatihat'
    WHEN 'kur-rovnoye' THEN 'kur-rovnoye'
    WHEN 'kur-voshod' THEN 'kur-voshod'
    WHEN 'kurman' THEN 'kurman'
    WHEN 'kuru-ciltik' THEN 'kuru-ciltik'
    WHEN 'kuru-uzen' THEN 'kuru-uzen'
    WHEN 'kutlak' THEN 'kutlak'
    WHEN 'kuyuk-karac' THEN 'kuyuk-karac'
    WHEN 'kuyuk-karac-bil' THEN 'kuyuk-karac-bil'
    WHEN 'laka' THEN 'laka'
    WHEN 'laqa' THEN 'laka'
    WHEN 'laqa (горянка)' THEN 'laka'
    WHEN 'len-bataln' THEN 'len-bataln'
    WHEN 'len-chistop' THEN 'len-chistop'
    WHEN 'len-glazov' THEN 'len-glazov'
    WHEN 'len-gornost' THEN 'len-gornost'
    WHEN 'len-kalin' THEN 'len-kalin'
    WHEN 'len-kirovo' THEN 'len-kirovo'
    WHEN 'len-lenin' THEN 'len-lenin'
    WHEN 'len-marfov' THEN 'len-marfov'
    WHEN 'len-novon' THEN 'len-novon'
    WHEN 'len-oktyabr' THEN 'len-oktyabr'
    WHEN 'len-ostan' THEN 'len-ostan'
    WHEN 'len-semisot' THEN 'len-semisot'
    WHEN 'len-voykovo' THEN 'len-voykovo'
    WHEN 'len-zavetn' THEN 'len-zavetn'
    WHEN 'mağazinka' THEN 'orq-magaz'
    WHEN 'mağazinka (магазинка)' THEN 'orq-magaz'
    WHEN 'mamaşay' THEN 'mamashay'
    WHEN 'mamaşay (орловка)' THEN 'mamashay'
    WHEN 'mamashay' THEN 'mamashay'
    WHEN 'mamay' THEN 'saq-mamay'
    WHEN 'mamay (каменоломня)' THEN 'saq-mamay'
    WHEN 'mamut-sultan' THEN 'mamut-sultan'
    WHEN 'mamut-sultan (доброе)' THEN 'mamut-sultan'
    WHEN 'manay' THEN 'aqs-kovyl'
    WHEN 'manay (ковыльное)' THEN 'aqs-kovyl'
    WHEN 'mangus' THEN 'mangus'
    WHEN 'manğuş' THEN 'mangus'
    WHEN 'manğuş (прохладное)' THEN 'mangus'
    WHEN 'marfovka' THEN 'len-marfov'
    WHEN 'marfovka (марфовка)' THEN 'len-marfov'
    WHEN 'markur' THEN 'markur'
    WHEN 'markur (поляна)' THEN 'markur'
    WHEN 'maryanovka' THEN 'kur-maryanovka'
    WHEN 'maryanovka (марьяновка)' THEN 'kur-maryanovka'
    WHEN 'massandra' THEN 'massandra'
    WHEN 'massandra (массандра)' THEN 'massandra'
    WHEN 'mazanka' THEN 'simf-mazanka'
    WHEN 'mazanka (мазанка)' THEN 'simf-mazanka'
    WHEN 'mirza-qoyaş' THEN 'orq-krasnoarm'
    WHEN 'mirza-qoyaş (красноармейское (красн.))' THEN 'orq-krasnoarm'
    WHEN 'molodöjnoye' THEN 'simf-molod'
    WHEN 'molodöjnoye (молодежное)' THEN 'simf-molod'
    WHEN 'mşatka' THEN 'mushkor'
    WHEN 'mşatka (санаторное)' THEN 'mushkor'
    WHEN 'muniy' THEN 'cur-stepn'
    WHEN 'muniy (степное)' THEN 'cur-stepn'
    WHEN 'mushkor' THEN 'mushkor'
    WHEN 'nasipköy' THEN 'nasyb'
    WHEN 'nasipköy (насыпное)' THEN 'nasyb'
    WHEN 'nasyb' THEN 'nasyb'
    WHEN 'nayleben' THEN 'kur-voshod'
    WHEN 'nayleben (восход)' THEN 'kur-voshod'
    WHEN 'nayman' THEN 'kir-abrikos'
    WHEN 'nayman (абрикосовка)' THEN 'kir-abrikos'
    WHEN 'neyman' THEN 'dzh-prostor'
    WHEN 'neyman (просторное)' THEN 'dzh-prostor'
    WHEN 'nikolayevka' THEN 'simf-nikolaev'
    WHEN 'nikolayevka (николаевка)' THEN 'simf-nikolaev'
    WHEN 'novonikolayevka' THEN 'len-novon'
    WHEN 'novonikolayevka (новониколаевка)' THEN 'len-novon'
    WHEN 'novopavlovka' THEN 'bakh-novopav'
    WHEN 'novopavlovka (новопавловка)' THEN 'bakh-novopav'
    WHEN 'nyz-chkalovo' THEN 'nyz-chkalovo'
    WHEN 'nyz-drofino' THEN 'nyz-drofino'
    WHEN 'nyz-listven' THEN 'nyz-listven'
    WHEN 'nyz-pshenich' THEN 'nyz-pshenich'
    WHEN 'nyz-zhelyab' THEN 'nyz-zhelyab'
    WHEN 'nyz-zorkino' THEN 'nyz-zorkino'
    WHEN 'oğuz-oğlu' THEN 'aqs-chernysh'
    WHEN 'oğuz-oğlu (чернышево)' THEN 'aqs-chernysh'
    WHEN 'oktâbr (aq-şeyh)' THEN 'aqs-sereb'
    WHEN 'oktâbr (keriç)' THEN 'len-oktyabr'
    WHEN 'olenevka' THEN 'olenevka'
    WHEN 'or-qapu' THEN 'perekop'
    WHEN 'or-qapu (перекоп)' THEN 'perekop'
    WHEN 'orehovo' THEN 'saq-tuzla'
    WHEN 'orehovo (орехово)' THEN 'saq-tuzla'
    WHEN 'orman-acı' THEN 'cur-kalin'
    WHEN 'orman-acı (калинино)' THEN 'cur-kalin'
    WHEN 'orq-armyansk' THEN 'orq-armyansk'
    WHEN 'orq-bratskoe' THEN 'orq-bratskoe'
    WHEN 'orq-filat' THEN 'orq-filat'
    WHEN 'orq-ilyinka' THEN 'orq-ilyinka'
    WHEN 'orq-ishun' THEN 'orq-ishun'
    WHEN 'orq-krasnoarm' THEN 'orq-krasnoarm'
    WHEN 'orq-krasnoperek' THEN 'orq-krasnoperek'
    WHEN 'orq-magaz' THEN 'orq-magaz'
    WHEN 'orq-orlovsk' THEN 'orq-orlovsk'
    WHEN 'orq-pochet' THEN 'orq-pochet'
    WHEN 'orq-sovhoz' THEN 'orq-sovhoz'
    WHEN 'orq-suvorov' THEN 'orq-suvorov'
    WHEN 'orq-vishnevka' THEN 'orq-vishnevka'
    WHEN 'orq-volosh' THEN 'orq-volosh'
    WHEN 'orq-voyinka' THEN 'orq-voyinka'
    WHEN 'orta-mamay' THEN 'saq-geykova'
    WHEN 'orta-mamay (трудовое)' THEN 'saq-geykova'
    WHEN 'ortalan' THEN 'bil-zemlyan'
    WHEN 'ortalan (земляничное)' THEN 'bil-zemlyan'
    WHEN 'otar' THEN 'saq-veselovka'
    WHEN 'otar (веселовка)' THEN 'saq-veselovka'
    WHEN 'otar-aqtaçı' THEN 'aqm-kalin'
    WHEN 'otar-aqtaçı (калиновка)' THEN 'aqm-kalin'
    WHEN 'otar-bolaq' THEN 'kur-poltavka'
    WHEN 'otar-bolaq (полтавка)' THEN 'kur-poltavka'
    WHEN 'otar-moynaq' THEN 'saq-uyutnoe'
    WHEN 'otar-moynaq (уютное)' THEN 'saq-uyutnoe'
    WHEN 'otuz' THEN 'otuz'
    WHEN 'otuz (щебетовка)' THEN 'otuz'
    WHEN 'oybur' THEN 'saq-popovka'
    WHEN 'oybur (поповка)' THEN 'saq-popovka'
    WHEN 'partenit' THEN 'partenit'
    WHEN 'partenit (партенит)' THEN 'partenit'
    WHEN 'perekop' THEN 'perekop'
    WHEN 'peretsfeld' THEN 'aqs-zimino'
    WHEN 'peretsfeld (зимино)' THEN 'aqs-zimino'
    WHEN 'petrovka' THEN 'kur-petrovka'
    WHEN 'petrovka (петровка)' THEN 'kur-petrovka'
    WHEN 'qaburçaq' THEN 'bil-michur'
    WHEN 'qaburçaq (мичуринское)' THEN 'bil-michur'
    WHEN 'qaça' THEN 'kacha'
    WHEN 'qaça (кача)' THEN 'kacha'
    WHEN 'qalay' THEN 'kalay'
    WHEN 'qalay (азовское)' THEN 'kalay'
    WHEN 'qalımtay' THEN 'bakh-tenist'
    WHEN 'qalımtay (тенистое)' THEN 'bakh-tenist'
    WHEN 'qamış' THEN 'feo-primor'
    WHEN 'qamış (приморский)' THEN 'feo-primor'
    WHEN 'qamışınqa' THEN 'ciyerci'
    WHEN 'qamışınqa (камышинка)' THEN 'ciyerci'
    WHEN 'qapsihor' THEN 'kapsihor'
    WHEN 'qapsihor (морское)' THEN 'kapsihor'
    WHEN 'qara-asan' THEN 'kur-rovnoye'
    WHEN 'qara-asan (ровное)' THEN 'kur-rovnoye'
    WHEN 'qara-canay' THEN 'aqm-novosel'
    WHEN 'qara-canay (новосельское)' THEN 'aqm-novosel'
    WHEN 'qara-merkit' THEN 'aqs-kukush'
    WHEN 'qara-merkit (кукушкино)' THEN 'aqs-kukush'
    WHEN 'qara-qıyat (заречье)' THEN 'seyit-eli'
    WHEN 'qara-qıyat (içki)' THEN 'sov-dmitrov'
    WHEN 'qara-qıyat (saq)' THEN 'saq-stolkovo'
    WHEN 'qara-töbe' THEN 'saq-mikhaylovka'
    WHEN 'qara-töbe (михайловка)' THEN 'saq-mikhaylovka'
    WHEN 'qarabay' THEN 'karabay'
    WHEN 'qarabay (богатое)' THEN 'karabay'
    WHEN 'qarac' THEN 'dzh-lugan'
    WHEN 'qaraç' THEN 'kuyuk-karac'
    WHEN 'qarac (луганское)' THEN 'dzh-lugan'
    WHEN 'qaraç (трудолюбово)' THEN 'kuyuk-karac'
    WHEN 'qaraca' THEN 'olenevka'
    WHEN 'qaraca (оленевка)' THEN 'olenevka'
    WHEN 'qaraça-orlov' THEN 'orq-orlovsk'
    WHEN 'qaraça-orlov (орловское)' THEN 'orq-orlovsk'
    WHEN 'qaraçöl' THEN 'bil-chernop'
    WHEN 'qaraçöl (чернополье)' THEN 'bil-chernop'
    WHEN 'qaranğıt' THEN 'kur-krasnozn'
    WHEN 'qaranğıt (краснознаменка)' THEN 'kur-krasnozn'
    WHEN 'qaraqç' THEN 'dzh-yarkopol'
    WHEN 'qaraqç (яркое поле)' THEN 'dzh-yarkopol'
    WHEN 'qarasuvbazar' THEN 'karasubazar'
    WHEN 'qarasuvbazar (белогорск)' THEN 'karasubazar'
    WHEN 'qarlav' THEN 'saq-shtormovoe'
    WHEN 'qarlav (штормовое)' THEN 'saq-shtormovoe'
    WHEN 'qarsa' THEN 'len-kirovo'
    WHEN 'qarsa (кирово)' THEN 'len-kirovo'
    WHEN 'qaterlez' THEN 'len-voykovo'
    WHEN 'qaterlez (войково (керчь))' THEN 'len-voykovo'
    WHEN 'qayğador' THEN 'feo-ordzhon'
    WHEN 'qayğador (орджоникидзе)' THEN 'feo-ordzhon'
    WHEN 'qaynaş' THEN 'sov-krasnofl'
    WHEN 'qaynaş (краснофлотское)' THEN 'sov-krasnofl'
    WHEN 'qazan-pir' THEN 'kur-kalinino'
    WHEN 'qazan-pir (калинино (курм.))' THEN 'kur-kalinino'
    WHEN 'qazantip' THEN 'kazantip'
    WHEN 'qazantip (мысовое)' THEN 'kazantip'
    WHEN 'qırq-içki' THEN 'sov-ilich'
    WHEN 'qırq-içki (ильичево (сов.))' THEN 'sov-ilich'
    WHEN 'qıyat' THEN 'kiyat'
    WHEN 'qıyat (островское)' THEN 'kiyat'
    WHEN 'qıyat-curçı' THEN 'cur-ostrov'
    WHEN 'qıyat-curçı (островское (перв.))' THEN 'cur-ostrov'
    WHEN 'qız-avul' THEN 'len-ostan'
    WHEN 'qız-avul (останино)' THEN 'len-ostan'
    WHEN 'qızıl-çonrav' THEN 'aqm-krasnopol'
    WHEN 'qızıl-çonrav (краснополье)' THEN 'aqm-krasnopol'
    WHEN 'qızıl-qoba' THEN 'taz-el'
    WHEN 'qızıl-qoba (краснолесье)' THEN 'taz-el'
    WHEN 'qızıl-terçek' THEN 'kir-yarkopol'
    WHEN 'qızıl-terçek (яркое поле (кир.))' THEN 'kir-yarkopol'
    WHEN 'qızıl-yar (ивановка)' THEN 'saq-kyzyl-yar'
    WHEN 'qızıl-yar (novofödorovka)' THEN 'saq-novofedorovka'
    WHEN 'qızıltaş (краснокаменка (феодосия))' THEN 'kiziltas-feod'
    WHEN 'qızıltaş (краснокаменка)' THEN 'kiziltas'
    WHEN 'qoca-sal' THEN 'qoca-sal'
    WHEN 'qolay-içki' THEN 'sov-zavet'
    WHEN 'qolay-içki (заветное (сов.))' THEN 'sov-zavet'
    WHEN 'qondratyevo' THEN 'dzh-kondr'
    WHEN 'qondratyevo (кондратьево)' THEN 'dzh-kondr'
    WHEN 'qoran-eli' THEN 'feo-beregov'
    WHEN 'qoran-eli (береговое (феод.))' THEN 'feo-beregov'
    WHEN 'qouş' THEN 'kous'
    WHEN 'qouş (шелковичное)' THEN 'kous'
    WHEN 'qoy-aran' THEN 'bil-novozh'
    WHEN 'qoy-aran (новожиловка)' THEN 'bil-novozh'
    WHEN 'qoy-asan' THEN 'len-kalin'
    WHEN 'qoy-asan (калиновка (лен.))' THEN 'len-kalin'
    WHEN 'qoz' THEN 'koz'
    WHEN 'qoz (солнечная долина)' THEN 'koz'
    WHEN 'qurman-kemelçi' THEN 'kurman'
    WHEN 'qurman-kemelçi (красногвардейское)' THEN 'kurman'
    WHEN 'qurtluq' THEN 'bil-pchel'
    WHEN 'qurtluq (пчелиное)' THEN 'bil-pchel'
    WHEN 'quru-özen' THEN 'kuru-uzen'
    WHEN 'quru-özen (солнечногорское)' THEN 'kuru-uzen'
    WHEN 'qurulu' THEN 'saq-vorobyevo'
    WHEN 'qurulu (воробьево)' THEN 'saq-vorobyevo'
    WHEN 'qurum-simf' THEN 'qurum-simf'
    WHEN 'qutlaq' THEN 'kutlak'
    WHEN 'qutlaq (веселое)' THEN 'kutlak'
    WHEN 'sabla' THEN 'sabla'
    WHEN 'sablı' THEN 'sabla'
    WHEN 'sablı (партизанское)' THEN 'sabla'
    WHEN 'sadır' THEN 'aqs-sever'
    WHEN 'sadır (северное (раздольн.))' THEN 'aqs-sever'
    WHEN 'şah-mırza' THEN 'ak-muna'
    WHEN 'şah-mırza (приветное (кировский р-н))' THEN 'ak-muna'
    WHEN 'saky-village' THEN 'saky-village'
    WHEN 'salacik' THEN 'salacik'
    WHEN 'salaçıq' THEN 'salacik'
    WHEN 'salaçıq (староселье)' THEN 'salacik'
    WHEN 'salgir-baba' THEN 'salgir-baba'
    WHEN 'saq' THEN 'saky-village'
    WHEN 'saq (саки)' THEN 'saky-village'
    WHEN 'saq-ak-koz' THEN 'saq-ak-koz'
    WHEN 'saq-frunze' THEN 'saq-frunze'
    WHEN 'saq-geykova' THEN 'saq-geykova'
    WHEN 'saq-kraynee' THEN 'saq-kraynee'
    WHEN 'saq-krymskoe' THEN 'saq-krymskoe'
    WHEN 'saq-kyzyl-yar' THEN 'saq-kyzyl-yar'
    WHEN 'saq-mamay' THEN 'saq-mamay'
    WHEN 'saq-mikhaylovka' THEN 'saq-mikhaylovka'
    WHEN 'saq-molocnoe' THEN 'saq-molocnoe'
    WHEN 'saq-novofedorovka' THEN 'saq-novofedorovka'
    WHEN 'saq-popovka' THEN 'saq-popovka'
    WHEN 'saq-sasyk' THEN 'saq-sasyk'
    WHEN 'saq-shtormovoe' THEN 'saq-shtormovoe'
    WHEN 'saq-stolkovo' THEN 'saq-stolkovo'
    WHEN 'saq-suvorovskoe' THEN 'saq-suvorovskoe'
    WHEN 'saq-tuzla' THEN 'saq-tuzla'
    WHEN 'saq-uyutnoe' THEN 'saq-uyutnoe'
    WHEN 'saq-veselovka' THEN 'saq-veselovka'
    WHEN 'saq-vorobyevo' THEN 'saq-vorobyevo'
    WHEN 'saq-zerno' THEN 'saq-zerno'
    WHEN 'sarabuz' THEN 'sarabuz'
    WHEN 'sarabuz (гвардейское)' THEN 'sarabuz'
    WHEN 'saraylı-qıyat' THEN 'simf-mirnoe'
    WHEN 'saraylı-qıyat (мирное)' THEN 'simf-mirnoe'
    WHEN 'sari-kiz' THEN 'sari-kiz'
    WHEN 'sari-su' THEN 'sari-su'
    WHEN 'sarı-baş' THEN 'cur-sarybash'
    WHEN 'sarı-baş (сары-баш)' THEN 'cur-sarybash'
    WHEN 'sarı-bolat' THEN 'aqs-portovoe'
    WHEN 'sarı-bolat (портовое)' THEN 'aqs-portovoe'
    WHEN 'sarı-suv' THEN 'sari-su'
    WHEN 'sarı-suv (сары-су)' THEN 'sari-su'
    WHEN 'sarıgöl' THEN 'sary-gol'
    WHEN 'sarıgöl (ближнее)' THEN 'sary-gol'
    WHEN 'sarmaş' THEN 'sarmash'
    WHEN 'sarmaş (вольное)' THEN 'sarmash'
    WHEN 'sarmash' THEN 'sarmash'
    WHEN 'sary-gol' THEN 'sary-gol'
    WHEN 'sasıq-sivaş' THEN 'saq-sasyk'
    WHEN 'sasıq-sivaş (листовое)' THEN 'saq-sasyk'
    WHEN 'savakta' THEN 'savakta'
    WHEN 'savat-sov' THEN 'savat-sov'
    WHEN 'savatqa' THEN 'savakta'
    WHEN 'savatqa (россошанка)' THEN 'savakta'
    WHEN 'şelen' THEN 'shelen'
    WHEN 'şelen (громовка)' THEN 'shelen'
    WHEN 'semisotka' THEN 'len-semisot'
    WHEN 'semisotka (семисотка)' THEN 'len-semisot'
    WHEN 'setkin' THEN 'nyz-listven'
    WHEN 'setkin (лиственное)' THEN 'nyz-listven'
    WHEN 'seyit-asan (журавки)' THEN 'seyt-asan'
    WHEN 'seyit-asan (пшеничное)' THEN 'nyz-pshenich'
    WHEN 'seyit-bulat' THEN 'dzh-roskosh'
    WHEN 'seyit-bulat (роскошное)' THEN 'dzh-roskosh'
    WHEN 'seyit-eli' THEN 'seyit-eli'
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
    WHEN 'simf-chisten' THEN 'simf-chisten'
    WHEN 'simf-mazanka' THEN 'simf-mazanka'
    WHEN 'simf-mirnoe' THEN 'simf-mirnoe'
    WHEN 'simf-molod' THEN 'simf-molod'
    WHEN 'simf-nikolaev' THEN 'simf-nikolaev'
    WHEN 'simf-perovo' THEN 'simf-perovo'
    WHEN 'simf-rodnik' THEN 'simf-rodnik'
    WHEN 'simf-trudov' THEN 'simf-trudov'
    WHEN 'simf-ukrom' THEN 'simf-ukrom'
    WHEN 'simf-urozh' THEN 'simf-urozh'
    WHEN 'sivash-tab' THEN 'sivash-tab'
    WHEN 'skele' THEN 'skele'
    WHEN 'skele (родниковское)' THEN 'skele'
    WHEN 'smidoviç' THEN 'aqs-berez'
    WHEN 'smidoviç (березовка)' THEN 'aqs-berez'
    WHEN 'solhat' THEN 'solhat'
    WHEN 'solhat (eski qırım)' THEN 'solhat'
    WHEN 'soqur-quyu' THEN 'kezlev-romash'
    WHEN 'soqur-quyu (ромашкино)' THEN 'kezlev-romash'
    WHEN 'sov-dmitrov' THEN 'sov-dmitrov'
    WHEN 'sov-ilich' THEN 'sov-ilich'
    WHEN 'sov-krasnofl' THEN 'sov-krasnofl'
    WHEN 'sov-nekras' THEN 'sov-nekras'
    WHEN 'sov-zavet' THEN 'sov-zavet'
    WHEN 'sovhoznoye' THEN 'orq-sovhoz'
    WHEN 'sovhoznoye (совхозное)' THEN 'orq-sovhoz'
    WHEN 'sputnik' THEN 'kezlev-sputnik'
    WHEN 'sputnik (kezlev)' THEN 'kezlev-sputnik'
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
    WHEN 'tabuldı' THEN 'kur-nayden'
    WHEN 'tabuldı (найденовка)' THEN 'kur-nayden'
    WHEN 'tağanaş' THEN 'dzh-tchaik'
    WHEN 'tağanaş (чайкино)' THEN 'dzh-tchaik'
    WHEN 'tağanaşmin' THEN 'dzh-maslovo'
    WHEN 'tağanaşmin (маслово)' THEN 'dzh-maslovo'
    WHEN 'tala' THEN 'tala'
    WHEN 'tama-töbe' THEN 'dzh-svetl'
    WHEN 'tama-töbe (светлое)' THEN 'dzh-svetl'
    WHEN 'tamğacı' THEN 'bayras'
    WHEN 'tamğacı (изюмовка)' THEN 'bayras'
    WHEN 'taraktas' THEN 'taraktas'
    WHEN 'taraqtaş' THEN 'taraktas'
    WHEN 'taraqtaş (дачное)' THEN 'taraktas'
    WHEN 'tarhan (вишневка)' THEN 'termen-el'
    WHEN 'tarhan (poçötnoye)' THEN 'orq-pochet'
    WHEN 'tarhan-canköy' THEN 'dzh-pobed'
    WHEN 'tarhan-canköy (победное)' THEN 'dzh-pobed'
    WHEN 'tarhan-sunaq' THEN 'orq-vishnevka'
    WHEN 'tarhan-sunaq (вишневка (красн.))' THEN 'orq-vishnevka'
    WHEN 'tarhanqut' THEN 'aqm-kirovsk'
    WHEN 'tarhanqut (кировское (черн.))' THEN 'aqm-kirovsk'
    WHEN 'tarpançı (колоски)' THEN 'kezlev-gagar'
    WHEN 'tarpançı (okunövka)' THEN 'aqm-okunev'
    WHEN 'taşlı-dair' THEN 'cuyunca'
    WHEN 'taşlı-dair (янтарное)' THEN 'cuyunca'
    WHEN 'taşlı-yar' THEN 'kir-tokarev'
    WHEN 'taşlı-yar (токарево)' THEN 'kir-tokarev'
    WHEN 'tatar-osman' THEN 'tatar-osman'
    WHEN 'tatar-osman (садовое)' THEN 'tatar-osman'
    WHEN 'tav-badrak' THEN 'tav-badrak'
    WHEN 'tav-badraq' THEN 'tav-badrak'
    WHEN 'tav-badraq (скалистое)' THEN 'tav-badrak'
    WHEN 'taygan' THEN 'taygan'
    WHEN 'tayğan' THEN 'taygan'
    WHEN 'tayğan (озерное)' THEN 'taygan'
    WHEN 'taz-el' THEN 'taz-el'
    WHEN 'teberti' THEN 'bakh-turgen'
    WHEN 'teberti (тургеневка)' THEN 'bakh-turgen'
    WHEN 'terekli-qonrat' THEN 'saq-molocnoe'
    WHEN 'terekli-qonrat (молочное)' THEN 'saq-molocnoe'
    WHEN 'termen-el' THEN 'termen-el'
    WHEN 'teşiy' THEN 'saq-kraynee'
    WHEN 'teşiy (крайнее)' THEN 'saq-kraynee'
    WHEN 'toğaylı' THEN 'cur-kormov'
    WHEN 'toğaylı (кормовое)' THEN 'cur-kormov'
    WHEN 'tokluk' THEN 'tokluk'
    WHEN 'tolakoy' THEN 'tolakoy'
    WHEN 'topçıköy' THEN 'bakh-dolin'
    WHEN 'topçıköy (долинное)' THEN 'bakh-dolin'
    WHEN 'toplı' THEN 'toply'
    WHEN 'toplı (тополевка)' THEN 'toply'
    WHEN 'toplı-köy' THEN 'tolakoy'
    WHEN 'toplı-köy (тополи)' THEN 'tolakoy'
    WHEN 'toply' THEN 'toply'
    WHEN 'toq-saba' THEN 'cur-grishin'
    WHEN 'toq-saba (гришино)' THEN 'cur-grishin'
    WHEN 'toq-şeyh' THEN 'aqs-kropot'
    WHEN 'toq-şeyh (кропоткино)' THEN 'aqs-kropot'
    WHEN 'toqa' THEN 'aqm-artem'
    WHEN 'toqa (артемовка)' THEN 'aqm-artem'
    WHEN 'toqluq' THEN 'tokluk'
    WHEN 'toqluq (богатовка)' THEN 'tokluk'
    WHEN 'totay' THEN 'ak-shora'
    WHEN 'totay (майское)' THEN 'ak-shora'
    WHEN 'trudovoye' THEN 'simf-trudov'
    WHEN 'trudovoye (трудовое)' THEN 'simf-trudov'
    WHEN 'tuak' THEN 'tuak'
    WHEN 'tuvaq' THEN 'tuak'
    WHEN 'tuvaq (рыбачье)' THEN 'tuak'
    WHEN 'tuzlu-sheyh' THEN 'tuzlu-sheyh'
    WHEN 'üç-koz' THEN 'tala'
    WHEN 'üç-koz (курское)' THEN 'tala'
    WHEN 'ulakli' THEN 'ulakli'
    WHEN 'ulaqlı' THEN 'ulakli'
    WHEN 'ulaqlı (глубокий яр)' THEN 'ulakli'
    WHEN 'ulu-kül' THEN 'cur-krestyan'
    WHEN 'ulu-kül (крестьяновка)' THEN 'cur-krestyan'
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
    WHEN 'vitim' THEN 'bakh-aromat'
    WHEN 'vitim (aromat)' THEN 'bakh-aromat'
    WHEN 'voloşino' THEN 'orq-volosh'
    WHEN 'voloşino (волошино)' THEN 'orq-volosh'
    WHEN 'voron' THEN 'voron'
    WHEN 'voron (ворон)' THEN 'voron'
    WHEN 'voyinka' THEN 'orq-voyinka'
    WHEN 'voyinka (воинка)' THEN 'orq-voyinka'
    WHEN 'yağmurça' THEN 'fontany'
    WHEN 'yağmurça (фонтаны)' THEN 'fontany'
    WHEN 'yalan-tuş' THEN 'orq-bratskoe'
    WHEN 'yalan-tuş (братское)' THEN 'orq-bratskoe'
    WHEN 'yalı-moynaq' THEN 'kezlev-zaozer'
    WHEN 'yalı-moynaq (заозерное)' THEN 'kezlev-zaozer'
    WHEN 'yañı-qapu' THEN 'orq-krasnoperek'
    WHEN 'yañı-qapu (красноперекопск)' THEN 'orq-krasnoperek'
    WHEN 'yañı-qarağurt' THEN 'saq-zerno'
    WHEN 'yañı-qarağurt (зерновое)' THEN 'saq-zerno'
    WHEN 'yañı-sarabuz' THEN 'simf-ukrom'
    WHEN 'yañı-sarabuz (укромное)' THEN 'simf-ukrom'
    WHEN 'yanış-taqıl' THEN 'len-zavetn'
    WHEN 'yanış-taqıl (заветное (лен.))' THEN 'len-zavetn'
    WHEN 'yarılğaç' THEN 'aqm-mezhvod'
    WHEN 'yarılğaç (межводное)' THEN 'aqm-mezhvod'
    WHEN 'yedi-kuyu' THEN 'yedi-kuyu'
    WHEN 'yedi-quyu' THEN 'yedi-kuyu'
    WHEN 'yedi-quyu (ленино)' THEN 'yedi-kuyu'
    WHEN 'yeni-kale' THEN 'yeni-kale'
    WHEN 'yeni-qale' THEN 'yeni-kale'
    WHEN 'yeni-qale (еникале (керчь))' THEN 'yeni-kale'
    WHEN 'yeni-sala' THEN 'yeni-sala'
    WHEN 'yeni-sala (новополье)' THEN 'yeni-sala'
    WHEN 'yüryevka' THEN 'feo-yuriev'
    WHEN 'yüryevka (южное)' THEN 'feo-yuriev'
    WHEN 'zalanköy' THEN 'bakh-holmov'
    WHEN 'zalanköy (холмовка)' THEN 'bakh-holmov'
    WHEN 'zuya' THEN 'zuya'
    WHEN 'zuya (зуя)' THEN 'zuya'
    ELSE NULL
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_village_id(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_village_id(text) TO anon, authenticated;

-- Idempotent backfill of missing village_id values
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

UPDATE public.help_requests
SET village_id = public.resolve_village_id(location)
WHERE (village_id IS NULL OR btrim(village_id) = '')
  AND location IS NOT NULL
  AND btrim(location) <> ''
  AND public.resolve_village_id(location) IS NOT NULL;

UPDATE public.community_masters
SET village_id = public.resolve_village_id(city)
WHERE (village_id IS NULL OR btrim(village_id) = '')
  AND city IS NOT NULL
  AND btrim(city) <> ''
  AND public.resolve_village_id(city) IS NOT NULL;

-- Self-test assertions
DO $$
BEGIN
  IF public.resolve_village_id('Ускут') IS DISTINCT FROM 'uskut' THEN
    RAISE EXCEPTION 'Self-test failed: Ускут -> %', public.resolve_village_id('Ускут');
  END IF;
  IF public.resolve_village_id('Ускут (Приветное)') IS DISTINCT FROM 'uskut' THEN
    RAISE EXCEPTION 'Self-test failed: Ускут (Приветное) -> %', public.resolve_village_id('Ускут (Приветное)');
  END IF;
  IF public.resolve_village_id('с. Ускют') IS DISTINCT FROM 'uskut' THEN
    RAISE EXCEPTION 'Self-test failed: с. Ускют -> %', public.resolve_village_id('с. Ускют');
  END IF;
  IF public.resolve_village_id('Кой-Аран') IS DISTINCT FROM 'bil-novozh' THEN
    RAISE EXCEPTION 'Self-test failed: Кой-Аран -> %', public.resolve_village_id('Кой-Аран');
  END IF;
  IF public.resolve_village_id('Кой-Асан') IS DISTINCT FROM 'len-kalin' THEN
    RAISE EXCEPTION 'Self-test failed: Кой-Асан -> %', public.resolve_village_id('Кой-Асан');
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
NOTIFY pgrst, 'reload config';

-- Rollback:
-- DROP TRIGGER IF EXISTS on_help_request_fund_staff_alert ON public.help_requests;
-- DROP FUNCTION IF EXISTS public.alert_staff_on_help_request_fund();
-- DROP FUNCTION IF EXISTS public.notify_thread_author_on_comment();
-- DROP FUNCTION IF EXISTS public.get_meeting_subscribers_count(uuid);
-- (Restore prior policies/triggers/resolve_village_id from migrations 20261222/20261228/20261229/20261230 if needed; seeded rituals are safe to leave.)
