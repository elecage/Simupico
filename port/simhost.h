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
enum { SIM_UART_DRAWN = 0x1000 };   // with `byte`: the pin shows it bit by bit
uint32_t js_net(int pin);           // the GPIOs wired to `pin`, itself included

void js_pwm(double now, int pin, double hz, double duty);
int js_adc(double now, int channel);
int js_i2c(double now, int id, int scl, int sda, int hz, int addr, int flags, uint8_t *buf, size_t len);
void js_spi(double now, int id, int sck, int mosi, int miso, int hz, int mode, const uint8_t *src, uint8_t *dst, size_t len);
void js_bitstream(double now, int pin, const uint32_t *timing_ns, const uint8_t *buf, size_t len);
void js_stdout(const char *str, size_t len);

// Wi-Fi. Network interface 0 is the station, 1 the access point. js_net_rx
// returns what has arrived by now, one at a time: a kind << 16 and its length,
// or 0. The others return the time of the radio's next event, or an answer.
enum { SIM_NET_FRAME_STA, SIM_NET_FRAME_AP, SIM_NET_JOINED, SIM_NET_LINK, SIM_NET_SCAN, SIM_NET_SCAN_DONE, SIM_NET_BLE };
enum {
    SIM_WIFI_ON, SIM_WIFI_OFF, SIM_WIFI_JOIN, SIM_WIFI_LEAVE, SIM_WIFI_SCAN, SIM_WIFI_AP,
    SIM_WIFI_RSSI, SIM_WIFI_CHANNEL, SIM_WIFI_PM,
};
double js_wifi(double now, int what, const uint8_t *data, size_t len);
int js_wifi_stations(uint8_t *macs, int max);

// Bluetooth: what the board does, with the layout of `data` where ble.c makes it.
enum {
    SIM_BLE_ON, SIM_BLE_OFF, SIM_BLE_ADVERTISE, SIM_BLE_ADVERTISE_STOP, SIM_BLE_SERVICES, SIM_BLE_VALUE,
    SIM_BLE_WRITTEN, SIM_BLE_NOTIFY, SIM_BLE_DROP, SIM_BLE_SCAN, SIM_BLE_SCAN_STOP, SIM_BLE_SET_MTU, SIM_BLE_ASK_MTU,
};
double js_ble(double now, int what, const uint8_t *data, size_t len);
// What comes back: the first byte of a SIM_NET_BLE from js_net_rx.
enum {
    SIM_BLE_CONNECTED, SIM_BLE_DISCONNECTED, SIM_BLE_MTU, SIM_BLE_READ, SIM_BLE_WRITE, SIM_BLE_INDICATED,
    SIM_BLE_SCANNED, SIM_BLE_SCAN_END,
};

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
