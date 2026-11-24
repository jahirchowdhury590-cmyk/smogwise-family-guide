# Connect the air-quality planner to the live API

## What will change
- Send the selected city, severity, sensitive household group, and commute to the supplied recommendations endpoint.
- Show the exact live AQI fields and backend recommendations, including whether Gemini or the offline engine supplied them.
- Add Bardhaman to the city presets and show the requested wake-up message while waiting, with a 55-second limit and local fallback.
- Keep the existing dashboard layout and checklist, and add focused tests for the request mapping and timeout fallback.

## Technical approach
- Keep API calls and deterministic fallback logic in the existing browser-safe air-quality library.
- Validate and preserve the backend response fields for display; adapt its recommendation arrays to the current checklist interface.
