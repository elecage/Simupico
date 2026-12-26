// The virtual Bluetooth radio: what extmod/modbluetooth.c asks of a stack.
// The board uses BTstack, whose licence is for non-commercial use, so this is
// another implementation of the same calls. It keeps to what one sees of the
// board: handles, addresses, limits and the order of events. The phones and
// receivers around are ../host/net/ble.mjs.

#include <string.h>
#include "py/mperrno.h"
#include "py/mphal.h"
#include "py/runtime.h"
#include "extmod/modbluetooth.h"
#include "simhost.h"
#include "wifi.h"

// Loading the Bluetooth firmware into the chip. An estimate.
#define FIRMWARE_NS 300000000ull
#define CONN_HANDLE 64
#define NAME_HANDLE 3
#define DEFAULT_NAME "MPY BTSTACK"
#define DEFAULT_MTU 23
#define MAX_MTU 1017
#define ADV_MAX 31
#define ENCRYPTION_FLAGS 0x7e00

typedef struct _event_t {
    struct _event_t *next;
    size_t len;
    uint8_t data[];
} event_t;

static bool active;
static bool connected;
static uint16_t mtu;
static uint16_t preferred_mtu;
static uint8_t addr_type;
static uint8_t addr[6];
static event_t *first, **last = &first;
static mp_sched_node_t node;

// The attributes as the other side discovers them: for each a kind, the
// handle, the properties, the length of the UUID and the UUID.
enum { SERVICE, CHARACTERISTIC, DESCRIPTOR };
static uint8_t table[2048];
static size_t table_len;
static uint16_t next_handle;

MP_REGISTER_ROOT_POINTER(struct _mp_map_t *bluetooth_sim_db);
#define DB MP_STATE_PORT(bluetooth_sim_db)

static void tell(int what, const uint8_t *data, size_t len) {
    sim_radio_asks(js_ble((double)sim_time_ns(), what, data, len));
}

static uint16_t get16(const uint8_t *p) {
    return p[0] | p[1] << 8;
}

// `what` and a handle, then the bytes.
static void tell_value(int what, int first_byte, uint16_t handle, const uint8_t *value, size_t len) {
    static uint8_t out[3 + 1024];
    len = MIN(len, sizeof(out) - 3);
    out[0] = first_byte;
    out[1] = handle;
    out[2] = handle >> 8;
    if (len) {
        memcpy(out + 3, value, len);
    }
    tell(what, out, 3 + len);
}

/* Events, in the scheduler as on the board ----------------------------------- */

static void handle(const uint8_t *data, size_t len) {
    static const uint8_t nobody[6];
    const uint8_t *p = data + 1;
    uint16_t attr = len >= 3 ? get16(p) : 0;
    switch (data[0]) {
        case SIM_BLE_CONNECTED:
            connected = true;
            mtu = DEFAULT_MTU;
            mp_bluetooth_gap_on_connected_disconnected(MP_BLUETOOTH_IRQ_CENTRAL_CONNECT, CONN_HANDLE, p[0], p + 1);
            break;
        case SIM_BLE_DISCONNECTED:
            connected = false;
            mp_bluetooth_gap_on_connected_disconnected(MP_BLUETOOTH_IRQ_CENTRAL_DISCONNECT, CONN_HANDLE, 0xff, nobody);
            break;
        case SIM_BLE_MTU:
            mtu = MAX(DEFAULT_MTU, MIN(attr, preferred_mtu));
            tell(SIM_BLE_SET_MTU, (const uint8_t *)&mtu, 2);
            mp_bluetooth_gatts_on_mtu_exchanged(CONN_HANDLE, mtu);
            break;
        case SIM_BLE_READ: {
            // The handler may write a new value first. What it returns does
            // not refuse the read: the board does not look at it either.
            if (mp_bluetooth_gatts_db_lookup(DB, attr)) {
                mp_bluetooth_gatts_on_read_request(CONN_HANDLE, attr);
            }
            mp_bluetooth_gatts_db_entry_t *e = active ? mp_bluetooth_gatts_db_lookup(DB, attr) : NULL;
            tell_value(SIM_BLE_VALUE, 0, attr, e ? e->data : NULL, e ? e->data_len : 0);
            break;
        }
        case SIM_BLE_WRITE: {
            // p[2]: an answer is expected.
            mp_bluetooth_gatts_db_entry_t *e = mp_bluetooth_gatts_db_lookup(DB, attr);
            if (e) {
                size_t at = e->append ? e->data_len : 0;
                size_t n = MIN(e->data_alloc - at, len - 4);
                memcpy(e->data + at, p + 3, n);
                e->data_len = at + n;
            }
            if (p[2]) {
                tell_value(SIM_BLE_WRITTEN, 0, attr, NULL, 0);
            }
            bool is_cccd = false;
            for (size_t i = 0; i < table_len; i += 6 + table[i + 5]) {
                is_cccd |= get16(table + i + 1) == attr && table[i] == DESCRIPTOR && table[i + 5] == 2 && get16(table + i + 6) == 0x2902;
            }
            if (e && !is_cccd) {
                mp_bluetooth_gatts_on_write(CONN_HANDLE, attr);
            }
            break;
        }
        case SIM_BLE_INDICATED:
            mp_bluetooth_gatts_on_indicate_complete(CONN_HANDLE, attr, p[2]);
            break;
        case SIM_BLE_SCANNED:
            mp_bluetooth_gap_on_scan_result(p[0], p + 1, p[7], (int8_t)p[8], p + 9, len - 10);
            break;
        case SIM_BLE_SCAN_END:
            mp_bluetooth_gap_on_scan_complete();
            break;
    }
}

static void run_events(mp_sched_node_t *n) {
    (void)n;
    while (first) {
        event_t *e = first;
        first = e->next;
        if (!first) {
            last = &first;
        }
        if (active) {
            handle(e->data, e->len);
        }
        free(e);
    }
}

void sim_ble_event(const uint8_t *data, size_t len) {
    event_t *e = malloc(sizeof(event_t) + len);
    e->next = NULL;
    e->len = len;
    memcpy(e->data, data, len);
    *last = e;
    last = &e->next;
    mp_sched_schedule_node(&node, run_events);
}

/* On and off ----------------------------------------------------------------- */

static void announce(void) {
    uint8_t me[7] = {addr_type};
    memcpy(me + 1, addr, 6);
    tell(SIM_BLE_ON, me, 7);
}

static void public_address(void) {
    addr_type = 0;
    // One more than the Wi-Fi's.
    sim_wifi_mac(addr);
    addr[5] += 1;
}

int mp_bluetooth_init(void) {
    if (active) {
        return 0;
    }
    sim_wifi_load();
    sim_spend_ns(FIRMWARE_NS);
    mp_bluetooth_gatts_db_create(&DB);
    mp_bluetooth_gatts_db_create_entry(DB, NAME_HANDLE, strlen(DEFAULT_NAME));
    active = true;
    connected = false;
    preferred_mtu = MAX_MTU;
    public_address();
    mp_bluetooth_gap_set_device_name((const uint8_t *)DEFAULT_NAME, strlen(DEFAULT_NAME));
    announce();
    mp_bluetooth_gatts_register_service_begin(false);
    return mp_bluetooth_gatts_register_service_end();
}

int mp_bluetooth_deinit(void) {
    if (active) {
        active = connected = false;
        DB = NULL;
        tell(SIM_BLE_OFF, NULL, 0);
    }
    return 0;
}

bool mp_bluetooth_is_active(void) {
    return active;
}

static void need_active(void) {
    if (!active) {
        mp_raise_OSError(MP_ENODEV);
    }
}

void mp_bluetooth_get_current_address(uint8_t *type, uint8_t *to) {
    need_active();
    *type = addr_type;
    memcpy(to, addr, 6);
}

void mp_bluetooth_set_address_mode(uint8_t mode) {
    need_active();
    if (mode == MP_BLUETOOTH_ADDRESS_MODE_PUBLIC) {
        public_address();
    } else if (mode == MP_BLUETOOTH_ADDRESS_MODE_RANDOM) {
        addr_type = 1;
        mp_hal_get_random(6, addr);
        addr[0] |= 0xc0;
    } else {
        mp_raise_OSError(MP_EINVAL);
    }
    announce();
}

size_t mp_bluetooth_gap_get_device_name(const uint8_t **buf) {
    const uint8_t *value = NULL;
    size_t len = 0;
    mp_bluetooth_gatts_read(NAME_HANDLE, &value, &len);
    *buf = value;
    return len;
}

int mp_bluetooth_gap_set_device_name(const uint8_t *buf, size_t len) {
    return mp_bluetooth_gatts_write(NAME_HANDLE, buf, len, false);
}

/* Advertising ---------------------------------------------------------------- */

int mp_bluetooth_gap_advertise_start(bool connectable, int32_t interval_us, const uint8_t *adv, size_t adv_len, const uint8_t *sr, size_t sr_len) {
    if (!active) {
        return MP_ENODEV;
    }
    if (adv_len > ADV_MAX || sr_len > ADV_MAX) {
        mp_raise_NotImplementedError(MP_ERROR_TEXT("not simulated: more than 31 bytes of advertising data"));
    }
    // Lengths of 255: as last time.
    uint8_t out[7 + 2 * ADV_MAX] = {
        connectable, interval_us, interval_us >> 8, interval_us >> 16, interval_us >> 24,
        adv ? adv_len : 255, sr ? sr_len : 255,
    };
    if (adv) {
        memcpy(out + 7, adv, adv_len);
    } else {
        adv_len = 0;
    }
    if (sr) {
        memcpy(out + 7 + adv_len, sr, sr_len);
    } else {
        sr_len = 0;
    }
    tell(SIM_BLE_ADVERTISE, out, 7 + adv_len + sr_len);
    return 0;
}

void mp_bluetooth_gap_advertise_stop(void) {
    if (active) {
        tell(SIM_BLE_ADVERTISE_STOP, NULL, 0);
    }
}

/* Services ------------------------------------------------------------------- */

static uint16_t add(int kind, int props, int uuid_len, const uint8_t *uuid) {
    if (table_len + 6 + uuid_len > sizeof(table)) {
        mp_raise_NotImplementedError(MP_ERROR_TEXT("not simulated: so many services"));
    }
    // A characteristic is declared by the attribute before its value.
    uint16_t h = next_handle += kind == CHARACTERISTIC ? 2 : 1;
    uint8_t *p = table + table_len;
    p[0] = kind;
    p[1] = h;
    p[2] = h >> 8;
    p[3] = props;
    p[4] = 0;
    p[5] = uuid_len;
    memcpy(p + 6, uuid, uuid_len);
    table_len += 6 + uuid_len;
    return h;
}

static uint16_t add16(int kind, int props, uint16_t uuid) {
    uint8_t b[2] = {uuid, uuid >> 8};
    return add(kind, props, 2, b);
}

int mp_bluetooth_gatts_register_service_begin(bool append) {
    if (!active) {
        return MP_ENODEV;
    }
    if (!append) {
        table_len = next_handle = 0;
        add16(SERVICE, 0, 0x1800);
        add16(CHARACTERISTIC, MP_BLUETOOTH_CHARACTERISTIC_FLAG_READ, 0x2a00);
        add16(SERVICE, 0, 0x1801);
        add16(CHARACTERISTIC, MP_BLUETOOTH_CHARACTERISTIC_FLAG_READ, 0x2a05);
    }
    return 0;
}

int mp_bluetooth_gatts_register_service(mp_obj_bluetooth_uuid_t *service, mp_obj_bluetooth_uuid_t **chars, uint16_t *flags,
    mp_obj_bluetooth_uuid_t **descs, uint16_t *desc_flags, uint8_t *num_descs, uint16_t *handles, size_t num_chars) {
    if (service->type == MP_BLUETOOTH_UUID_TYPE_32) {
        return MP_EINVAL;
    }
    add(SERVICE, 0, service->type, service->data);
    for (size_t i = 0; i < num_chars; ++i) {
        if (chars[i]->type == MP_BLUETOOTH_UUID_TYPE_32) {
            return MP_EINVAL;
        }
        if (flags[i] & ENCRYPTION_FLAGS) {
            mp_raise_NotImplementedError(MP_ERROR_TEXT("not simulated: pairing"));
        }
        uint16_t h = add(CHARACTERISTIC, flags[i] & 0x7f, chars[i]->type, chars[i]->data);
        *handles++ = h;
        mp_bluetooth_gatts_db_create_entry(DB, h, MP_BLUETOOTH_DEFAULT_ATTR_LEN);
        if (flags[i] & (MP_BLUETOOTH_CHARACTERISTIC_FLAG_NOTIFY | MP_BLUETOOTH_CHARACTERISTIC_FLAG_INDICATE)) {
            static const uint8_t off[MP_BLUETOOTH_CCCD_LEN];
            uint16_t c = add16(DESCRIPTOR, MP_BLUETOOTH_CHARACTERISTIC_FLAG_READ | MP_BLUETOOTH_CHARACTERISTIC_FLAG_WRITE, 0x2902);
            mp_bluetooth_gatts_db_create_entry(DB, c, MP_BLUETOOTH_CCCD_LEN);
            mp_bluetooth_gatts_db_write(DB, c, off, sizeof(off));
        }
        for (size_t j = 0; j < num_descs[i]; ++j, ++descs, ++desc_flags) {
            if ((*descs)->type == MP_BLUETOOTH_UUID_TYPE_32) {
                return MP_EINVAL;
            }
            if (*desc_flags & ENCRYPTION_FLAGS) {
                mp_raise_NotImplementedError(MP_ERROR_TEXT("not simulated: pairing"));
            }
            h = add(DESCRIPTOR, *desc_flags & 0x7f, (*descs)->type, (*descs)->data);
            *handles++ = h;
            mp_bluetooth_gatts_db_create_entry(DB, h, MP_BLUETOOTH_DEFAULT_ATTR_LEN);
        }
    }
    return 0;
}

int mp_bluetooth_gatts_register_service_end(void) {
    tell(SIM_BLE_SERVICES, table, table_len);
    return 0;
}

int mp_bluetooth_gatts_read(uint16_t handle, const uint8_t **value, size_t *len) {
    return active ? mp_bluetooth_gatts_db_read(DB, handle, value, len) : MP_ENODEV;
}

int mp_bluetooth_gatts_write(uint16_t handle, const uint8_t *value, size_t len, bool send_update) {
    if (!active) {
        return MP_ENODEV;
    }
    const uint8_t *cccd = NULL;
    if (send_update) {
        for (size_t i = 0; i < table_len; i += 6 + table[i + 5]) {
            if (get16(table + i + 1) == handle + 1 && table[i] == DESCRIPTOR && table[i + 5] == 2 && get16(table + i + 6) == 0x2902) {
                size_t two;
                mp_bluetooth_gatts_db_read(DB, handle + 1, &cccd, &two);
            }
        }
        if (!cccd) {
            return MP_EINVAL;
        }
    }
    int err = mp_bluetooth_gatts_db_write(DB, handle, value, len);
    // The board remembers the choice to be notified also after a disconnect.
    for (int op = MP_BLUETOOTH_GATTS_OP_NOTIFY; !err && cccd && connected && op <= MP_BLUETOOTH_GATTS_OP_INDICATE; ++op) {
        if (cccd[0] & op) {
            err = mp_bluetooth_gatts_notify_indicate(CONN_HANDLE, handle, op, value, len);
        }
    }
    return err;
}

int mp_bluetooth_gatts_notify_indicate(uint16_t conn_handle, uint16_t handle, int op, const uint8_t *value, size_t len) {
    if (!active) {
        return MP_ENODEV;
    }
    if (!value) {
        mp_bluetooth_gatts_db_read(DB, handle, &value, &len);
    }
    if (!connected || conn_handle != CONN_HANDLE) {
        return MP_EINVAL;
    }
    tell_value(SIM_BLE_NOTIFY, op, handle, value, MIN(len, (size_t)mtu - 3));
    return 0;
}

int mp_bluetooth_gatts_set_buffer(uint16_t handle, size_t len, bool append) {
    return active ? mp_bluetooth_gatts_db_resize(DB, handle, len, append) : MP_ENODEV;
}

int mp_bluetooth_gap_disconnect(uint16_t conn_handle) {
    if (!active) {
        return MP_ENODEV;
    }
    if (connected && conn_handle == CONN_HANDLE) {
        tell(SIM_BLE_DROP, NULL, 0);
    } else {
        static const uint8_t nobody[6];
        mp_bluetooth_gap_on_connected_disconnected(MP_BLUETOOTH_IRQ_PERIPHERAL_DISCONNECT, conn_handle, 0xff, nobody);
    }
    return 0;
}

int mp_bluetooth_get_preferred_mtu(void) {
    need_active();
    return preferred_mtu;
}

int mp_bluetooth_set_preferred_mtu(uint16_t value) {
    if (!active) {
        return MP_ENODEV;
    }
    if (value > MAX_MTU) {
        return MP_EINVAL;
    }
    preferred_mtu = value;
    return 0;
}

/* Looking for others ----------------------------------------------------------- */

int mp_bluetooth_gap_scan_start(int32_t duration_ms, int32_t interval_us, int32_t window_us, bool active_scan) {
    if (!active) {
        return MP_ENODEV;
    }
    int32_t out[4] = {duration_ms, interval_us, window_us, active_scan};
    tell(SIM_BLE_SCAN, (const uint8_t *)out, sizeof(out));
    return 0;
}

int mp_bluetooth_gap_scan_stop(void) {
    if (!active) {
        return MP_ENODEV;
    }
    tell(SIM_BLE_SCAN_STOP, NULL, 0);
    mp_bluetooth_gap_on_scan_complete();
    return 0;
}

// Nothing around lets the board connect to it.
static MP_NORETURN void no_client(void) {
    mp_raise_NotImplementedError(MP_ERROR_TEXT("not simulated: connecting to another device"));
}

int mp_bluetooth_gap_peripheral_connect(uint8_t type, const uint8_t *to, int32_t duration_ms, int32_t min_us, int32_t max_us) {
    no_client();
}

int mp_bluetooth_gap_peripheral_connect_cancel(void) {
    no_client();
}

int mp_bluetooth_gattc_discover_primary_services(uint16_t conn_handle, const mp_obj_bluetooth_uuid_t *uuid) {
    no_client();
}

int mp_bluetooth_gattc_discover_characteristics(uint16_t conn_handle, uint16_t start, uint16_t end, const mp_obj_bluetooth_uuid_t *uuid) {
    no_client();
}

int mp_bluetooth_gattc_discover_descriptors(uint16_t conn_handle, uint16_t start, uint16_t end) {
    no_client();
}

int mp_bluetooth_gattc_read(uint16_t conn_handle, uint16_t value_handle) {
    no_client();
}

int mp_bluetooth_gattc_write(uint16_t conn_handle, uint16_t value_handle, const uint8_t *value, size_t value_len, unsigned int mode) {
    no_client();
}

// The program asks for a longer MTU as the phone does.
int mp_bluetooth_gattc_exchange_mtu(uint16_t conn_handle) {
    if (connected && conn_handle == CONN_HANDLE) {
        tell(SIM_BLE_ASK_MTU, (const uint8_t *)&preferred_mtu, 2);
    }
    return 0;
}
