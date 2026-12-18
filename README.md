# Smogwise Family Guide

Build a sleek, modern, responsive web application called "SmogShield AI — Urban Air Quality Assistant" to help urban families navigate severe winter smog and air pollution.

Design & Core Features:

1. **Air Quality & Household Context Panel:**

   - City/Location input with quick Indian city presets (e.g., New Delhi, Kolkata, Mumbai, Bengaluru).

   - Winter Smog / AQI Severity selector: Good (0–50), Moderate (51–100), Poor (101–200), Severe (201–400+).

   - Household & Lifestyle profile selectors: Sensitive family members (Kids / Elderly / Asthma / None), Daily outdoor commute time, and Home ventilation type.

2. **AI Action Plan Generator (3 Structured Tabs/Cards):**

   - **Indoor Air Hacks:** Actionable tips for window opening timings, natural air purification, and dust/smoke control.

   - **Low-Emission Daily Routine:** Morning-to-night personalized schedule to reduce personal and household emissions.

   - **Sustainable Alternatives & Impact:** Eco-friendly daily swaps with a clear breakdown of their direct health and air-quality impact.

3. **Backend API Ready Architecture + Instant Demo Fallback:**

   - Structure the recommendation service to accept a configurable backend endpoint URL (`VITE_API_URL`) via POST request sending `{ city, aqiLevel, lifestyle }`.

   - Include a built-in intelligent fallback generator so the app works immediately with rich, realistic recommendations even before the custom backend is connected.

4. **UI/UX Polish:**

   - Modern glassmorphic dark/emerald theme, interactive daily checklist with progress bar, copy/share plan button, and clean mobile + desktop responsiveness.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://smogwise-family-guide.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/a6466cac-eee8-40aa-b040-5e167b4e78bc).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).
## AWS Serverless Architecture (Winter Hacks 2026)

- **Region:** `ap-southeast-2`
- **Frontend Hosting:** AWS Amplify (`main` branch)
- **API Layer:** Amazon API Gateway (HTTP API) — `https://9vapf3aey0.execute-api.ap-southeast-2.amazonaws.com/default/smogshield-api-handler`
- **Compute:** AWS Lambda (`smogshield-api-handler`, see `aws-lambda/index.mjs`)
- **Database:** Amazon DynamoDB (`Smogshieldprofiles`)
- **Alerts:** Amazon EventBridge & Amazon SNS (scheduled smog alerts)

### Environment Variables
- `VITE_API_URL`: `https://9vapf3aey0.execute-api.ap-southeast-2.amazonaws.com/default/smogshield-api-handler`
-
