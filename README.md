# ShowTime

A movie and live-event ticket booking app. Sign in, browse events, pick seats on an accessible seat map, pay one all-in price and get e-tickets. Includes light and dark mode.

## Features
- Login and signup with email or mobile, password or one-time code (JWT)
- Event listing with search, and a separate seat-selection page per event
- Seat map with 5-minute hold, wheelchair and companion seats, and a high-contrast pattern mode
- All-inclusive pricing (base fare, platform fee, 18% GST)
- Seat-conflict checks on the server, so a seat cannot be double booked
- Anti-scalping rules for live shows, ticket-verified reviews, light/dark toggle

## Run locally
```bash
npm install
cp .env.example .env     # optional, then edit JWT_SECRET
npm start
```
Open http://localhost:3000. For auto-restart while editing, use `npm run dev`.

Without a running backend, the app in `public/index.html` falls back to demo mode (demo login: `guest@showtime.app` / `showtime123`).

## Configuration
| Variable | Purpose | Default |
|---|---|---|
| `PORT` | Server port | `3000` |
| `JWT_SECRET` | Signs login tokens. Required when `NODE_ENV=production` | dev placeholder |
| `NODE_ENV` | `production` hides the dev one-time code | unset |
| `DATA_FILE` | Where accounts and bookings are stored | `./data.json` |

## API
| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | no | Health check |
| POST | `/api/signup`, `/api/login` | no | Create account or sign in |
| POST | `/api/otp/send`, `/api/otp/verify` | no | One-time code login |
| GET | `/api/events`, `/api/events/:id/seats` | no | Events and booked seats |
| POST | `/api/bookings` | yes | Book seats (409 if taken) |
| GET | `/api/tickets` | yes | Your tickets |
| GET/POST | `/api/reviews` | POST needs sign-in | Reviews tied to a ticket you own |

## Deploy
Push to GitHub, then create a Web Service on Render or Railway: build command `npm install`, start command `npm start`, and set `JWT_SECRET` and `NODE_ENV=production`. GitHub Pages cannot run the backend.

## Notes
- Storage is a JSON file, fine for a prototype. Use a real database (PostgreSQL, MongoDB) for production, and note that hosts with temporary disks will lose `data.json` on restart.
- The one-time code needs an SMS or email provider in `/api/otp/send` before real use.

## License
MIT
