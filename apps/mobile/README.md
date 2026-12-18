# FishDream AI Mobile

Flutter mobile client for the multi-functional AI platform.

## Included

- Account login with RSA-encrypted password transport
- Registration and password-reset email-code forms
- Access-token refresh and secure token persistence
- Contract file upload, AI review and Markdown report
- Camera/gallery OCR using Google ML Kit
- Web-login QR scan and mobile confirmation
- AI history and light/dark theme

## Run

```powershell
flutter pub get
flutter run --dart-define=API_BASE_URL=http://127.0.0.1:8899/v1
```

For an Android emulator, `127.0.0.1` refers to the emulator itself. Use:

```powershell
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8899/v1
```

OCR uses Google ML Kit on Android/iOS. The Web client uses Tesseract.js for
the same pipeline.

## iOS build

The repository includes `.github/workflows/ios.yml`. Pushing changes under
`apps/mobile/**` to `main` (or manually running the `iOS Build` workflow)
builds an unsigned iOS package and uploads `fishdream-ios-unsigned-ipa` as a
workflow artifact.

The build-time backend URL defaults to
`https://tools.fishdream.xyz:10443/prod-api`; override it in the workflow with
the repository variable `MOBILE_API_BASE_URL` when needed.
