"""Serve the workspace with the same /test/ prefix as GitHub Pages."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import os
os.chdir(Path(__file__).resolve().parent.parent)
class Handler(SimpleHTTPRequestHandler):
    def translate_path(self,path):
        if path.startswith('/test/'):path=path[5:]
        return super().translate_path(path)
print('Local: http://127.0.0.1:8766/test/diffraction-studio/',flush=True)
ThreadingHTTPServer(('127.0.0.1',8766),Handler).serve_forever()
