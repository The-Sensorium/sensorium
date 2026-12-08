"""Point the prebuilt release build type at the upload keystore.

The Expo template signs release builds with the public React Native debug
key. Run from mobile/ after `expo prebuild`, with ANDROID_KEYSTORE_BASE64,
ANDROID_STORE_PASSWORD, ANDROID_KEY_ALIAS and ANDROID_KEY_PASSWORD in the
environment; Gradle reads the three passwords from the environment again at
build time, so they never land in a file.

  --required   fail when the keystore secret is missing (sideloaded and
               distributed APKs must never be debug-signed)
  (default)    warn and keep debug signing (DEX measurement only)
"""

import base64
import os
import sys

GRADLE = 'android/app/build.gradle'
KEYSTORE = 'android/app/upload.keystore'

DEBUG_BLOCK = """    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
"""

RELEASE_BLOCK = DEBUG_BLOCK + """        release {
            storeFile file('upload.keystore')
            storePassword System.getenv('ANDROID_STORE_PASSWORD')
            keyAlias System.getenv('ANDROID_KEY_ALIAS')
            keyPassword System.getenv('ANDROID_KEY_PASSWORD')
        }
"""

RELEASE_LINE = """            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug"""


def main() -> int:
    required = '--required' in sys.argv[1:]
    keystore = os.environ.get('ANDROID_KEYSTORE_BASE64', '')
    if not keystore:
        if required:
            print('::error::ANDROID_KEYSTORE_BASE64 is not set. Add the upload keystore secrets; this build must not be debug-signed.')
            return 1
        print('::warning::No upload keystore secret (ANDROID_KEYSTORE_BASE64). Building debug-signed: use it to measure DEX size, do not upload it to Play.')
        return 0
    missing = [v for v in ('ANDROID_STORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD') if not os.environ.get(v)]
    if missing:
        print(f"::error::ANDROID_KEYSTORE_BASE64 is set but {', '.join(missing)} is missing.")
        return 1

    with open(KEYSTORE, 'wb') as f:
        f.write(base64.b64decode(keystore))

    with open(GRADLE) as f:
        s = f.read()
    if 'signingConfig signingConfigs.release' in s:
        print('release signing already configured')
        return 0
    if DEBUG_BLOCK not in s:
        print('::error::signingConfigs debug block not found, template changed')
        return 1
    if RELEASE_LINE not in s:
        print('::error::release buildType signing line not found, template changed')
        return 1
    s = s.replace(DEBUG_BLOCK, RELEASE_BLOCK, 1)
    s = s.replace(RELEASE_LINE, RELEASE_LINE.replace('signingConfigs.debug', 'signingConfigs.release'), 1)
    with open(GRADLE, 'w') as f:
        f.write(s)
    print('release signing configured')
    return 0


if __name__ == '__main__':
    sys.exit(main())
