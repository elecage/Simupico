// The virtual wireless chip and lwIP's place in the virtual clock.
// The other end of the radio, the access point and everybody behind it, is
// ../host/net. Ethernet frames go both ways, so MicroPython's own socket module
// and lwIP do all that they do on the board.

#include <string.h>
#include "py/runtime.h"
#include "py/mperrno.h"
#include "py/mphal.h"
#include "extmod/modnetwork.h"
#include "lib/cyw43-driver/src/cyw43.h"
#include "lwip/apps/mdns.h"
#include "lwip/etharp.h"
#include "lwip/ethip6.h"
#include "lwip/init.h"
#include "lwip/timeouts.h"
#include "netif/ethernet.h"
#include "simhost.h"
#include "wifi.h"

// As ports/rp2/mpnetworkport.c: lwIP's timers are looked at this often.
#define LWIP_TICK_NS 64000000ull
// Loading the firmware into the chip, once. An estimate.
#define FIRMWARE_NS 250000000ull
// Handing a frame to the chip over its serial link, about 30 Mbit/s.
#define FRAME_NS(len) (20000 + (len) * 270)
#define FRAME_MAX 1600

cyw43_t cyw43_state;

static int lock;                       // lwIP is in use by the program
static bool busy;                      // or by the service below
static uint64_t radio_next = UINT64_MAX;
static uint64_t tick_at = UINT64_MAX;
static bool loaded;
static bool up[2];
static int joined = CYW43_LINK_DOWN;     // station: how far the join has come
static uint32_t pm = 0xa11142;         // PM_PERFORMANCE
static uint8_t antenna;
static uint8_t txpower = 31 * 4;
static uint8_t ssid[32], ap_ssid[32], ap_key[64];
static size_t ssid_len, ap_ssid_len, ap_key_len;
static uint32_t ap_auth, ap_channel = 3;
static bool scanning;
static void *scan_env;
static int (*scan_cb)(void *, const cyw43_ev_scan_result_t *);
static uint8_t frame[FRAME_MAX];

// Raspberry Pi's block of addresses.
static const uint8_t mac_address[6] = {0x2c, 0xcf, 0x67, 0x23, 0x50, 0x02};

/* Clock -------------------------------------------------------------------- */

static uint64_t from_js(double t) {
    return t >= 1.8e19 ? UINT64_MAX : (uint64_t)t;
}

static double now(void) {
    return (double)sim_time_ns();
}

u32_t sys_now(void) {
    return (u32_t)(sim_time_us() / 1000);
}

void lwip_lock_acquire(void) {
    ++lock;
}

void lwip_lock_release(void) {
    --lock;
    sim_ops_due = 0;
}

void lwip_poll_hook(void) {
    if (tick_at == UINT64_MAX) {
        tick_at = sim_time_ns() + LWIP_TICK_NS;
        sim_ops_due = 0;
    }
}

void sim_radio_asks(double next) {
    radio_next = from_js(next);
    sim_ops_due = 0;
}

uint64_t sim_net_next(void) {
    return lock || busy ? UINT64_MAX : MIN(radio_next, tick_at);
}

// The page did something: the radio may have news.
void sim_net_look(void) {
    radio_next = from_js(js_net_next(now()));
}

static void radio_event(int kind, const uint8_t *data, int len);

void sim_net_service(uint64_t t) {
    if (lock || busy) {
        return;
    }
    busy = true;
    if (radio_next <= t) {
        int got;
        while ((got = js_net_rx((double)t, frame, sizeof(frame))) != 0) {
            int len = got & 0xffff;
            int kind = got >> 16;
            if (kind == SIM_NET_BLE) {
                sim_ble_event(frame, len);
                continue;
            }
            if (kind > SIM_NET_FRAME_AP) {
                radio_event(kind, frame, len);
                continue;
            }
            struct netif *netif = &cyw43_state.netif[kind];
            if (!up[kind] || !netif_is_link_up(netif)) {
                continue;
            }
            sim_ops += FRAME_NS(len) / 110;
            struct pbuf *p = pbuf_alloc(PBUF_RAW, len, PBUF_POOL);
            if (p) {
                pbuf_take(p, frame, len);
                if (netif->input(p, netif) != ERR_OK) {
                    pbuf_free(p);
                }
            }
        }
        radio_next = from_js(js_net_next((double)t));
    }
    if (tick_at <= t) {
        sys_check_timeouts();
        tick_at = up[0] || up[1] ? t + LWIP_TICK_NS : UINT64_MAX;
    }
    busy = false;
}

/* Interfaces --------------------------------------------------------------- */

static err_t output(struct netif *netif, struct pbuf *p) {
    static uint8_t out[FRAME_MAX];
    if (p->tot_len > sizeof(out) || !netif_is_link_up(netif)) {
        return ERR_CONN;
    }
    pbuf_copy_partial(p, out, p->tot_len, 0);
    sim_ops += FRAME_NS(p->tot_len) / 110;
    sim_radio_asks(js_net_tx(now(), netif->name[1] - '0', out, p->tot_len));
    return ERR_OK;
}

static err_t interface(struct netif *netif) {
    netif->name[0] = 'w';
    netif->linkoutput = output;
    netif->output = etharp_output;
    netif->output_ip6 = ethip6_output;
    netif->mtu = 1500;
    netif->hwaddr_len = 6;
    memcpy(netif->hwaddr, mac_address, 6);
    netif->flags = NETIF_FLAG_BROADCAST | NETIF_FLAG_ETHARP | NETIF_FLAG_ETHERNET | NETIF_FLAG_IGMP | NETIF_FLAG_MLD6;
    return ERR_OK;
}

static void raise_netif(int itf) {
    struct netif *n = &cyw43_state.netif[itf];
    ip4_addr_t ip = {0}, mask = {0}, gw = {0};
    if (itf == CYW43_ITF_AP) {
        IP4_ADDR(&ip, 192, 168, 4, 1);
        IP4_ADDR(&mask, 255, 255, 255, 0);
        gw = ip;
    }
    n->name[1] = '0' + itf;
    netif_add(n, &ip, &mask, &gw, NULL, interface, ethernet_input);
    n->name[1] = '0' + itf;
    netif_set_hostname(n, mod_network_hostname_data);
    netif_create_ip6_linklocal_address(n, 1);
    n->ip6_autoconfig_enabled = 1;
    if (itf == CYW43_ITF_STA) {
        netif_set_default(n);
    }
    netif_set_up(n);
    mdns_resp_add_netif(n, mod_network_hostname_data);
    if (itf == CYW43_ITF_STA) {
        dhcp_start(n);
    } else {
        netif_set_link_up(n);
        ip_addr_t ip_any, mask_any;
        ip_addr_copy_from_ip4(ip_any, ip);
        ip_addr_copy_from_ip4(mask_any, mask);
        dhcp_server_init(&cyw43_state.dhcp_server, &ip_any, &mask_any);
    }
}

static void lower_netif(int itf) {
    struct netif *n = &cyw43_state.netif[itf];
    if (!n->input) {
        return;
    }
    if (itf == CYW43_ITF_STA) {
        dhcp_stop(n);
    } else {
        dhcp_server_deinit(&cyw43_state.dhcp_server);
    }
    mdns_resp_remove_netif(n);
    netif_remove(n);
    memset(n, 0, sizeof(*n));
}

void sim_wifi_init(void) {
    lwip_init();
    mdns_resp_init();
    static const char name[] = "PICO3F49";
    cyw43_wifi_ap_set_ssid(&cyw43_state, 8, (const uint8_t *)name);
    cyw43_wifi_ap_set_auth(&cyw43_state, CYW43_AUTH_WPA2_AES_PSK);
    cyw43_wifi_ap_set_password(&cyw43_state, 8, (const uint8_t *)"picoW123");
}

static void announce_ap(void) {
    uint8_t what[2 + 32 + 64];
    what[0] = ap_channel;
    what[1] = ap_ssid_len;
    memcpy(what + 2, ap_ssid, ap_ssid_len);
    size_t key = ap_auth == CYW43_AUTH_OPEN ? 0 : ap_key_len;
    memcpy(what + 2 + ap_ssid_len, ap_key, key);
    sim_radio_asks(js_wifi(now(), SIM_WIFI_AP, what, up[1] ? 2 + ap_ssid_len + key : 0));
}

void sim_wifi_load(void) {
    if (!loaded) {
        loaded = true;
        sim_spend_ns(FIRMWARE_NS);
    }
}

void sim_wifi_mac(uint8_t *mac) {
    memcpy(mac, mac_address, 6);
}

void cyw43_wifi_set_up(cyw43_t *self, int itf, bool on, uint32_t country) {
    (void)self;
    (void)country;
    if (on) {
        sim_wifi_load();
    }
    if (on == up[itf]) {
        return;
    }
    lwip_lock_acquire();
    up[itf] = on;
    if (on) {
        raise_netif(itf);
        lwip_poll_hook();
    } else {
        lower_netif(itf);
        if (itf == CYW43_ITF_STA) {
            joined = CYW43_LINK_DOWN;
        }
    }
    lwip_lock_release();
    if (itf == CYW43_ITF_AP) {
        announce_ap();
    } else {
        sim_radio_asks(js_wifi(now(), on ? SIM_WIFI_ON : SIM_WIFI_OFF, NULL, 0));
    }
}

void cyw43_deinit(cyw43_t *self) {
    cyw43_wifi_set_up(self, CYW43_ITF_STA, false, 0);
    cyw43_wifi_set_up(self, CYW43_ITF_AP, false, 0);
    loaded = false;
}

/* Station ------------------------------------------------------------------- */

int cyw43_wifi_join(cyw43_t *self, size_t len, const uint8_t *name, size_t key_len, const uint8_t *key,
    uint32_t auth, const uint8_t *bssid, uint32_t channel) {
    (void)bssid;
    (void)channel;
    if (!up[CYW43_ITF_STA]) {
        return -MP_EPERM;
    }
    if (len > 32 || key_len > 63 || (key_len == 0 && auth != CYW43_AUTH_OPEN)) {
        return -MP_EINVAL;
    }
    lwip_lock_acquire();
    netif_set_link_down(&self->netif[0]);
    lwip_lock_release();
    memcpy(ssid, name, ssid_len = len);
    joined = CYW43_LINK_JOIN;
    uint8_t what[1 + 32 + 63];
    what[0] = len;
    memcpy(what + 1, name, len);
    if (auth == CYW43_AUTH_OPEN) {
        key_len = 0;
    }
    if (key_len) {
        memcpy(what + 1 + len, key, key_len);
    }
    sim_radio_asks(js_wifi(now(), SIM_WIFI_JOIN, what, 1 + len + key_len));
    return 0;
}

int cyw43_wifi_leave(cyw43_t *self, int itf) {
    if (itf == CYW43_ITF_STA && up[0]) {
        lwip_lock_acquire();
        netif_set_link_down(&self->netif[0]);
        lwip_lock_release();
        joined = CYW43_LINK_DOWN;
        sim_radio_asks(js_wifi(now(), SIM_WIFI_LEAVE, NULL, 0));
    }
    return 0;
}

static void radio_event(int kind, const uint8_t *data, int len) {
    struct netif *n = &cyw43_state.netif[0];
    switch (kind) {
        case SIM_NET_JOINED:
            if (up[0]) {
                joined = CYW43_LINK_UP;
                netif_set_link_up(n);
            }
            break;
        case SIM_NET_LINK:
            // Refused, not found or lost: the new status.
            joined = (int8_t)data[0];
            if (up[0]) {
                netif_set_link_down(n);
            }
            break;
        case SIM_NET_SCAN: {
            // rssi, channel, security, bssid, ssid
            cyw43_ev_scan_result_t r = {.rssi = (int8_t)data[0], .channel = data[1], .auth_mode = data[2], .ssid_len = len - 9};
            memcpy(r.bssid, data + 3, 6);
            memcpy(r.ssid, data + 9, r.ssid_len);
            if (scanning) {
                scan_cb(scan_env, &r);
            }
            break;
        }
        case SIM_NET_SCAN_DONE:
            scanning = false;
            break;
    }
}

int cyw43_tcpip_link_status(cyw43_t *self, int itf) {
    struct netif *n = &self->netif[itf];
    if (itf == CYW43_ITF_AP) {
        return up[1] ? CYW43_LINK_UP : CYW43_LINK_DOWN;
    }
    if (joined == CYW43_LINK_UP && ip4_addr_isany(netif_ip4_addr(n))) {
        return CYW43_LINK_NOIP;
    }
    return joined;
}

int cyw43_wifi_scan(cyw43_t *self, cyw43_wifi_scan_options_t *opts, void *env, int (*cb)(void *, const cyw43_ev_scan_result_t *)) {
    (void)self;
    if (!up[0]) {
        return -MP_EPERM;
    }
    scan_env = env;
    scan_cb = cb;
    scanning = true;
    sim_radio_asks(js_wifi(now(), SIM_WIFI_SCAN, opts->ssid, opts->ssid_len));
    return 0;
}

bool cyw43_wifi_scan_active(cyw43_t *self) {
    (void)self;
    return scanning;
}

int cyw43_wifi_get_rssi(cyw43_t *self, int32_t *rssi) {
    (void)self;
    *rssi = js_wifi(now(), SIM_WIFI_RSSI, NULL, 0);
    return 0;
}

int cyw43_wifi_get_mac(cyw43_t *self, int itf, uint8_t mac[6]) {
    (void)self;
    (void)itf;
    memcpy(mac, mac_address, 6);
    return 0;
}

int cyw43_wifi_pm(cyw43_t *self, uint32_t value) {
    (void)self;
    pm = value;
    js_wifi(now(), SIM_WIFI_PM, (const uint8_t *)&pm, 4);
    return 0;
}

int cyw43_wifi_get_pm(cyw43_t *self, uint32_t *value) {
    (void)self;
    *value = pm;
    return 0;
}

int cyw43_send_ethernet(cyw43_t *self, int itf, size_t len, const void *buf, bool is_pbuf) {
    (void)is_pbuf;
    if (!up[itf] || len > FRAME_MAX) {
        return -MP_EINVAL;
    }
    sim_radio_asks(js_net_tx(now(), itf, buf, len));
    return 0;
}

int cyw43_ioctl(cyw43_t *self, uint32_t cmd, size_t len, uint8_t *buf, uint32_t itf) {
    (void)self;
    uint32_t value = 0;
    switch (cmd) {
        case CYW43_IOCTL_GET_SSID:
            value = joined == CYW43_LINK_UP ? ssid_len : 0;
            memset(buf, 0, len);
            memcpy(buf + 4, ssid, value);
            break;
        case CYW43_IOCTL_GET_CHANNEL:
            value = itf == CYW43_ITF_AP ? ap_channel : (uint32_t)js_wifi(now(), SIM_WIFI_CHANNEL, NULL, 0);
            break;
        case CYW43_IOCTL_GET_ANTDIV:
            value = antenna;
            break;
        case CYW43_IOCTL_GET_VAR:
            value = txpower;
            break;
        case CYW43_IOCTL_SET_ANTDIV:
            antenna = buf[0];
            return 0;
        case CYW43_IOCTL_SET_VAR:
            if (memcmp(buf, "qtxpower", 9) == 0) {
                txpower = buf[9];
                return 0;
            }
            mp_raise_NotImplementedError(MP_ERROR_TEXT("not simulated"));
        default:
            mp_raise_NotImplementedError(MP_ERROR_TEXT("not simulated"));
    }
    memcpy(buf, &value, 4);
    return 0;
}

/* Access point --------------------------------------------------------------- */

void cyw43_wifi_ap_get_ssid(cyw43_t *self, size_t *len, const uint8_t **buf) {
    (void)self;
    *len = ap_ssid_len;
    *buf = ap_ssid;
}

uint32_t cyw43_wifi_ap_get_auth(cyw43_t *self) {
    (void)self;
    return ap_auth;
}

void cyw43_wifi_ap_set_channel(cyw43_t *self, uint32_t channel) {
    (void)self;
    ap_channel = channel;
}

void cyw43_wifi_ap_set_ssid(cyw43_t *self, size_t len, const uint8_t *buf) {
    (void)self;
    ap_ssid_len = MIN(len, sizeof(ap_ssid));
    memcpy(ap_ssid, buf, ap_ssid_len);
}

void cyw43_wifi_ap_set_password(cyw43_t *self, size_t len, const uint8_t *buf) {
    (void)self;
    ap_key_len = MIN(len, sizeof(ap_key));
    memcpy(ap_key, buf, ap_key_len);
}

void cyw43_wifi_ap_set_auth(cyw43_t *self, uint32_t auth) {
    (void)self;
    ap_auth = auth;
}

void cyw43_wifi_ap_get_stas(cyw43_t *self, int *num, uint8_t *macs) {
    (void)self;
    uint8_t all[6 * 8];
    int n = js_wifi_stations(all, 8);
    *num = MIN(n, *num);
    memcpy(macs, all, 6 * *num);
}

// What dhcpserver.c prints does not belong to the program (see the Makefile).
int sim_no_printf(const char *fmt, ...);
int sim_no_printf(const char *fmt, ...) {
    (void)fmt;
    return 0;
}
