<p align="center">
  <img src=".github/assets/readme-hero.svg" alt="FlinT Web — Единая точка входа в экосистему." width="1280"/>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-ff873e?style=flat-square&amp;labelColor=20242a" alt="Apache--2.0"/></a>
  <img src="https://img.shields.io/badge/status-website-c4b7aa?style=flat-square&amp;labelColor=20242a" alt="website"/>
  <img src="https://img.shields.io/badge/stack-HTML_%C2%B7_CSS_%C2%B7_JS-c4b7aa?style=flat-square&amp;labelColor=20242a" alt="ECOSYSTEM / WEB"/>
</p>

<p align="center">
  <a href="#быстрый-старт">Быстрый старт</a> &nbsp; · &nbsp; <a href="#документация">Документация</a> &nbsp; · &nbsp; <a href="#лицензия">Лицензия</a> &nbsp; · &nbsp; <a href="#участники">Участники</a>
</p>

<p align="center">
  <a href="docs/en/README.md">English version</a> &nbsp; / &nbsp;
  <a href="https://flint.deetech.ru/">Сайт экосистемы</a> &nbsp; / &nbsp;
  <a href="https://github.com/DeeTech-Labs">DeeTech Labs</a>
</p>

---

Общий сайт **FlinT Spark**, **FlinT OS** и **Flint Flare**, разработка DeeTech Labs. Сайт выделен из репозитория FlinT OS. Прошивка и компаньон находятся в отдельных репозиториях.

## Что внутри

- **Экосистема.** Общая страница FlinT и отдельные страницы Spark, OS и Flare.
- **Выпуски.** История изменений, получаемая из репозиториев продуктов.
- **Простой запуск.** Статические HTML, CSS и JavaScript без сборщика и сторонних пакетов.
- **Публикация.** GitHub Pages и проверка локальных ссылок и ресурсов.

## Страницы

- `index.html` — интерактивный макет Spark и обзор экосистемы.
- `spark.html` — устройство и аппаратная документация.
- `os.html` — прошивка и обзор для разработчиков.
- `flare.html` — компаньон, доступные функции и платформы.
- `ignite.html` — разработка циферблатов и приложений Ignite.
- `changelog.html` / `flare-changelog.html` — история выпусков продуктов.

## Быстрый старт

```sh
python3 sync_changelog.py
python3 tools/check_site.py
python3 -m http.server 8080
```

Откройте [localhost:8080](http://localhost:8080). Сборщик и сторонние пакеты не нужны.

Интерфейс выбирает русский или английский по языку браузера; переключатель в шапке сохраняет выбор локально. Журналы выпусков остаются на языке оригинала. Без JavaScript доступна английская версия, схемы, переключение экранов и ссылки на журналы в GitHub. Часы показывают время браузера; показатели ПК демонстрационные, сайт не обращается к устройству.

## История выпусков

`changelogs/` содержит снимки журналов из продуктовых репозиториев. `python3 sync_changelog.py --fetch` обновляет их из веток `main`; без `--fetch` генерация работает автономно. Публикация обновляет оба журнала при каждом push, ручном запуске и по ежедневному расписанию. Источник истины — репозитории продуктов; их код сюда не копируется.

## Размещение

`.github/workflows/pages.yml` публикует только публичные HTML/CSS/JS и ресурсы на GitHub Pages. Источник Pages должен быть **GitHub Actions**. `CNAME` сохраняет `flint.deetech.ru`; до публикации домен должен быть привязан к Pages этого репозитория. DNS должен указывать на `deetech-labs.github.io`; сертификатом HTTPS управляет GitHub.

## Лицензия

Код сайта сохраняет [Apache-2.0](LICENSE). Оригинальный сайт FlinT OS © 2026 DeeTech Labs. Авторские права на изображения и правила бренда рассматриваются отдельно.

## Документация

- [Исходники FlinT OS](https://github.com/DeeTech-Labs/FlinT-OS).
- [Исходники Flint Flare](https://github.com/DeeTech-Labs/Flint-Flare).
- [Flint IgniteSDK](https://github.com/DeeTech-Labs/Flint-IgniteSDK).

---

## Лицензия

[Apache License 2.0](LICENSE). Разработка DeeTech Labs. Условия использования фирменных названий и логотипов описаны в [политике бренда](docs/ru/TRADEMARKS.md).

[Все условия лицензирования](docs/ru/LICENSING.md) · [Уведомления о компонентах](NOTICE).

## Участники

Спасибо всем, кто помогает развивать **FlinT Web**: пишет код, проверяет сборки, находит ошибки, улучшает документацию и переводы.

<a href="https://github.com/DeeTech-Labs/FlinT-Web/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=DeeTech-Labs/FlinT-Web" alt="Контрибьюторы FlinT Web"/>
</a>

<p><sub>FlinT Web · Часть экосистемы FlinT · Разработка DeeTech Labs</sub></p>
