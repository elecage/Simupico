"""Set up a Binaryen directory whose wasm-opt spills pointers before Asyncify.

MicroPython's garbage collector finds live objects by scanning the C stack, but
in WebAssembly most pointers live in locals, which cannot be scanned. Binaryen's
--spill-pointers copies them to the stack. It has to run before --asyncify, and
emcc can only add passes after it.

usage: wasm-opt-spill.py <directory to create>
"""
import os
import pathlib
import subprocess
import sys

out = pathlib.Path(sys.argv[1]).resolve()
real = pathlib.Path(subprocess.check_output(["em-config", "BINARYEN_ROOT"], text=True).strip()) / "bin"
(out / "bin").mkdir(parents=True, exist_ok=True)
for tool in real.iterdir():
    link = out / "bin" / tool.name
    if tool.name == "wasm-opt" or link.is_symlink():
        continue
    link.symlink_to(tool)
wrapper = out / "bin" / "wasm-opt"
wrapper.write_text(f"""#!{sys.executable}
import os, sys
args = sys.argv[1:]
if "--asyncify" in args:
    args.insert(args.index("--asyncify"), "--spill-pointers")
    args += ["--strip-debug"]
os.execv({str(real / "wasm-opt")!r}, ["wasm-opt"] + args)
""")
os.chmod(wrapper, 0o755)
