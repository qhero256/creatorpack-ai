# AGENTS.md

Guidance for AI coding agents, Copilot, and maintainers working on **CreatorPack AI**.

## Project Summary

CreatorPack AI is a Flask web app by Qhero that generates social media content packs using Pollinations AI through a BYOP user-key flow.

The app is published at:

```text
https://creatorpack.qhero.net
```

Pollinations callback URL:

```text
https://creatorpack.qhero.net/callback
```

## Stack

- Backend: Flask
- Frontend: Jinja templates, CSS, vanilla JavaScript
- AI provider: Pollinations AI
- Deployment: cPanel Python App through `passenger_wsgi.py`
- Storage: browser `localStorage` plus generated media files in `generated/`

## Important Files

```text
app.py                    Main Flask app, routes, translations, Pollinations calls
passenger_wsgi.py          cPanel entrypoint
requirements.txt           Python dependencies
.env.example               Safe environment variable example
templates/base.html        Shared layout, nav, user menu, footer, cookie banner
templates/index.html       Landing page
templates/dashboard.html   Generator form
templates/result.html      Results shell
templates/legal.html       Terms, privacy, contact, FAQ renderer
static/css/style.css       Full visual system and responsive styles
static/js/app.js           Frontend state, generation retries, history, results rendering
static/img/logo.svg        App logo
generated/                 Generated image previews served by Flask
```

## Local Development

Use PowerShell on Windows:

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
flask --app app run --debug
```

Open:

```text
http://127.0.0.1:5000
```

If port `5000` is busy, use another port:

```powershell
flask --app app run --debug --port 5050
```

## Environment Variables

Create `.env` from `.env.example`.

```env
POLLINATIONS_APP_KEY=pk_your_pollinations_app_key
POLLINATIONS_MODEL=openai-fast
POLLINATIONS_IMAGE_MODEL=flux
POLLINATIONS_IMAGE_SIZE=768
APP_BASE_URL=https://creatorpack.qhero.net
FLASK_SECRET_KEY=change_this_secret
FLASK_ENV=production
```

Never commit real secrets, API keys, user tokens, or `.env`.

## Main Routes

```text
/                         Home
/<lang>/                  Localized home
/dashboard                Generator dashboard
/<lang>/dashboard         Localized dashboard
/results                  Results page
/<lang>/results           Localized results
/connect                  Starts Pollinations connection
/<lang>/connect           Localized Pollinations connection
/callback                 Pollinations callback
/<lang>/callback          Localized callback
/terms                    Terms and conditions
/privacy                  Privacy policy
/contact                  Contact page
/faq                      FAQ
/health                   Health check
/sitemap.xml              Sitemap
/robots.txt               Robots
/generated/<filename>     Generated media files
```

Supported UI language codes are defined in `SUPPORTED_LANGUAGES` inside `app.py`.

## Pollinations Flow

1. User clicks Connect Pollinations.
2. Flask redirects to Pollinations authorization URL.
3. Pollinations returns a user-scoped key to `/callback`.
4. Frontend stores the key in browser `localStorage`.
5. Dashboard sends the user key only for account status checks and generation requests.
6. Backend calls Pollinations text, image, balance, and profile endpoints.

The Pollen balance shown in the dashboard comes from Pollinations account APIs. Estimated image preview counts are calculated locally and should be treated as approximate.

## Frontend Local Storage Keys

```text
pollinations_user_key        User-scoped Pollinations key
creatorpack_last_result      Last generated content pack
creatorpack_history          Recent generated jobs
creatorpack_lang             Preferred language for callback redirect
creatorpack_cookie_choice    Cookie banner choice
```

Keep these names stable unless there is a migration plan.

## Generation Behavior

Generation is handled by `static/js/app.js` and `/api/generate`.

Current frontend behavior:

- Shows a generation status box under the button.
- Disables the generate button while working.
- Retries temporary failures automatically up to 3 times.
- Saves successful results to `creatorpack_last_result`.
- Adds successful jobs to `creatorpack_history`.
- Redirects to `/results` after success.

Do not remove the generation status box; it is part of the user reassurance flow.

## Translations

Translations live in `TRANSLATIONS` inside `app.py`.

When adding UI text:

1. Add the English text first.
2. Add Spanish and Portuguese when possible.
3. Let other languages inherit English if a full translation is not ready.
4. Include frontend strings in `js_translations(copy)` if JavaScript needs them.

Current primary languages:

```text
en English
es Spanish
pt Portuguese
zh Chinese
hi Hindi
```

## Legal and Company Info

CreatorPack AI is a Qhero product.

```text
Company: Qhero
Website: https://qhero.net
Contact: hola@qhero.net
```

Legal pages are rendered by `templates/legal.html` using copy from `TRANSLATIONS`.

Do not replace Qhero legal/contact info with placeholder company names.

## Styling Rules

The app uses a dark SaaS dashboard aesthetic.

When editing UI:

- Keep the existing dark visual language.
- Use compact cards and panels with `--radius`.
- Avoid introducing new frameworks unless explicitly requested.
- Keep mobile responsiveness intact.
- Avoid large unrelated redesigns.
- Preserve the cookie banner, user menu, language switcher, and footer links.

## Security Notes

- Do not store Pollinations user keys in a database.
- Do not log user keys.
- Do not commit `.env`.
- Do not add private `sk` keys to source, templates, JavaScript, docs, or screenshots.
- Keep generated files under `generated/`.
- Treat AI output as untrusted content; escape dynamic HTML in JavaScript renderers.

## Validation Checklist

Before handing off meaningful changes, run:

```powershell
python -m compileall app.py
```

Render important routes with Flask test client or local browser:

```text
/
/dashboard
/pt/dashboard
/es/terms
/pt/privacy
/contact
/faq
/sitemap.xml
```

If Node is available, also run:

```powershell
node --check static/js/app.js
```

## Deployment Notes

cPanel entrypoint must remain:

```python
from app import app as application
```

inside `passenger_wsgi.py`.

For cPanel deployment:

1. Upload project files.
2. Install `requirements.txt`.
3. Configure environment variables.
4. Set Pollinations callback to `https://creatorpack.qhero.net/callback`.
5. Restart the Python App.

## Agent Behavior

When working on this project:

- Keep edits small and focused.
- Prefer existing patterns in `app.py`, templates, CSS, and JS.
- Use structured translations instead of hardcoded visible text.
- Do not remove user-facing reassurance around slow generation.
- Preserve Spanish and Portuguese support.
- Update README or this file when changing setup, deployment, routes, or core behavior.

