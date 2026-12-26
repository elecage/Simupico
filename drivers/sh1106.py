# Driver for SH1106 displays, with the interface the textbook's program uses.
# On a real board the reader installs one with mip; this one is Simupico's own.
import framebuf


class SH1106(framebuf.FrameBuffer):
    def __init__(self, width, height):
        self.width = width
        self.height = height
        self.pages = height // 8
        self.buffer = bytearray(self.pages * width)
        super().__init__(self.buffer, width, height, framebuf.MONO_VLSB)
        # Off, start line 0, flipped both ways (as these modules are mounted),
        # multiplex, no offset, COM pins, contrast, follow RAM, not inverted,
        # charge pump on, on.
        for cmd in (0xAE, 0x40, 0xA1, 0xC8, 0xA8, height - 1, 0xD3, 0, 0xDA, 0x12, 0x81, 0xFF, 0xA4, 0xA6, 0xAD, 0x8B, 0xAF):
            self.write_cmd(cmd)
        self.fill(0)
        self.show()

    def poweroff(self):
        self.write_cmd(0xAE)

    def poweron(self):
        self.write_cmd(0xAF)

    def contrast(self, value):
        self.write_cmd(0x81)
        self.write_cmd(value)

    def invert(self, invert):
        self.write_cmd(0xA6 | (invert & 1))

    def show(self):
        # The memory has 132 columns, the panel shows the middle ones; there
        # is no horizontal addressing: page by page.
        first = (132 - self.width) // 2
        view = memoryview(self.buffer)
        for page in range(self.pages):
            self.write_cmd(0xB0 | page)
            self.write_cmd(first & 15)
            self.write_cmd(0x10 | first >> 4)
            self.write_data(view[page * self.width : (page + 1) * self.width])


class SH1106_I2C(SH1106):
    def __init__(self, width, height, i2c, res=None, addr=0x3C):
        self.i2c = i2c
        self.addr = addr
        self.cmd = bytearray((0x80, 0))
        if res:
            res.init(res.OUT, value=0)
            res.value(1)
        super().__init__(width, height)

    def write_cmd(self, cmd):
        self.cmd[1] = cmd
        self.i2c.writeto(self.addr, self.cmd)

    def write_data(self, data):
        self.i2c.writevto(self.addr, (b"\x40", data))
