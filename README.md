# NomadGuard Creative Studio

A conversational studio that turns a travel brief into a strategy, a storyboard, and a finished vertical advertisement.

The completed example is a real 12-second film: Grok Imagine footage of one traveler in an airport, an Ara voiceover, and an FFmpeg end card that reads “NOMADGUARD / Travel with confidence.” It plays without an account.

## Accounts and storage

Sign-in is Firebase Authentication (email/password and Google). Projects are stored in the Beatrice Realtime Database at `users/{uid}/projects`. Reference images upload to Firebase Storage. The finished demo stays in the app and is not written to your account.

If a save is refused, the database rules need to let a signed-in user read and write only their own `users/{uid}` path, and Storage rules need the same for `users/{uid}/references`.

## What is live

- Grok (`grok-4.5`) writes the strategy and storyboard after you sign in and create a film.
- Grok Imagine can render a new video. That spends video credits and is never faked if it fails.
- Gemini, Higgsfield, and Cartesia are shown as not configured.

## Checks

```
node --experimental-strip-types --test src/lib/nomadguard/*.test.ts
```

Those tests validate the produced plan, job recovery rules, and the finished MP4.
