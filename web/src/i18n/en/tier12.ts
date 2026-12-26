// English for the parts of the scope, speed gun and conveyor chapters.
export const TIER12: Record<string, string> = {
  "콘덴서":
    "Capacitor",
  "전기를 모았다가 내놓는 부품. 저항 R과 함께 쓰면 전압이 천천히 바뀌고, 시상수 R × C 동안 목표 전압까지의 63%를 갑니다. 1 kΩ과 100 nF이면 0.1 ms입니다. 용량은 100n, 4.7u, 22p처럼 적습니다. 극성은 따지지 않습니다.":
    "Stores charge and gives it back. With a resistor R the voltage changes slowly: in one time constant R × C it covers 63% of the way. 1 kΩ and 100 nF make 0.1 ms. Write the value as 100n, 4.7u or 22p. Polarity is not checked.",
  "EN (Low = 켜짐)":
    "EN (Low = on)",
  "I (아날로그 출력)":
    "I (analog output)",
  "Q (아날로그 출력, I보다 90° 늦음)":
    "Q (analog output, 90° behind I)",
  "앞 게이트 {n}번 빔 (가려지면 Low)":
    "Front gate, beam {n} (Low when blocked)",
  "뒤 게이트 {n}번 빔 (가려지면 Low)":
    "Rear gate, beam {n} (Low when blocked)",
  "도플러 레이더와 빛 게이트":
    "Doppler radar and light gates",
  "24 GHz 도플러 레이더 모듈(K-MC1 급)과 빔 8개짜리 빛 게이트 두 면. 레이더의 I와 Q에는 움직이는 물체의 속도에 비례하는 주파수(1 m/s마다 약 161 Hz)가 나오고, 다가오는지 멀어지는지에 따라 Q가 I보다 늦거나 빠릅니다. 두 출력의 크기와 위상은 조금 어긋나 있습니다. 게이트의 빔은 가려지면 Low이고 풀업이 필요합니다. '공 치기'를 누르면 공이 레이더에서 멀어지며 두 게이트를 지나갑니다. '손' 손잡이는 레이더 앞에서 움직이는 손의 속도입니다(+ 다가옴). 티는 레이더 1.5 m 앞, 게이트는 티에서 0.3 m와 0.6 m, 빔은 2 cm 높이부터 2.5 cm 간격입니다. VCC는 3V3.":
    "A 24 GHz Doppler radar module (K-MC1 class) and two light gates of 8 beams each. The radar's I and Q carry a frequency proportional to the speed of what moves (about 161 Hz per m/s), and Q runs behind or ahead of I depending on whether it approaches or recedes. The two outputs differ a little in size and phase. A gate's beam is Low while blocked and needs a pull-up. Press 'Hit the ball' and the ball flies away from the radar through both gates. The 'hand' handle is the speed of a hand moving in front of the radar (+ approaching). The tee is 1.5 m in front of the radar, the gates 0.3 m and 0.6 m after the tee, the beams 2.5 cm apart from a height of 2 cm. VCC is 3V3.",
  "손의 속도":
    "Hand speed",
  "공의 속도":
    "Ball speed",
  "발사각":
    "Launch angle",
  "손":
    "hand",
  "공":
    "ball",
  "공 치기":
    "Hit the ball",
  "VCC (엔코더와 센서 전원 3V3)":
    "VCC (encoder and sensor supply, 3V3)",
  "S1 (입구 센서, 가려지면 Low)":
    "S1 (entry sensor, Low when blocked)",
  "S2 (배출 앞 센서, 가려지면 Low)":
    "S2 (sensor before the pusher, Low when blocked)",
  "S3 (출구 센서, 가려지면 Low)":
    "S3 (exit sensor, Low when blocked)",
  "미니 컨베이어":
    "Mini conveyor",
  "N20 기어 모터(1:100, 엔코더)가 지름 20 mm 롤러로 벨트를 돌립니다. 롤러 한 바퀴에 벨트가 62.8 mm 가고 엔코더는 700펄스(2체배 1400)를 냅니다. 50, 200, 380 mm 자리에 적외선 센서 S1, S2, S3가 있고, 부품이 가리면 Low입니다(오픈 컬렉터, 풀업 필요). 250 mm 자리의 배출 서보는 팔이 60°를 넘으면 앞을 지나는 부품을 벨트에서 밀어냅니다. 아래 단추로 부품을 올립니다. 양품은 30 mm이고 짧은 불량은 18 mm, 긴 불량은 45 mm입니다. 모터는 드라이버로, 서보 V+는 5 V로, VCC는 3V3으로 켭니다.":
    "An N20 geared motor (1:100, with encoder) turns the belt with a 20 mm roller. One turn of the roller moves the belt 62.8 mm and gives 700 encoder pulses (1400 counted twice). Infrared sensors S1, S2 and S3 at 50, 200 and 380 mm are Low while a part blocks them (open collector, pull-up needed). The pusher servo at 250 mm sweeps a passing part off the belt once its arm is beyond 60°. The buttons below lay parts on the belt: good ones are 30 mm, short rejects 18 mm, long rejects 45 mm. Drive the motor from a driver, the servo's V+ from 5 V and VCC from 3V3.",
  "양품":
    "Good part",
  "짧은 불량":
    "Too short",
  "긴 불량":
    "Too long",
  "통과 {n}  배출 {m}":
    "passed {n}  rejected {m}",
};
