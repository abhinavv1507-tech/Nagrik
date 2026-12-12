# NAGRIK Mobile

Expo Router app for the NAGRIK citizen platform. It talks to the existing FastAPI backend; it does not add or replace server logic.

## Start in Expo Go

1. Install Node.js 20+ and Expo Go on your Android device.
2. Create `mobile/.env` from `.env.example` and set `EXPO_PUBLIC_API_URL` to the backend address reachable from your phone. For an Android emulator use `http://10.0.2.2:8000`; for a physical phone use your computer's LAN IP, for example `http://192.168.1.10:8000`.
3. From this folder run:

   ```sh
   npm install
   npx expo install --fix
   npx expo start
   ```

4. Scan the QR code using Expo Go. The backend should be running and reachable at the configured address.

## Build Android APK / AAB

Install and sign in to EAS CLI, then configure the app:

```sh
npm install --global eas-cli
eas login
eas build:configure
```

Set `EXPO_PUBLIC_API_URL` in the EAS environment for the build profile, then run:

```sh
eas build --platform android --profile preview   # installable APK (configure preview in eas.json)
eas build --platform android --profile production # Play Store AAB
```

## Existing backend coverage

Chat, voice chat, scheme catalogue, recommendations, and scheme details use the existing FastAPI endpoints. Login/profile, application drafts and document vault remain device-local because the current backend does not expose account tokens, profile persistence, application storage, or vault endpoints. SecureStore holds the local profile and is ready to hold backend-issued tokens when those endpoints are added. A 401 clears any saved token and returns to onboarding; there is no refresh endpoint to call yet.
