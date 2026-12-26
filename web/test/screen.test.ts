// The console's text and what is read from it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { errorPlace, Screen } from "../src/console/screen.ts";

const show = (s: string) => {
  const screen = new Screen();
  screen.write(s);
  return screen.text;
};

test("lines end with CR LF", () => assert.equal(show("a\r\n가나\r\n"), "a\n가나\n"));
test("a carriage return writes over the line", () => assert.equal(show("50%\r60%"), "60%"));
test("the line editor's backspace and erase", () => {
  assert.equal(show(">>> prnt\b\b\x1b[Kint"), ">>> print");
  assert.equal(show("abcd\x1b[2DX"), "abXd");
});
test("writing goes on after an erase or a jump to the right", () => {
  assert.equal(show("abc\r\x1b[Kde\x1b[2Cf"), "de  f");
});
test("only the last lines are kept", () => {
  const screen = new Screen();
  for (let i = 0; i < 2500; i++) screen.write(`${i}\r\n`);
  assert.equal(screen.lines.length, 2000);
  assert.equal(screen.lines.at(-2), "2499");
});

const TRACE = `Traceback (most recent call last):
  File "main.py", line 7, in <module>
  File "main.py", line 3, in f
  File "/lib/button.py", line 20, in read
OSError: [Errno 5] EIO
>>> `;
test("the error is where the student's own code was", () => {
  assert.deepEqual(errorPlace(TRACE, ["main.py"]), { path: "main.py", line: 3 });
  assert.deepEqual(errorPlace(TRACE, ["main.py", "lib/button.py"]), { path: "lib/button.py", line: 20 });
  assert.equal(errorPlace('Traceback (most recent call last):\r\n  File "main.py", line 8, in <module>\r\nKeyboardInterrupt: \r\n>>> ', ["main.py"]), null);
  assert.equal(errorPlace("all fine\n>>> ", ["main.py"]), null);
});
