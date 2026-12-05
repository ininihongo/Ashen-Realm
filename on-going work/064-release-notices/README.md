# Preview 064 · Release Notices

- The top-center update notice offers five seconds to open **Recent changes** without leaving gameplay. Field Menu → Recent changes works after the notice disappears.
- The installed preview is red and labeled “Your version (outdated)” when a newer one is available; newer entries are green and labeled “Available.” The game does not reload itself.
- Cached browser games can show an alert once their browser finds and fully caches a new version. There is no timed GitHub polling loop. A configured HTTPS release relay adds an open event stream instead, so even a tab that stays on the map can be notified by the publisher. See `update-relay/README.md` for first-time configuration.
- For future releases, update both lobby histories and run `python 'on-going work/064-release-notices/make-patch-history.py'` before building the service-worker manifest. Signed-release tests enforce version and content parity.
