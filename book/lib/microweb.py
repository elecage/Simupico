# microweb.py — 보드의 /lib 폴더에 저장
"""asyncio로 만든 작은 웹 서버 (25.4절).

app = MicroWeb()
@app.route("GET", "/")            → 함수(req)는 (상태 코드, 콘텐츠 형식, 본문)이나 dict(JSON)를 돌려준다
await app.serve(port=80)

- 요청 줄과 헤더를 시간 제한 안에 읽는다. 너무 큰 요청은 거절한다.
- 응답은 "Connection: close"로 보내고 바로 연결을 닫는다 (메모리를 오래 잡지 않는다).
- 파일 응답(send_file)은 1KB씩 나눠 보낸다.
"""
import asyncio
import json
import gc

MAX_HEADER = 2048                   # 요청 줄 + 헤더의 최대 바이트
MAX_BODY = 1024                     # POST 본문의 최대 바이트
TIMEOUT_MS = 5000                   # 요청을 다 받을 때까지 기다리는 시간

REASON = {200: "OK", 204: "No Content", 400: "Bad Request", 404: "Not Found",
          405: "Method Not Allowed", 408: "Request Timeout", 409: "Conflict",
          413: "Payload Too Large", 500: "Internal Server Error"}
TYPES = {"html": "text/html; charset=utf-8", "css": "text/css", "js": "application/javascript",
         "json": "application/json", "txt": "text/plain; charset=utf-8", "png": "image/png",
         "ico": "image/x-icon"}


def unquote(s):
    """URL 인코딩(%XX, +)을 푼다."""
    s = s.replace("+", " ")
    if "%" not in s:
        return s
    parts = s.split("%")
    out = bytearray(parts[0].encode())
    for p in parts[1:]:
        try:
            out.append(int(p[:2], 16))
            out.extend(p[2:].encode())
        except ValueError:
            out.extend(b"%" + p.encode())
    return out.decode()


def parse_query(qs):
    q = {}
    for pair in qs.split("&"):
        if pair:
            k, _, v = pair.partition("=")
            q[unquote(k)] = unquote(v)
    return q


class Request:
    def __init__(self, method, path, query, headers, body, addr):
        self.method = method
        self.path = path
        self.query = query
        self.headers = headers
        self.body = body
        self.addr = addr

    def json(self):
        return json.loads(self.body)


class MicroWeb:
    def __init__(self):
        self.routes = {}
        self.requests = 0
        self.errors = 0

    def route(self, method, path):
        def deco(fn):
            self.routes[(method, path)] = fn
            return fn
        return deco

    async def _read_request(self, reader, addr):
        line = await reader.readline()
        if not line:
            return None
        if len(line) > MAX_HEADER:
            raise ValueError(413)
        parts = line.decode().split()
        if len(parts) < 2:
            raise ValueError(400)
        method, target = parts[0], parts[1]
        path, _, qs = target.partition("?")
        headers = {}
        total = len(line)
        while True:
            h = await reader.readline()
            total += len(h)
            if total > MAX_HEADER:
                raise ValueError(413)
            if h in (b"\r\n", b"\n", b""):
                break
            k, _, v = h.decode().partition(":")
            headers[k.strip().lower()] = v.strip()
        body = b""
        n = int(headers.get("content-length", 0))
        if n > MAX_BODY:
            raise ValueError(413)
        if n:
            body = await reader.readexactly(n)
        return Request(method, unquote(path), parse_query(qs), headers, body, addr)

    @staticmethod
    async def _send_head(writer, status, ctype, length=None):
        head = "HTTP/1.0 {} {}\r\nContent-Type: {}\r\nConnection: close\r\n".format(
            status, REASON.get(status, ""), ctype)
        if length is not None:
            head += "Content-Length: {}\r\n".format(length)
        writer.write(head.encode() + b"\r\n")
        await writer.drain()

    async def send(self, writer, status, ctype, body):
        if isinstance(body, str):
            body = body.encode()
        await self._send_head(writer, status, ctype, len(body))
        writer.write(body)
        await writer.drain()

    async def send_file(self, writer, path, ctype=None):
        """파일을 1KB씩 읽어 보낸다. 큰 HTML도 메모리를 조금만 쓴다."""
        if ctype is None:
            ctype = TYPES.get(path.rsplit(".", 1)[-1], "application/octet-stream")
        buf = bytearray(1024)
        mv = memoryview(buf)
        with open(path, "rb") as f:
            await self._send_head(writer, 200, ctype)
            while True:
                n = f.readinto(buf)
                if not n:
                    break
                writer.write(mv[:n])
                await writer.drain()

    async def _handle(self, reader, writer):
        addr = writer.get_extra_info("peername")
        try:
            try:
                req = await asyncio.wait_for_ms(self._read_request(reader, addr), TIMEOUT_MS)
            except asyncio.TimeoutError:
                await self.send(writer, 408, TYPES["txt"], "timeout")
                return
            except ValueError as e:
                await self.send(writer, int(str(e)), TYPES["txt"], "error")     # 400 또는 413
                return
            if req is None:
                return
            req.writer = writer                 # 처리 함수가 직접 보낼 때 쓴다 (send_file)
            self.requests += 1
            fn = self.routes.get((req.method, req.path))
            if fn is None:
                allowed = [m for (m, p) in self.routes if p == req.path]
                status = 405 if allowed else 404
                await self.send(writer, status, TYPES["txt"], REASON[status])
                return
            res = fn(req)
            if hasattr(res, "send"):            # async def로 만든 처리 함수
                res = await res
            if res is None:
                return                          # 처리 함수가 직접 보냈다 (send_file 등)
            if isinstance(res, (dict, list)):
                await self.send(writer, 200, TYPES["json"], json.dumps(res))
            else:
                status, ctype, body = res
                await self.send(writer, status, TYPES.get(ctype, ctype), body)
        except OSError:
            self.errors += 1                    # 클라이언트가 먼저 끊음 등
        except Exception as e:
            self.errors += 1
            print("웹 처리 오류:", repr(e))
            try:
                await self.send(writer, 500, TYPES["txt"], "server error")
            except OSError:
                pass
        finally:
            writer.close()
            await writer.wait_closed()
            gc.collect()

    async def serve(self, host="0.0.0.0", port=80, backlog=4):
        self.server = await asyncio.start_server(self._handle, host, port, backlog)
        return self.server
