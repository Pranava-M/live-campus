"""CI check: waits until the website shows the sample video's place with a live, changing people count.

Usage: python wait_for_demo.py <website url> <timeout seconds>
Goes through the website's own /api proxy, so it proves the website, backend and camera counter all work together.
"""

import json
import sys
import time
import urllib.request

BASE = sys.argv[1].rstrip("/")
DEADLINE = time.time() + float(sys.argv[2])
NAME = "Demo: sample video"


def get(path):
    with urllib.request.urlopen(BASE + path, timeout=10) as res:
        return res.read().decode("utf-8")


seen = set()
last = None
while time.time() < DEADLINE:
    try:
        page = get("/")
        places = json.loads(get("/api/places"))
    except Exception as e:  # noqa: BLE001 - not up yet
        msg = f"waiting: {type(e).__name__}"
    else:
        demo = next((p for p in places if p["name"] == NAME), None)
        if demo is None:
            has_app = 'id="root"' in page
            msg = f"website up (app page: {has_app}), no demo place yet ({len(places)} places)"
        else:
            msg = f"demo place: live={demo['live']} people={demo['people']} level={demo['level']} countAt={demo['countAt']}"
            if demo["live"] and demo["people"] and demo["people"] > 0:
                seen.add(demo["countAt"])
                if len(seen) >= 3:
                    print(msg)
                    print(f"OK: the camera counter sent {len(seen)} live counts from the sample video.")
                    sys.exit(0)
    if msg != last:
        print(time.strftime("%H:%M:%S"), msg, flush=True)
        last = msg
    time.sleep(5)

print("Timed out before the sample video's count showed up on the website.")
sys.exit(1)
