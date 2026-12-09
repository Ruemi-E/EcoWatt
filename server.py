#!/usr/bin/env python3
"""
Servidor local para SolarCFE:
- Sirve la aplicación web estática en http://localhost:8080
- Expone endpoints proxy seguros para consultar precios en vivo:
  - POST /api/syscom/search  (Syscom México OAuth2 API)
  - GET  /api/ml/search?q=.. (Mercado Libre México)
"""

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("PORT", "8080"))
ROOT_DIR = os.path.dirname(os.path.abspath(__file__))


def http_json(url, data=None, headers=None, timeout=12):
    req_headers = {"User-Agent": "SolarCFE/1.0"}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, data=data, headers=req_headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


class SolarHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT_DIR, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/syscom/search":
            self.handle_syscom_search()
            return
        self.send_json(404, {"error": "Endpoint no encontrado"})

    def handle_syscom_search(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length).decode("utf-8")
            body = json.loads(raw or "{}")
        except Exception:
            self.send_json(400, {"error": "JSON inválido."})
            return

        client_id = (body.get("clientId") or "").strip()
        client_secret = (body.get("clientSecret") or "").strip()
        query = (body.get("query") or "panel solar").strip()

        if not client_id or not client_secret:
            self.send_json(400, {"error": "Ingresa tu Client ID y Client Secret de Syscom México."})
            return

        try:
            # 1. Token OAuth2 de Syscom
            token_data = urllib.parse.urlencode({
                "client_id": client_id,
                "client_secret": client_secret,
                "grant_type": "client_credentials",
            }).encode("utf-8")
            token_resp = http_json(
                "https://developers.syscom.mx/oauth/token",
                data=token_data,
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            )
            access_token = token_resp.get("access_token")
            if not access_token:
                self.send_json(401, {"error": "Credenciales de Syscom rechazadas."})
                return

            auth_headers = {"Authorization": f"Bearer {access_token}"}

            # 2. Tipo de cambio actual de Syscom (USD -> MXN)
            tc = 20.0
            try:
                tc_resp = http_json("https://developers.syscom.mx/api/v1/tipocambio", headers=auth_headers)
                tc = float(tc_resp.get("normal") or tc_resp.get("un_dia") or 20.0)
            except Exception:
                pass

            # 3. Búsqueda de productos
            search_url = f"https://developers.syscom.mx/api/v1/productos?busqueda={urllib.parse.quote(query)}"
            prod_resp = http_json(search_url, headers=auth_headers)
            productos = prod_resp.get("productos") or []

            items = []
            for p in productos[:8]:
                precios = p.get("precios") or {}
                usd = float(precios.get("precio_descuento") or precios.get("precio_especial") or precios.get("precio_lista") or 0)
                items.append({
                    "sku": p.get("modelo") or p.get("producto_id"),
                    "title": p.get("titulo"),
                    "brand": p.get("marca"),
                    "priceUsd": round(usd, 2),
                    "priceMxn": round(usd * tc),
                    "stock": p.get("total_existencia", 0),
                    "url": p.get("link") or f"https://www.syscom.mx/producto/{p.get('producto_id', '')}",
                })

            self.send_json(200, {"source": "Syscom México API", "exchangeRate": tc, "items": items})
        except urllib.error.HTTPError as e:
            self.send_json(502, {"error": f"Syscom API respondió HTTP {e.code}. Revisa tus credenciales."})
        except Exception as e:
            self.send_json(502, {"error": f"Error conectando con Syscom: {e}"})


if __name__ == "__main__":
    ThreadingHTTPServer.allow_reuse_address = True
    server = ThreadingHTTPServer(("0.0.0.0", PORT), SolarHandler)
    print(f"EcoWatt server running at http://localhost:{PORT}", flush=True)
    server.serve_forever()
