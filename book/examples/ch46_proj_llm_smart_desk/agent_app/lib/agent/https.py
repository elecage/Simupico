# agent/https.py — asyncio로 HTTPS 요청을 보내고 JSON 응답을 받는다 (46.2절)
"""기다리는 동안(텔레그램 롱 폴링, LLM 응답) 다른 태스크가 돈다.

ctx = tls_context(["/certs/isrg_root_x1.der"])  # 루트 인증서로 서버를 확인한다 (46.6절). None이면 확인하지 않는다
status, obj = await request("POST", host, "/path", body={...}, headers={...}, tls=ctx)
"""
import asyncio
import json
import ssl

MAX_BYTES = 32 * 1024                       # 응답 본문의 한도. 넘으면 읽지 않고 오류 (46.3절)


class HTTPError(Exception):
    pass


def tls_context(ca_files=None):
    """ca_files: 루트 인증서(DER) 경로 목록. 주면 서버 인증서를 확인한다."""
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    if ca_files:
        for p in ca_files:
            with open(p, "rb") as f:
                ctx.load_verify_locations(cadata=f.read())
        ctx.verify_mode = ssl.CERT_REQUIRED
    else:
        ctx.verify_mode = ssl.CERT_NONE     # 기본 예제: 확인하지 않는다
    return ctx


def tls_from_dir(verify, path="/certs"):
    """verify가 참이면 path 폴더의 .der 파일을 모두 루트 인증서로 쓴다 (46.6절)."""
    if not verify:
        return tls_context(None)
    import os
    try:
        files = [path + "/" + f for f in os.listdir(path) if f.endswith(".der")]
    except OSError:
        files = []
    if not files:
        raise RuntimeError(path + "에 루트 인증서(.der)가 없다. PC에서 pc/get_ca.py로 받아 올린다")
    return tls_context(files)


async def _read_body(r, headers, max_bytes):
    if headers.get("transfer-encoding", "") == "chunked":
        parts, total = [], 0
        while True:
            n = int((await r.readline()).strip().split(b";")[0], 16)
            if n == 0:
                await r.readline()
                break
            total += n
            if total > max_bytes:
                raise HTTPError("응답이 너무 크다 ({}바이트 넘음)".format(max_bytes))
            parts.append(await r.readexactly(n))
            await r.readline()              # 조각 끝의 \r\n
        return b"".join(parts)
    n = int(headers.get("content-length", "-1"))
    if n > max_bytes:
        raise HTTPError("응답이 너무 크다 ({}바이트)".format(n))
    if n >= 0:
        return await r.readexactly(n)
    parts, total = [], 0                    # 길이를 알려 주지 않으면 연결이 닫힐 때까지
    while True:
        b = await r.read(1024)
        if not b:
            return b"".join(parts)
        total += len(b)
        if total > max_bytes:
            raise HTTPError("응답이 너무 크다 ({}바이트 넘음)".format(max_bytes))
        parts.append(b)


async def _request(method, host, path, body, headers, port, tls, max_bytes):
    r, w = await asyncio.open_connection(host, port, ssl=tls)
    try:
        data = json.dumps(body).encode() if body is not None else b""
        head = "{} {} HTTP/1.1\r\nHost: {}\r\nConnection: close\r\nContent-Length: {}\r\n".format(
            method, path, host, len(data))
        if body is not None:
            head += "Content-Type: application/json\r\n"
        for k, v in (headers or {}).items():
            head += "{}: {}\r\n".format(k, v)
        w.write(head.encode() + b"\r\n" + data)
        await w.drain()
        line = await r.readline()
        status = int(line.split(b" ")[1])
        hdr = {}
        while True:
            line = await r.readline()
            if line in (b"\r\n", b""):
                break
            k, _, v = line.decode().partition(":")
            hdr[k.strip().lower()] = v.strip()
        raw = await _read_body(r, hdr, max_bytes)
    finally:
        w.close()
        await w.wait_closed()
    try:
        return status, json.loads(raw)
    except ValueError:
        raise HTTPError("JSON이 아닌 응답 ({}): {}".format(status, raw[:80]))


async def request(method, host, path, body=None, headers=None, port=443, tls=True, timeout=30,
                  max_bytes=MAX_BYTES):
    """tls: SSLContext, True(확인 없는 TLS), None(평문 HTTP, LAN의 Ollama)."""
    return await asyncio.wait_for(_request(method, host, path, body, headers, port, tls, max_bytes), timeout)
