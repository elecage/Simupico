# ch36_tool_server.py — 장치 기능을 스스로 설명하는 도구로 공개한다: GET /tools, POST /call
import asyncio
import wifi
from microweb import MicroWeb
from desk_tools import tools
from secrets import SSID, PASSWORD, TOOL_TOKEN

app = MicroWeb()


def authorized(req):
    return req.headers.get("x-token") == TOOL_TOKEN     # 같은 네트워크의 아무나 부르지 못하게 한다


@app.route("GET", "/tools")
def list_tools(req):
    if not authorized(req):
        return 401, "txt", "token"
    return tools.schema()                   # 도구 이름, 설명, 인자 형식 (Claude API 형식)


@app.route("POST", "/call")
def call(req):
    if not authorized(req):
        return 401, "txt", "token"
    try:
        body = req.json()
        name, args = body["name"], body.get("args", {})
    except (ValueError, KeyError):
        return 400, "txt", 'body: {"name": ..., "args": {...}}'
    res = tools.call(name, args)            # 검사를 거쳐 실행한다
    print("호출:", name, args, "→", res)
    return res


async def main():
    wlan = wifi.connect(SSID, PASSWORD)
    await app.serve(port=80)
    print("도구 서버: http://{}/tools".format(wifi.ip(wlan)))
    while True:
        await asyncio.sleep(3600)


asyncio.run(main())
