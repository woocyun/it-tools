# Expo server

An always-on server that serves the app's `green` branch to [Expo Go](https://expo.dev/go). A phone on the same network opens the latest tested version of the app without a laptop running `npm start`.

`green` is the last commit on `main` that CI passed: CI's last job moves `green` forward to each `main` commit once every other job has passed. The server fetches `green` on its own, every minute, and serves each new commit. Nothing on GitHub reaches the server, and GitHub holds none of its credentials.

It's for testing on a phone. It doesn't hot-reload, and it isn't how the app reaches the App Store.

## How it serves

- **Expo Go, not a development build.** Metro runs as `expo start --go`. A development build, once there is one, can open the same server.
- **Signed in to Expo.** Expo Go on an iPhone opens a development server only when Expo CLI is signed in to the same Expo account as Expo Go. The server signs in with a personal access token, `EXPO_TOKEN`. A robot token doesn't work: it names a robot, which doesn't match.
- **CI mode** (`CI=1`). A release never changes, so Metro watches nothing and nothing reloads on its own. After a deploy, reload the app in Expo Go (shake the phone, then _Reload_).
- **`REACT_NATIVE_PACKAGER_HOSTNAME`** is the address the manifest gives the phone for the bundle: the server's own address on the phone's network.
- **One release per commit.** Each deploy unpacks the commit into its own folder, runs `npm ci` there, points `current` at it and restarts Metro. Then it downloads the iOS bundle the way Expo Go would, which builds it ahead of the first phone and proves the commit bundles. If that fails, `current` goes back to the release before. The last three releases are kept.
- **Read-only access to the repo.** The server keeps a mirror of this repo, fetched with a deploy key that can't write.

## Files

| File | Installed as |
| --- | --- |
| `it-tools-expo.service` | `/etc/systemd/system/it-tools-expo.service`: Metro, as user `it-tools`, port 8081 |
| `deploy.sh` | `/usr/local/sbin/it-tools-expo-deploy`: deploys one commit |
| `deploy-green.sh` | `/usr/local/sbin/it-tools-expo-deploy-green`: deploys `green` when it moves |
| `it-tools-expo-deploy-green.service` | `/etc/systemd/system/`: runs `deploy-green.sh` |
| `it-tools-expo-deploy-green.timer` | `/etc/systemd/system/`: starts it a minute after each run ends |
| `expo.env.example` | Template for `/etc/it-tools-expo/expo.env`, the server's two settings |

The files are copies on the server. When one changes here, install it again from the new commit (step 4).

## Setting up a server

Any Debian or Ubuntu machine, VM or container the phone can reach, with systemd. One CPU core and 2 GB of memory is enough; bundling is the peak. In a container, systemd's sandboxing needs nesting turned on. Run these as root.

1. **Packages:** git, curl and Node.js 24 (the version CI uses). npm comes with Node.

   ```bash
   apt-get update && apt-get install -y ca-certificates curl git
   curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
   apt-get install -y nodejs
   ```

2. **The user and folders:**

   ```bash
   useradd --system --create-home --shell /usr/sbin/nologin it-tools
   install -d -o it-tools -g it-tools /opt/it-tools-expo /opt/it-tools-expo/releases
   ```

3. **The repo's mirror**, read with a deploy key made on the server, so its private half never leaves it. Add the public key to the repo on GitHub (Settings → Deploy keys) with write access off, and check GitHub's host keys against [its published fingerprints](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints) before cloning.

   ```bash
   install -d -m 0700 -o it-tools -g it-tools ~it-tools/.ssh
   runuser -u it-tools -- ssh-keygen -q -t ed25519 -N '' -f /home/it-tools/.ssh/id_ed25519
   runuser -u it-tools -- sh -c 'ssh-keyscan -t ed25519 github.com >> ~it-tools/.ssh/known_hosts 2>/dev/null'
   ssh-keygen -lf ~it-tools/.ssh/known_hosts
   cat ~it-tools/.ssh/id_ed25519.pub
   ```

   Then, once the key is on GitHub:

   ```bash
   runuser -u it-tools -- git clone --mirror git@github.com:<owner>/<repo>.git /opt/it-tools-expo/repo.git
   ```

4. **The server, scripts and timer**, from `green`:

   ```bash
   cd "$(mktemp -d)" && git --git-dir=/opt/it-tools-expo/repo.git archive green deploy/expo-server | tar -x
   d=deploy/expo-server
   install -m 0644 $d/it-tools-expo.service $d/it-tools-expo-deploy-green.service $d/it-tools-expo-deploy-green.timer /etc/systemd/system/
   install -m 0755 $d/deploy.sh /usr/local/sbin/it-tools-expo-deploy
   install -m 0755 $d/deploy-green.sh /usr/local/sbin/it-tools-expo-deploy-green
   systemctl daemon-reload && systemctl enable it-tools-expo
   ```

5. **The settings**, in a root-only file. Type the token at a hidden prompt, so it reaches neither the screen nor the shell's history, and set the address to the server's own:

   ```bash
   install -d -m 0700 /etc/it-tools-expo
   read -rsp 'EXPO_TOKEN (hidden): ' t && echo && install -m 0600 /dev/null /etc/it-tools-expo/expo.env && printf 'EXPO_TOKEN=%s\n' "$t" > /etc/it-tools-expo/expo.env; unset t
   echo 'REACT_NATIVE_PACKAGER_HOSTNAME=<server address>' >> /etc/it-tools-expo/expo.env
   ```

6. **The first deploy**, through the service so it survives a dropped shell, then deploys from `green` from then on:

   ```bash
   systemctl start --no-block it-tools-expo-deploy-green.service
   journalctl -fu it-tools-expo-deploy-green   # until it says "done: <sha>"
   systemctl enable --now it-tools-expo-deploy-green.timer
   ```

## Checking it

From a machine on the same network:

```bash
curl http://<server address>:8081/status
```

answers `packager-status:running`, and the manifest names the Expo account:

```bash
curl -s -H 'expo-platform: ios' -H 'accept: application/expo+json' http://<server address>:8081/ | grep -o '"username":"[^"]*"'
```

On the phone, with Expo Go signed in to that account, open `exp://<server address>:8081` from Safari. Expo Go has no field to type a URL into; Safari offers to open it in Expo Go. Allow local network access if iOS asks.

## Deploying

- **Automatic:** a commit merged to `main` serves itself a few minutes later: CI's run, then up to a minute for the timer, then the deploy. What it did: `journalctl -u it-tools-expo-deploy-green`. Metro's own log: `journalctl -u it-tools-expo`.
- **Once per commit:** the timer remembers the commit it last acted on (`/var/lib/it-tools-expo-deploy/last-green`), deployed or not. Try a failed one again with `it-tools-expo-deploy green` once whatever failed is fixed.
- **Any branch by hand:** `it-tools-expo-deploy <branch or sha>` serves it, a pull request's branch for example, until `green` next moves. To keep it longer, stop the timer: `systemctl stop it-tools-expo-deploy-green.timer`.
- **Going back:** `it-tools-expo-deploy <older sha>`.
- **If `main` is ever rewritten,** CI can't fast-forward `green` and its last job fails. Move `green` by hand to the commit that should serve: `git push --force origin <sha>:green`.
