# SOTI MobiControl Data-Usage Dashboard

A lightweight admin dashboard for viewing application data usage across your
MobiControl-managed fleet. Log in with your MobiControl admin credentials,
pick a date range and top-N, see apps ranked by data use (Wi-Fi vs cellular),
and click any app to drill into per-device/per-user consumption.

## Why there's a backend

MobiControl's OAuth flow needs the API **client secret**. If that secret lives
in browser JavaScript, anyone who opens the page can read it. The included
Flask backend keeps the secret server-side and talks to MobiControl
server-to-server, which also avoids browser CORS blocks. This is the
recommended way to run the tool.

## Files

    app.py                 Flask backend (token exchange + data proxy)
    requirements.txt       Python dependencies
    .env.example           Template for your env vars (copy to .env)
    templates/index.html   The dashboard page
    static/app.js          Frontend logic
    static/style.css       Styles

## Run it (recommended: Flask serves everything)

A host that supports Python is required — your own server/VPS, PythonAnywhere,
Render, Railway, etc. (Note: InfinityFree / freehosting.dev does NOT run Python.)

    pip install -r requirements.txt
    cp .env.example .env        # then edit .env with your rotated secret
    # export the vars, or use a tool like python-dotenv / your host's env panel
    export SOTI_SERVER=https://a0031530.mobicontrol.cloud
    export SOTI_CLIENT_ID=...
    export SOTI_CLIENT_SECRET=...
    gunicorn app:app            # or: python app.py  (dev)

Then open the host URL. Done.

## Split hosting (static page on InfinityFree, Flask elsewhere)

If you specifically want the page on sotidash.freehosting.dev:

1. Upload `templates/index.html` to `htdocs` (rename to `index.html`) and the
   `static/` folder alongside it.
2. Run `app.py` on a Python-capable host.
3. In `static/app.js`, set `BACKEND` to your Flask URL, e.g.
   `const BACKEND = "https://your-flask-host.example.com";`
4. Enable CORS on the Flask app for your InfinityFree domain (add flask-cors).

## Adapt to your tenant's API

The data-usage endpoint path and field names in `app.py` (the `/api/datausage`
proxy) and `static/app.js` (`wifiBytes`, `cellularBytes`, `application`,
`deviceName`, etc.) follow common MobiControl conventions but may differ on your
cloud tenant. Check your tenant's API reference and adjust if the live responses
don't line up.

## Security notes

- Rotate the API client secret in your SOTI console if it has ever been shared
  in plain text. Put the new value only in `.env` / your host's env panel.
- Keep `.env` out of any public directory and out of version control.
- Admin credentials entered at login are forwarded once for the token exchange
  and never persisted by the frontend.
