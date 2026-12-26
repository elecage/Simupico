# mqtt_link.py — 보드의 /lib 폴더에 저장 (umqtt.simple 필요: mip.install("umqtt.simple"))
"""끊겨도 다시 연결하는 MQTT 연결 관리자 (26.5절).

- asyncio 태스크로 돌며, 끊기면 간격을 두 배씩 늘려 다시 연결한다 (24장의 WifiKeeper와 같은 방식).
- 다시 연결하면 구독을 다시 하고, on_connect를 불러 상태를 다시 발행하게 한다.
- 연결이 없는 동안의 발행은 개수를 정해 보관했다가 연결되면 보낸다.
- Last Will로 비정상 종료를 알리고, keepalive의 절반마다 ping을 보낸다.
"""
import time
from umqtt.simple import MQTTClient, MQTTException


def topic_matches(pattern, topic):
    """MQTT 와일드카드: +는 한 단계, #은 그 아래 전부."""
    p = pattern.split("/")
    t = topic.split("/")
    for i, part in enumerate(p):
        if part == "#":
            return True
        if i >= len(t) or (part != "+" and part != t[i]):
            return False
    return len(p) == len(t)


class MQTTLink:
    def __init__(self, client_id, server, port=1883, user=None, password=None, keepalive=60,
                 will=None, on_connect=None, max_queue=20, connect_timeout=10):
        """will: (토픽, 메시지) — 비정상으로 끊기면 브로커가 대신 retain으로 발행한다.
        connect_timeout: 연결 시도가 기다리는 최대 시간(초). 연결과 응답을 각각 이만큼 기다리므로,
        워치독(23장)을 쓰면 2 × connect_timeout이 워치독 시간보다 짧아야 한다 (40.4절)."""
        self.client_id = client_id
        self.server = server
        self.port = port
        self.user = user
        self.password = password
        self.keepalive = keepalive
        self.will = will
        self.on_connect = on_connect
        self.max_queue = max_queue
        self.connect_timeout = connect_timeout
        self.handlers = []                  # (패턴, 함수)
        self.queue = []                     # 연결이 없을 때의 발행 (토픽, 메시지, retain)
        self.client = None
        self.connected = False
        self.connects = 0
        self.dropped = 0                    # 보관 한도를 넘어 버린 발행 수
        self._last_ping = 0

    def subscribe(self, pattern, handler):
        """handler(topic, msg): 둘 다 str."""
        self.handlers.append((pattern, handler))
        if self.connected:
            self.client.subscribe(pattern)

    def publish(self, topic, msg, retain=False):
        """연결되어 있으면 바로, 아니면 보관한다. 보냈으면 True."""
        if not isinstance(msg, (bytes, bytearray)):
            msg = str(msg).encode()         # umqtt는 글자 수로 길이를 계산하므로 한글은 bytes로 바꿔 보낸다
        if self.connected:
            try:
                self.client.publish(topic, msg, retain)
                return True
            except OSError:
                self._lost()
        if len(self.queue) >= self.max_queue:
            self.queue.pop(0)               # 가장 오래된 것을 버린다
            self.dropped += 1
        self.queue.append((topic, msg, retain))
        return False

    def _dispatch(self, topic, msg):
        topic = topic.decode()
        msg = msg.decode()
        for pattern, fn in self.handlers:
            if topic_matches(pattern, topic):
                try:
                    fn(topic, msg)
                except Exception as e:      # 처리 함수의 오류로 연결이 끊기지 않게
                    print("MQTT 처리 오류:", topic, repr(e))

    def _connect(self):
        c = MQTTClient(self.client_id, self.server, self.port, self.user, self.password,
                       keepalive=self.keepalive)
        if self.will:
            c.set_last_will(self.will[0], self.will[1], retain=True)
        c.set_callback(self._dispatch)
        c.connect(timeout=self.connect_timeout)     # 브로커가 응답하지 않으면 OSError
        self.client = c
        self.connected = True
        self.connects += 1
        self._last_ping = time.ticks_ms()
        for pattern, _ in self.handlers:
            c.subscribe(pattern)
        if self.on_connect:
            self.on_connect(self)
        while self.queue and self.connected:      # 보관한 발행을 보낸다
            t, m, r = self.queue.pop(0)
            c.publish(t, m, r)

    def _lost(self):
        if self.connected:
            print("MQTT 연결 끊김")
        self.connected = False
        try:
            self.client.sock.close()
        except Exception:
            pass

    async def run(self, network_ok=None):
        """network_ok(): Wi-Fi가 연결되어 있는지 알려 주는 함수 (없으면 늘 True로 본다)."""
        import asyncio
        wait = 1
        while True:
            if not self.connected:
                if network_ok and not network_ok():
                    await asyncio.sleep(1)
                    continue
                try:
                    self._connect()
                    print("MQTT 연결:", self.server)
                    wait = 1
                except (OSError, MQTTException, AssertionError) as e:
                    self._lost()
                    print("MQTT 연결 실패: {} → {}초 뒤 다시".format(repr(e), wait))
                    await asyncio.sleep(wait)
                    wait = min(wait * 2, 60)
                    continue
            try:
                while self.client.check_msg() is not None:  # 받은 메시지를 모두 처리
                    pass
                if time.ticks_diff(time.ticks_ms(), self._last_ping) > self.keepalive * 500:
                    self.client.ping()              # keepalive의 절반마다 살아 있다고 알린다
                    self._last_ping = time.ticks_ms()
            except (OSError, MQTTException, AssertionError, IndexError):
                self._lost()
            await asyncio.sleep_ms(50)

    def disconnect(self):
        if self.connected:
            try:
                self.client.disconnect()            # 정상 종료: Last Will은 발행되지 않는다
            except OSError:
                pass
        self.connected = False
