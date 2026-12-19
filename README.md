# Party Pixels

Original browser multiplayer games (Paint Rush, Box Claim) with live rooms.
Open a game, press **Copy invite**, send the link, and friends join the same room.

## Run it on your computer

```
npm install
npm start
```

Then open http://localhost:3000.

## Put it online for free (Render)

1. Push this folder to a GitHub repository.
2. On https://render.com choose **New > Blueprint**, pick the repository and confirm.
   `render.yaml` sets everything up (free web service, `npm install`, `npm start`).
3. Render gives you a public address like `https://party-pixels.onrender.com`. Share it.

Free Render services fall asleep after about 15 minutes with no visitors, so the first
visit after a break takes up to a minute to load.

## How it works

- `public/index.html` is the hub plus Paint Rush and Box Claim. `public/breach.html` is Breach Line, `public/shiftlink.html` is Shiftlink, `public/disco.js` is the shared music.
  Claude artifact; outside Claude it talks to this server over WebSocket.
- `server.js` serves the page and relays each room's players. The first player in a room
  is the host and runs the game; everyone else sends their moves and draws the host's state.
- Rooms hold up to 8 people. Nothing is stored: rooms vanish when everyone leaves.
