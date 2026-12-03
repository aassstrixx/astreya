# Астрея · «Экосистема клиентов» — концепция личных кабинетов

Изолированная концепция: клиент, косметолог, клиника. **Не внедряется в действующий сайт.** Все данные и цены — тестовые.

## Как открыть
- Локально: `python3 -m http.server 8124` в корне репозитория → `http://127.0.0.1:8124/concept/accounts/index.htm`
- На публикации сайта: `…/concept/accounts/index.htm` (страницы с `noindex`)

| Что | Файл |
|---|---|
| Вход в материалы | `index.htm` |
| Интерактивная демонстрация | `demo/index.htm` |
| Презентация для руководства (веб, 34 слайда; ←/→, G — обзор, F — экран; печать в PDF) | `deck/index.htm` |
| **Презентация в PowerPoint** (53 слайда: редактируемые таблицы и диаграммы, 24 экрана демонстрации с нумерованными пояснениями, Stella как интерактивный помощник — переходы по слайдам в режиме показа) | `Astreya-ekosistema-klientov.pptx` (сборка: `deck/build-pptx.js`; экраны: `deck/capture-shots.js` + `deck/shots-spec.json` → `deck/shots/`) |
| **Прототип входа, ценников и Stella на действующем сайте** (сайт без изменений в iframe + накладываемый слой) | `site/index.htm` · анализ: `docs/05-ENTRY-AND-PRICE-TAGS.md` |
| Исследование сайта | `docs/01-RESEARCH.md` |
| Концепция (категории, регистрация, документы, цены, кабинеты, Stella, админка) | `docs/02-CONCEPT.md` |
| Стратегия, сравнение, риски | `docs/03-STRATEGY.md` |
| Экономика (3 сценария), этапы, независимая оценка | `docs/04-ECONOMICS-ROADMAP.md` |

## Перечень созданных файлов
```
concept/accounts/
├── README.md
├── index.htm
├── Astreya-ekosistema-klientov.pptx
├── shared/   concept.css  model.js
├── site/     index.htm  host.css  overlay.css  proto.js
├── demo/     index.htm  core.js  views-auth.js  views-cab.js  views-misc.js  demo.css
├── deck/     index.htm  deck.js  deck.css  slides-1.js  slides-2.js  build-pptx.js  capture-shots.js  shots-spec.json  shots/*.jpg|png|json
└── docs/     01-RESEARCH.md  02-CONCEPT.md  03-STRATEGY.md  04-ECONOMICS-ROADMAP.md  05-ENTRY-AND-PRICE-TAGS.md
```
Единственные файлы вне `concept/accounts/`, которые менялись в той же сессии по другим задачам: страницы сайта «Новости», «Контакты», «Партнёрам» и их ресурсы — они к концепции не относятся (отдельные коммиты).

## Подтверждение изоляции
1. Все коммиты концепции содержат только пути `concept/accounts/…` (проверка: `git log --stat -- concept/accounts` и `git diff --stat <до>..<после> -- . ':!concept'` — пусто).
2. Концепция читает из сайта только картинки и шрифты (`../../../assets/…`) и ничего не записывает.
3. Не используется ни одна функция сайта: нет `fetch`, форм, хранилищ, авторизации; расчёты — в памяти страницы.
4. Страницы концепции — `.htm` с `noindex`, поэтому проверка сайта `tools/check.js` (обходит `.html`) их не затрагивает: `node tools/check.js` → «Страниц: 75; ошибок: 0».
5. Демонстрационные цены помечены «ДЕМО» и не являются условиями компании.

## Что нужно заменить перед решением
Допущения экономики (`shared/model.js → SC`, `BASE_REVENUE`, `HOURLY`) — условные; заменить фактами компании. Правила документов и тексты согласий — согласовать с юристом.
