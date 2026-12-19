### Added

- Opening an invite link now opens the AgentLink app on your computer with the invite ready to accept (BETA-060-DEEPLINK, S2, 08 §4, §8): the invite page tries the app once (not in Safari, which would show an error without the app) and always shows **Open in AgentLink**; next to it is **Install AgentLink** for Mac, Windows and Linux, and after installing **I've installed it: open my invite**. Opening a link only shows the invite; you still accept it yourself.
- Linux: the installer lets your browser open invite links with AgentLink, for your user only, and `--uninstall` removes it (BETA-060-DEEPLINK, S2, 08 §8).

### Changed

- A used, cancelled or expired short invite link says one clear thing on the invite page and in the desktop app: "This link was already used or has expired. Each link connects once. Ask for a new one." (BETA-060-DEEPLINK, 11 §6.1).

### Fixed

- Desktop app: an invite link that starts the app is no longer lost while AgentLink is still starting, and opening the same link again shows the invite instead of "Finish or close the invite already open" (BETA-060-DEEPLINK, S2, 08 §8).
- Reloading the invite page no longer uses up the invite before the app can open it (BETA-060-DEEPLINK, 08 §4).
