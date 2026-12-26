// What sim.c, main.c and ble.c need of wifi.c, and it of ble.c.
#ifndef SIMUPICO_WIFI_H
#define SIMUPICO_WIFI_H

#include <stddef.h>
#include <stdint.h>

void sim_wifi_init(void);
// When the network needs the processor next, as the other events of sim.c.
uint64_t sim_net_next(void);
void sim_net_service(uint64_t now);
void sim_net_look(void);

// The chip's firmware, needed by Bluetooth too.
void sim_wifi_load(void);
void sim_wifi_mac(uint8_t *mac);
// The radio said when it has news: what js_net_next and its like return.
void sim_radio_asks(double next);
void sim_ble_event(const uint8_t *data, size_t len);

#endif
