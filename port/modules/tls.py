# The board encrypts with mbedTLS. Here the network is virtual and nobody else
# can listen, so a connection only looks encrypted: this module has the same
# names, checks, memory use and delays, and sends the data as it is.
# host/net/tls.mjs is the other end.
import errno
import io
import select
import time

PROTOCOL_TLS_CLIENT = 0
PROTOCOL_TLS_SERVER = 1
PROTOCOL_DTLS_CLIENT = 2
PROTOCOL_DTLS_SERVER = 3
CERT_NONE = 0
CERT_OPTIONAL = 1
CERT_REQUIRED = 2
MBEDTLS_VERSION = "simulated"

_HANDSHAKE_MS = 350  # key exchange and signature check in software, an estimate
_BUFFERS = 16384 + 4096 + 1024


class SSLContext:
    def __init__(self, protocol):
        if protocol not in (PROTOCOL_TLS_CLIENT, PROTOCOL_TLS_SERVER):
            raise NotImplementedError("not simulated: DTLS")
        self.verify_mode = CERT_REQUIRED if protocol == PROTOCOL_TLS_CLIENT else CERT_NONE
        self._roots = b""

    def load_verify_locations(self, cadata):
        if isinstance(cadata, str):
            cadata = cadata.encode()
        if cadata[:1] != b"\x30" and b"-----BEGIN CERT" not in cadata:
            raise ValueError("invalid cert")
        self._roots += bytes(cadata)

    def load_cert_chain(self, cert, key):
        raise NotImplementedError("not simulated: TLS server")

    def wrap_socket(self, sock, *, server_side=False, do_handshake_on_connect=True, server_hostname=None, client_id=None):
        if server_side:
            raise NotImplementedError("not simulated: TLS server")
        if self.verify_mode == CERT_REQUIRED and server_hostname is None:
            raise ValueError("CERT_REQUIRED requires server_hostname")
        s = SSLSocket(self, sock, server_hostname)
        if do_handshake_on_connect:
            s._block()
        return s


class SSLSocket(io.IOBase):
    def __init__(self, ctx, sock, name):
        self._ctx = ctx
        self._sock = sock
        self._name = name
        self._mem = bytearray(_BUFFERS)
        self._hello = ("SIMTLS " + (name or "") + "\n").encode()
        self._answer = b""
        self._ready = False
        self._blocking = True

    # One step of the handshake: None when there is nothing to do but wait.
    def _step(self):
        if self._hello:
            n = self._sock.write(self._hello)
            if n:
                self._hello = self._hello[n:]
            if self._hello:
                return None
        while not self._answer.endswith(b"\n"):
            c = self._sock.read(1)
            if c is None:
                return None
            if not c:
                raise OSError(errno.ECONNRESET)
            self._answer += c
        time.sleep_ms(_HANDSHAKE_MS)
        self._check(self._answer.decode().strip().split("|"))
        self._answer = b""
        self._ready = True
        return True

    # The server sent: names, root certificate, start and end of validity.
    def _check(self, cert):
        if cert[0] == "SIMTLS -":
            raise OSError(-29312, "MBEDTLS_ERR_SSL_CONN_EOF")
        if self._ctx.verify_mode == CERT_NONE:
            return
        names, root, start, end = cert
        wrong = []
        now = time.time()
        if now > int(end):
            wrong.append("The certificate validity has expired")
        if not any(self._name == n or n[:1] == "*" and self._name.endswith(n[1:]) for n in names[7:].split(",")):
            wrong.append("The certificate Common Name (CN) does not match with the expected CN")
        if root.encode() not in self._ctx._roots:
            wrong.append("The certificate is not correctly signed by the trusted CA")
        if now < int(start):
            wrong.append("The certificate validity starts in the future")
        if wrong and self._ctx.verify_mode == CERT_REQUIRED:
            raise ValueError("\n".join(wrong) + "\n")

    def _block(self):
        p = select.poll()
        p.register(self._sock, select.POLLIN)
        while not self._ready:
            if self._step() is None:
                p.poll(1)

    def _open(self):
        if self._sock is None:
            raise OSError(errno.EBADF)
        if self._ready:
            return True
        if self._blocking:
            self._block()
            return True
        return self._step()

    def read(self, *n):
        return self._sock.read(*n) if self._open() else None

    def readline(self):
        return self._sock.readline() if self._open() else None

    def readinto(self, *buf):
        return self._sock.readinto(*buf) if self._open() else None

    def write(self, *buf):
        return self._sock.write(*buf) if self._open() else None

    def close(self):
        self.ioctl(4, 0)

    def ioctl(self, req, arg):
        if req == 4:  # close
            if self._sock is not None:
                self._sock.close()
                self._sock = self._mem = None
            return 0
        if req == 3 and self._sock is not None:  # poll
            p = select.poll()
            # Until the handshake is done, progress depends on what comes in.
            p.register(self._sock, select.POLLIN if self._hello == b"" and not self._ready else arg)
            for _, ev in p.ipoll(0):
                return arg if ev & 1 and not self._ready else ev
            return 0
        return -1

    def setblocking(self, flag):
        self._blocking = bool(flag)
        self._sock.setblocking(flag)

    def settimeout(self, t):
        self._sock.settimeout(t)
