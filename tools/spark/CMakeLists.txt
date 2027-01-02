cmake_minimum_required(VERSION 3.21)
project(SparkPreview LANGUAGES C CXX)
if(NOT EMSCRIPTEN)
    find_package(FlintPlatform CONFIG REQUIRED NO_DEFAULT_PATH PATHS "${BUNDLE}/platform")
    add_executable(reference preview.cpp)
    target_include_directories(reference PRIVATE "${BUNDLE}")
    target_link_libraries(reference PRIVATE Flint::Platform)
    return()
endif()

set(FLINT_ENABLE_LUA ON)
set(FLINT_SDK_TOOLS OFF)
set(FLINT_PLATFORM_TESTS OFF)
add_subdirectory("${SDK}" sdk EXCLUDE_FROM_ALL)
add_executable(core preview.cpp)
target_link_libraries(core PRIVATE Flint::Platform)
target_include_directories(core PRIVATE "${BUNDLE}")
set_target_properties(core PROPERTIES SUFFIX ".mjs")
target_link_options(core PRIVATE
    --no-entry
    -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web,node
    -sEXPORTED_RUNTIME_METHODS=HEAPU16,UTF8ToString
    -sSTACK_SIZE=2097152 -sINITIAL_MEMORY=33554432
    "SHELL:--embed-file \"${BUNDLE}/factory@/factory\""
    "SHELL:--embed-file \"${BUNDLE}/examples@/examples\"")
