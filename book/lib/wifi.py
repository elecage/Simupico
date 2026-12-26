# wifi.py — 보드의 /lib 폴더에 저장
"""Wi-Fi 접속과 자동 재연결 (24장).

connect()      : 시간 제한과 실패 원인이 있는 접속. 성공하면 WLAN 객체를 돌려준다.
WifiKeeper     : asyncio 태스크로 연결을 지켜보다가 끊기면 간격을 늘려 가며 다시 접속한다.
"""
import network
import time

COUNTRY = "KR"                      # 국가 코드: active(True)보다 먼저 정해야 적용된다

STATUS = {
    network.STAT_IDLE: "대기",
    network.STAT_CONNECTING: "접속 중",
    2: "접속됨, IP 받는 중",
    network.STAT_GOT_IP: "IP 받음",
    network.STAT_CONNECT_FAIL: "접속 실패",
    network.STAT_NO_AP_FOUND: "공유기를 찾지 못함",
    network.STAT_WRONG_PASSWORD: "비밀번호 틀림",
}
FAILED = (network.STAT_CONNECT_FAIL, network.STAT_NO_AP_FOUND, network.STAT_WRONG_PASSWORD)


class WifiError(Exception):
    pass


def status_text(wlan):
    s = wlan.status()
    return STATUS.get(s, "알 수 없음({})".format(s))


def connect(ssid, password, timeout_ms=15_000, hostname=None, pm=None, verbose=True):
    """접속될 때까지 기다린다. 실패하면 원인을 담은 WifiError를 낸다."""
    network.country(COUNTRY)
    if hostname:
        network.hostname(hostname)
    wlan = network.WLAN(network.WLAN.IF_STA)
    wlan.active(True)
    if pm is not None:
        wlan.config(pm=pm)
    if wlan.isconnected():
        return wlan
    wlan.connect(ssid, password)
    t0 = time.ticks_ms()
    last = None
    while True:
        s = wlan.status()
        if verbose and s != last:
            print("Wi-Fi:", STATUS.get(s, s))
            last = s
        if s == network.STAT_GOT_IP:
            return wlan
        if s in FAILED:
            wlan.disconnect()
            raise WifiError(STATUS[s])
        if time.ticks_diff(time.ticks_ms(), t0) > timeout_ms:
            wlan.disconnect()
            raise WifiError("시간 초과 ({})".format(STATUS.get(s, s)))
        time.sleep_ms(100)


def ip(wlan):
    return wlan.ipconfig("addr4")[0]


class WifiKeeper:
    """연결을 지켜보는 asyncio 태스크. 끊기면 1, 2, 4, ... 최대 max_wait_s초 간격으로 다시 접속한다."""

    def __init__(self, ssid, password, check_s=5, max_wait_s=60, hostname=None, on_change=None):
        self.ssid = ssid
        self.password = password
        self.check_s = check_s
        self.max_wait_s = max_wait_s
        self.hostname = hostname
        self.on_change = on_change          # 연결 상태가 바뀌면 부를 함수 f(connected)
        self.wlan = None
        self.connected = False
        self.reconnects = 0                 # 다시 접속한 횟수 (로그와 진단용)
        self.failures = 0                   # 연속 실패 횟수

    def _set(self, ok):
        if ok != self.connected:
            self.connected = ok
            if self.on_change:
                self.on_change(ok)

    async def run(self):
        import asyncio
        wait = 1
        while True:
            if self.wlan is not None and self.wlan.isconnected():
                self._set(True)
                wait = 1
                await asyncio.sleep(self.check_s)
                continue
            self._set(False)
            try:
                self.wlan = await self._connect_async()
                self.reconnects += 1
                self.failures = 0
                print("Wi-Fi 연결:", ip(self.wlan))
                self._set(True)
            except WifiError as e:
                self.failures += 1
                print("Wi-Fi 실패({}회): {} → {}초 뒤 다시".format(self.failures, e, wait))
                await asyncio.sleep(wait)
                wait = min(wait * 2, self.max_wait_s)

    async def _connect_async(self, timeout_ms=15_000):
        """connect()와 같지만 기다리는 동안 다른 태스크에 차례를 넘긴다."""
        import asyncio
        network.country(COUNTRY)
        if self.hostname:
            network.hostname(self.hostname)
        wlan = network.WLAN(network.WLAN.IF_STA)
        wlan.active(True)
        wlan.connect(self.ssid, self.password)
        t0 = time.ticks_ms()
        while True:
            s = wlan.status()
            if s == network.STAT_GOT_IP:
                return wlan
            if s in FAILED:
                wlan.disconnect()
                raise WifiError(STATUS[s])
            if time.ticks_diff(time.ticks_ms(), t0) > timeout_ms:
                wlan.disconnect()
                raise WifiError("시간 초과")
            await asyncio.sleep_ms(200)
