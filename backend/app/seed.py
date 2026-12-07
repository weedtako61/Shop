import asyncio
from datetime import timedelta
from sqlalchemy import select, func
from app.db.session import SessionLocal
from app.models import Category, Product
from app.models.entities import utcnow
from app.services.store import make_search_text

CATEGORIES = [
    ("Держатели", "holders", "auto"),
    ("Автоковрики", "car-mats", "auto"),
    ("Автохимия", "auto-chemistry", "auto"),
    ("Фитнес-резинки", "fitness-bands", "sport"),
    ("Коврики для йоги", "yoga-mats", "sport"),
]
PRODUCTS = [
    {"title":"Магнитный держатель MagSafe на дефлектор","slug":"magsafe-deflector-holder","price":1890,"old_price":None,"badge":"Хит","stock":25,"sales_count":340,"category":"holders","description":"Компактный магнитный держатель надёжно фиксирует смартфон на дефлекторе и не перекрывает обзор водителю. Магнитная система N52 удерживает iPhone даже на неровной дороге, а установка не требует инструментов.","specs":{"крепление":"на дефлектор","магнит":"MagSafe N52","совместимость":"iPhone 12 и новее"}},
    {"title":"Всесезонные 3D-автоковрики EVA с бортами","slug":"eva-3d-car-mats","price":3490,"old_price":None,"badge":None,"stock":14,"sales_count":210,"category":"car-mats","description":"Комплект формованных EVA-ковриков повторяет геометрию пола и помогает защитить салон от воды, песка и дорожной грязи. Пятимиллиметровые ячейки собирают влагу внутри рисунка, а высокие борта удерживают загрязнения.","specs":{"материал":"EVA","комплект":"4 шт.","высота борта":"5 см"}},
    {"title":"Кварцевый полироль-силан для кузова, 500 мл","slug":"quartz-polish-silane-500","price":1190,"old_price":1400,"badge":"−15%","stock":40,"sales_count":180,"category":"auto-chemistry","description":"Кварцевый состав с SiO₂ придаёт лакокрасочному покрытию выраженный гидрофобный эффект и облегчает последующую мойку. Подходит для регулярного ухода после очистки кузова и наносится микрофиброй на прохладную поверхность.","specs":{"объём":"500 мл","основа":"SiO₂","защита":"до 6 месяцев"}},
    {"title":"Набор тканевых фитнес-резинок (3 уровня нагрузки)","slug":"fabric-fitness-bands-set","price":1450,"old_price":None,"badge":"Хит","stock":30,"sales_count":310,"category":"fitness-bands","description":"Три тканевые петли с разным сопротивлением подходят для разминки, активации ягодичных мышц и силовых упражнений дома. Плотное нескользящее плетение комфортно прилегает к коже и сохраняет форму при регулярных тренировках.","specs":{"материал":"хлопок и латекс","уровни нагрузки":"3","комплект":"3 шт."}},
    {"title":"Коврик для йоги из каучука 6 мм с разметкой","slug":"rubber-yoga-mat-6mm","price":2790,"old_price":None,"badge":None,"stock":18,"sales_count":150,"category":"yoga-mats","description":"Коврик из натурального каучука обеспечивает устойчивую опору во время йоги, растяжки и упражнений на полу. Разметка помогает выстраивать положение рук и ног, а толщина 6 мм смягчает контакт с твёрдым покрытием.","specs":{"толщина":"6 мм","материал":"натуральный каучук","размер":"183×61 см","вес":"2.4 кг"}},
    {"title":"Гравитационный автодержатель с беспроводной зарядкой 15W","slug":"gravity-wireless-holder-15w","price":2490,"old_price":None,"badge":None,"stock":12,"sales_count":120,"category":"holders","description":"Боковые фиксаторы автоматически обхватывают смартфон при установке, а встроенная беспроводная зарядка поддерживает мощность до 15 Вт для совместимых устройств. Конструкция крепится на дефлектор и позволяет пользоваться навигацией без кабеля.","specs":{"мощность зарядки":"15 Вт","крепление":"гравитационное","посадка":"4.7–7 дюймов"}},
    {"title":"Очиститель салона и кожи Matte Interior, 750 мл","slug":"matte-interior-cleaner-750","price":890,"old_price":None,"badge":None,"stock":35,"sales_count":95,"category":"auto-chemistry","description":"Очиститель предназначен для ухода за кожей, винилом и пластиковыми элементами салона. Формула удаляет повседневные загрязнения и оставляет спокойный матовый финиш без жирного блеска при использовании по инструкции.","specs":{"объём":"750 мл","эффект":"матовый","тип":"для кожи и пластика"}},
    {"title":"Латексные мини-ленты для тренировок (5 шт. в чехле)","slug":"latex-mini-bands-5","price":990,"old_price":None,"badge":None,"stock":50,"sales_count":140,"category":"fitness-bands","description":"Набор из пяти компактных латексных мини-лент предлагает несколько уровней сопротивления для разминки, реабилитационных упражнений и домашних тренировок. Ленты поставляются в чехле, поэтому их удобно хранить и брать с собой.","specs":{"материал":"латекс","комплект":"5 шт. и чехол","сопротивление":"от лёгкого до очень сильного"}},
]

async def seed_database():
    async with SessionLocal() as db:
        # Categories are the initialization marker, not products. The catalog may
        # legitimately become empty after an administrator removes every product;
        # that must never cause demo products to reappear on the next restart.
        initialized = await db.scalar(select(func.count(Category.id))) or 0
        if initialized:
            return
        category_rows = [Category(name=name, slug=slug, section=section) for name, slug, section in CATEGORIES]
        db.add_all(category_rows)
        await db.flush()
        category_ids = {row.slug: row.id for row in category_rows}
        now = utcnow()
        for index, item in enumerate(PRODUCTS):
            product = Product(
                title=item["title"], slug=item["slug"], price=item["price"], old_price=item["old_price"],
                badge=item["badge"], stock=item["stock"], sales_count=item["sales_count"],
                category_id=category_ids[item["category"]], description=item["description"], specs=item["specs"],
                image_url=f"/static/products/{item['slug']}.svg", created_at=now - timedelta(days=index),
                updated_at=now - timedelta(days=index),
            )
            product.search_text = make_search_text(product, next(name for name, slug, section in CATEGORIES if slug == item["category"]))
            db.add(product)
        await db.commit()

if __name__ == "__main__":
    asyncio.run(seed_database())
