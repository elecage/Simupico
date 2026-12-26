// The Wi-Fi chip's driver as extmod/network_cyw43.c and extmod/modnetwork.c use
// it. MicroPython is built with the real chip's driver by George Robotics,
// whose licence is for real chips; this is another implementation of the same
// calls, for a virtual radio. See wifi.c.
#ifndef SIMUPICO_CYW43_H
#define SIMUPICO_CYW43_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include "lwip/netif.h"
#include "lwip/dhcp.h"
#include "shared/netutils/dhcpserver.h"

enum { CYW43_ITF_STA, CYW43_ITF_AP };

// network.STAT_*
#define CYW43_LINK_DOWN (0)
#define CYW43_LINK_JOIN (1)
#define CYW43_LINK_NOIP (2)
#define CYW43_LINK_UP (3)
#define CYW43_LINK_FAIL (-1)
#define CYW43_LINK_NONET (-2)
#define CYW43_LINK_BADAUTH (-3)

// network.WLAN.SEC_*
#define CYW43_AUTH_OPEN (0)
#define CYW43_AUTH_WPA2_AES_PSK (0x00400004)
#define CYW43_AUTH_WPA2_MIXED_PSK (0x00400006)
#define CYW43_AUTH_WPA3_SAE_AES_PSK (0x01000004)
#define CYW43_AUTH_WPA3_WPA2_AES_PSK (0x01400004)

#define CYW43_NO_POWERSAVE_MODE (0)
#define CYW43_PM1_POWERSAVE_MODE (1)
#define CYW43_PM2_POWERSAVE_MODE (2)

#define CYW43_CHANNEL_NONE (0xffffffff)
#define CYW43_TRACE_MAC (0x0004)

enum {
    CYW43_IOCTL_GET_SSID,
    CYW43_IOCTL_GET_CHANNEL,
    CYW43_IOCTL_GET_ANTDIV,
    CYW43_IOCTL_SET_ANTDIV,
    CYW43_IOCTL_SET_MONITOR,
    CYW43_IOCTL_GET_VAR,
    CYW43_IOCTL_SET_VAR,
};

typedef struct {
    uint32_t scan_type;
    uint32_t ssid_len;
    uint8_t ssid[32];
    uint8_t bssid[6];
} cyw43_wifi_scan_options_t;

typedef struct {
    uint8_t bssid[6];
    uint8_t ssid_len;
    uint8_t ssid[32];
    uint16_t channel;
    uint8_t auth_mode;
    int16_t rssi;
} cyw43_ev_scan_result_t;

typedef struct {
    struct netif netif[2];
    dhcp_server_t dhcp_server;
    uint32_t trace_flags;
} cyw43_t;

extern cyw43_t cyw43_state;

void cyw43_deinit(cyw43_t *self);
int cyw43_ioctl(cyw43_t *self, uint32_t cmd, size_t len, uint8_t *buf, uint32_t itf);
int cyw43_send_ethernet(cyw43_t *self, int itf, size_t len, const void *buf, bool is_pbuf);
int cyw43_tcpip_link_status(cyw43_t *self, int itf);
void cyw43_wifi_set_up(cyw43_t *self, int itf, bool up, uint32_t country);
int cyw43_wifi_scan(cyw43_t *self, cyw43_wifi_scan_options_t *opts, void *env, int (*cb)(void *, const cyw43_ev_scan_result_t *));
bool cyw43_wifi_scan_active(cyw43_t *self);
int cyw43_wifi_join(cyw43_t *self, size_t ssid_len, const uint8_t *ssid, size_t key_len, const uint8_t *key,
    uint32_t auth, const uint8_t *bssid, uint32_t channel);
int cyw43_wifi_leave(cyw43_t *self, int itf);
int cyw43_wifi_get_rssi(cyw43_t *self, int32_t *rssi);
int cyw43_wifi_get_mac(cyw43_t *self, int itf, uint8_t mac[6]);
int cyw43_wifi_pm(cyw43_t *self, uint32_t pm);
int cyw43_wifi_get_pm(cyw43_t *self, uint32_t *pm);
void cyw43_wifi_ap_get_ssid(cyw43_t *self, size_t *len, const uint8_t **buf);
uint32_t cyw43_wifi_ap_get_auth(cyw43_t *self);
void cyw43_wifi_ap_set_channel(cyw43_t *self, uint32_t channel);
void cyw43_wifi_ap_set_ssid(cyw43_t *self, size_t len, const uint8_t *buf);
void cyw43_wifi_ap_set_password(cyw43_t *self, size_t len, const uint8_t *buf);
void cyw43_wifi_ap_set_auth(cyw43_t *self, uint32_t auth);
void cyw43_wifi_ap_get_stas(cyw43_t *self, int *num, uint8_t *macs);

#endif
