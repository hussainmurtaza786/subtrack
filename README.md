# Subtrack — Subscription Tracker

Subtrack is a web app for keeping recurring subscriptions, renewal dates, and upcoming costs in one dashboard.

## Features

- Add and manage active or cancelled subscriptions.
- See upcoming renewal dates and reminders.
- Review monthly and yearly totals grouped by currency.
- Enable browser notifications for upcoming charges.
- Confirm whether a renewed subscription continued or was cancelled.
- Continue offline with subscription data saved in browser storage; the app also attempts server sync through `/api/sync`.

## Tech stack

- Next.js App Router
- React and TypeScript
- Tailwind CSS

## Run locally

```bash
git clone https://github.com/hussainmurtaza786/subtrack.git
cd subtrack
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Data note

Subscription entries are stored in the browser profile. Clearing that browser data can remove locally saved entries. Server sync depends on a working `/api/sync` endpoint.

## Author

Built by [Hussain Murtaza](https://github.com/hussainmurtaza786).
