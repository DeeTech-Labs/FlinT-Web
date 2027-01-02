cmake_minimum_required(VERSION 3.21)
project(SparkPreview LANGUAGES C CXX)
if(NOT EMSCRIPTEN)
    message(FATAL_ERROR "Configure with emcmake")
endif()

set(FLINT_ENABLE_LUA OFF)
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
    -sEXPORTED_RUNTIME_METHODS=HEAPU16
    -sSTACK_SIZE=2097152 -sINITIAL_MEMORY=33554432
    --embed-file "${BUNDLE}/factory@/factory")
