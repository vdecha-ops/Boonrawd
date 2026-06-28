"""
SOTI MobiControl Data-Usage Dashboard — Flask backend.

This server holds the API client secret and talks to MobiControl server-to-server,
so the secret never reaches the browser and CORS is not an issue.

Setup:
    pip install -r requirements.txt
    Set the environment variables below (do NOT hardcode the secret), then:
    python app.py            # dev
    gunicorn app:app         # production

Environment variables:
    SOTI_SERVER        e.g. https://a0031530.mobicontrol.cloud
    SOTI_CLIENT_ID     your API client id
    SOTI_CLIENT_SECRET your API client secret  (keep this out of source control)
"""

import os
import base64
import requests
from flask import Flask, request, jsonify, send_from_directory

app = Flask(__name__, static_folder="static", template_folder="templates")

SOTI_SERVER = os.environ.get("SOTI_SERVER", "https://a0031530.mobicontrol.cloud").rstrip("/")
CLIENT_ID = os.environ.get("SOTI_CLIENT_ID", "")
CLIENT_SECRET = os.environ.get("SOTI_CLIENT_SECRET", "")

# Simple in-memory token store keyed by a session id the browser sends back.
# For multi-user / multi-worker production, replace with a real session store.
_tokens = {}


def _basic_header():
    raw = f"{CLIENT_ID}:{CLIENT_SECRET}".encode()
    return "Basic " + base64.b64encode(raw).decode()


@app.route("/")
def index():
    return send_from_directory("templates", "index.html")


@app.route("/static/<path:path>")
def static_files(path):
    return send_from_directory("static", path)


@app.route("/api/login", methods=["POST"])
def login():
    if not CLIENT_ID or not CLIENT_SECRET:
        return jsonify(error="Server is missing SOTI_CLIENT_ID / SOTI_CLIENT_SECRET env vars."), 500

    data = request.get_json(force=True)
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""
    if not username or not password:
        return jsonify(error="Username and password are required."), 400

    try:
        r = requests.post(
            f"{SOTI_SERVER}/MobiControl/api/token",
            headers={
                "Authorization": _basic_header(),
                "Content-Type": "application/x-www-form-urlencoded",
            },
            data={"grant_type": "password", "username": username, "password": password},
            timeout=20,
        )
    except requests.RequestException as e:
        return jsonify(error=f"Could not reach MobiControl: {e}"), 502

    if r.status_code != 200:
        return jsonify(error=f"Authentication failed ({r.status_code}). Check your credentials."), 401

    token = r.json().get("access_token")
    # Use the token itself as the session key for simplicity; the browser stores it
    # and sends it back, but it is never the SOTI secret.
    sid = base64.urlsafe_b64encode(os.urandom(18)).decode()
    _tokens[sid] = token
    return jsonify(session=sid)


def _token_for_request():
    sid = request.headers.get("X-Session", "")
    return _tokens.get(sid)


@app.route("/api/datausage")
def datausage():
    token = _token_for_request()
    if not token:
        return jsonify(error="Not authenticated."), 401

    # Forward the query parameters straight through to MobiControl.
    # Adjust the endpoint/params below to match your tenant's data-usage API.
    params = dict(request.args)
    try:
        r = requests.get(
            f"{SOTI_SERVER}/MobiControl/api/datausage",
            headers={"Authorization": f"Bearer {token}"},
            params=params,
            timeout=30,
        )
    except requests.RequestException as e:
        return jsonify(error=f"Could not reach MobiControl: {e}"), 502

    if r.status_code != 200:
        return jsonify(error=f"MobiControl returned {r.status_code}."), r.status_code

    return jsonify(r.json())


@app.route("/api/logout", methods=["POST"])
def logout():
    sid = request.headers.get("X-Session", "")
    _tokens.pop(sid, None)
    return jsonify(ok=True)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)
