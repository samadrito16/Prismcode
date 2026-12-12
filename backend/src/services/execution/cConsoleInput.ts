// The cloud compiler accepts a complete stdin payload for each run. Stop at
// the first unfinished read so the console can show exactly what was printed
// up to that point and replay with the next line appended.
export function buildCConsoleProgram(code: string, marker: string): string {
  return `#include <stdio.h>
#include <stdarg.h>
#include <stdlib.h>

static void codewise_console_wait(void) {
  fputs("${marker}", stdout);
  fflush(stdout);
  fflush(stderr);
  _Exit(0);
}

static int codewise_console_scan(FILE *stream, const char *format, va_list args) {
  int result = vfscanf(stream, format, args);
  if (stream == stdin && feof(stream)) codewise_console_wait();
  return result;
}

static int codewise_console_scanf(const char *format, ...) {
  va_list args;
  va_start(args, format);
  int result = codewise_console_scan(stdin, format, args);
  va_end(args);
  return result;
}

static int codewise_console_fscanf(FILE *stream, const char *format, ...) {
  va_list args;
  va_start(args, format);
  int result = codewise_console_scan(stream, format, args);
  va_end(args);
  return result;
}

static int codewise_console_fgetc(FILE *stream) {
  int result = fgetc(stream);
  if (stream == stdin && result == EOF && feof(stream)) codewise_console_wait();
  return result;
}

static char *codewise_console_fgets(char *buffer, int size, FILE *stream) {
  char *result = fgets(buffer, size, stream);
  if (stream == stdin && !result && feof(stream)) codewise_console_wait();
  return result;
}

static size_t codewise_console_fread(void *buffer, size_t size, size_t count, FILE *stream) {
  size_t result = fread(buffer, size, count, stream);
  if (stream == stdin && result < count && feof(stream)) codewise_console_wait();
  return result;
}

#undef scanf
#undef fscanf
#undef getchar
#undef getc
#undef vscanf
#undef vfscanf
#undef fgetc
#undef fgets
#undef fread
#define scanf(...) codewise_console_scanf(__VA_ARGS__)
#define fscanf(...) codewise_console_fscanf(__VA_ARGS__)
#define vscanf(format, args) codewise_console_scan(stdin, format, args)
#define vfscanf(stream, format, args) codewise_console_scan(stream, format, args)
#define getchar() codewise_console_fgetc(stdin)
#define getc(stream) codewise_console_fgetc(stream)
#define fgetc(stream) codewise_console_fgetc(stream)
#define fgets(buffer, size, stream) codewise_console_fgets(buffer, size, stream)
#define fread(buffer, size, count, stream) codewise_console_fread(buffer, size, count, stream)
#line 1 "main.c"
${code}`;
}
