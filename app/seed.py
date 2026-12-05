"""Idempotent seed data for TezMarket POS, Express & Analytics (Kabul 2026)."""

from datetime import timedelta
import json
import sqlite3

from .db import (
    GENESIS_HASH,
    PKR_1000_RATE_AFN,
    USD_RATE_AFN,
    compute_receipt_hash,
    now_kabul,
    now_utc,
    password_hash,
)


def _yymmdd(dt) -> str:
    return dt.strftime("%y%m%d")


def _iso_date(dt) -> str:
    return dt.strftime("%Y-%m-%d")


def seed(db: sqlite3.Connection):
    existing = db.execute("SELECT value FROM settings WHERE key='seeded'").fetchone()
    if existing and existing[0] == "1":
        return

    now_iso = now_utc()
    kabul_today = now_kabul().date()

    # 1. Stores (4 Kabul nodes)
    stores_data = [
        (
            1, "KBL-DS-01", "ТезМаркет · Шахр-е-Нау", "تیزمارکیت · شهر نو", "تیزمارکیټ · شهر نو",
            "TezMarket · Shahr-e-Naw", "darkstore", "Shahr-e-Naw",
            "Парк Шахр-е-Нау, ул. Ансари, пав. 4", "AFG-KBL-90142", 3450000.0, "company_4",
            15, 450.0, 0, None, 1, USD_RATE_AFN, PKR_1000_RATE_AFN, GENESIS_HASH, 0, "online",
        ),
        (
            2, "KBL-SM-02", "Нави Хайрхва Маркет · Карт-е-Чар", "مارکیت نوی خیرخواه · کارته چهار", "د نوي خیرخوا مارکیټ · کارته چار",
            "Nawi Khairkhwa Market · Kart-e-Char", "supermarket", "Kart-e-Char",
            "Круг Карт-е-Чар, рядом с университетом Кабула", "AFG-KBL-90218", 2850000.0, "company_4",
            18, 3.0, 0, None, 1, USD_RATE_AFN, PKR_1000_RATE_AFN, GENESIS_HASH, 0, "online",
        ),
        (
            3, "KBL-PH-03", "Аптека Шифа AFDA · Вазир Акбар Хан", "دواخانه شفا AFDA · وزیر اکبر خان", "د شفا AFDA درملتون · وزیر اکبر خان",
            "Shifa AFDA Pharmacy · Wazir Akbar Khan", "pharmacy", "Wazir Akbar Khan",
            "Ул. 14, Вазир Акбар Хан, лицензия AFDA #408", "AFG-KBL-90377", 2600000.0, "company_4",
            17, 240.0, 0, None, 1, USD_RATE_AFN, PKR_1000_RATE_AFN, GENESIS_HASH, 0, "online",
        ),
        (
            4, "KBL-MK-04", "Дуккан Баракат · Хайрхана", "دوکان برکت · خیرخانه", "د برکت دوکان · خیرخانه",
            "Barakat Dukkan · Khairkhana", "minimarket", "Khairkhana",
            "Лисса-е-Марьям, Хайрхана-2, пав. 12", "AFG-KBL-90405", 1450000.0, "exempt_2m",
            20, 150.0, 485, None, 1, USD_RATE_AFN, PKR_1000_RATE_AFN, GENESIS_HASH, 0, "offline_4h",
        ),
    ]
    db.executemany(
        """INSERT INTO stores(
            id, code, name, name_fa, name_ps, name_en, store_type, nahia, address, tin,
            annual_turnover_afn, brt_tier, eta_minutes, wallet_balance_afn, free_receipts_remaining,
            grace_until, express_enabled, usd_rate_afn, pkr_1000_rate_afn, last_receipt_hash,
            receipt_seq, online_status
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        stores_data,
    )

    # 2. Demo Users (password Ashna!2026)
    pw = password_hash("Ashna!2026")
    users_data = [
        (1, "operator@ashna.af", "Мерадж Хотак и Руслан Сафаев", "operator", pw, None, 0.0, 0.0, "+93700100001",
         "Оператор платформы", "اپراتور پلتفرم", "د پلاتفورم چلوونکی", "Platform Operator", 1),
        (2, "owner@ashna.af", "Хабибулла Рахими", "owner", pw, 1, 0.0, 0.0, "+93700100002",
         "Владелец сети точек", "مالک شبکه فروشگاه‌ها", "د پلورنځیو څښتن", "Store/Pharmacy Owner", 1),
        (3, "cashier@ashna.af", "Ахмад Карими", "cashier", pw, 2, 0.0, 0.0, "+93700100003",
         "Кассир супермаркета", "صندوقدار سوپرمارکت", "د سوپرمارکیټ صندوقدار", "Supermarket Cashier", 1),
        (4, "pharmacist@ashna.af", "Др. Зармина Попал", "pharmacist", pw, 3, 0.0, 0.0, "+93700100004",
         "Фармацевт AFDA", "فارمسست AFDA", "د AFDA درمل جوړونکې", "AFDA Pharmacist", 1),
        (5, "agent@ashna.af", "Билал Вардак", "agent", pw, None, 25000.0, 4500.0, "+93700100005",
         "Полевой агент Кабула", "نماینده ساحوی کابل", "د کابل ساحوي استازی", "Kabul Field Agent", 1),
        (6, "courier@ashna.af", "Фаридулла Нури", "courier", pw, 1, 0.0, 0.0, "+93700554433",
         "Экспресс-курьер", "پیک اکسپرس", "چټک پیاده رسولو والا", "Express Rider", 1),
        (7, "customer@ashna.af", "Мариам Ахмади", "customer", pw, 1, 0.0, 0.0, "+93799221100",
         "Покупатель Кабула", "مشتری کابل", "د کابل پیرودونکې", "Kabul Customer", 1),
    ]
    db.executemany(
        """INSERT INTO users(
            id, email, name, role, password_hash, store_id, agent_deposit_limit_afn,
            agent_balance_used_afn, phone, title_ru, title_fa, title_ps, title_en, active
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        users_data,
    )

    # 3. 8 Kabul Nahias
    nahias_data = [
        (1, "Shahr-e-Naw", "Шахр-е-Нау", "شهر نو", "شهر نو", "Shahr-e-Naw", 34.5333, 69.1722, 1,
         json.dumps({
             "ru": ["У ворот мечети Хаджи Якуб", "Возле парка Шахр-е-Нау", "Напротив ТЦ Kabul City Center"],
             "fa": ["دروازه مسجد حاجی یعقوب", "نزدیک پارک شهر نو", "روبروی کابل سیتی سنتر"],
             "ps": ["د حاجي یعقوب جومات دروازه", "د شهر نو پارک ترڅنګ", "د کابل سټي سنټر مخامخ"],
             "en": ["Near Haji Yaqoob Mosque gate", "Beside Shahr-e-Naw Park", "Opposite Kabul City Center"],
         }, ensure_ascii=False)),
        (2, "Wazir Akbar Khan", "Вазир Акбар Хан", "وزیر اکبر خان", "وزیر اکبر خان", "Wazir Akbar Khan", 34.5364, 69.1856, 3,
         json.dumps({
             "ru": ["Улица 14, зелёные ворота", "Возле клиники Шифа", "Перекрёсток Бейкер-стрит"],
             "fa": ["کوچه ۱۴، دروازه سبز", "نزدیک شفاخانه شفا", "چهارراهی وزیر اکبر خان"],
             "ps": ["۱۴مه کوڅه، شنه دروازه", "د شفا روغتون ترڅنګ", "د وزیر اکبر خان څلورلارې"],
             "en": ["Street 14, green gate", "Near Shifa Clinic", "Wazir Akbar Khan Circle"],
         }, ensure_ascii=False)),
        (3, "Kart-e-Char", "Карт-е-Чар", "کارته چهار", "کارته چار", "Kart-e-Char", 34.5142, 69.1389, 2,
         json.dumps({
             "ru": ["За углом от пекарни Карт-е-Чар", "Возле ворот Кабульского университета", "Переулок Мохаммад Заи"],
             "fa": ["پشت نانوایی کارته چهار", "نزدیک دروازه پوهنتون کابل", "کوچه محمدزی"],
             "ps": ["د کارته چار نانوايي تر شا", "د کابل پوهنتون دروازې ته نږدې", "د محمدزي کوڅه"],
             "en": ["Behind Kart-e-Char Bakery", "Near Kabul University gate", "Mohammadzai Alley"],
         }, ensure_ascii=False)),
        (4, "Khairkhana", "Хайрхана", "خیرخانه", "خیرخانه", "Khairkhana", 34.5761, 69.1333, 4,
         json.dumps({
             "ru": ["Лисса-е-Марьям, возле аптеки", "Хайрхана 2, белые ворота", "Рынок Сарой Шамали"],
             "fa": ["لیسه مریم، نزدیک دواخانه", "خیرخانه دوم، دروازه سفید", "سرای شمالی"],
             "ps": ["لیسه مریم، درملتون ته نږدې", "دوهمه خیرخانه، سپینه دروازه", "شمالي سرای"],
             "en": ["Lissa-e-Maryam near pharmacy", "Khairkhana 2 white gate", "Sarai Shamali Stop"],
         }, ensure_ascii=False)),
        (5, "Macroyan-3", "Макроян-3", "مکروریان سوم", "دریم مکروریان", "Macroyan-3", 34.5311, 69.2111, 1,
         json.dumps({
             "ru": ["Блок 24, подъезд у парка", "Рынок Макроян-3", "Мечеть Макрояна"],
             "fa": ["بلاک ۲۴، ورودی پارک", "مارکیت مکروریان سوم", "مسجد مکروریان"],
             "ps": ["۲۴ بلاک، د پارک مخه", "د دریم مکروریان مارکیټ", "د مکروریان جومات"],
             "en": ["Block 24 park entrance", "Macroyan-3 Market", "Macroyan Mosque"],
         }, ensure_ascii=False)),
        (6, "Dasht-e-Barchi", "Дашт-е-Барчи", "دشت برچی", "دشت برچي", "Dasht-e-Barchi", 34.4992, 69.0867, 2,
         json.dumps({
             "ru": ["Остановка Пул-е-Сохта", "Напротив ТЦ Барчи", "Школа Марефат"],
             "fa": ["ایستگاه پل سوخته", "روبروی مارکیت برچی", "نزدیک مکتب معرفت"],
             "ps": ["د پل سوخته تمځای", "د برچي مارکیټ مخامخ", "د معرفت ښوونځی"],
             "en": ["Pul-e-Sokhta Stop", "Opposite Barchi Plaza", "Marefat School Gate"],
         }, ensure_ascii=False)),
        (7, "Kote Sangi", "Коте Санги", "کوته سنگی", "کوټه سنګي", "Kote Sangi", 34.5089, 69.1228, 2,
         json.dumps({
             "ru": ["Площадь Коте Санги", "Рядом с книжным рынком", "Ворота клиники Али-Абад"],
             "fa": ["چهارراهی کوته سنگی", "پهلوی بازار کتاب", "دروازه شفاخانه علی‌آباد"],
             "ps": ["د کوټه سنګي څلورلارې", "د کتاب بازار ترڅنګ", "د علي آباد روغتون دروازه"],
             "en": ["Kote Sangi Square", "Book Bazaar side", "Ali Abad Hospital Gate"],
         }, ensure_ascii=False)),
        (8, "Arzan Qimat", "Арзан Кимат", "ارزان قیمت", "ارزان قیمت", "Arzan Qimat", 34.4964, 69.2750, 1,
         json.dumps({
             "ru": ["Главная дорога Арзан Кимат", "Рядом с пекарней Тандыр", "У ворот мечети Таухид"],
             "fa": ["سرک عمومی ارزان قیمت", "نزدیک تنور نانوایی", "دروازه مسجد توحید"],
             "ps": ["د ارزان قیمت عمومي سړک", "د تندور نانوايي ترڅنګ", "د توحید جومات دروازه"],
             "en": ["Arzan Qimat Main Road", "Near Tandoor Bakery", "Tawhid Mosque Gate"],
         }, ensure_ascii=False)),
    ]
    db.executemany(
        "INSERT INTO nahias(id, slug, name_ru, name_fa, name_ps, name_en, center_lat, center_lng, default_store_id, landmarks_json) VALUES(?,?,?,?,?,?,?,?,?,?)",
        nahias_data,
    )

    # 4. 29 Realistic Kabul Products & Medicines
    # Base catalog tuple:
    # (sku, barcode, name_ru, name_fa, name_ps, name_en, category, price_afn, wholesale_usd,
    #  unit, blisters_per_pack, inn_generic, dosage, form, afda_reg_no, halal_certified,
    #  thermobox_temp_c, image_url, stock_qty, is_featured)
    catalog_items = [
        # Bakery
        ("BAK-001", "4601000001011", "Наан тандырный горячий", "نان تندوری داغ", "تندوري ګرمه ډوډۍ", "Hot Tandoor Naan",
         "bakery", 30.0, 0.25, "unit", 1, "", "", "", "", 1, 65, "/media/naan.jpg", 120.0, 1),
        ("BAK-002", "4601000001028", "Паратха кабульская слоёная", "پراته کابلی", "کابلي پراټه", "Kabuli Flaky Paratha",
         "bakery", 45.0, 0.40, "unit", 1, "", "", "", "", 1, 65, "/media/naan.jpg", 65.0, 1),
        ("BAK-003", "4601000001035", "Пахлава с фисташками (500 г)", "باقلوا با پسته (۵۰۰ گرام)", "پسته یي باقلوا (۵۰۰ ګرام)", "Pistachio Baklava 500g",
         "bakery", 280.0, 2.80, "pack", 1, "", "", "", "", 1, None, "/media/baklava.jpg", 30.0, 1),
        ("BAK-004", "4601000001042", "Мука пшеничная кабульская (1 кг)", "آرد گندم کابلی (۱ کیلو)", "کابلي غنمو اوړه (۱ کیلو)", "Kabuli Wheat Flour 1kg",
         "bakery", 45.0, 0.48, "kg", 1, "", "", "", "", 1, None, "/media/naan.jpg", 400.0, 0),
        # Hot Food
        ("HOT-001", "4601000002018", "Кабули Палау с бараниной", "قابلی پلو با گوشت گوسفند", "د پسه غوښې قابلي پلاو", "Kabuli Pulao with Lamb",
         "hot_food", 365.0, 3.60, "unit", 1, "", "", "", "", 1, 65, "/media/pulao.jpg", 40.0, 1),
        ("HOT-002", "4601000002025", "Шиш-кебаб из говядины с зеленью", "کباب سیخ گوساله با سبزی", "د غوايي سیخ کباب", "Beef Seekh Kebab",
         "hot_food", 320.0, 3.10, "unit", 1, "", "", "", "", 1, 65, "/media/kebab.jpg", 35.0, 1),
        ("HOT-003", "4601000002032", "Болани с картофелем и пореем", "بولانی کچالو و گندنه", "د کچالو او ګندنو بولاني", "Potato & Leek Bolani",
         "hot_food", 95.0, 0.85, "unit", 1, "", "", "", "", 1, 65, "/media/bolani.jpg", 80.0, 1),
        ("HOT-004", "4601000002049", "Манты кабульские на пару (8 шт)", "منتو کابلی (۸ دانه)", "کابلي منتو (۸ دانې)", "Steamed Kabuli Mantu 8pcs",
         "hot_food", 240.0, 2.30, "unit", 1, "", "", "", "", 1, 65, "/media/bolani.jpg", 28.0, 1),
        # Grocery
        ("GRC-001", "8961000123456", "Зелёный чай с кардамоном (200 г)", "چای سبز هیل‌دار (۲۰۰ گرام)", "هیل لرونکی شین چای", "Green Cardamom Tea 200g",
         "grocery", 140.0, 1.45, "pack", 1, "", "", "", "", 1, None, "/media/tea.jpg", 95.0, 1),
        ("GRC-002", "8961000123463", "Рис Басмати Селла (1 кг / Сир)", "برنج باسمتی سیلا (کیلو / سیر)", "سیلا باسمتي وریجې", "Basmati Sella Rice",
         "grocery", 130.0, 1.35, "kg", 1, "", "", "", "", 1, None, "/media/pulao.jpg", 210.0, 1),
        ("GRC-003", "8961000123470", "Сахар белый рафинированный (1 кг)", "شکر سفید (۱ کیلو)", "سپینه بوره (۱ کیلو)", "White Sugar 1kg",
         "grocery", 65.0, 0.68, "kg", 1, "", "", "", "", 1, None, "/media/tea.jpg", 180.0, 0),
        ("GRC-004", "6260123456789", "Масло подсолнечное Халяль (1 л)", "روغن آفتابگردان حلال (۱ لیتر)", "حلال لمرګلي غوړي", "Halal Sunflower Oil 1L",
         "grocery", 155.0, 1.70, "unit", 1, "", "", "", "", 1, None, "/media/pulao.jpg", 75.0, 0),
        ("GRC-005", "6291100112233", "Чёрный чай Alokozay (25 пак)", "چای سیاه الکوزی (۲۵ خریطه)", "د الکوزي تور چای", "Alokozay Black Tea 25ct",
         "grocery", 90.0, 0.95, "pack", 1, "", "", "", "", 1, None, "/media/tea.jpg", 110.0, 1),
        ("GRC-006", "6220000111222", "Вода Zamzam Kabul (1.5 л)", "آب آشامیدنی زمزم کابل", "د کابل زمزم اوبه", "Zamzam Kabul Water 1.5L",
         "grocery", 25.0, 0.20, "unit", 1, "", "", "", "", 1, None, "/media/tea.jpg", 200.0, 0),
        # Fruits
        ("FRT-001", "2100101000000", "Гранаты кандагарские (1 кг)", "انار قندهار (۱ کیلو)", "د کندهار انار (۱ کیلو)", "Kandahar Pomegranates 1kg",
         "fruits", 160.0, 1.50, "kg", 1, "", "", "", "", 1, None, "/media/pomegranate.jpg", 85.0, 1),
        ("FRT-002", "2200102000000", "Виноград кишмиш свежий (1 кг)", "انگور کشمشی تازه", "تازه کشمشي انګور", "Fresh Kishmish Grapes 1kg",
         "fruits", 120.0, 1.10, "kg", 1, "", "", "", "", 1, None, "/media/pomegranate.jpg", 60.0, 1),
        ("FRT-003", "2300103000000", "Дыня кундузская сладкая (1 кг)", "خربزه کندز شیرین", "د کندز خوږ خټکی", "Kunduz Sweet Melon 1kg",
         "fruits", 80.0, 0.75, "kg", 1, "", "", "", "", 1, None, "/media/pomegranate.jpg", 55.0, 0),
        ("FRT-004", "4601000004012", "Миндаль и грецкий орех (500 г)", "بادام و چهارمغز افغانستان", "افغان بادام او غوزان", "Afghan Almond & Walnut 500g",
         "fruits", 420.0, 4.20, "pack", 1, "", "", "", "", 1, None, "/media/baklava.jpg", 42.0, 1),
        # Dairy & Meat
        ("DRM-001", "4601000005019", "Дуг / Айран кабульский (1 л)", "دوغ تازه کابلی (۱ لیتر)", "تازه کابلي شوملې", "Fresh Kabuli Doogh 1L",
         "dairy_meat", 75.0, 0.70, "unit", 1, "", "", "", "", 1, None, "/media/dairy.jpg", 70.0, 1),
        ("DRM-002", "4601000005026", "Каймак и творог Чакка (400 г)", "چکه و قیماق تازه", "تازه چکه او قېماق", "Fresh Chaka & Qaimaq 400g",
         "dairy_meat", 145.0, 1.40, "unit", 1, "", "", "", "", 1, None, "/media/dairy.jpg", 45.0, 1),
        ("DRM-003", "2400201000000", "Баранина халяль мякоть (1 кг)", "گوشت گوسفند حلال (۱ کیلو)", "حلال د پسه غوښه", "Halal Lamb Boneless 1kg",
         "dairy_meat", 540.0, 5.80, "kg", 1, "", "", "", "", 1, None, "/media/meat.jpg", 38.0, 1),
        ("DRM-004", "2500202000000", "Куриное филе халяль (1 кг)", "سینه مرغ حلال (۱ کیلو)", "حلال د چرګ سینه", "Halal Chicken Breast 1kg",
         "dairy_meat", 260.0, 2.65, "kg", 1, "", "", "", "", 1, None, "/media/meat.jpg", 50.0, 0),
        # Pharmacy AFDA
        ("PHM-001", "08901234567801", "Амоксициллин 500 мг (3 блистера)", "آموکسی‌سیلین ۵۰۰ میلی‌گرم (۳ پته)", "اموکسیسلین ۵۰۰ مګ (۳ پټې)", "Amoxicillin 500mg (3 blisters)",
         "pharmacy", 150.0, 1.35, "pack", 3, "Amoxicillin", "500mg", "capsules", "AFDA-2026-AMX-104", 1, None, "/media/dairy.jpg", 24.0, 1),
        ("PHM-002", "08901234567818", "Амоксиклав 625 мг (3 блистера)", "آموکسی‌کلاو ۶۲۵ میلی‌گرم", "اموکسي کلاو ۶۲۵ مګ", "Amoxiclav 625mg (3 blisters)",
         "pharmacy", 270.0, 2.50, "pack", 3, "Amoxicillin", "625mg", "tablets", "AFDA-2026-AMC-209", 1, None, "/media/dairy.jpg", 16.0, 0),
        ("PHM-003", "08901234567825", "Парацетамол 500 мг (3 блистера)", "پاراستامول ۵۰۰ میلی‌گرم (۳ پته)", "پراستامول ۵۰۰ مګ", "Paracetamol 500mg (3 blisters)",
         "pharmacy", 60.0, 0.45, "pack", 3, "Paracetamol", "500mg", "tablets", "AFDA-2026-PCM-012", 1, None, "/media/dairy.jpg", 50.0, 1),
        ("PHM-004", "08901234567832", "Панадол Экстра 500 мг (3 блистера)", "پانادول اکسترا ۵۰۰ میلی‌گرم", "پناډول اکسترا ۵۰۰ مګ", "Panadol Extra 500mg (3 blisters)",
         "pharmacy", 110.0, 0.95, "pack", 3, "Paracetamol", "500mg", "tablets", "AFDA-2026-PND-088", 1, None, "/media/dairy.jpg", 30.0, 0),
        ("PHM-005", "08901234567849", "Азитромицин 500 мг (3 блистера)", "آزیترومایسین ۵۰۰ میلی‌گرم", "ازیترومیسین ۵۰۰ مګ", "Azithromycin 500mg (3 blisters)",
         "pharmacy", 195.0, 1.80, "pack", 3, "Azithromycin", "500mg", "tablets", "AFDA-2026-AZM-315", 1, None, "/media/dairy.jpg", 18.0, 0),
        ("PHM-006", "08901234567856", "Омепразол 20 мг (3 блистера)", "امپرازول ۲۰ میلی‌گرم", "اومیپرازول ۲۰ مګ", "Omeprazole 20mg (3 blisters)",
         "pharmacy", 90.0, 0.75, "pack", 3, "Omeprazole", "20mg", "capsules", "AFDA-2026-OMP-118", 1, None, "/media/dairy.jpg", 32.0, 0),
        ("PHM-007", "08901234567892", "Цефтриаксон 1 г флакон (AFDA)", "سفتریاکسون ۱ گرام", "سفتریاکسون ۱ ګرام", "Ceftriaxone 1g Vial",
         "pharmacy", 180.0, 1.65, "pack", 1, "Ceftriaxone", "1g", "vial", "AFDA-2026-CEF-991", 1, None, "/media/dairy.jpg", 12.0, 0),
    ]

    # Store 1 gets all 29 items. Stores 2, 3, 4 get realistic subsets + shared pharmacy/staples.
    product_id_map: dict[tuple[int, str], int] = {}
    for store_id in (1, 2, 3, 4):
        for item in catalog_items:
            (
                sku, barcode, name_ru, name_fa, name_ps, name_en, category,
                price_afn, wholesale_usd, unit, blisters_per_pack, inn_generic,
                dosage, form, afda_reg_no, halal_certified, thermobox_temp_c,
                image_url, stock_qty, is_featured,
            ) = item
            include = (
                store_id == 1
                or (store_id == 2 and category in ("grocery", "fruits", "dairy_meat", "bakery"))
                or (store_id == 3 and (category == "pharmacy" or sku in ("BAK-001", "GRC-006", "GRC-001")))
                or (store_id == 4 and sku in ("BAK-001", "BAK-004", "GRC-001", "GRC-002", "GRC-003", "GRC-005", "GRC-006", "FRT-001", "DRM-001", "PHM-003"))
            )
            if not include:
                continue
            min_stock = 5.0
            if sku in ("PHM-007", "PHM-005", "PHM-001"):
                min_stock = float(stock_qty) + 4.0
            elif sku in ("GRC-003", "DRM-002", "BAK-003"):
                min_stock = float(stock_qty) + 5.0
            cur = db.execute(
                """INSERT INTO products(
                    store_id, sku, barcode, name_ru, name_fa, name_ps, name_en, category,
                    price_afn, wholesale_usd, unit, blisters_per_pack, inn_generic, dosage,
                    form, afda_reg_no, halal_certified, thermobox_temp_c, fresh_baked_at,
                    image_url, stock_qty, min_stock_qty, is_featured, active
                ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)""",
                (
                    store_id, f"S{store_id}-{sku}", barcode, name_ru, name_fa, name_ps, name_en,
                    category, price_afn, wholesale_usd, unit, blisters_per_pack, inn_generic,
                    dosage, form, afda_reg_no, halal_certified, thermobox_temp_c,
                    now_iso if thermobox_temp_c else None, image_url, stock_qty, min_stock, is_featured,
                ),
            )
            product_id_map[(store_id, sku)] = cur.lastrowid

    # 5. Medicine Batches (including 1 ALREADY EXPIRED batch, +15d, +45d, +80d, +300d for FEFO!)
    d_exp = "2025-10-01"
    d_15 = kabul_today + timedelta(days=15)
    d_45 = kabul_today + timedelta(days=45)
    d_80 = kabul_today + timedelta(days=80)
    d_300 = kabul_today + timedelta(days=300)

    for store_id in (1, 3):
        batches = [
            ("PHM-007", "08901234567892", "EXP99", d_exp, "01089012345678921725100110EXP99", 4.0, 1),
            ("PHM-007", "08901234567892", "CEF27A", _iso_date(d_300), f"010890123456789217{_yymmdd(d_300)}10CEF27A", 8.0, 0),
            ("PHM-001", "08901234567801", "AMX15D", _iso_date(d_15), f"010890123456780117{_yymmdd(d_15)}10AMX15D", 6.0, 0),
            ("PHM-001", "08901234567801", "AMX300", _iso_date(d_300), f"010890123456780117{_yymmdd(d_300)}10AMX300", 18.0, 0),
            ("PHM-002", "08901234567818", "AMC45D", _iso_date(d_45), f"010890123456781817{_yymmdd(d_45)}10AMC45D", 16.0, 0),
            ("PHM-003", "08901234567825", "PCM45D", _iso_date(d_45), f"010890123456782517{_yymmdd(d_45)}10PCM45D", 20.0, 0),
            ("PHM-003", "08901234567825", "PCM300", _iso_date(d_300), f"010890123456782517{_yymmdd(d_300)}10PCM300", 30.0, 0),
            ("PHM-004", "08901234567832", "PND80D", _iso_date(d_80), f"010890123456783217{_yymmdd(d_80)}10PND80D", 30.0, 0),
            ("PHM-005", "08901234567849", "AZM80D", _iso_date(d_80), f"010890123456784917{_yymmdd(d_80)}10AZM80D", 18.0, 0),
            ("PHM-006", "08901234567856", "OMP300", _iso_date(d_300), f"010890123456785617{_yymmdd(d_300)}10OMP300", 32.0, 0),
        ]
        for sku, gtin, batch_no, exp_str, gs1_code, qty_packs, exp_flag in batches:
            pid = product_id_map.get((store_id, sku))
            if pid:
                db.execute(
                    """INSERT INTO medicine_batches(
                        store_id, product_id, gtin, batch_no, expiry_date, gs1_code, qty_packs, is_expired_flag
                    ) VALUES(?,?,?,?,?,?,?,?)""",
                    (store_id, pid, gtin, batch_no, exp_str, gs1_code, qty_packs, exp_flag),
                )

    # 6. Master Kabul Barcode Dictionary (32 unattached regional SKUs)
    master_items = [
        ("8964000592104", "Pakistan", "Печенье Bisconni Chocolatto", "بسکیت بیسکونی شکلاتی", "د بسکوني چاکلیټي بسکټ", "Bisconni Chocolatto Biscuits", "grocery", "pack", 50.0, 0.45, 1, "", "", 1, "/media/baklava.jpg"),
        ("8961003021011", "Pakistan", "Лапша Knorr Chatpatta (Пакистан)", "نوډل کنور چتپتا", "کنور چټپټا نوډل", "Knorr Chatpatta Noodles", "grocery", "pack", 35.0, 0.30, 1, "", "", 1, "/media/pulao.jpg"),
        ("8964000112008", "Pakistan", "Сок Shezan Манго (250 мл)", "شربت ام شیـزان", "د شیزان امو جوس", "Shezan Mango Juice 250ml", "grocery", "unit", 40.0, 0.35, 1, "", "", 1, "/media/pomegranate.jpg"),
        ("8961014005012", "Pakistan", "Молоко Olper's UHT (1 л)", "شیر اولپرز ۱ لیتر", "اولپرز شیدې ۱ لیتر", "Olper's Full Cream Milk 1L", "dairy_meat", "unit", 115.0, 1.15, 1, "", "", 1, "/media/dairy.jpg"),
        ("8964001887021", "Pakistan", "Специи Shan Бирьяни Масала", "ادویه بریانی شان", "د شان بریاني مساله", "Shan Bombay Biryani Mix", "grocery", "pack", 65.0, 0.55, 1, "", "", 1, "/media/pulao.jpg"),
        ("8961008001122", "Pakistan", "Мыло Safeguard Антибактериальное", "صابون سیف‌گارد", "سیف ګارد صابون", "Safeguard Pure White Soap", "grocery", "unit", 55.0, 0.50, 1, "", "", 1, "/media/dairy.jpg"),
        ("6260154001102", "Iran", "Томатная паста Роджин (800 г)", "رب گوجه روژین", "د روژین رومیانو رب", "Rojin Tomato Paste 800g", "grocery", "unit", 125.0, 1.25, 1, "", "", 1, "/media/pomegranate.jpg"),
        ("6260290004411", "Iran", "Сыр фета Калих (400 г)", "پنیر سفید کاله", "د کاله سپینه پنیر", "Kalleh White Feta Cheese 400g", "dairy_meat", "unit", 165.0, 1.60, 1, "", "", 1, "/media/dairy.jpg"),
        ("6260011223344", "Iran", "Макароны Зар Макарон (700 г)", "ماکارونی زر ماکارون", "د زر مکروني", "Zar Macaron Spaghetti 700g", "grocery", "pack", 75.0, 0.70, 1, "", "", 1, "/media/pulao.jpg"),
        ("6260451009912", "Iran", "Йогурт Рамак сливочный (900 г)", "ماست پرچرب رامک", "د رامک مستې", "Ramak Creamy Yogurt 900g", "dairy_meat", "unit", 130.0, 1.30, 1, "", "", 1, "/media/dairy.jpg"),
        ("6260771002203", "Iran", "Печенье Хариджи Назари (500 г)", "کلچه نظری", "د نظري کلچه", "Nazari Saffron Cookies 500g", "bakery", "pack", 140.0, 1.35, 1, "", "", 1, "/media/baklava.jpg"),
        ("8690504011205", "Turkey", "Шоколад Ulker Albeni (40 г)", "شکلات اولکر آلبنی", "اولکر البیني چاکلیټ", "Ulker Albeni Caramel Bar", "grocery", "unit", 35.0, 0.32, 1, "", "", 1, "/media/baklava.jpg"),
        ("8690632004129", "Turkey", "Вафли Eti Hoşbeş с фундуком", "ویفر فندقی اتی", "د ایتي فندقي ویفر", "Eti Hosbes Hazelnut Wafer", "grocery", "pack", 70.0, 0.65, 1, "", "", 1, "/media/baklava.jpg"),
        ("8690526018812", "Turkey", "Масло оливковое Tariş (500 мл)", "روغن زیتون تاریش", "د تاریش زیتون غوړي", "Taris Extra Virgin Olive Oil", "grocery", "unit", 390.0, 4.10, 1, "", "", 1, "/media/pulao.jpg"),
        ("8690767009123", "Turkey", "Кофе Mehmet Efendi (100 г)", "قهوه ترک مهمت افندی", "ترکي قهوه مهمت افندي", "Kurukahveci Turkish Coffee 100g", "grocery", "pack", 185.0, 1.90, 1, "", "", 1, "/media/tea.jpg"),
        ("8901058851234", "India", "Лапша Maggi 2-Minute (Индия)", "نودل مگی", "مګي نوډل", "Maggi Masala Noodles", "grocery", "pack", 30.0, 0.25, 1, "", "", 1, "/media/pulao.jpg"),
        ("8901491101837", "India", "Чипсы Lay's Classic (Индия)", "چیپس لیز کلاسیک", "لیز چپس", "Lay's Classic Salted Chips", "grocery", "pack", 50.0, 0.45, 1, "", "", 1, "/media/bolani.jpg"),
        ("8901725123456", "India", "Крем-печенье Sunfeast Dark Fantasy", "بسکیت دارک فانتزی", "دارک فینټسي بسکټ", "Sunfeast Dark Fantasy Cookies", "grocery", "pack", 80.0, 0.75, 1, "", "", 1, "/media/baklava.jpg"),
        ("8901234990011", "India", "Ибупрофен 400 мг (Индия AFDA)", "ایبوپروفن ۴۰۰ میلی‌گرم", "ایبوپروفن ۴۰۰ مګ", "Ibuprofen 400mg (3 blisters)", "pharmacy", "pack", 85.0, 0.70, 3, "Ibuprofen", "AFDA-2026-IBU-401", 1, "/media/dairy.jpg"),
        ("8901234990028", "India", "Цетиризин 10 мг (от аллергии)", "ستریزین ۱۰ میلی‌گرم", "سیټریزین ۱۰ مګ", "Cetirizine 10mg (3 blisters)", "pharmacy", "pack", 75.0, 0.60, 3, "Cetirizine", "AFDA-2026-CET-110", 1, "/media/dairy.jpg"),
        ("8901234990035", "India", "Метформин 500 мг (Индия)", "متفورمین ۵۰۰ میلی‌گرم", "میټفورمین ۵۰۰ مګ", "Metformin 500mg (3 blisters)", "pharmacy", "pack", 110.0, 0.90, 3, "Metformin", "AFDA-2026-MET-205", 1, "/media/dairy.jpg"),
        ("8901234990042", "India", "Ципрофлоксацин 500 мг (Индия)", "سیپروفلوکساسین ۵۰۰", "سیپروفلوکساسین ۵۰۰ مګ", "Ciprofloxacin 500mg (2 blisters)", "pharmacy", "pack", 140.0, 1.15, 2, "Ciprofloxacin", "AFDA-2026-CIP-332", 1, "/media/dairy.jpg"),
        ("6291003005518", "UAE", "Энергетик Rani Float Персик (240 мл)", "آبمیوه رانی شفتالو", "د راني شفتالو جوس", "Rani Float Peach Drink 240ml", "grocery", "unit", 55.0, 0.50, 1, "", "", 1, "/media/pomegranate.jpg"),
        ("6294003501122", "UAE", "Финики Al Barakah (500 г)", "خرمای البرکه ۵۰۰ گرام", "البرکه خرما ۵۰۰ ګرام", "Al Barakah Dates 500g", "fruits", "pack", 210.0, 2.15, 1, "", "", 1, "/media/baklava.jpg"),
        ("6291100224466", "UAE", "Масло сливочное Lurpak (200 г)", "مسکه لورپک ۲۰۰ گرام", "لورپک مسکه ۲۰۰ ګرام", "Lurpak Unsalted Butter 200g", "dairy_meat", "pack", 295.0, 3.10, 1, "", "", 1, "/media/dairy.jpg"),
        ("6220000881234", "Afghanistan", "Сок Herat Гранат (1 л)", "شربت انار هرات ۱ لیتر", "د هرات انارو شربت", "Herat Pomegranate Juice 1L", "grocery", "unit", 110.0, 1.00, 1, "", "", 1, "/media/pomegranate.jpg"),
        ("6220000881241", "Afghanistan", "Шафран Герат Premium (2 г)", "زعفران هرات ممتاز ۲ گرام", "د هرات غوره زعفران", "Herat Premium Saffron 2g", "grocery", "pack", 480.0, 5.20, 1, "", "", 1, "/media/pulao.jpg"),
        ("6220000881258", "Afghanistan", "Изюм зелёный Шакардара (500 г)", "کشمش سبز شکردره", "د شکردرې شین ممیز", "Shakardara Green Raisins 500g", "fruits", "pack", 220.0, 2.25, 1, "", "", 1, "/media/pomegranate.jpg"),
        ("6220000881265", "Afghanistan", "Сухое молоко Kabul Dairy (400 г)", "شیر خشک کابل دیری", "د کابل ډیري وچه شیدې", "Kabul Dairy Milk Powder 400g", "dairy_meat", "pack", 250.0, 2.50, 1, "", "", 1, "/media/dairy.jpg"),
        ("6220000881272", "Afghanistan", "Мёд горный Пандшер (500 г)", "عسل کوهی پنجشیر", "د پنجشیر غرنۍ شات", "Panjshir Mountain Honey 500g", "grocery", "unit", 650.0, 6.80, 1, "", "", 1, "/media/tea.jpg"),
        ("6920112200451", "China", "Термос для чая Kabul 1L", "فلاسک چای ۱ لیتر", "د چایو فلاسک ۱ لیتر", "Kabul Tea Thermos 1L", "grocery", "unit", 580.0, 5.50, 1, "", "", 1, "/media/tea.jpg"),
        ("8964000991102", "Pakistan", "Зубная паста Colgate (100 г)", "کریم دندان کولگیت", "کولګیټ د غاښونو کریم", "Colgate Toothpaste 100g", "grocery", "unit", 95.0, 0.90, 1, "", "", 1, "/media/dairy.jpg"),
    ]
    db.executemany(
        """INSERT INTO master_catalog(
            barcode, origin_country, name_ru, name_fa, name_ps, name_en, category, unit,
            suggested_price_afn, wholesale_usd, blisters_per_pack, inn_generic, afda_reg_no,
            halal_certified, image_url
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        master_items,
    )

    # 7. XB-8505 Scanners (8 units)
    scanners_data = [
        ("XB8505-KBL-001", "XB-8505", 40.0, 1, "anchor_zero", 0.0, 0.0, 0.0, 0.0, 0.0, "intact", now_iso, None, "ACT-XB-2026-001", "Якорный даркстор Шахр-е-Нау ($0 промо)"),
        ("XB8505-KBL-002", "XB-8505", 40.0, 2, "deposit_50", 20.0, 1325.0, 0.0, 0.0, 0.0, "intact", now_iso, None, "ACT-XB-2026-002", "Залог 50% внесён наличными ($20)"),
        ("XB8505-KBL-003", "XB-8505", 40.0, 3, "deposit_50", 20.0, 1325.0, 0.0, 0.0, 0.0, "intact", now_iso, None, "ACT-XB-2026-003", "Аптека Шифа AFDA — залог 50%"),
        ("XB8505-KBL-004", "XB-8505", 40.0, 4, "deposit_50", 20.0, 1325.0, 0.0, 0.0, 0.0, "intact", now_iso, None, "ACT-XB-2026-004", "Дуккан Баракат — залог 50%"),
        ("XB8505-KBL-005", "XB-8505", 40.0, None, "returned", 20.0, 1325.0, 0.0, 20.0, 1325.0, "intact", now_iso, now_iso, "ACT-XB-2026-005", "Возвращён исправным, залог $20 возвращён"),
        ("XB8505-KBL-006", "XB-8505", 40.0, None, "in_stock", 0.0, 0.0, 0.0, 0.0, 0.0, "intact", None, None, "", "На складе Кабул (Pashtunistan Watt)"),
        ("XB8505-KBL-007", "XB-8505", 40.0, None, "in_stock", 0.0, 0.0, 0.0, 0.0, 0.0, "intact", None, None, "", "На складе Кабул (Pashtunistan Watt)"),
        ("XB8505-KBL-008", "XB-8505", 40.0, None, "in_stock", 0.0, 0.0, 0.0, 0.0, 0.0, "intact", None, None, "", "На складе Кабул (Pashtunistan Watt)"),
    ]
    db.executemany(
        """INSERT INTO scanners(
            serial_no, model, wholesale_cost_usd, store_id, deposit_mode, deposit_usd, deposit_afn,
            repair_cost_usd, refund_usd, refund_afn, condition, assigned_at, returned_at, act_no, notes
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        scanners_data,
    )

    # 8. Nasiya Neighbors
    nasiya_data = [
        (1, 1, "Устод Насир Махмуди", "+93700881122", "Shahr-e-Naw", 5000.0, 1250.0, now_iso),
        (2, 1, "Семья Хакимзада (Дом 14)", "+93799443322", "Shahr-e-Naw", 8000.0, 2400.0, now_iso),
        (3, 2, "Махбуба Садат", "+93700339911", "Kart-e-Char", 4000.0, 900.0, now_iso),
        (4, 3, "Инженер Джавад Али", "+93777112233", "Wazir Akbar Khan", 6000.0, 750.0, now_iso),
        (5, 4, "Хаджи Рахматулла", "+93788223344", "Khairkhana", 5000.0, 1800.0, now_iso),
    ]
    db.executemany(
        "INSERT INTO nasiya_customers(id, store_id, name, phone, nahia, credit_limit_afn, balance_afn, updated_at) VALUES(?,?,?,?,?,?,?,?)",
        nasiya_data,
    )

    # 9. Historical Receipts with valid SHA-256 Hash Chain per store
    hist_receipts = [
        (1, "pos", 2, 195.0, 1.5, "standard", 200.0, 0.0, 0.0, 0.0, 0.0, 5.0, None,
         [{"name_ru": "Зелёный чай с кардамоном (200 г)", "qty": 1, "unit": "pack", "price_afn": 140.0, "line_total_afn": 140.0},
          {"name_ru": "Наан тандырный горячий", "qty": 1, "unit": "unit", "price_afn": 30.0, "line_total_afn": 30.0},
          {"name_ru": "Вода Zamzam Kabul (1.5 л)", "qty": 1, "unit": "unit", "price_afn": 25.0, "line_total_afn": 25.0}]),
        (1, "express", 2, 425.0, 1.5, "standard", 500.0, 0.0, 0.0, 0.0, 0.0, 75.0, None,
         [{"name_ru": "Кабули Палау с бараниной", "qty": 1, "unit": "unit", "price_afn": 365.0, "line_total_afn": 365.0},
          {"name_ru": "Наан тандырный горячий", "qty": 2, "unit": "unit", "price_afn": 30.0, "line_total_afn": 60.0}]),
        (2, "pos", 3, 285.0, 1.5, "standard", 0.0, 0.0, 285.0, 0.0, 0.0, 0.0, None,
         [{"name_ru": "Рис Басмати Селла (1 кг / Сир)", "qty": 1, "unit": "kg", "price_afn": 130.0, "line_total_afn": 130.0},
          {"name_ru": "Масло подсолнечное Халяль (1 л)", "qty": 1, "unit": "unit", "price_afn": 155.0, "line_total_afn": 155.0}]),
        (3, "pos", 4, 210.0, 1.5, "standard", 250.0, 0.0, 0.0, 0.0, 0.0, 40.0, None,
         [{"name_ru": "Амоксициллин 500 мг (3 блистера)", "qty": 1, "unit": "pack", "price_afn": 150.0, "line_total_afn": 150.0, "batch_no": "AMX15D", "expiry_date": _iso_date(d_15)},
          {"name_ru": "Парацетамол 500 мг (3 блистера)", "qty": 1, "unit": "pack", "price_afn": 60.0, "line_total_afn": 60.0, "batch_no": "PCM45D", "expiry_date": _iso_date(d_45)}]),
        (4, "pos", 2, 95.0, 0.0, "welcome_free", 100.0, 0.0, 0.0, 0.0, 0.0, 5.0, None,
         [{"name_ru": "Сахар белый рафинированный (1 кг)", "qty": 1, "unit": "kg", "price_afn": 65.0, "line_total_afn": 65.0},
          {"name_ru": "Наан тандырный горячий", "qty": 1, "unit": "unit", "price_afn": 30.0, "line_total_afn": 30.0}]),
        (1, "pos", 2, 270.0, 1.5, "standard", 0.0, 0.0, 0.0, 0.0, 270.0, 0.0, 1,
         [{"name_ru": "Зелёный чай с кардамоном (200 г)", "qty": 1, "unit": "pack", "price_afn": 140.0, "line_total_afn": 140.0},
          {"name_ru": "Рис Басмати Селла (1 кг / Сир)", "qty": 1, "unit": "kg", "price_afn": 130.0, "line_total_afn": 130.0}]),
    ]
    store_heads: dict[int, tuple[int, str]] = {1: (0, GENESIS_HASH), 2: (0, GENESIS_HASH), 3: (0, GENESIS_HASH), 4: (0, GENESIS_HASH)}
    seeded_receipt_ids: list[int] = []
    for idx, rec_tuple in enumerate(hist_receipts, start=1):
        (sid, chan, uid, total, fee, ftier, cash_afn, cash_usd, hesab, mpaisa, nasiya_afn, chg, ncid, items) = rec_tuple
        seq_no, prev_hash = store_heads[sid]
        seq_no += 1
        receipt_no = f"KBL-{sid:02d}-{seq_no:06d}"
        r_hash = compute_receipt_hash(prev_hash, receipt_no, sid, total, now_iso)
        cur = db.execute(
            """INSERT INTO receipts(
                store_id, seq_no, client_receipt_uuid, receipt_no, sale_channel, cashier_id,
                subtotal_afn, total_afn, fee_afn, fee_tier, cash_afn, cash_usd, hesabpay_afn,
                mpaisa_afn, nasiya_afn, change_afn, nasiya_customer_id, items_json, prev_hash,
                receipt_hash, created_at
            ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                sid, seq_no, f"seed-receipt-uuid-{idx:04d}", receipt_no, chan, uid,
                total, total, fee, ftier, cash_afn, cash_usd, hesab, mpaisa, nasiya_afn, chg,
                ncid, json.dumps(items, ensure_ascii=False), prev_hash, r_hash, now_iso,
            ),
        )
        rid = cur.lastrowid
        seeded_receipt_ids.append(rid)
        store_heads[sid] = (seq_no, r_hash)
        if ncid and nasiya_afn > 0:
            bal_row = db.execute("SELECT balance_afn FROM nasiya_customers WHERE id=?", (ncid,)).fetchone()
            bal_after = float(bal_row[0]) if bal_row else nasiya_afn
            db.execute(
                """INSERT INTO nasiya_ledger(
                    store_id, customer_id, receipt_id, entry_type, amount_afn, balance_after_afn, note, created_at
                ) VALUES(?,?,?,?,?,?,?,?)""",
                (sid, ncid, rid, "charge", nasiya_afn, bal_after, f"Чек {receipt_no}", now_iso),
            )

    for sid, (seq_no, head_hash) in store_heads.items():
        db.execute(
            "UPDATE stores SET receipt_seq=?, last_receipt_hash=? WHERE id=?",
            (seq_no, head_hash, sid),
        )

    # 10. Seeded Express Orders (#880 completed, #881 ready_for_courier so next new order gets #882!)
    pulao_id = product_id_map[(1, "HOT-001")]
    naan_id = product_id_map[(1, "BAK-001")]
    bolani_id = product_id_map[(1, "HOT-003")]
    tea_id = product_id_map[(1, "GRC-001")]

    db.execute(
        """INSERT INTO express_orders(
            order_no, store_id, customer_id, customer_name, customer_phone, nahia,
            gps_lat, gps_lng, landmark_text, voice_note_duration_sec, leave_at_gate,
            call_on_arrival, pickup, payment_method, cash_tendered_afn, cash_tendered_usd,
            subtotal_afn, delivery_fee_afn, total_afn, courier_change_afn, halal_seal_code,
            status, items_json, receipt_id, courier_name, courier_phone, courier_rating,
            ussd_source, created_at, updated_at
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            "ORD-KBL-0880", 1, 7, "Мариам Ахмади", "+93799221100", "Shahr-e-Naw",
            34.5341, 69.1735, "У ворот мечети Хаджи Якуб, зелёная калитка", 11, 1, 1, 0,
            "cash_afn", 500.0, 0.0, 425.0, 0.0, 425.0, 75.0, "#880", "completed",
            json.dumps([
                {"product_id": pulao_id, "name_ru": "Кабули Палау с бараниной", "name_fa": "قابلی پلو با گوشت گوسفند", "qty": 1, "sale_unit": "unit", "price_afn": 365.0, "line_total_afn": 365.0, "barcode": "4601000002018"},
                {"product_id": naan_id, "name_ru": "Наан тандырный горячий", "name_fa": "نان تندوری داغ", "qty": 2, "sale_unit": "unit", "price_afn": 30.0, "line_total_afn": 60.0, "barcode": "4601000001011"},
            ], ensure_ascii=False),
            seeded_receipt_ids[1], "Фаридулла Нури", "+93700554433", 4.95, 0, now_iso, now_iso,
        ),
    )

    db.execute(
        """INSERT INTO express_orders(
            order_no, store_id, customer_id, customer_name, customer_phone, nahia,
            gps_lat, gps_lng, landmark_text, voice_note_duration_sec, leave_at_gate,
            call_on_arrival, pickup, payment_method, cash_tendered_afn, cash_tendered_usd,
            subtotal_afn, delivery_fee_afn, total_afn, courier_change_afn, halal_seal_code,
            status, items_json, receipt_id, courier_name, courier_phone, courier_rating,
            ussd_source, created_at, updated_at
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            "ORD-KBL-0881", 1, 7, "Забихулла Султани", "+93788112200", "Wazir Akbar Khan",
            34.5370, 69.1844, "Улица 14, рядом с клиникой Шифа", 0, 1, 1, 0,
            "cash_afn", 1000.0, 0.0, 425.0, 0.0, 425.0, 575.0, "#881", "ready_for_courier",
            json.dumps([
                {"product_id": bolani_id, "name_ru": "Болани с картофелем и пореем", "name_fa": "بولانی کچالو و گندنه", "qty": 3, "sale_unit": "unit", "price_afn": 95.0, "line_total_afn": 285.0, "barcode": "4601000002032"},
                {"product_id": tea_id, "name_ru": "Зелёный чай с кардамоном (200 г)", "name_fa": "چای سبز هیل‌دار (۲۰۰ گرام)", "qty": 1, "sale_unit": "pack", "price_afn": 140.0, "line_total_afn": 140.0, "barcode": "8961000123456"},
            ], ensure_ascii=False),
            None, "Фаридулла Нури", "+93700554433", 4.95, 0, now_iso, now_iso,
        ),
    )

    # 11. In-Transit Stock Transfer from Mandawi Central Warehouse
    db.execute(
        """INSERT INTO stock_transfers(
            transfer_no, from_location, to_store_id, status, items_json, created_at
        ) VALUES(?,?,?,?,?,?)""",
        (
            "TRF-MDW-2026-001", "Оптовый склад Мандави (Mandawi Central)", 1, "in_transit",
            json.dumps([
                {"product_id": product_id_map[(1, "GRC-002")], "barcode": "8961000123463", "name_ru": "Рис Басмати Селла (1 кг / Сир)", "name_fa": "برنج باسمتی سیلا", "qty": 50.0, "unit": "kg"},
                {"product_id": product_id_map[(1, "GRC-001")], "barcode": "8961000123456", "name_ru": "Зелёный чай с кардамоном (200 г)", "name_fa": "چای سبز هیل‌دار", "qty": 30.0, "unit": "pack"},
                {"product_id": product_id_map[(1, "BAK-004")], "barcode": "4601000001042", "name_ru": "Мука пшеничная кабульская (1 кг)", "name_fa": "آرد گندم کابلی", "qty": 100.0, "unit": "kg"},
            ], ensure_ascii=False),
            now_iso,
        ),
    )
    db.execute(
        """INSERT INTO stock_transfers(
            transfer_no, from_location, to_store_id, status, items_json, created_at
        ) VALUES(?,?,?,?,?,?)""",
        (
            "TRF-MDW-2026-002", "Оптовый склад Мандави (Mandawi Central)", 2, "in_transit",
            json.dumps([
                {"product_id": product_id_map[(2, "GRC-002")], "barcode": "8961000123463", "name_ru": "Рис Басмати Селла (1 кг / Сир)", "name_fa": "برنج باسمتی سیلا", "qty": 70.0, "unit": "kg"},
                {"product_id": product_id_map[(2, "GRC-004")], "barcode": "6260123456789", "name_ru": "Масло подсолнечное Халяль (1 л)", "name_fa": "روغن آفتابگردان حلال", "qty": 24.0, "unit": "unit"},
            ], ensure_ascii=False),
            now_iso,
        ),
    )

    # 12. Sample Anti-Fraud Void Scan & Topup History
    db.execute(
        """INSERT INTO void_scans(store_id, user_id, barcode, product_name, price_afn, reason, created_at)
        VALUES(?,?,?,?,?,?,?)""",
        (2, 3, "8961000123456", "Зелёный чай с кардамоном (200 г)", 140.0, "cancelled_after_scan", now_iso),
    )
    db.execute(
        """INSERT INTO wallet_topups(store_id, method, amount_afn, actor_id, reference, created_at)
        VALUES(?,?,?,?,?,?)""",
        (1, "hesabpay", 450.0, 2, "HP-TOPUP-2026-01", now_iso),
    )
    db.execute(
        """INSERT INTO wallet_topups(store_id, method, amount_afn, actor_id, reference, created_at)
        VALUES(?,?,?,?,?,?)""",
        (3, "field_agent", 240.0, 5, "AGENT-BILAL-004", now_iso),
    )

    seed_staff_and_expenses(db)

    db.execute("INSERT OR REPLACE INTO settings(key, value) VALUES('seeded', '1')")


def seed_staff_and_expenses(db: sqlite3.Connection):
    """Idempotently seed realistic Kabul store staff and recent operating/payroll expenses."""
    if db.execute("SELECT 1 FROM staff_members LIMIT 1").fetchone():
        return

    existing_stores = {r[0] for r in db.execute("SELECT id FROM stores").fetchall()}
    kabul_today = now_kabul().date()
    now_iso = now_utc()

    staff_by_store: dict[int, list[tuple[str, str, str, float, int, str]]] = {
        1: [
            ("Карим Бахтиари", "Старший кассир", "+93700210101", 16000.0, 120, "Утренняя смена POS"),
            ("Шакила Назири", "Продавец-сборщик", "+93700210102", 14000.0, 95, "Сборка Ashna Express и зал"),
            ("Масуд Салехи", "Менеджер склада", "+93700210103", 20000.0, 180, "Приёмка поставок Мандави"),
        ],
        2: [
            ("Ахмад Карими", "Кассир", "+93700100003", 15000.0, 150, "Основная касса супермаркета"),
            ("Наджибулла Фарохи", "Продавец-сборщик", "+93700220202", 13500.0, 80, "Выкладка овощей и бакалеи"),
            ("Султан Махмуд", "Менеджер склада", "+93700220203", 19500.0, 210, "Контроль остатков и закупок"),
        ],
        3: [
            ("Др. Зармина Попал", "Фармацевт", "+93700100004", 22000.0, 240, "Контроль AFDA и FEFO партий"),
            ("Лейла Хашими", "Кассир", "+93700230302", 15500.0, 110, "Отпуск рецептурных препаратов"),
        ],
        4: [
            ("Захир Хотаки", "Кассир", "+93700240401", 12500.0, 135, "Дневная смена Хайрхана"),
            ("Фархад Азизи", "Менеджер склада", "+93700240402", 14500.0, 90, "Приёмка хлеба и бакалеи"),
        ],
    }

    expenses_by_store: dict[int, list[tuple[int | None, str, float, str, int]]] = {
        1: [
            (0, "salary", 8000.0, "Выплата части оклада старшему кассиру", 2),
            (1, "advance", 2500.0, "Аванс продавцу-сборщику", 5),
            (None, "transport", 950.0, "Доставка товара со склада Мандави", 3),
            (None, "rent_util", 3200.0, "Электроэнергия DABS и генератор", 7),
        ],
        2: [
            (0, "salary", 7500.0, "Промежуточная выплата кассиру", 1),
            (1, "bonus", 1500.0, "Премия за точную инвентаризацию", 4),
            (None, "transport", 1100.0, "Перевозка свежих фруктов", 6),
            (None, "rent_util", 4000.0, "Оплата электроэнергии и воды", 8),
        ],
        3: [
            (0, "salary", 11000.0, "Авансовый расчёт фармацевта AFDA", 2),
            (1, "advance", 2000.0, "Аванс кассиру аптеки", 5),
            (None, "transport", 800.0, "Холодовая доставка термобоксов", 4),
        ],
        4: [
            (0, "salary", 6250.0, "Частичная выплата оклада кассиру", 3),
            (1, "advance", 1500.0, "Аванс менеджеру склада", 6),
            (None, "rent_util", 1800.0, "Коммунальные расходы павильона", 9),
        ],
    }

    inserted_staff_ids: dict[int, list[int]] = {}
    for sid, members in staff_by_store.items():
        if sid not in existing_stores:
            continue
        inserted_staff_ids[sid] = []
        for full_name, role_title, phone, salary, days_ago, notes in members:
            hired_at = _iso_date(kabul_today - timedelta(days=days_ago))
            cur = db.execute(
                """INSERT INTO staff_members(
                    store_id, full_name, role_title, phone, monthly_salary_afn, active, hired_at, notes
                ) VALUES(?,?,?,?,?,1,?,?)""",
                (sid, full_name, role_title, phone, salary, hired_at, notes),
            )
            inserted_staff_ids[sid].append(cur.lastrowid)

    for sid, exp_rows in expenses_by_store.items():
        if sid not in existing_stores:
            continue
        staff_ids = inserted_staff_ids.get(sid, [])
        for staff_idx, category, amount_afn, note, days_ago in exp_rows:
            linked_staff_id = staff_ids[staff_idx] if (staff_idx is not None and staff_idx < len(staff_ids)) else None
            exp_date = _iso_date(kabul_today - timedelta(days=days_ago))
            db.execute(
                """INSERT INTO staff_expenses(
                    store_id, staff_id, category, amount_afn, note, expense_date, created_at
                ) VALUES(?,?,?,?,?,?,?)""",
                (sid, linked_staff_id, category, amount_afn, note, exp_date, now_iso),
            )
