<p align="center">
  <img src=".github/assets/readme-hero.svg" width="1000" alt="FlinT Web: сайт экосистемы FlinT">
</p>

<p align="center">
  <a href="https://flint.deetech.ru/"><strong>Открыть сайт</strong></a> ·
  <a href="docs/en/README.md">English</a> ·
  <a href="https://github.com/DeeTech-Labs">DeeTech Labs</a>
</p>

# FlinT Web

Публичный сайт FlinT Spark, FlinT OS, Flint Flare и Ignite. Это статические HTML, CSS и JavaScript без сборщика и сторонних пакетов.

## Страницы

На [главной](https://flint.deetech.ru/) можно переключать демонстрационные экраны Spark. Часы показывают время браузера. Нагрузка CPU и RAM условная: сайт не подключается к устройству. Интерфейс доступен на русском и английском; журналы изменений остаются на языке оригинала.

| Раздел | Что найдёте |
| --- | --- |
| [FlinT Spark](https://flint.deetech.ru/spark.html) | Плата, экран и первое подключение. |
| [FlinT OS](https://flint.deetech.ru/os.html) | Прошивка Spark и сборка. |
| [Flint Flare](https://flint.deetech.ru/flare.html) | Приложение для ПК и симулятор. |
| [Ignite](https://flint.deetech.ru/ignite.html) | Создание .ignit: циферблаты, темы и приложения. |
| [FlinT OS](https://flint.deetech.ru/changelog.html) / [Flare](https://flint.deetech.ru/flare-changelog.html) | Журналы изменений. |

## Быстрый старт

Из корня репозитория запустите с Python 3.9 или новее:

```sh
python3 sync_changelog.py
python3 tools/check_site.py
python3 -m http.server 8080 --bind 127.0.0.1
```

Откройте [localhost:8080](http://localhost:8080/). Запуск использует сохранённые снимки в `changelogs/` и не требует интернета. Чтобы обновить снимки обоих журналов из GitHub, запустите `python3 sync_changelog.py --fetch`.

## Публикация

Сайт публикует [GitHub Actions](.github/workflows/pages.yml): после push в `main`, по ежедневному расписанию или вручную. Перед загрузкой workflow обновляет оба журнала, проверяет ссылки и ресурсы и собирает статические файлы.

В настройках Pages источником должен быть **GitHub Actions**. Домен `flint.deetech.ru` задаёт [CNAME](CNAME), управляемый сертификат HTTPS выпускает GitHub Pages.

## Документация и лицензия

[FlinT OS](https://github.com/DeeTech-Labs/FlinT-OS) · [Flint Flare](https://github.com/DeeTech-Labs/Flint-Flare) · [Flint IgniteSDK](https://github.com/DeeTech-Labs/Flint-IgniteSDK)

Код сайта: [Apache-2.0](LICENSE). [Условия экосистемы](docs/ru/LICENSING.md) · [Правила бренда](docs/ru/TRADEMARKS.md) · [Уведомления](NOTICE) · [Участники](https://github.com/DeeTech-Labs/FlinT-Web/graphs/contributors).
