// RSS собирается после сборки: обработчики маршрутов в статическом экспорте
// недоступны, а лента нужна для агрегаторов и подписки на новости.
import fs from 'node:fs';
import path from 'node:path';

import matter from 'gray-matter';

const SITE_URL = 'https://news.talleks.ru';
const CONTENT_DIR = path.join(process.cwd(), 'content', 'news');
const OUT_FILE = path.join(process.cwd(), 'out', 'rss.xml');

const escape = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Дату в шапке `date: 2026-12-03` YAML парсит в объект Date (не строку), и прежний
// шаблон `${post.date}T09:00:00+03:00` давал «Invalid Date» в каждом pubDate (#1305):
// агрегаторы и Яндекс теряли дату материала. Приводим к ГГГГ-ММ-ДД и строкой, и
// объектом Date; что не разобралось — пустая строка, а не выдуманная дата (правило 7).
const toISODate = (value) => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  const m = String(value ?? '').match(/\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : '';
};

const posts = fs
  .readdirSync(CONTENT_DIR)
  .filter((file) => file.endsWith('.md'))
  .map((file) => {
    const { data } = matter(fs.readFileSync(path.join(CONTENT_DIR, file), 'utf8'));
    return {
      slug: file.replace(/\.md$/, ''),
      title: data.title ?? '',
      description: data.description ?? '',
      date: toISODate(data.date),
    };
  })
  .sort((a, b) => (a.date < b.date ? 1 : -1))
  .slice(0, 30);

const items = posts
  .map((post) => {
    const url = `${SITE_URL}/${post.slug}/`;
    // pubDate только при разобранной дате: лучше его отсутствие, чем «Invalid Date»,
    // которое читается агрегатором как сломанная лента (#1305, правило 7).
    const d = post.date ? new Date(`${post.date}T09:00:00+03:00`) : null;
    const pubDateLine = d && !Number.isNaN(d.getTime())
      ? `\n      <pubDate>${d.toUTCString()}</pubDate>` : '';
    return `    <item>
      <title>${escape(post.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>${pubDateLine}
      <description>${escape(post.description)}</description>
    </item>`;
  })
  .join('\n');

const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Новости Таллекс Какао</title>
    <link>${SITE_URL}/</link>
    <description>Поставки какао-продуктов, сертификация, рынок какао и подбор сырья для производств.</description>
    <language>ru</language>
    <atom:link href="${SITE_URL}/rss.xml" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>
`;

// Предохранитель (#1305, правило 10): с перехода на Next лента молча отдавала
// «Invalid Date» в каждом pubDate, и никто не заметил. JS-каркаса для теста в
// репозитории нет, поэтому сборку рвёт сам генератор: postbuild упадёт, а не
// отгрузит битую ленту. Два условия — явный «Invalid Date» и датированная статья,
// у которой pubDate потерялся.
const withDate = posts.filter((post) => post.date).length;
const pubDates = (rss.match(/<pubDate>/g) || []).length;
if (rss.includes('Invalid Date')) {
  throw new Error('RSS: в ленте «Invalid Date» — дата из шапки не разобралась (см. toISODate).');
}
if (pubDates < withDate) {
  throw new Error(`RSS: ${withDate} статей с датой, а pubDate только ${pubDates} — часть дат потерялась.`);
}

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
fs.writeFileSync(OUT_FILE, rss, 'utf8');
console.log(`RSS собран: ${posts.length} записей, ${pubDates} с датой → ${OUT_FILE}`);
