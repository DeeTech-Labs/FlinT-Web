#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#else
#include <iostream>
#define EMSCRIPTEN_KEEPALIVE
#endif
#include <algorithm>
#include <cstdio>
#include <flint/core.h>
#include <memory>
#include <string>

namespace {
using namespace flint;
constexpr int powerButton = -3;
constexpr int restoreClock = -2;
constexpr const char *faces[] = {
#include "faces.inc"
};

uint64_t nowMs = 1000;
uint64_t rtcBaseMs = nowMs;
uint64_t rtcSeconds;
std::unique_ptr<Core> core;
// Keep the exact painted scene until the owner reports presentation or renders again.
FlintRender::Scene scene;
bool awaitingFrame = false;
std::string chooserJson;

std::string jsonString(std::string_view value) {
    constexpr char hex[] = "0123456789abcdef";
    std::string out = "\"";
    for (unsigned char c : value) {
        if (c < 32) {
            out += "\\u00";
            out += hex[c >> 4];
            out += hex[c & 15];
        } else {
            if (c == '"' || c == '\\')
                out += '\\';
            out += char(c);
        }
    }
    return out + '"';
}

void captureChooser() {
    const auto state = core->clockChooserState();
    if (!state)
        return;
    const auto id = state->target.substr(0, state->target.find('/'));
    chooserJson = "{\"id\":" + jsonString(id) + ",\"name\":" + jsonString(state->name) +
        ",\"index\":" + std::to_string(state->index) + ",\"count\":" + std::to_string(state->count) +
        ",\"selected\":" + (state->selected ? "true" : "false") +
        ",\"action\":" + (state->done ? "\"done\"" : "\"apply\"") +
        ",\"preview\":" + (state->preview ? "true" : "false") +
        ",\"error\":" + (state->error.empty() ? "null" : jsonString(state->error)) + "}";
}

uint16_t pixels[280 * 240];
int currentFace = 0, currentLocale = -1, currentOffset = -1000;

bool request(Method method, const Writer &writer) {
    Session session{true, true, 1};
    const auto reply = core->handle({method, 1, false, writer.data}, session);
    Reader reader{reply.payload};
    return reader.n(2) == unsigned(Error::ok) && reader.valid;
}

bool secondsEnabled() {
    Session session{true, true, 1};
    const auto reply = core->handle({Method::settings_get, 1, false, {}}, session);
    Reader reader{reply.payload};
    if (reader.n(2) != unsigned(Error::ok))
        return false;
    const auto count = reader.n(2);
    for (uint64_t i = 0; i < count && reader.valid; ++i) {
        const auto key = reader.text(64);
        const auto value = reader.text();
        if (key == "show_seconds")
            return value == "1";
    }
    return false;
}

bool selectRole(Role role, const std::string &target) {
    Writer writer;
    writer.n(unsigned(role), 1);
    writer.text(target);
    return request(Method::role_set, writer);
}

// Only elapsed monotonic time advances contacts, animations and countdowns.
bool advance(uint64_t utcMs, uint64_t elapsed, bool interactive) {
    const auto seconds = utcMs / 1000;
    if (!core) {
        Platform platform;
        platform.read_only_factory = true;
        platform.system_ui = interactive;
        platform.monotonic = [] { return nowMs; };
        platform.rtc_read = [seconds](uint64_t &epoch) {
            epoch = seconds;
            return Error::ok;
        };
        core = std::make_unique<Core>("storage", "factory", platform);
        const auto result = core->begin();
        if (result != Error::ok)
            return false;
        // Keep the SDK's stock face as the only factory clock. The chooser
        // identifies its Default button by factory provenance.
        for (const std::string id : faces) {
            if (id == "system.clock")
                continue;
            const auto path = "examples/" + id + ".ignit";
            const auto stage = core->packages().staging();
            std::string installed;
            if (std::rename(path.c_str(), stage.c_str()) ||
                core->packages().commit(stage, installed) != Error::ok || installed != id)
                return false;
        }
        currentFace = int(std::size(faces)) - 1;
        rtcSeconds = seconds;
        nowMs += utcMs % 1000;
        return true;
    }

    const auto target = nowMs + elapsed;
    if (interactive) {
        // Core owns UTC (including manual changes) for the lifetime of this session.
        nowMs = target;
        return true;
    }
    const auto sinceSync = target - rtcBaseMs;
    if (rtcSeconds + sinceSync / 1000 != seconds || sinceSync % 1000 > utcMs % 1000) {
        // time_set anchors a whole second. Only backdate within this step:
        // even a subsecond correction must never move model time backwards.
        nowMs = target - std::min(elapsed, utcMs % 1000);
        Writer epoch;
        epoch.n(seconds, 8);
        if (!request(Method::time_set, epoch))
            return false;
        rtcBaseMs = nowMs;
        rtcSeconds = seconds;
    }
    nowMs = target;
    return true;
}
} // namespace

extern "C" EMSCRIPTEN_KEEPALIVE const uint16_t *spark_pixels() {
    return pixels;
}

extern "C" EMSCRIPTEN_KEEPALIVE int spark_face() {
    return currentFace;
}

extern "C" EMSCRIPTEN_KEEPALIVE const char *spark_foreground() {
    return core->runtime().manifest().id.c_str();
}

extern "C" EMSCRIPTEN_KEEPALIVE const char *spark_chooser() {
    return chooserJson.empty() ? nullptr : chooserJson.c_str();
}

extern "C" EMSCRIPTEN_KEEPALIVE int spark_alarm() {
    return core->alarmRinging();
}

extern "C" EMSCRIPTEN_KEEPALIVE int spark_pending() {
    return awaitingFrame;
}

extern "C" EMSCRIPTEN_KEEPALIVE int spark_ack(int presented, double elapsed) {
    if (!awaitingFrame)
        return 0;
    awaitingFrame = false;
    nowMs += uint64_t(elapsed);
    if (presented)
        core->notifyFramePresented(scene);
    else
        core->notifyFrameFailed();
    return 1;
}

extern "C" EMSCRIPTEN_KEEPALIVE double spark_render(int face, double milliseconds, double elapsed,
    int offset, int russian, int input, int x, int y, int interactive) {
    chooserJson.clear();
    constexpr InputKind kinds[] = {InputKind::touch_down, InputKind::touch_move,
        InputKind::touch_up, InputKind::touch_cancel, InputKind::focus_lost,
        InputKind::focus_gained};
    if (face < powerButton || face >= int(std::size(faces)) || input < 0 ||
        input > int(std::size(kinds)) ||
        !(milliseconds >= 1700000000000. && milliseconds < 4102444801000.) || offset < -720 ||
        offset > 840 || (russian != 0 && russian != 1))
        return -1;
    awaitingFrame = false;
    if (!advance(uint64_t(milliseconds), uint64_t(elapsed), interactive))
        return -2;
    if (currentOffset < -720 || (!interactive && offset != currentOffset)) {
        Writer setting;
        setting.text("utc_offset");
        setting.text(std::to_string(offset));
        if (!request(Method::settings_set, setting))
            return -3;
        currentOffset = offset;
    }
    if (input && kinds[input - 1] == InputKind::touch_cancel &&
        (russian != currentLocale || face != -1)) {
        // Cancel on the old owner, before any role change or power action.
        if (core->postInput({InputKind::touch_cancel, 0, core->runtime().generation(), 0, 0,
                0, nowMs}) != Error::ok)
            return -6;
        core->tick();
        input = 0;
    }
    if (russian != currentLocale) {
        if (!selectRole(Role::locale, russian ? "system.locale-ru/ru" : "system.locale/en"))
            return -4;
        // Factory scripts such as Timer capture translations on load. Follow
        // Settings' language action for the visible app, preserving the clock role.
        const auto &runtime = core->runtime();
        if (face == -1 && runtime.scripted()) {
            const auto id = runtime.manifest().id;
            const auto component = runtime.component().id;
            if (core->launch(id, component) != Error::ok)
                return -11;
        }
        currentLocale = russian;
    }
    if (face == powerButton) {
        core->consumePowerButton(DisplayState::active);
    } else if (face == restoreClock) {
        // An empty target activates the saved clock without changing the role.
        if (!selectRole(Role::clock, {}))
            return -5;
    } else if (face >= 0) {
        if (!selectRole(Role::clock, std::string(faces[face]) + "/main"))
            return -5;
        currentFace = face;
    }
    // Declarative faces consume focus loss in Core and have no Lua focus queue.
    if (input && kinds[input - 1] == InputKind::focus_gained && !core->runtime().scripted())
        input = 0;
    if (input &&
        core->postInput({kinds[input - 1], 0, core->runtime().generation(), int16_t(x), int16_t(y),
            0, nowMs}) != Error::ok)
        return -6;
    core->tick();
    if (core->lastLogicError() != Error::ok)
        return -9;
    const auto &runtime = core->runtime();
    if (runtime.component().role == Role::clock) {
        const auto found = std::find(std::begin(faces), std::end(faces), runtime.manifest().id);
        if (found == std::end(faces))
            return -10;
        currentFace = int(found - faces);
    }
    scene = {};
    if (core->scene(scene) != Error::ok || !scene.valid || scene.width != 280 ||
        scene.height != 240)
        return -7;
    FlintRender::Canvas canvas(pixels, scene.width, scene.height);
    core->paint(scene, canvas);
    if (interactive)
        captureChooser();
    awaitingFrame = core->frameAcknowledgementPending();
    const auto wake = core->nextWake();
    if (wake == UINT64_MAX)
        return 0;
    // A correction may place the next civil boundary before Core's estimate.
    // Never postpone an earlier input, animation or timer deadline.
    const auto delay = wake > nowMs ? wake - nowMs : 0;
    if (interactive || (nowMs - rtcBaseMs) % 1000 == uint64_t(milliseconds) % 1000)
        return milliseconds + delay;
    const auto period =
        runtime.manifest().id == "system.clock" && secondsEnabled() ? 1000u : 60000u;
    return milliseconds + std::min(delay, period - uint64_t(milliseconds) % period);
}

#ifndef __EMSCRIPTEN__
// Replay an input trace against the same SDK in a private test directory.
int main(int argc, char **argv) {
    int face, offset, russian, input, x, y;
    uint64_t utc, elapsed;
    while (std::cin >> face >> utc >> elapsed >> offset >> russian >> input >> x >> y) {
        if (face == -4 || face == -5) {
            if (!spark_ack(face == -4, double(elapsed)))
                return 1;
            continue;
        }
        // Native directory order may differ from MEMFS. Start in the same
        // app as the browser before replaying the preset tap.
        if (!core && argc == 2) {
            const std::string_view mode(argv[1]);
            if (mode != "--timer" && mode != "--alarms")
                return 1;
            const auto app = mode == "--timer" ? "system.timer" : "system.alarms";
            if (spark_render(-1, double(utc), 0, offset, russian, 0, 0, 0, 1) < 0 ||
                core->launch(app, "main") != Error::ok)
                return 1;
        }
        const auto wake =
            spark_render(face, double(utc), double(elapsed), offset, russian, input, x, y, 1);
        if (wake < 0)
            return 1;
        std::cout << uint64_t(wake) << ' ' << spark_face() << ' ' << spark_foreground()
                  << ' ' << spark_pending() << ' ' << spark_alarm() << '\n';
        std::cout << (spark_chooser() ? spark_chooser() : "null") << '\n';
        std::cout.write(reinterpret_cast<const char *>(pixels), sizeof(pixels));
    }
    return std::cin.eof() && std::cout.good() ? 0 : 1;
}
#endif
