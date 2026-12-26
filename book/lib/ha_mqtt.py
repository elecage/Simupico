# ha_mqtt.py — 보드의 /lib 폴더에 저장
"""홈 어시스턴트 MQTT Discovery 설정 메시지를 만든다 (26.4절).

dev = HADevice("pico-lab-a1b2", "피코 실습 장치")
t = dev.sensor("temp", "칩 온도", "°C", "temperature")      # 상태 토픽을 돌려준다
cmd, state = dev.switch("led", "LED")                      # 명령 토픽, 상태 토픽
cmd, pos = dev.cover("blind", "블라인드")                   # 위치 명령 토픽, 위치 상태 토픽 (36.4절)
for topic, payload in dev.configs(): link.publish(topic, payload, retain=True)
"""
import json

PREFIX = "homeassistant"


class HADevice:
    def __init__(self, node_id, name, model="Raspberry Pi Pico 2 W", sw="1.0"):
        self.node_id = node_id              # 영문·숫자·_·- 만
        self.base = "pico/" + node_id       # 이 장치의 토픽은 모두 여기 아래
        self.avail = self.base + "/status"  # online / offline (Last Will)
        self.device = {"identifiers": [node_id], "name": name,
                       "manufacturer": "Raspberry Pi", "model": model, "sw_version": sw}
        self.entities = []                  # (구성 요소 종류, 키, 설정 dict)

    def _add(self, component, key, name, extra):
        cfg = {"name": name, "unique_id": "{}_{}".format(self.node_id, key),
               "availability_topic": self.avail, "device": self.device}
        cfg.update(extra)
        self.entities.append((component, key, cfg))

    def sensor(self, key, name, unit=None, device_class=None):
        state = "{}/{}".format(self.base, key)
        extra = {"state_topic": state, "state_class": "measurement"}
        if unit:
            extra["unit_of_measurement"] = unit
        if device_class:
            extra["device_class"] = device_class
        self._add("sensor", key, name, extra)
        return state

    def binary_sensor(self, key, name, device_class=None):
        state = "{}/{}".format(self.base, key)
        extra = {"state_topic": state, "payload_on": "ON", "payload_off": "OFF"}
        if device_class:
            extra["device_class"] = device_class
        self._add("binary_sensor", key, name, extra)
        return state

    def switch(self, key, name):
        state = "{}/{}".format(self.base, key)
        cmd = state + "/set"
        self._add("switch", key, name, {"state_topic": state, "command_topic": cmd,
                                         "payload_on": "ON", "payload_off": "OFF"})
        return cmd, state

    def cover(self, key, name, device_class="blind"):
        """열린 정도(0~100%)로 움직이는 덮개. 명령 토픽으로 0~100 숫자를 받는다."""
        pos = "{}/{}".format(self.base, key)
        cmd = pos + "/set"
        self._add("cover", key, name, {"position_topic": pos, "set_position_topic": cmd,
                                        "command_topic": pos + "/cmd", "payload_stop": None,
                                        "device_class": device_class})
        return cmd, pos

    def configs(self):
        """(설정 토픽, JSON) 목록. retain=True로 발행한다."""
        for component, key, cfg in self.entities:
            topic = "{}/{}/{}/{}/config".format(PREFIX, component, self.node_id, key)
            yield topic, json.dumps(cfg)

    def removals(self):
        """장치를 지울 때: 빈 retain 메시지로 설정을 지운다."""
        for component, key, _ in self.entities:
            yield "{}/{}/{}/{}/config".format(PREFIX, component, self.node_id, key), ""
