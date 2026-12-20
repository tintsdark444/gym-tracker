# Gym Tracker

A minimal, dark gym attendance tracker: log the days you train, then follow your total visits, weekly and daily streaks, weekly goal and monthly attendance.

![Gym Tracker dashboard](web/thumb.png)

**Use it:** https://tintsdark444.github.io/gym-tracker/ (no account needed; your workouts are saved in your own browser, on that device).

## What's here

| Path | What it is |
| --- | --- |
| `web/index.html` | The web dashboard, a single self-contained HTML file (no build step). |
| `widget/widget.js`, `widget/widget.json` | The iPhone Home Screen / Lock Screen widget for the Claude app. |
| `tests/` | Browser and logic tests. |

## Web dashboard

- **+ Log Workout** logs today. Tap any past day on the calendar to add or remove a workout. Every change can be undone.
- Stats: total visits, weekly streak, daily streak (each with its best), this week against the goal, and this month's attendance.
- Monthly calendar with month navigation, a weekly progress card with an adjustable goal (1–7 days, default 4), and a 24-week consistency grid that reads like text: days run left to right, four weeks (Monday to Sunday) per row, newest at the bottom right.
- **Saving:** when opened as a Claude artifact, workouts are stored in your private Claude account storage and synced across devices. A copy is always kept in the browser's `localStorage`, so opening `web/index.html` directly (or the GitHub Pages site) still works and keeps your data on that device. Visitors whose access to the artifact is view-only are told their workouts are saved on that device only; if they're later given access that can save, those workouts move into their account.

### Streak rules

- **Daily streak:** consecutive calendar days with a workout. It stays alive until today ends.
- **Weekly streak:** consecutive Monday–Sunday weeks that reached the weekly goal. The current week counts once the goal is met; an unfinished week never breaks the streak. It uses the goal currently set.

All dates use your local time, and each date can only be logged once.

## iPhone widget

Built for the Claude app's widget runtime (iOS 26.4 or later). It keeps its own history on the phone, separate from the web dashboard. Sizes: small, medium, large and extra large, plus Lock Screen and Control Center versions. The large sizes show the same 24-week consistency grid as the web dashboard. **Logging earlier days:** tap the calendar button (Medium) or **Past days** (Large and Extra large) to open an editable calendar, then tap any past day to add or remove it. Medium shows one week at a time; the larger sizes show a whole month. Future days can't be logged. Small has no room for the calendar: add a Medium or Large copy of the widget to fill in your history (copies share the same data).

## Tests

Requires Node.js and Playwright with Chromium.

```sh
npm install playwright
npx playwright install chromium
TZ=Europe/Amsterdam node tests/test.js   # web: logging, undo, editing, streaks, navigation, persistence, mobile layout
node tests/sync.js                       # web: account sync against a mock database
node tests/wk.js                         # widget: weekly streak logic
```

`test.js` freezes the clock at December 19, 2026, so results are the same on any day.
