# Cricket-Bidding

Prime Draft is a mobile cricket team draft for Prime Dariya and Prime Mishra. Captains use one phone offline or two phones in a live room. Spectators follow the draft and chat from an invite link.

## Run locally

Use Node.js 22 or newer.

```sh
npm ci
npm start
```

Open http://localhost:3000. Set PORT to change the port. To invite friends, open the app using a host they can reach before copying the invite. Install and offline support require HTTPS or localhost. The live client sends JSON requests to /api/room and refreshes every 1.6 seconds. GitHub Pages alone cannot run the room server.

## Match day

1. Add names, paste a list, or import an .xlsx list with a Name column under Play. The captains are already included. A suffix such as +4 adds four numbered guests.
2. The main admin selects **Create live room** on the hosted site. Send **Bidders link** privately to both captains. Share **Watch link** with spectators. Everyone in the room can chat. Each room has new random links and a 30-day window.
3. Both captains sign in with their own approved accounts and join. Either can call heads or tails once both seats are filled. The first valid call wins any race. Everyone sees the same toss and can tap **Replay toss** without changing who picks first. The server alternates picks. For odd attendance, the captain on turn may choose one common player without spending a pick. Otherwise the last remaining player automatically joins both teams.
4. Both teams lock as soon as the pool is exhausted. A captain or the main admin starts the match and taps **End match** after play. Select the winner or tie and enter the ground booking start and end in IST. Saving returns the recorder to Play. Other participants can review the result before going home.
5. Official outcomes appear in Admin. Devices that see the result also save a local copy under Results. Use **One phone** for a separate offline game with local picks, trades and a poster.

## Storage and privacy

The hosted Worker reads platform-authenticated identity headers and compares email addresses against the private PRIME_ADMINS setting, a JSON array in Dariya, Mishra, main admin order. PRIME_SQUAD contains the default names. Never expose either setting in public assets. The main admin can manage shared additions, close rooms and correct official results. A correction preserves the last previous result on the server. The admin dashboard covers the latest 100 hosted rooms. Local results are separate.

The standalone Node demo uses local memory and invitation keys, without hosted identity or protected panels. Keep this demo on a trusted development network. Use the hosted site for official matches.

Match access expires after 24 hours. Expired rows without a result are removed on the next room creation. Scored rooms remain stored for reporting. Invited spectators see the match lineup and chat. Imported regulars, local results and backups remain on the device. Clear browser data after using a shared device.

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

Run node tests/rooms.mjs to test both storage adapters. The smoke test uses three fresh browser sessions. The mobile suite checks five viewport sizes and supports an optional SHOTS output directory for screenshots. Sharing is simulated to verify the outgoing text. Native installation, the OS share sheet and device-specific connectivity still require device testing.

The roster allows 500 saved players, 48 UTF-16 code units per name and up to 99 guests per +N entry. Files are limited to 5 MB. The live server permits 250 characters per message.

## Match supplies

Kit stores each device’s checklist and total locally. The default water count follows attendance until adjusted or packed. Auto water restores that behavior. The shopping list includes only unpacked quantities. Prices and delivery are handled entirely by the store. No retailer credentials, payment or checkout APIs are used.

Regulars can be unlocked from a private list link. The published app carries an encrypted list. Only distribute the private link to people allowed to see every name. Public spectator links never include the roster key.

## Plan a match

The hosted **Plan** tab uses India Standard Time. Ritik schedules one match per date, manages all settings and can cancel or restore it. Dariya edits booking details, timings and costs. Mishra sets capacity, closes replies and manages the list. Both captains confirm their own availability.

Use Share invite for the guest link. Everyone with that link can see the names, replies and venue. Guests can change their own reply in the original browser. Keep the invite within the group. The waitlist follows confirmation order and reserves two spots for captains. Only confirmed names transfer to a new draft. Booking labels are manually maintained and no payments or reservations are made.

The hosted Worker needs planner.sql as the next migration. The standalone Node demo has no hosted identity provider or planner database. Run node tests/planner.mjs with Node 24 to check planning permissions and attendance changes against an in-memory SQLite database.

### Live services
The deployed app loads its public default player names from PUBLIC_LINEUP (a JSON array of strings). Every visitor can read it. Keep confidential information out of this array. The generic source ships an empty list. Local additions persist on this device. Use a Plan invite to collect attendance from other devices.

Run npm ci and npm start for a local demo. The Node demo uses in-memory captain links. Production dashboards, identity and shared planning require the hosted Worker, trusted identity headers, administrator configuration and database migrations. Static file hosting alone cannot run rooms.

WebSocket notifications signal room version changes. Clients also refresh over HTTP to cover disconnections and separate server instances. Captain video requires HTTPS or localhost and microphone and camera permissions. Calls use STUN without a TURN relay. Restrictive mobile networks may prevent a connection. Live scores come from the ESPNcricinfo RSS feed with links to full external scorecards.

Run node tests/communications.mjs for the socket and signaling test on port 43128.

### Room invitations and scores
Room members can post a 30-minute invitation. LiveKit issues room-specific admission through the Worker using LIVEKIT_URL, LIVEKIT_KEY and LIVEKIT_SECRET. Joining starts muted with the camera off. Closing an invitation stops new tokens. Existing clients leave on the next room update. Set SPORTMONKS_KEY for the live feed and GEMINI_KEY for a shared hourly tip. Apply owner.sql and tips.sql after the original schema. OneSignal requires ONESIGNAL_APP_ID and ONESIGNAL_KEY plus Web Push configuration for the published origin. The owner can send an attendance reminder after confirmation. Keep credentials in server secrets.

Competition summaries use ESPN scoreboard data. The general feed uses ESPNcricinfo. Empty fixtures are skipped and provider coverage varies. Custom shopping items remain local. Checkout takes place at the retailer.

### Reliability and reporting
Use Node 24 and npm ci. Run npm test for the room, access, planner, Excel, retry and database tests. Apply indexes.sql after schema.sql, members.sql and planner.sql in a new database. D1 stores shared rooms. Reads use bound parameters and the dashboard fetches roster additions and room summaries in two queries. New official room actions reuse a request identifier for transport retries. A room retains its last 32 mutation identifiers.

For a local DuckDB report, save a JSON backup from Menu → Backup & restore, then run npm run report -- /path/to/Prime-backup.json. The report counts wins and ties as percentages of all recorded games. It runs in memory with external access disabled. The mobile app does not download DuckDB.

Excel loads on first use. Import a single column of names, or include Name, Playing and Role headers. A tab-separated table pasted from a spreadsheet opens a preview before replacing attendance. Plain lists append to attendance.

### Voice and full draft checks
Join voice starts muted. Up to six people with the room link may join the audio conversation. Participants connect directly with WebRTC, so a restricted network without a TURN relay can prevent live audio. Room chat also supports recordings up to five seconds. The latest four voice messages are playable for up to ten minutes. Expired clips are dropped on the next room write. Keep room links private.

Run python tests/full-draft.py with Playwright and Chromium installed to exercise a full 20-player draft with an isolated SQLite database, four simulated roles, and synthetic microphone input. Set CHECK_RTC=1 to additionally require a direct peer connection and audio playback. The test never writes to the hosted site. Run python tests/hosted.py for read-only checks on the published app.

The splash uses the published Prime Draft match poster. The Node server and Worker build verify and embed it so the installed app can reopen offline. For an offline build or custom artwork, set PRIME_POSTER to a local WebP path. Static hosting uses the published poster URL directly. Original source portraits and the private roster are excluded.
