# Releasing StoryWatch

Your steps for a release: a signed APK on a GitHub Release, and the web page at https://szalamandra.github.io/storyWatch/. Why it is built this way: [MILESTONE-6.md](MILESTONE-6.md).

## Once: the key

1. In a VS Code terminal: `npm run release-key`. It asks for a password (at least 8 characters) and then, through Java's `keytool`, your name and place. Those go into the key, and anyone with the app can read them.
2. It makes two files in `%USERPROFILE%\.storywatch\`: `release.jks`, the key, and `release.properties`, its password.
3. **Back both files up now**, in two places, one of them off this PC (a USB drive, a password manager). Never put them in the repo.

Without the key, no update can be installed over the app. People could only uninstall it, which deletes their walks. The key is never replaced; `npm run release-key` refuses when one exists.

## Once: the web page

1. Push `site/`, `scripts/site.js` and `.github/workflows/pages.yml`.
2. On GitHub: the repo's Settings → Pages → Source: **GitHub Actions**. On a free account Pages needs a public repo.
3. The workflow `Web page` publishes it. It runs again when the page, the colours, the logo or `package.json` change. To see it locally first: `node scripts/site.js`, then open `dist-site/index.html`.

## Every release

1. Raise `version` in `package.json` (such as `1.0.1` for fixes, `1.1.0` for new things). It is the only place: Gradle, the User-Agent in `capacitor.config.json`, Settings and the web page follow it. Minor and patch go up to 99.
2. Run the checks: `npm test`, `npm run test:e2e`, and with the emulator `npm run test:android`.
3. `npm run release`. It builds, signs and checks the APK (the app ID, the version, not a debug build, the signature) and puts it in `release/StoryWatch-<version>.apk`. The signer it prints should be the name you gave the key.
4. On GitHub: Releases → Draft a new release, tag `v<version>`, attach the APK, publish. The page's download button opens the latest release.

## The first time on your phone

Your phone has the debug build, signed with this PC's debug key, so the release cannot be installed over it:

1. In the old app: Settings → `Export full backup`. Copy the file off the phone too.
2. Uninstall the old app. This deletes its walks; the backup has them.
3. Install `StoryWatch-1.0.0.apk`, open it, Settings → `Restore from backup`.

After that, every release installs over it and keeps the walks. `npm run android` now installs `StoryWatch dev` (`szalamandra.storywatch.dev`) beside it, with its own empty library, so testing never touches your walks.

## Android developer verification

Google is bringing in a rule that apps on certified Android phones must come from a verified, registered developer. What [Google's help page](https://support.google.com/android-developer-console/answer/16561738?hl=en) says, read on 23 December 2026:

- From 30 September 2026 in Indonesia, Singapore and Thailand, first for installs from some app stores. "Verification capability will be expanded globally for all apps on certified Android devices in 2027." No month is given, and Hungary and the EU are not named.
- It is about who made the app, "regardless of where you get it", so it will most likely cover an APK from GitHub too. The page does not say so in those words.
- A **limited distribution** account has no fee and needs no government ID: "an unlimited number of apps to up to 50 devices". The full account costs $25.
- Advanced users will be able to install apps from unverified developers "after acknowledging the potential risks and completing a one-time setup". ADB stays open for developers.

**What to do:** nothing yet for Hungary. Before 2027, look again at the page and at its linked guides: what registering an app needs (most likely the app ID `szalamandra.storywatch` and the certificate of your key, which `npm run release` prints), and when it starts here. For a group of up to 50 phones the free limited account is enough.

## If something goes wrong

- **`There is no release key`:** run `npm run release-key`, or put your backed-up files back in `%USERPROFILE%\.storywatch\`.
- **Gradle says the password is wrong:** `release.properties` does not match the key. Take both from the same backup.
- **"App not installed" on a phone:** the app there was signed with another key (such as the old debug build). Back up, uninstall, install, restore.
- **The version did not change on the phone:** Android installs over only a higher `versionCode`. Raise `version` in `package.json`.
