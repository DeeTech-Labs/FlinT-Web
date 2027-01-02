<p align="center">
  <img src=".github/assets/readme-hero.svg" width="1120" alt="FlinT Web. Схематичная иллюстрация интерактивной витрины Spark">
</p>

<p align="center">
  <a href="https://flint.deetech.ru/"><img src=".github/assets/badge-site.svg" height="35" alt="Сайт FlinT"></a>
  <a href="https://flint.deetech.ru/ignite.html"><img src=".github/assets/badge-docs.svg" height="35" alt="Руководство по Ignite"></a>
  <a href="https://github.com/DeeTech-Labs/FlinT-Web"><img src=".github/assets/badge-repo.svg" height="35" alt="Репозиторий FlinT Web"></a>
  <a href="LICENSE"><img src=".github/assets/badge-license.svg" height="35" alt="Лицензия Apache 2.0"></a>
</p>

<p align="center">
  <a href="https://flint.deetech.ru/">Открыть сайт</a> ·
  <a href="docs/en/README.md">English</a> · <a href="https://github.com/DeeTech-Labs">DeeTech Labs</a>
</p>

# FlinT Web

Публичный сайт FlinT Spark, FlinT OS, Flint Flare и Ignite. Это статические HTML, CSS и JavaScript без сторонних зависимостей в браузере. Для каталога нужен локальный сборочный инструмент SDK.

## Страницы

На [главной](https://flint.deetech.ru/) можно переключать демонстрационные экраны Spark. Часы показывают время браузера. Нагрузка CPU и RAM условная: сайт не подключается к устройству. Интерфейс доступен на русском и английском; журналы изменений остаются на языке оригинала.

<p align="center">
  <a href="https://flint.deetech.ru/spark.html"><img src=".github/assets/card-spark.svg" width="396" alt="FlinT Spark"></a>
  <a href="https://flint.deetech.ru/os.html"><img src=".github/assets/card-os.svg" width="396" alt="FlinT OS"></a>
</p>

<p align="center">
  <a href="https://flint.deetech.ru/flare.html"><img src=".github/assets/card-flare.svg" width="396" alt="Flint Flare"></a>
  <a href="https://flint.deetech.ru/ignite.html"><img src=".github/assets/card-ignite.svg" width="396" alt="Ignite"></a>
</p>

- [Spark](https://flint.deetech.ru/spark.html): плата, экран и первое подключение.
- [FlinT OS](https://flint.deetech.ru/os.html): прошивка Spark и сборка.
- [Flare](https://flint.deetech.ru/flare.html): приложение для ПК и симулятор.
- В разделе [Разработчикам](https://flint.deetech.ru/ignite.html#workflow) установи IgniteSDK в Linux, запусти `ignite doctor --json` и создай первый циферблат. Сравни снимки `ignite run` на двух языках, проверь отзыв разрешения на примере датчика и подготовь пакет к публикации.
- Журналы изменений: [FlinT OS](https://flint.deetech.ru/changelog.html) · [Flare](https://flint.deetech.ru/flare-changelog.html).

## Поиск по документации Ignite

На [портале разработчика](https://flint.deetech.ru/ignite.html#guide-search) введи название руководства, термин или имя функции, например `ignite.read`. Поиск работает в браузере по заголовкам и тексту на выбранном языке. Переключение RU/EN сохраняет запрос. Enter переводит фокус на первый результат, Tab — на следующий, Escape очищает поиск. Ссылка ведёт к найденному разделу на GitHub в коммите SDK из «Загрузок». Для повторяющихся или сложных заголовков открывается строка исходника, для названия документа — его начало.

Команда `python3 tools/guide_index.py --checkouts-root ..` создаёт `guides.data.js` из Markdown-файлов `docs/ru` и `docs/en` закреплённой ревизии. Укажи каталог трёх репозиториев с тегами. Pages передаёт сгенерированный индекс вместе с сайтом.

## Загрузки

В [центре загрузок](https://flint.deetech.ru/downloads.html) выбери FlinT OS, Flare или IgniteSDK. Клавиши со стрелками переключают продукт, когда фокус находится на фильтре. Если фильтр скрывает цель ссылки, например [заголовок FlinT OS](https://flint.deetech.ru/downloads.html#os-title), страница выберет «Все» и прокрутится к цели. Для каждого продукта показаны последние по дате публикации стабильная и предварительная версии GitHub. Полный список открывается по ссылке на выпуски.

Если выпусков ещё нет, открой код и инструкцию по сборке. Для Flare сверь систему и архитектуру с описанием файла. Для Spark перейди по тегу выпуска, проверь ревизию платы и используй прошивку и заводской образ из одной сборки. В [разделе IgniteSDK](https://flint.deetech.ru/downloads.html#sdk) есть ссылки на руководство «Первый циферблат» и исходники примеров Lua «Счётчик» и «Датчики».

Блок «Предварительная версия исходников» ведёт на теги для самостоятельной сборки. Для обновления снимка после выхода нового тега запусти из корня сайта `python3 tools/source_previews.py --checkouts-root ..`, указав каталог локальных копий OS, Flare и SDK со всеми тегами. Эта ручная команда выбирает старшую по числам версию 0.x.y-preview.N, для которой есть все три тега и оба gitlink `platform` указывают на коммит SDK.

При публикации Pages обновляет статическую страницу командой `python3 tools/downloads.py` через авторизованный GitHub CLI. Если API недоступен или ответ повреждён, обновление прерывается до записи страницы. Посетители видят данные последней успешной публикации.

## Матрица совместимости

На [странице FlinT OS](https://flint.deetech.ru/os.html#compatibility) сравни версии OS и Flare, ревизию контракта, профиль устройства и версии API, пакета и протокола. Нажми на версию или SHA, чтобы открыть точный коммит. Строка «Исходники» относится к веткам main. При разных пинах значения идут в порядке OS, Flare.

В список попадают пары стабильных выпусков GitHub с одинаковым полным SHA подмодуля platform. Генератор сверяет версии из CMake с тегами и требования обоих проектов с заголовком SDK. Общий пин подтверждает общий контракт. Работу пары подтверждают испытания.

Для проверки сохранённого снимка нужны Python 3.11+, Git и локальные репозитории с историей и тегами.

```bash
python3 tools/compatibility.py --checkouts-root ..
python3 tools/compatibility.py --os ../flint_os --flare ../flint_flare --sdk ../Flint-IgniteSDK --refresh
```

Первая команда проверяет таблицу в os.html по коммитам и тегам из tools/compatibility.json без сети. Вторая запрашивает выпуски через gh и обновляет оба файла. Поддерживаются стабильные теги X.Y.Z и vX.Y.Z. Перед публикацией CI повторяет обе команды.

### Проверка предварительных исходников

Отдельная группа на странице OS повторяет только набор из `downloads.html`. Для каждого из трёх тегов проверяется полный SHA. Версии OS и Flare должны совпадать с числовой частью тега, а оба подмодуля `platform` — с коммитом SDK. В группе показаны параметры контракта из этого коммита. Проверка исходников не заменяет испытания на часах.

После появления согласованных тегов обнови обе страницы локально и проверь изменения перед коммитом.

```bash
python3 tools/source_previews.py --checkouts-root ..
python3 tools/compatibility.py --checkouts-root .. --refresh-preview
python3 tools/compatibility.py --checkouts-root ..
git diff -- downloads.html os.html
```

Флаг `--refresh-preview` обновляет только группу предварительных исходников без сети. Обычная проверка и `--refresh` отклоняют расхождение с закреплёнными тегами.

## Быстрый старт

[Ignite Store](https://flint.deetech.ru/store.html) содержит семь приложений и десять циферблатов Spark. Доступны поиск, фильтры и избранное в браузере. Скачанный файл `.ignit` устанавливают вручную через Flare. Карточка показывает авторов по истории Git, издателя из манифеста, права, размер, SHA-256 и ссылки на исходники и изменения.

В «Мировом времени» (World Clock, `flint.world-clock`) нажмите «+ Добавить», задайте смещение от UTC и нажмите «Сохранить». Можно сохранить до трёх смещений и менять их вручную при сезонном переводе часов.

«Об устройстве» (Device Info, `flint.device-info`) показывает модель, разрешение экрана, идентификатор сборки и режим питания. На кадрах каталога виден идентификатор симулятора.

«Заметки» (`flint.notes`) хранят на часах до четырёх записей по 14 символов. Записи не зашифрованы. При удалении приложения все записи стираются.

Для сборки всех 17 пакетов нужен согласованный набор тегов с `examples/world-clock`, `examples/device-info` и `examples/notes` в SDK. Генератор и Pages проверяют только теги и коммиты из `downloads.html`. Новые теги вступают в силу после ручного обновления обеих страниц. Сдвиг или удаление выбранного тега останавливает сборку. Во временной копии SDK он собирает валидатор и симулятор, проверяет пакеты и выводит два кадра 280 × 240 для каждого. Pages переносит `store.data.js` и `assets/store/` вместе с лицензиями и повторно проверяет файлы перед публикацией. Эти файлы исключены из Git.

Для локальной сборки разместите рядом `flint_os`, `flint_flare` и `Flint-IgniteSDK` с полной историей и тегами. Нужны Git, Python 3.11+, Pillow, CMake, Ninja, компилятор C++ и Node.js. Из корня сайта выполните.

```sh
python3 sync_changelog.py
python3 tools/compatibility.py --checkouts-root ..
python3 tools/guide_index.py --checkouts-root ..
python3 tools/store.py --checkouts-root ..
node tools/check_store.cjs
python3 tools/check_site.py
python3 -m http.server 8080 --bind 127.0.0.1
```

Откройте [localhost:8080](http://localhost:8080/). Запуск использует сохранённые снимки в `changelogs/` и не требует интернета. Чтобы обновить снимки обоих журналов из GitHub, запустите `python3 sync_changelog.py --fetch`.

Генератор проверяет оба журнала до записи. В каждом нужен заголовок вида `## [Unreleased]` или `## [1.0.0] - 2026-01-01`. Ссылки на `docs/…` ведут в репозиторий соответствующего продукта.

`tools/check_site.py` проверяет, что в корне есть `index.html`, `.nojekyll`, каталог `assets/` и хотя бы по одному файлу `*.css` и `*.js`. Файл `CNAME` необязателен.

Скрипт сверяет локальные ссылки в HTML и CSS с файлами, которые workflow копирует в `_site/`. Регистр имён важен и в Windows. Например, для ссылки на файл из `docs/` используйте полный URL на GitHub.

Для проверки ссылок на файлы DeeTech-Labs в HTML запустите `python3 tools/check_site.py --checkouts-root ..`. Укажите общий каталог с репозиториями `flint_web`, `flint_os`, `Flint-IgniteSDK` и `flint_flare`. Скрипт проверяет файлы локально, включая русские версии, на которые переключает ссылки `site.js`. В CI эта проверка проходит перед публикацией.

Тесты генератора и проверки ссылок запускаются командой `python3 -m unittest discover -s tools`. Для тестов отображения нужен Node.js 18 или новее. Запустите `node --test tools/test_*.cjs`. Сайт работает без Node.js.

## Публикация

Сайт публикует [GitHub Actions](.github/workflows/pages.yml): после push в `main`, по ежедневному расписанию или вручную. Перед загрузкой workflow обновляет оба журнала, проверяет ссылки и ресурсы и собирает статические файлы.

В настройках Pages источником должен быть **GitHub Actions**. Домен `flint.deetech.ru` задаёт [CNAME](CNAME), управляемый сертификат HTTPS выпускает GitHub Pages.

## Документация и лицензия

[FlinT OS](https://github.com/DeeTech-Labs/FlinT-OS) · [Flint Flare](https://github.com/DeeTech-Labs/Flint-Flare) · [Flint IgniteSDK](https://github.com/DeeTech-Labs/Flint-IgniteSDK)

Код сайта: [Apache-2.0](LICENSE). [Условия экосистемы](docs/ru/LICENSING.md) · [Правила бренда](docs/ru/TRADEMARKS.md) · [Уведомления](NOTICE) · [Участники](https://github.com/DeeTech-Labs/FlinT-Web/graphs/contributors).
