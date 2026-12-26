// What sim.c and main.c need of wifi.c.
#ifndef SIMUPICO_WIFI_H
#define SIMUPICO_WIFI_H

#include <stdint.h>

void sim_wifi_init(void);
// When the network needs the processor next, as the other events of sim.c.
uint64_t sim_net_next(void);
void sim_net_service(uint64_t now);
void sim_net_look(void);

#endif
