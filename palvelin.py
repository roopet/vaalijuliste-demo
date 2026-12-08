"""Paikallinen palvelin prototyypille.

Kuuntelee vain tätä konetta (127.0.0.1), joten verkon muut laitteet eivät näe sovellusta.
Kamera toimii selaimessa vain osoitteessa http://localhost tai https://.
Käynnistys:  py palvelin.py   (tai python palvelin.py)
"""
import functools
import http.server
import json
import os
import re

PORTTI = 8765
KANSIO = os.path.dirname(os.path.abspath(__file__))
TAUSTAT = os.path.join(KANSIO, "taustat")
TAUSTAKUVA = re.compile(r"^[a-z0-9-]+\.(jpg|jpeg|png|webp)$")
# /taustat/luettelo.json tai alikansiolle esim. /taustat/pilotti/gemini/luettelo.json (vertailusivua varten)
LUETTELO = re.compile(r"^/taustat/((?:[a-z0-9-]+/)*)luettelo\.json$")


class Kasittelija(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".wasm": "application/wasm",
        ".tflite": "application/octet-stream",
        ".webp": "image/webp",
        ".ttf": "font/ttf",
    }

    def do_GET(self):
        # Luettelo taustakuvista, jotta kuvat voi lisätä vain kopioimalla ne kansioon.
        osuma = LUETTELO.match(self.path.split("?")[0])
        if osuma:
            kansio = os.path.join(TAUSTAT, *[o for o in osuma.group(1).split("/") if o])
            nimet = sorted(n for n in os.listdir(kansio) if TAUSTAKUVA.match(n)) if os.path.isdir(kansio) else []
            data = json.dumps(nimet).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass  # ei lokia


if __name__ == "__main__":
    palvelin = http.server.ThreadingHTTPServer(("127.0.0.1", PORTTI), functools.partial(Kasittelija, directory=KANSIO))
    print(f"Avaa selaimessa: http://localhost:{PORTTI}/")
    palvelin.serve_forever()
