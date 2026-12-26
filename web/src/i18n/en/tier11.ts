// English for the parts of the motor, sensor and AI chapters.
export const TIER11: Record<string, string> = {
  "OLED 1.3인치 (SH1106, I2C)":
    "OLED 1.3 inch (SH1106, I2C)",
  "SH1106 컨트롤러를 쓰는 1.3인치 128×64 OLED. 주소는 0x3C. SSD1306과 비슷하지만 메모리가 132열이라 화면이 2열 안쪽에서 시작하고, 가로 주소 모드가 없어 한 페이지씩 보내야 합니다. SSD1306 드라이버를 그대로 쓰면 화면이 두 칸 밀리고 깨집니다. VCC는 3V3.":
    "1.3-inch 128×64 OLED with an SH1106 controller, address 0x3C. Close to the SSD1306, but its memory has 132 columns, so the picture starts 2 columns in, and without horizontal addressing it is sent page by page. With an SSD1306 driver the picture is shifted by two and garbled. VCC is 3V3.",
  "SCL (SPI 클럭)":
    "SCL (SPI clock)",
  "SDA = MOSI (직렬 데이터 입력)":
    "SDA = MOSI (serial data in)",
  "RES (하드웨어 리셋, Low = 리셋)":
    "RES (hardware reset, Low = reset)",
  "BLK (백라이트, High = 켜짐)":
    "BLK (backlight, High = on)",
  "컬러 TFT 1.3인치 (ST7789)":
    "Colour TFT 1.3 inch (ST7789)",
  "1.3인치 240×240 IPS 컬러 화면. CS 핀이 없는 7핀 모듈이라 SPI 모드 3(polarity=1, phase=1)으로 씁니다. IPS 패널이어서 INVON(0x21)을 보내야 색이 바로 나옵니다. 리셋 뒤 SLPOUT, COLMOD 0x55, DISPON을 보내고 CASET·RASET·RAMWR로 픽셀을 채웁니다. BLK는 백라이트입니다. VCC는 3V3.":
    "1.3-inch 240×240 IPS colour display. A 7-pin module without a CS pin, so it is used in SPI mode 3 (polarity=1, phase=1). The panel is IPS: send INVON (0x21) for true colours. After reset send SLPOUT, COLMOD 0x55 and DISPON, then fill pixels with CASET, RASET and RAMWR. BLK is the backlight. VCC is 3V3.",
  "온습도 센서 (SHT31)":
    "Temperature & humidity sensor (SHT31)",
  "정밀한 I2C 온습도 센서. 주소 0x44 (ADDR을 High로 하면 0x45). 0x24 0x00을 보내면 약 15 ms 동안 측정하고, 6바이트(온도 2 + CRC, 습도 2 + CRC)를 돌려줍니다. 측정하는 동안 읽으면 응답하지 않습니다(NACK). 센서를 누르고 있으면 손가락과 입김으로 값이 오릅니다.":
    "A precise I2C temperature and humidity sensor. Address 0x44 (0x45 with ADDR High). Send 0x24 0x00 and it measures for about 15 ms, then returns 6 bytes (temperature 2 + CRC, humidity 2 + CRC). Reading while it measures gets no answer (NACK). Hold the sensor down and your finger and breath raise the readings.",
  "적외선 온도 센서 (MLX90614)":
    "Infrared thermometer (MLX90614)",
  "닿지 않고 온도를 측정하는 센서. 물체가 내는 적외선을 봅니다. 주소 0x5A, SMBus라 I2C 클럭은 100 kHz까지입니다(더 빠르면 응답하지 않습니다). RAM 0x06이 주변 온도, 0x07이 물체 온도이고, 값 × 0.02 − 273.15가 °C입니다. 마지막 바이트는 PEC(CRC-8)입니다. 손잡이로 물체의 실제 온도를 바꿉니다. 방사율(emissivity)이 1보다 작으면 주변의 적외선이 섞여 실제와 다르게 읽히고, 반짝이는 금속일수록 차이가 큽니다. 그림의 '읽힘'이 센서가 보는 온도입니다.":
    "Measures temperature without touching, from the infrared an object gives off. Address 0x5A; it is an SMBus chip, so the I2C clock may be 100 kHz at most (any faster and it does not answer). RAM 0x06 is the ambient temperature, 0x07 the object's; value × 0.02 − 273.15 is °C. The last byte is the PEC (CRC-8). The handle sets the object's real temperature. With an emissivity below 1 the infrared of the surroundings mixes in and the reading differs from the real temperature, most of all for shiny metal. 'reads' in the drawing is what the sensor sees.",
  "물체 온도":
    "Object temperature",
  "주변 온도":
    "Ambient temperature",
  "방사율":
    "Emissivity",
  "읽힘 {c} °C":
    "reads {c} °C",
  "GPS 수신기 (NEO-6M)":
    "GPS receiver (NEO-6M)",
  "9600 baud로 1초에 한 번 NMEA 문장(GPRMC, GPGGA)을 내보냅니다. 전원을 켜면 시각이 먼저 나오고, 위성 4개 이상을 잡으면 위치가 나옵니다. 실제로는 수십 초에서 몇 분 걸리지만 여기서는 약 6초로 줄였습니다. 위치를 잡으면 LED가 1초에 한 번 깜빡입니다. 그림의 하늘을 누르면 실내로 옮겨져 위성을 놓칩니다. 모듈의 TX를 피코의 RX 핀에 연결합니다.":
    "Sends NMEA sentences (GPRMC, GPGGA) once a second at 9600 baud. After power-up the time comes first, and with 4 or more satellites the position. In reality that takes from tens of seconds to minutes; here it is cut to about 6 seconds. With a fix the LED blinks once a second. Press the sky in the drawing to move it indoors, where it loses the satellites. The module's TX goes to the Pico's RX pin.",
  "RX (모듈이 받는 선)":
    "RX (into the module)",
  "TX (모듈이 보내는 선 → 피코 RX)":
    "TX (out of the module → Pico RX)",
  "위도":
    "Latitude",
  "경도":
    "Longitude",
  "고도":
    "Altitude",
  "장소 (0 하늘 아래 · 1 실내)":
    "Place (0 open sky · 1 indoors)",
  "누르면 하늘 아래와 실내를 오갑니다.":
    "Press to move it outdoors or indoors.",
  "하늘 아래로 옮기기":
    "Move outdoors",
  "실내로 옮기기":
    "Move indoors",
  "위성 {n}":
    "{n} sats",
  "심전도 센서 (AD8232)":
    "ECG sensor (AD8232)",
  "몸의 전극에서 온 약 1 mV 신호를 키워 OUTPUT에 내보냅니다. 1.65 V를 가운데로 P·QRS·T 파형이 나오고, 60 Hz 전원 잡음(hum)이 조금 섞입니다. 전극이 떨어지면 LO+와 LO−가 High가 되고 출력이 한쪽 끝으로 붙습니다. 사람 그림을 누르면 전극을 떼거나 붙입니다. 손잡이로 심박수를 바꿉니다. 실물은 의료 기기가 아니며, 몸에 붙일 때는 배터리로만 켭니다.":
    "Amplifies the signal of about 1 mV from electrodes on the body and puts it on OUTPUT: P, QRS and T waves around 1.65 V, with a little 60 Hz mains noise (hum). When an electrode comes off, LO+ and LO− go High and the output sticks to one end. Press the figure to take the electrodes off or put them on. The handle sets the heart rate. The real module is not a medical device, and runs on batteries only while it is on a body.",
  "OUTPUT (심전도, 0–3.3 V)":
    "OUTPUT (ECG, 0–3.3 V)",
  "LO− (전극이 떨어지면 High)":
    "LO− (High when an electrode is off)",
  "LO+ (전극이 떨어지면 High)":
    "LO+ (High when an electrode is off)",
  "SDN (Low면 꺼짐, 비워 두면 켜짐)":
    "SDN (Low = off; on when left open)",
  "심박수":
    "Heart rate",
  "60 Hz 잡음":
    "60 Hz noise",
  "전극 (0 떨어짐 · 1 붙음)":
    "Electrodes (0 off · 1 on)",
  "누르면 전극을 떼거나 붙입니다.":
    "Press to take the electrodes off or put them on.",
  "전극 떼기":
    "Take the electrodes off",
  "전극 붙이기":
    "Put the electrodes on",
  "전극 붙음":
    "electrodes on",
  "전극 떨어짐":
    "electrodes off",
  "RAW (근전도, VIN의 절반이 가운데)":
    "RAW (muscle signal around half of VIN)",
  "근전도 센서 (MyoWare 2.0)":
    "Muscle sensor (MyoWare 2.0)",
  "피부에 붙인 전극으로 근육이 움직일 때 생기는 전기 신호를 측정합니다. RAW는 VIN의 절반을 가운데로 위아래로 흔들리고, 힘을 줄수록 흔들림이 커집니다. 손잡이로 근육에 주는 힘을 정하거나 '힘 주기'를 누르고 있으세요. 실물은 배터리로만 켭니다.":
    "Electrodes on the skin pick up the electric signal of a working muscle. RAW swings up and down around half of VIN, more the harder you squeeze. Set the force with the handle, or hold 'squeeze'. The real sensor runs on batteries only.",
  "근육에 주는 힘":
    "Muscle force",
  "누르고 있는 동안 힘을 줍니다.":
    "Squeezes while you hold it.",
  "힘 주기":
    "squeeze",
  "VM (모터 전원 2.5–13.5 V)":
    "VM (motor supply 2.5–13.5 V)",
  "VCC (로직 전원 3V3)":
    "VCC (logic supply 3V3)",
  "PWMA (A 속도, PWM)":
    "PWMA (speed of A, PWM)",
  "PWMB (B 속도, PWM)":
    "PWMB (speed of B, PWM)",
  "STBY (High라야 동작)":
    "STBY (High to run)",
  "AO1 (모터 A)":
    "AO1 (motor A)",
  "AO2 (모터 A)":
    "AO2 (motor A)",
  "BO1 (모터 B)":
    "BO1 (motor B)",
  "BO2 (모터 B)":
    "BO2 (motor B)",
  "모터 드라이버 (TB6612FNG)":
    "Motor driver (TB6612FNG)",
  "DC 모터 두 개를 다루는 H-브리지. IN1 High, IN2 Low면 정방향, 반대면 역방향, 둘 다 Low면 관성으로 멈추고(코스트), 둘 다 High면 바로 멈춥니다(브레이크). PWM 핀에 준 듀티만큼 세게 돌립니다. PWM이 Low인 동안은 브레이크입니다. STBY가 Low면 출력이 모두 꺼집니다. 입력 핀은 안에서 200 kΩ로 풀다운되어 있습니다. VM에는 모터 전원, VCC에는 3V3을 연결합니다.":
    "H-bridges for two DC motors. IN1 High and IN2 Low turn it forward, the other way round backward; both Low lets it coast, both High brakes. The duty on the PWM pin sets how hard it drives; while PWM is Low it brakes. With STBY Low all outputs are off. The inputs are pulled down by 200 kΩ inside. The motor supply goes to VM, 3V3 to VCC.",
  "N20 기어 모터 (엔코더)":
    "N20 gear motor (encoder)",
  "5 V급 소형 DC 모터에 1:100 감속기와 자석 엔코더를 붙인 모터. M1·M2에 모터 드라이버의 출력을 연결합니다. 모터 축이 한 바퀴 돌 때 A와 B에서 90° 어긋난 펄스가 7개씩 나옵니다. 바퀴 한 바퀴는 700펄스이고, 1체배로 세면 700, 2체배 1400, 4체배 2800입니다. 전원이 약하면 마찰 때문에 돌지 않습니다(데드존). ⟲ ⟳를 누르면 꺼진 모터의 바퀴를 손으로 90°씩 돌립니다. 부하 손잡이는 바퀴를 손으로 잡는 세기입니다. 엔코더 VCC는 3V3.":
    "A small 5 V class DC motor with a 1:100 gearbox and a magnetic encoder. M1 and M2 go to a motor driver's outputs. Per turn of the motor shaft A and B give 7 pulses each, 90° apart. A turn of the wheel is 700 pulses: 700 counts at ×1, 1400 at ×2, 2800 at ×4. With too little power friction keeps it still (dead zone). ⟲ ⟳ turn the wheel of a motor that is off by hand, 90° at a time. The load handle is how hard a hand holds the wheel. The encoder's VCC is 3V3.",
  "M1 (빨강, 모터)":
    "M1 (red, motor)",
  "M2 (흰색, 모터)":
    "M2 (white, motor)",
  "VCC (파랑, 엔코더 전원 3V3)":
    "VCC (blue, encoder supply 3V3)",
  "A (노랑, 엔코더)":
    "A (yellow, encoder)",
  "B (초록, 엔코더)":
    "B (green, encoder)",
  "바퀴를 시계 방향으로 돌리기":
    "Turn the wheel clockwise",
  "바퀴를 반시계 방향으로 돌리기":
    "Turn the wheel counterclockwise",
  "3상 모터 드라이버 (DRV8313)":
    "3-phase motor driver (DRV8313)",
  "BLDC 모터용 하프 브리지 세 개. 상마다 IN 하나로 다룹니다: High면 OUT이 VM, Low면 GND. 위아래가 함께 켜지지 않게 칩이 데드 타임을 넣어 줍니다. EN이 Low면 세 출력이 모두 꺼집니다. nFT는 고장일 때 Low가 되는 출력입니다(오픈 드레인, 풀업 필요). VM은 8–60 V이고, 없으면 nFT가 Low입니다.":
    "Three half bridges for a BLDC motor, one input per phase: IN High puts OUT at VM, Low at GND. The chip adds the dead time so that both sides are never on together. With EN Low the three outputs are off. nFT goes Low on a fault (open drain, needs a pull-up). VM is 8–60 V; without it nFT is Low.",
  "EN (High = 출력 켬)":
    "EN (High = outputs on)",
  "nFT (Low = 고장, 오픈 드레인)":
    "nFT (Low = fault, open drain)",
  "VM (모터 전원 8–60 V)":
    "VM (motor supply 8–60 V)",
  "OUT1 (U상)":
    "OUT1 (phase U)",
  "OUT2 (V상)":
    "OUT2 (phase V)",
  "OUT3 (W상)":
    "OUT3 (phase W)",
  "연속 회전 서보 (FS90R)":
    "Continuous rotation servo (FS90R)",
  "각도 대신 속도를 다루는 서보. 1500 µs 근처의 펄스에서 멈추고, 길수록 반시계 방향, 짧을수록 시계 방향으로 빨리 돕니다(700–2300 µs, 최대 약 110 rpm). 멈추는 펄스는 서보마다 몇십 µs씩 달라서 이 서보는 stop(1520 µs)에서 멈춥니다. 펄스가 끊겨도 멈춥니다. 갈색 GND, 빨강 V+(5V), 주황 SIG(PWM).":
    "A servo whose pulse sets a speed instead of an angle. Near 1500 µs it stops; longer pulses turn it counterclockwise, shorter ones clockwise, faster the further off (700–2300 µs, about 110 rpm at most). The stop pulse differs by some tens of µs from servo to servo: this one stops at stop (1520 µs). It also stops when the pulses stop. Brown GND, red V+ (5V), orange SIG (PWM).",
  "멈추는 펄스":
    "Stop pulse",
  "NO (눌리면 COM과 이어짐)":
    "NO (joined to COM when pressed)",
  "NC (평소에 COM과 이어짐)":
    "NC (joined to COM at rest)",
  "레버 스위치 (리밋 스위치)":
    "Lever switch (limit switch)",
  "움직이는 물체가 끝까지 왔는지 알아내는 스위치. 평소에는 COM과 NC가 연결되어 있고, 레버가 눌리면 COM이 NO로 옮겨 갑니다. COM을 GND, NC를 풀업한 핀에 연결하면 평소 Low, 눌리면 High입니다. 선이 끊겨도 High라서 고장을 알아챕니다. 레버를 누르고 있으면 물체가 닿은 상태입니다.":
    "A switch that tells when something moving has reached the end. At rest COM is joined to NC; with the lever down COM moves over to NO. With COM on GND and NC on a pulled-up pin it reads Low at rest and High when pressed. A broken wire reads High too, so a fault shows. Hold the lever down for as long as the object touches it.",
  "레버 누르기":
    "Press the lever",
  "좌우":
    "sway",
  "상하":
    "nod",
  "원":
    "loop",
  "{part}: VM이 {v} V입니다. 모터 전원(4.5–13.5 V)의 +를 VM에, −를 GND에 연결해야 모터가 돕니다.":
    "{part}: VM is {v} V. The motor turns only with the + of a motor supply (4.5–13.5 V) on VM and its − on GND.",
  "{part}: MLX90614는 {khz} kHz에서 응답하지 않습니다. I2C 클럭을 100 kHz 이하로 낮추세요.":
    "{part}: the MLX90614 does not answer at {khz} kHz. Lower the I2C clock to 100 kHz or less.",
  "{part}: 홀 출력 {pin}가 떠 있습니다. 오픈 컬렉터라서 핀의 풀업(Pin.PULL_UP)을 켜거나 3V3로 10 kΩ을 달아야 합니다.":
    "{part}: the Hall output {pin} floats. It is open collector: turn on the pin's pull-up (Pin.PULL_UP) or add 10 kΩ to 3V3.",
  "{part}: 전류는 흐르는데 모터가 돌지 않습니다. 상을 바꾸는 순서와 배선을 확인하거나 부하를 줄이세요.":
    "{part}: current flows but the motor does not turn. Check the order of the phases and the wiring, or reduce the load.",
  "{part}: 스텝을 잃었습니다(탈조). 스텝 속도를 천천히 올리거나 부하를 줄이세요.":
    "{part}: lost steps. Raise the step rate more slowly or reduce the load.",
  "{part}: VMOT가 {v} V입니다. 8–35 V 모터 전원의 +를 VMOT에, −를 GND에 연결해야 합니다.":
    "{part}: VMOT is {v} V. Connect the + of an 8–35 V motor supply to VMOT and its − to GND.",
  "{part}: 온도를 측정하는 데 {ms} ms가 걸리는데 그 전에 다시 읽어 앞의 값이 또 나왔습니다. 더 천천히 읽으세요.":
    "{part}: a measurement takes {ms} ms, and it was read again before that, so the previous value came again. Read it more slowly.",
};
