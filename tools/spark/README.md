# Spark watchfaces · Локальная сборка

Из корня FlinT-Web укажите каталог с локальными flint_os, flint_flare и
Flint-IgniteSDK с тегами и историей выбранной в Downloads тройки.
Нужны Linux, Git, Python 3.12+ с Pillow, CMake 3.21+, Ninja, C++20,
Node.js 22+ и активированный Emscripten 4.0.21 (emsdk_env.sh).

```sh
mkdir -p temp/home build
HOME="$PWD/temp/home" TMPDIR="$PWD/temp" EM_CACHE="$PWD/build/em-cache" nice -n 18 \
  python3 -B tools/build_spark.py --checkouts-root ..
```

Сборка проверяет теги, gitlink и контракт, распаковывает выбранный коммит
SDK в temp/ и собирает нативные ignite-check, ignite-run и Wasm в build/
по одному заданию. Пакеты Essential, Dusk и Mono проходят проверку Store.
Они вместе с двумя локалями и темой встроены в файловую систему модуля.
Встроенный Lua из SDK исполняет заводские приложения с ограничениями памяти
и числа инструкций. Для демонстрации доступны только встроенные пакеты.
Штатный циферблат остаётся в factory, три примера Core устанавливает в MEMFS.
Состояние каждого экземпляра хранится до его удаления.

Node проверяет каждый байт RGB относительно PPM от ignite-run, непрозрачность,
сроки Core, переходы минуты и суток, смену языка, смещения и циферблата.
После успеха комплект находится в build/spark/. Храните все файлы вместе,
включая NOTICE.txt с условиями SDK и шрифтов. Сборка не обновляет сайт.

## Build and API

From the Web root, run the command above with the parent of the three local
checkouts. Use Linux, Git, Python 3.12+ with Pillow, CMake 3.21+, Ninja,
a C++20 compiler, Node.js 22+ and an activated Emscripten 4.0.21.
The build verifies the Downloads pins and contract, archives the selected SDK,
and builds native tools and Wasm serially. Node compares every RGB byte with
ignite-run across minute and midnight transitions, checks opacity, Core wake
times, switching and invalid input. Keep the entire build/spark/ directory
together, including NOTICE.txt. No site deployment is performed.

```js
import {createSpark} from './spark.mjs';

const preview = await createSpark();
const now = new Date();
const {rgba, nextWakeMs} = preview.render(
    'flint.face.dusk', now.getTime(), -now.getTimezoneOffset(), 'en'
);
const image = new ImageData(rgba, 280, 240);
```

Each instance has isolated in-memory state and exposes sdk, version and faces.
Only embedded IDs and ru/en are accepted. The SDK runs factory scripts with its
memory and instruction limits. The adapter has no package import or hardware
callbacks. The factory clock, launcher and chooser come from the same SDK
archive as the three bundled store examples.
Use integer Unix milliseconds from 1700000000000 through 4102444800999
and minutes east of UTC from −720 through +840. Invalid input throws RangeError.
Each call returns a fresh RGBA buffer. Schedule the next call after
`Math.max(0, nextWakeMs - Date.now())` milliseconds. Read the time and offset
again on each call and refresh immediately on selection or visibility changes.
The only runtime assets are the neighboring ES modules and core.wasm.

## Жесты · Interactive sessions

Создайте отдельный экземпляр через `await createSpark()`. Вызов
`frame(utcMs, offsetMinutes, locale, action)` обновляет Core. Для планового
кадра опустите action. Удерживайте экран 600 мс, листайте циферблаты и
нажмите «Выбрать». Свайп влево с часов открывает меню. Для возврата ведите
вверх от нижнего края экрана. Действие `{type: 'home'}` кнопки «К часам»
возвращает сохранённый циферблат даже из окна выбора, открытого через меню.
Просмотренный вариант при этом не применяется. Для быстрого просмотра берите ID из `faces`,
для интерактивного режима из `demoFaces` (включая `system.clock`).
Синхронизируйте переключатели с `activeId`.

Поле `frame(...).chooser` равно `null`, пока окно выбора скрыто. На карточке
и в полном просмотре оно содержит `id` пакета, `name`, номер с единицы
`index`, число вариантов `count`, признаки текущего выбора `selected` и
полного просмотра `preview`, действие `action` и локализованную ошибку
`error` или `null`. Для подписи кнопки используйте `action` (`done` — «Готово»,
`apply` — «Выбрать»). В меню даже у текущего циферблата возможно `apply`.

Передавайте обычные пары `down` и `up` в центр кнопки. Назад (28, 28),
предыдущий (28, 90), следующий (252, 90), просмотр (140, 150),
штатный (70, 204), действие (207, 204). Касание (140, 120) в полном
просмотре возвращает карточку.

При смене языка сайта Core перезапускает активный скрипт для перевода
подписей. Незавершённый ввод в этом приложении может сброситься.
Длительность касаний и таймера определяется по `performance.now()`.
Для воспроизводимого теста передайте в `createSpark(() => tickMs)` функцию,
которая возвращает неубывающее время в миллисекундах. UTC передавайте
отдельно в `frame` и `render`.
Для сброса отмените запланированные вызовы и замените экземпляр новым.
Первый интерактивный кадр задаёт начальные UTC и смещение. Далее часы
и таймеры идут по монотонному времени. Последующие значения UTC нужны
только для расчёта абсолютного срока пробуждения в браузере. Изменения в
«Настройки → Дата и время» действуют до сброса. При смене языка отправьте
отдельный кадр без касания. Свайп вниз от верхнего края открывает шторку,
действие `{type: 'power'}` передаёт PWR для разблокировки. Сигнал таймера
или будильника виден на экране (`alarmRinging`), без звука и аппаратных уведомлений.

Если `acknowledgement` не равен null, вызовите `demo.presented(token)`
только после успешного вывода этого кадра на видимую поверхность. В случае
сбоя вызовите `demo.failed(token)` и запросите новый кадр. Не подтверждайте
скрытые кадры. Новый кадр заменяет токен предыдущего. Используйте отдельный
экземпляр для быстрого просмотра.

The first interactive frame seeds UTC and offset. Core then owns the clock
and advances on monotonic time, including after a manual edit in Settings →
Date & time. Later UTC samples only anchor the browser wake deadline.
Swipe down from the top of the clock for quick settings. Timer and alarm
alerts are visual only (`alarmRinging`), with no hardware or audio callbacks.
Use a separate frame without a contact when changing languages.

When `frame.acknowledgement` is non-null, pass that opaque token to
`demo.presented(token)` after successfully drawing the exact visible frame.
On a failed draw call `demo.failed(token)` and request a fresh frame.
Never acknowledge a hidden frame. Both methods return false for stale, foreign
or reused tokens. Each new frame supersedes the previous token. On reset,
discard pending callbacks together with the old instance.

Use `faces` for the quick preview and `demoFaces` for the interactive selector,
which includes `system.clock`. Changing the site language reloads the foreground
script to refresh its labels and may discard uncommitted edits.
Use a separate instance for the interactive session. Call
`demo.frame(utcMs, offsetMinutes, locale, action)` with one of these actions.

| Action | Meaning |
| --- | --- |
| omitted | Advance the model to the requested instant |
| `{type: 'home'}` | Restore the saved clock from an app or either chooser without applying the candidate |
| `{type: 'power'}` | Active-screen PWR click, including touch unlock |
| `{type: 'select', id}` | Explicit radio selection |
| `{type: 'down', x, y}`, `move`, `up` | One captured pointer in integer 280 × 240 screen coordinates |
| `{type: 'cancel'}` | Cancel on capture loss or leaving the screen |
| `{type: 'blur'}`, `{type: 'focus'}` | Drop the contact on blur and accept fresh presses after focus |

Use blur as the first action for an initially unfocused session. Send a new
time and offset on resume. Use the returned `activeId` to check the matching
radio without dispatching a selection event. `foreground` identifies the main
runtime package. The chooser is an overlay. Use the returned absolute Core
deadline `nextWakeMs`, including immediate wakes. A null deadline waits for
input. Cancel pending callbacks before replacing the instance on reset.

The interactive frame returns `chooser: null` when the chooser is hidden.
The card and full preview expose the package `id`, `name`, one-based `index`,
`count`, `selected`, `action`, `preview` and a localized `error` or `null`.
Use `action` for the button label (`done` or `apply`). In the launcher even
the selected face can offer Apply. Use the ID for identity across sessions.

Send ordinary down/up pairs at Back (28, 28), Previous (28, 90), Next (252, 90),
Preview (140, 150), Default (70, 204) or the action (207, 204). Tap (140, 120)
in full preview to return to the card.

Touch and countdown durations use `performance.now()`. Tests can inject a
nondecreasing millisecond clock with `createSpark(() => tickMs)` and advance
it independently of the UTC timestamp passed to `frame` or `render`.

Node replays the input trace against the native SDK and checks roles and
deadlines. Pixel checks cover the clocks and the stock selection. Directory
iteration order can differ between the native filesystem and MEMFS.

При повторной попытке импортируйте `./assets/spark/spark.mjs?retry=1`
и увеличивайте номер при каждой следующей ошибке. Повторно вызовите
`createSpark()`. Этот же параметр получат оба модуля и core.wasm.

On failure, import `./assets/spark/spark.mjs?retry=1` and call
`createSpark()` again. Increment the positive integer on each retry. The
query propagates to both dependencies and core.wasm. Omit it on first use.

## Группы координат · Coalesced pointer samples

Передавайте каждую промежуточную точку через `demo.move(utcMs, offsetMinutes,
locale, {type: 'move', x, y})`. Метод синхронно обновляет Core без создания
RGBA. Он сразу аннулирует предыдущее подтверждение и возвращает `undefined`.
Только итоговый кадр может выдать новый токен. Читайте `chooser` и
`alarmRinging` именно из него. Завершайте группу в том же событии вызовом `demo.frame(...)` с конечным
движением, отпусканием или отменой. При первом выходе за границу экрана
сразу отправьте отмену и отбросьте остаток группы. Только последний кадр
выводится на canvas и задаёт срок следующего обновления.

Send each intermediate coordinate through `demo.move(utcMs, offsetMinutes,
locale, {type: 'move', x, y})`. It advances Core synchronously without creating
an RGBA buffer. It invalidates the previous token and returns `undefined`.
Only the final frame can issue a new token. Read `chooser` and `alarmRinging`
from that frame. Finish in the same event with one ordinary `demo.frame(...)`
for the final move, release or cancellation. At the first point outside the
screen, finish with cancel and ignore the remaining samples. Only the last
frame supplies the canvas image and next wake deadline. The SDK still renders
each sample internally. Run `node tools/check_spark.mjs` on the staged bundle
to compare both paths in Russian and English.

## Проверка страницы · Page verification

Скопируйте готовую сборку в `assets/spark` и откройте `spark.html#faces`
через локальный HTTP-сервер. Циферблат загружается при первом выборе.
JavaScript-модули и WebAssembly требуют корректных типов содержимого.
Повторная попытка после ошибки заново загружает модуль и его зависимости.
Сценарий Pages сверяет контрольные суммы после передачи файлов.

Copy the tested build into `assets/spark` and open `spark.html#faces` over
HTTP. The first selection loads the renderer. Serve `.mjs` as JavaScript
and `.wasm` as `application/wasm`. Retry reloads the entry point and its
dependencies. Pages verifies checksums after the artifact transfer.

```sh
mkdir -p assets/spark
cp build/spark/* assets/spark/
node tools/check_spark.mjs
python3 -m http.server --bind 127.0.0.1 8080
```
