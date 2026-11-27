#!/usr/bin/env python3
"""Static server for dist/ used for review screenshots.

Headless Firefox takes its --screenshot as soon as the load event fires, which
is before the lazy p5 sketches have drawn anything (p5 itself waits for load).
/__review/<path> returns a wrapper page: the site page runs inside a full-size
iframe (so its own load event fires normally and p5 starts), while the wrapper
holds its load event for HOLD_MS with a slow image. The screenshot of the
wrapper therefore shows the sketches live.

usage: python3 scripts/review_server.py [port] [hold_ms]
"""
import http.server
import os
import sys
import time
from functools import partial

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 4399
HOLD_MS = int(sys.argv[2]) if len(sys.argv) > 2 else 4500
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "dist")
PIXEL = bytes.fromhex(
    "89504e470d0a1a0a0000000d4948445200000001000000010806000000"
    "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082"
)


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        path, _, query = self.path.partition("?")
        if path == "/__hold.png":
            time.sleep(HOLD_MS / 1000)
            self.send_response(200)
            self.send_header("Content-Type", "image/png")
            self.send_header("Content-Length", str(len(PIXEL)))
            self.end_headers()
            self.wfile.write(PIXEL)
            return
        if path.startswith("/__review"):
            target = path[len("/__review"):] or "/"
            sep = "&" if query else ""
            html = (
                "<!doctype html><meta charset=utf-8><style>html,body{margin:0;height:100%;overflow:hidden}"
                "iframe{border:0;width:100%;height:100vh;display:block}</style>"
                f'<iframe src="{target}?review{sep}{query}"></iframe>'
                '<img src="/__hold.png" alt="" width="1" height="1" style="position:absolute;opacity:0">'
            )
            body = html.encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()


if __name__ == "__main__":
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), partial(Handler, directory=ROOT)).serve_forever()
