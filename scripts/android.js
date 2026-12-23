// Builds the app and installs it on the running emulator or the connected phone.
//   npm run android
import { execSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { connect, getCACertificates, rootCertificates } from 'node:tls';
import { syncUserAgent } from './appInfo.js';

const root = join(import.meta.dirname, '..');
const APK = 'android/app/build/outputs/apk/debug/app-debug.apk';

/** The release app. It never changes. */
export const RELEASE_APP_ID = 'szalamandra.storywatch';
/** The debug app, beside the release on the same phone; this script and the device tests use it. */
export const APP_ID = `${RELEASE_APP_ID}.dev`;

const run = (command, options) => execSync(command, { cwd: root, stdio: 'inherit', ...options });

export function adb(args, options) {
  const tool = join(process.env.ANDROID_HOME, 'platform-tools', 'adb');
  return execSync(`"${tool}" ${args}`, { maxBuffer: 64 * 1024 * 1024, ...options });
}

export function checkSetup() {
  for (const name of ['ANDROID_HOME', 'JAVA_HOME']) {
    const folder = process.env[name];
    if (!folder || !existsSync(folder)) {
      throw new Error(`${name} is not set to an existing folder. If you just set it, restart VS Code.`);
    }
  }
  const devices = adb('devices').toString().match(/^\S+\s+device$/gm) ?? [];
  if (!devices.length) throw new Error('No running emulator or connected phone. Start one and try again.');
  if (devices.length > 1) {
    throw new Error('Both a phone and an emulator are connected. Unplug the phone, or stop the emulator: adb emu kill');
  }
}

export async function buildApp(mode = 'production', task = 'assembleDebug') {
  if (syncUserAgent()) console.log('capacitor.config.json: the User-Agent now follows the version in package.json.');
  run(`npx vite build --mode ${mode}`);
  run('npx cap sync android');

  const env = { ...process.env };
  const trustStore = await trustStoreForScannedHttps();
  if (trustStore) env.GRADLE_OPTS = `${env.GRADLE_OPTS ?? ''} -Djavax.net.ssl.trustStore=${trustStore}`;

  // Without a daemon the build gives its memory back, which the emulator needs.
  run(`${process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew'} ${task} --no-daemon --console=plain`, {
    cwd: join(root, 'android'),
    env,
  });
}

export function installApp() {
  adb(`install -r "${APK}"`, { cwd: root, stdio: 'inherit' });
}

/**
 * Avast and similar programs re-sign HTTPS traffic with their own certificate. Windows trusts it,
 * but Java has its own list, so Gradle cannot download anything. In that case this returns a copy
 * of Java's list with that one certificate added. Certificates are still checked.
 */
async function trustStoreForScannedHttps() {
  const folder = join(root, 'android', '.gradle'); // ignored by git
  const store = join(folder, 'truststore');
  const asOption = store.replaceAll('\\', '/');

  let signer;
  try {
    signer = await rootCertificate('services.gradle.org');
  } catch {
    return existsSync(store) ? asOption : null; // Offline: Gradle uses what it already has.
  }
  const known = rootCertificates.some((pem) => new X509Certificate(pem).fingerprint256 === signer.fingerprint256);
  if (known) return null;

  const certificate = join(folder, 'https-scanner.pem');
  mkdirSync(folder, { recursive: true });
  copyFileSync(join(process.env.JAVA_HOME, 'lib', 'security', 'cacerts'), store);
  writeFileSync(certificate, signer.toString());
  console.log(`HTTPS on this computer is re-signed by: ${signer.subject.split('\n').at(-1)}`);
  execSync(
    `"${join(process.env.JAVA_HOME, 'bin', 'keytool')}" -importcert -noprompt -alias https-scanner` +
      ` -keystore "${store}" -storepass changeit -file "${certificate}"`,
    { stdio: 'pipe' },
  );
  return asOption;
}

/** The root that signs `host` for this computer, according to the system's trusted list. */
function rootCertificate(host) {
  return new Promise((resolve, reject) => {
    const ca = [...rootCertificates, ...getCACertificates('system')];
    const socket = connect({ host, port: 443, servername: host, ca }, () => {
      let certificate = socket.getPeerX509Certificate();
      while (certificate.issuerCertificate) certificate = certificate.issuerCertificate;
      socket.destroy();
      // Servers usually leave the root out, so look it up in the trusted list.
      const issuer = ca.map((pem) => new X509Certificate(pem)).find((one) => certificate.checkIssued(one));
      resolve(issuer ?? certificate);
    });
    socket.on('error', reject);
  });
}

export function startApp() {
  // The activity keeps its class name in both apps.
  adb(`shell am start -W -n ${APP_ID}/${RELEASE_APP_ID}.MainActivity`);
}

if (import.meta.main) {
  try {
    checkSetup();
    await buildApp();
    installApp();
    startApp();
  } catch (error) {
    console.error(`\n${error.message}`);
    process.exit(1);
  }
}
