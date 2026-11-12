# golf

Books Oak Hills Park (Norwalk, CT) tee times on foreUP for Rick Wetzel.

## Run it (from the GitHub app or github.com)

Actions → **Book tee time** → **Run workflow** → fill in date, time, players, carts, mode.

- **dry-run** (default): logs in, picks the time, opens the Book Time box, taps Close. Nothing is booked.
- **book**: really books, fills names (Rick Wetzel + Guest), taps Submit.

Results: the run's summary page. Screenshots of every step: the run's **screenshots** download (kept 14 days).

## One-time setup

Settings → Secrets and variables → Actions → New repository secret:

- `FOREUP_EMAIL`: Rick's foreUP login email
- `FOREUP_PASSWORD`: Rick's foreUP password

## Rules the script follows

- His exact time first, then the closest within 30 minutes (ties go later). 18 holes only.
- One try per run. Never tries to get around reCAPTCHA; if blocked, it stops and reports.
- Cancelling is a phone call to the pro shop, 24+ hours ahead.

Not built yet: the request form (golf.xoleigh.com) and the 6:00 a.m. ET schedule.
