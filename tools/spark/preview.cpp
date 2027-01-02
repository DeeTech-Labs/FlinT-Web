#include <emscripten/emscripten.h>
#include <flint/core.h>
#include <memory>

namespace {
using namespace flint;
constexpr const char *faces[] = {
#include "faces.inc"
};

uint64_t nowMs = 1000;
uint64_t previousUtcMs;
std::unique_ptr<Core> core;
uint16_t pixels[280 * 240];
int currentFace = -1, currentLocale = -1, currentOffset = -1000;

bool request(Method method, const Writer &writer) {
    Session session{true, true, 1};
    const auto reply = core->handle({method, 1, false, writer.data}, session);
    Reader reader{reply.payload};
    return reader.n(2) == unsigned(Error::ok) && reader.valid;
}

bool selectRole(Role role, const std::string &target) {
    Writer writer;
    writer.n(unsigned(role), 1);
    writer.text(target);
    return request(Method::role_set, writer);
}

// Anchor the RTC on an exact second. Keep the model's monotonic clock moving
// forward even if the browser clock is corrected backwards.
bool advance(uint64_t utcMs) {
    const auto seconds = utcMs / 1000;
    if (!core) {
        Platform platform;
        platform.monotonic = [] { return nowMs; };
        platform.rtc_read = [seconds](uint64_t &epoch) {
            epoch = seconds;
            return Error::ok;
        };
        core = std::make_unique<Core>("/storage", "/factory", platform);
        const auto result = core->begin();
        if (result != Error::ok && result != Error::source_unavailable)
            return false;
        nowMs += utcMs % 1000;
    } else if (utcMs < previousUtcMs) {
        Writer epoch;
        epoch.n(seconds, 8);
        if (!request(Method::time_set, epoch))
            return false;
        nowMs += utcMs % 1000;
    } else {
        nowMs += utcMs - previousUtcMs;
    }
    previousUtcMs = utcMs;
    return true;
}
} // namespace

extern "C" EMSCRIPTEN_KEEPALIVE const uint16_t *spark_pixels() {
    return pixels;
}

extern "C" EMSCRIPTEN_KEEPALIVE double spark_render(
    unsigned face, double milliseconds, int offset, int russian) {
    if (face >= std::size(faces) ||
        !(milliseconds >= 1700000000000. && milliseconds < 4102444801000.) || offset < -720 ||
        offset > 840 || (russian != 0 && russian != 1))
        return -1;
    if (!advance(uint64_t(milliseconds)))
        return -2;
    if (offset != currentOffset) {
        Writer setting;
        setting.text("utc_offset");
        setting.text(std::to_string(offset));
        if (!request(Method::settings_set, setting))
            return -3;
        currentOffset = offset;
    }
    if (russian != currentLocale) {
        if (!selectRole(Role::locale, russian ? "system.locale-ru/ru" : "system.locale/en"))
            return -4;
        currentLocale = russian;
    }
    if (int(face) != currentFace) {
        if (!selectRole(Role::clock, std::string(faces[face]) + "/main"))
            return -5;
        currentFace = int(face);
    }
    core->tick();
    if (core->runtime().scripted() || core->runtime().manifest().id != faces[face])
        return -6;
    FlintRender::Scene scene;
    if (core->scene(scene) != Error::ok || !scene.valid || scene.width != 280 ||
        scene.height != 240)
        return -7;
    FlintRender::Canvas canvas(pixels, scene.width, scene.height);
    core->paint(scene, canvas);
    const auto wake = core->nextWake();
    if (wake <= nowMs || wake == UINT64_MAX)
        return -8;
    return milliseconds + double(wake - nowMs);
}
