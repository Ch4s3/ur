#include "march_ffi.h"
#include <errno.h>
#include <limits.h>
#include <stdio.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

static int save_path(march_value value, char path[PATH_MAX]) {
    march_slice text = march_str_borrow(value);
    if (text.len >= PATH_MAX || memchr(text.ptr, '\0', text.len)) return 0;
    memcpy(path, text.ptr, text.len);
    path[text.len] = '\0';
    return 1;
}

/* Publish a complete save without replacing any file already in the slot.
 * The caller removes the staging name after either outcome. */
int64_t ur_publish_new_save(march_value staging, march_value path) {
    char source[PATH_MAX], target[PATH_MAX];
    if (!save_path(staging, source) || !save_path(path, target)) return -1;
#ifdef __APPLE__
    if (renamex_np(source, target, RENAME_EXCL) == 0) return 1;
#else
    if (link(source, target) == 0) return 1;
#endif
    return errno == EEXIST ? 0 : -1;
}

march_value ur_local_save_time(void) {
    time_t now = time(NULL);
    struct tm local;
    char text[24];
    size_t len = localtime_r(&now, &local) ? strftime(text, sizeof text, "%Y-%m-%d %H:%M", &local) : 0;
    return march_str_new((const uint8_t *)text, len);
}
