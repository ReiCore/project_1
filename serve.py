"""Mở website Sài Gòn Chuẩn Vị trên máy: python serve.py (Windows: py -3 serve.py)."""
import http.server, socketserver, webbrowser, functools, os, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".vtt": "text/vtt", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".mp4": "video/mp4"}
    def log_message(self, *a):
        pass

    # sửa code xong mở lại là thấy ngay: không cho trình duyệt giữ bản cũ trong bộ nhớ đệm
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    # hỗ trợ Range để trình duyệt tua được video
    def send_head(self):
        rng = self.headers.get("Range", "")
        path = self.translate_path(self.path)
        if not rng.startswith("bytes=") or not os.path.isfile(path):
            return super().send_head()
        size = os.path.getsize(path)
        a, _, b = rng[6:].split(",")[0].partition("-")
        try:
            start = int(a) if a else max(0, size - int(b))
            end = min(int(b), size - 1) if a and b else size - 1
        except ValueError:
            return super().send_head()
        if start >= size or start > end:
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.end_headers()
            return None
        f = open(path, "rb")
        f.seek(start)
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end - start + 1))
        self.send_header("Accept-Ranges", "bytes")
        self.end_headers()
        self._range_left = end - start + 1
        return f

    def copyfile(self, source, outputfile):
        left = getattr(self, "_range_left", None)
        if left is None:
            return super().copyfile(source, outputfile)
        self._range_left = None
        while left > 0:
            chunk = source.read(min(65536, left))
            if not chunk:
                break
            outputfile.write(chunk)
            left -= len(chunk)

handler = functools.partial(Handler, directory=ROOT)
for port in range(PORT, PORT + 20):
    try:
        httpd = socketserver.ThreadingTCPServer(("127.0.0.1", port), handler)
        break
    except OSError:
        continue
else:
    sys.exit("Không tìm được cổng trống.")

url = f"http://127.0.0.1:{port}/"
print(f"Sài Gòn Chuẩn Vị đang chạy tại {url}")
print("Giữ cửa sổ này mở trong lúc xem. Nhấn Ctrl+C để dừng.")
webbrowser.open(url)
try:
    httpd.serve_forever()
except KeyboardInterrupt:
    pass
