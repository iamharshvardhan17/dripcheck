# Capsul Space app: what to set up in the stores

The Android and iPhone app is the website packed into an app (Capacitor). Sign-in, clothes, photos,
history and plans use the same Supabase database, so everything matches the website.

## How it fits together

```
Phone app (pages inside the app)
  ├── Supabase ............ sign-in, clothes, photos, wear history (same as the website)
  ├── capsulspace.vercel.app/api ... account delete, AI, plan checks
  └── Google Play / App Store billing, through RevenueCat
          └── RevenueCat → /api/billing/store-sync → plans table in Supabase
Website
  └── Dodo Payments → /api/billing/webhook → the same plans table
```

One row per person in `subscriptions`. `provider` says where it is paid: `website`, `google` or `apple`.
The app won't sell a plan to someone who pays on the website, and the website won't sell one to someone
who pays in the app, so nobody pays twice.

## Building

| What | Command |
| --- | --- |
| App pages | `npm run build:app` (builds `out/` and copies it into `android/` and `ios/`) |
| Android test app | `H:\CapsulDev\build-android.cmd assembleDebug` → `android/app/build/outputs/apk/debug/app-debug.apk` |
| Android for Google Play | `H:\CapsulDev\build-android.cmd bundleRelease` → `android/app/build/outputs/bundle/release/app-release.aab` |
| iPhone | needs a Mac with Xcode (or a cloud Mac such as Codemagic): `npx cap sync ios`, then open `ios/App/App.xcodeproj` |

Big tools live on H:: Java 21, the Android SDK, Gradle, and the upload key in `H:\CapsulDev\keys`.
**Back up `H:\CapsulDev\keys`.** Without it you can't send updates to Google Play.

## 1. Google Play (do this first)

1. Create a developer account at https://play.google.com/console ($25 once). A personal account is fine.
2. New personal accounts must run a **closed test with at least 12 testers for 14 days** before the app can go public. Start early.
3. Create the app "Capsul Space" with package name `com.capsulspace.app`.
4. Turn on **Play App Signing** and upload `app-release.aab`.
5. Store listing: short and long description, icon (`assets/icon-only.png`), screenshots, privacy policy `https://capsulspace.vercel.app/privacy`.
6. **Data safety** form: the app collects name and email (account), photos (clothes photos the user adds), and purchase history. Data is sent over HTTPS. Users can delete their account in the app (Account → Delete my account). No ads, no tracking, nothing sold.
7. Monetize → Subscriptions: create
   - `capsul_basic` with base plan `monthly`
   - `capsul_pro` with base plans `monthly` and `yearly`

## 2. RevenueCat (handles Google Play and App Store payments)

Free until $2,500 of monthly revenue, then 1%.

1. Sign up at https://app.revenuecat.com and create the project "Capsul Space".
2. Add the Android app (`com.capsulspace.app`) and connect it to Google Play with a service account (RevenueCat shows the steps).
3. Entitlements: `basic` (gives Basic) and `pro` (gives Pro). Attach the products to them.
4. Offering `default` with packages named exactly `basic_monthly`, `pro_monthly`, `pro_yearly`.
5. Put the keys in Vercel → capsulspace → Settings → Environment Variables:
   - `REVENUECAT_SECRET_KEY` = the **secret** API key (v1). Server only, never `NEXT_PUBLIC_`.
   - `NEXT_PUBLIC_REVENUECAT_ANDROID_KEY` = the public Google Play SDK key
   - `NEXT_PUBLIC_REVENUECAT_IOS_KEY` = the public App Store SDK key (later)
   - Optional, only on RevenueCat's paid plan: a webhook to `https://capsulspace.vercel.app/api/billing/store-webhook` with an authorization header `Bearer <long random text>`, and the same text in `REVENUECAT_WEBHOOK_AUTH`.
6. The public keys are built into the app, so build the app again after adding them.

Until these keys are set, the app says "Paying is coming soon", like the website did before Dodo.

## 3. Apple App Store (after Google Play)

1. Apple Developer Program: $99 a year. Needs an Apple ID with two-factor sign-in.
2. Apple requires **Sign in with Apple** when an app offers Google sign-in. Turn on the Apple provider in Supabase and we add the button before sending the app to Apple.
3. App Store Connect: app "Capsul Space", bundle id `com.capsulspace.app`. Subscriptions in **one subscription group**: Basic monthly, Pro monthly, Pro yearly.
4. Build on a Mac with Xcode, or a cloud Mac (Codemagic has a free tier).

## Supabase settings (already done)

- Redirect URLs include `com.capsulspace.app://**` (Google sign-in comes back to the app) and `https://capsulspace.vercel.app/**`.
- Run `supabase-schema.sql` again after this update. It adds the `provider` column and is safe to run twice.
