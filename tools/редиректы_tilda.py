#!/usr/bin/env python3
"""Карта 301-редиректов old→new для Tilda (#1216).

⛔ 02.12.2026: talleks.ru — сайт на Tilda (x-tilda-server, Поток = Tilda Feed)
за DDoS-Guard, НЕ за Cloudflare. Редиректы ставятся в Tilda: Настройки сайта →
Ещё → Редиректы (301), «откуда» — относительный путь /news/<slug>, «куда» —
полный адрес на news.talleks.ru. Прежний премис про Cloudflare был ошибочен.

GitHub Pages сервер-301 не умеет, а redirects.json приложением не используется
(29.11.2026): прежние адреса Tilda теряют SEO-вес. Источник истины — поле
source_url каждой статьи (README: «прежний адрес на Tilda, для редиректа»):
    source_url (https://talleks.ru/news/<tilda-slug>)  →  https://news.talleks.ru/<slug статьи>
Новый дом — news.talleks.ru (README: «заменяет публикацию в Поток Tilda»).

    python3 tools/редиректы_cloudflare.py            # печать сводки
    python3 tools/редиректы_cloudflare.py --tilda    # пары «путь → URL» для Tilda
    python3 tools/редиректы_cloudflare.py --csv      # CSV (архивный формат)

Загрузка владельцем: Cloudflare → домен talleks.ru → Bulk Redirects → создать
список → Upload CSV. Status 301, Preserve query string — по вкусу (здесь off).
"""
import pathlib, re, sys, csv

КОРЕНЬ = pathlib.Path(__file__).resolve().parents[1]
НОВЫЙ = "https://news.talleks.ru"


def карта() -> list[tuple[str, str]]:
    пары = []
    for p in sorted((КОРЕНЬ / "content" / "news").glob("*.md")):
        t = p.read_text(encoding="utf-8")
        m = re.match(r"---\n(.*?)\n---", t, re.S)
        if not m:
            continue
        su = ""
        for line in m.group(1).splitlines():
            k, _, v = line.partition(":")
            if k.strip() == "source_url":
                su = v.strip().strip('"')
        if su:
            пары.append((su, f"{НОВЫЙ}/{p.stem}"))
    return пары


def main() -> int:
    пары = карта()
    if "--tilda" in sys.argv:
        import urllib.parse as up
        for s_, d in пары:
            path = up.urlparse(s_).path
            print(f"{path}\t{d}")
        return 0
    if "--csv" in sys.argv:
        w = csv.writer(sys.stdout)
        w.writerow(["source_url", "target_url", "status", "preserve_query_string"])
        for s, d in пары:
            w.writerow([s, d, 301, "false"])
        return 0
    print(f"Редиректов (статей с source_url): {len(пары)}")
    for s, d in пары[:5]:
        print(f"  {s}\n    -> {d}")
    if len(пары) > 5:
        print("  ...")
    print("CSV: python3 tools/редиректы_cloudflare.py --csv > редиректы.csv")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
