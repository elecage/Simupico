// What the page (or a test) provides, implemented in host.js.
// Times are nanoseconds since reset as doubles: exact for 104 days.
#ifndef SIMUPICO_SIMHOST_H
#define SIMUPICO_SIMHOST_H

#include <stddef.h>
#include <stdint.h>
#include <emscripten.h>

enum { SIM_RESET_PWRON = 1, SIM_RESET_WDT = 3 };
enum { SIM_I2C_READ = 1, SIM_I2C_NOSTOP = 2 };
enum { SIM_I2C_NACK = -1, SIM_I2C_TIMEOUT = -2 };

// Each returns the time of the model's next event, or infinity.
double js_advance(double now);
double js_pins(double now);
double js_uart_tx(double done_at, int id, int pin, int baud, int byte);

void js_pwm(double now, int pin, double hz, double duty);
int js_adc(double now, int channel);
int js_i2c(double now, int id, int scl, int sda, int hz, int addr, int flags, uint8_t *buf, size_t len);
void js_spi(double now, int id, int sck, int mosi, int miso, int hz, int mode, const uint8_t *src, uint8_t *dst, size_t len);
void js_bitstream(double now, int pin, const uint32_t *timing_ns, const uint8_t *buf, size_t len);
void js_stdout(const char *str, size_t len);

// Wi-Fi. Network interface 0 is the station, 1 the access point. js_net_rx
// returns what has arrived by now, one at a time: a kind << 16 and its length,
// or 0. The others return the time of the radio's next event, or an answer.
enum { SIM_NET_FRAME_STA, SIM_NET_FRAME_AP, SIM_NET_JOINED, SIM_NET_LINK, SIM_NET_SCAN, SIM_NET_SCAN_DONE };
enum {
    SIM_WIFI_ON, SIM_WIFI_OFF, SIM_WIFI_JOIN, SIM_WIFI_LEAVE, SIM_WIFI_SCAN, SIM_WIFI_AP,
    SIM_WIFI_RSSI, SIM_WIFI_CHANNEL, SIM_WIFI_PM,
};
double js_wifi(double now, int what, const uint8_t *data, size_t len);
int js_wifi_stations(uint8_t *macs, int max);
double js_net_tx(double now, int itf, const uint8_t *frame, size_t len);
double js_net_next(double now);
int js_net_rx(double now, uint8_t *buf, size_t max);

// May suspend the program: to keep to real time, or while paused.
// Returns the time at which the host wants control again.
double js_yield(double now);
// Never returns: the host starts a new instance.
void js_reboot(int cause, double sleep_ms) __attribute__((noreturn));

extern uint8_t sim_flash[];
int sim_i2c_transfer(int id, int scl, int sda, uint32_t hz, uint8_t addr, uint8_t *buf, size_t len, int flags);
void sim_spi_transfer(int id, int sck, int mosi, int miso, uint32_t hz, int mode, const uint8_t *src, uint8_t *dst, size_t len);

#endif
