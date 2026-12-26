# Cricket-Bidding

Prime Draft is a mobile cricket team draft for Prime Dariya and Prime Mishra. Captains share a device. Spectators follow the draft and chat from an invite link.

## Run locally

Use Node.js 22 or newer.

```sh
npm ci
npm start
```

Open http://localhost:3000. Set PORT to change the port. To invite friends, open the app using a host they can reach before copying the invite. Install and offline support require HTTPS or localhost. Use a Node host with WebSocket upgrades on /room. GitHub Pages alone cannot run the room server.

## Match day

1. Add names, paste a list, or import an .xlsx list with a Name column under Play. The captains are already included. A suffix such as +4 adds four numbered guests.
2. Choose a shared player for odd attendance. Select a caller, heads or tails, and classic or snake draft order.
3. Start a room and share the invite only with trusted friends. A WebRTC data channel can mirror the scoreboard directly. The server also carries the board and text chat. Closing or refreshing the host ends the room.
4. Confirm picks, agree on trades, lock squads, then export a poster or record a result.

## Storage and privacy

Local browser storage holds attendance and history. Backups and roster downloads may contain personal data. Keep these out of Git. Anyone with an invite can see the live names and chat. Rooms are in memory. No accounts, permanent rooms, or paid bidding.

## Development

- public/ contains the app, install manifest, service worker, fonts, ExcelJS and the default regulars configuration.
- server.mjs serves public files and handles room messages.
- licenses/ contains third-party notices.
- tests/smoke.py exercises the mobile flow with Python Playwright and Chromium. Run PORT=3000 python tests/smoke.py against the running app. Set CHROMIUM to override /usr/bin/chromium.

Change the cache version in public/sw.js when updating offline assets.

## Mobile verification

Install Python Playwright and Chromium. With the Node server running, use the following commands from the project directory.

```sh
python tests/smoke.py
python tests/mobile.py
python tests/limits.py
```

The smoke test uses two fresh browser sessions. The mobile suite checks five viewport sizes and supports an optional SHOTS output directory for screenshots. Sharing is simulated to verify the outgoing text. Native installation, the OS share sheet and device-specific WebRTC connectivity still require device testing.

The roster allows 500 saved players, 48 UTF-16 code units per name and up to 99 guests per +N entry. Files are limited to 5 MB. The live server permits 31 spectators per room and 250 characters per message.
