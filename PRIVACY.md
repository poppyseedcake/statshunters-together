# SH Together privacy policy

This policy covers version 1.0 of SH Together, an independent browser extension based on StatsHunters. It helps you plan routes using your own explorer tiles and tiles shared by friends.

## What the extension handles

- If you enter a StatsHunters API code, the extension uses it to retrieve your account data from StatsHunters. This can include visited tiles, activity tracks and types, route tiles, badges, map colors, and statistics.
- If you add a friend's shared heatmap, the extension uses the share code to retrieve shared activities and extracts visited tile coordinates. It saves the tile coordinates, statistics, refresh time, an internal profile ID, the share code, and the name, color and visibility you choose. Only add links you have permission to use.
- On supported planner pages, the extension reads the page address to identify the planner and uses the map and planned route coordinates to draw overlays and calculate new tile counts. It calculates these counts in the browser. SH Together does not upload the route you are planning to StatsHunters or to the extension developer.
- The extension responds to map movements, route edits and mouse events on supported planners. For example, it uses the pointer position to show badge details. It processes these events locally without keeping a click log, pointer history or list of visited pages.

## Where data goes

The extension sends API and share codes in HTTPS request URLs to www.statshunters.com. Depending on the feature, requests can include activity types, date filters and page numbers. StatsHunters receives normal network information such as your IP address. The extension requests data without browser cookies. StatsHunters operates independently and controls its own records.

While the browser runs, the extension checks saved profiles at startup and every 15 minutes. It refreshes profiles whose last successful import is at least 12 hours old, including hidden profiles. You can also refresh manually. Removing a friend stops future scheduled refreshes of that profile.

To draw on a planner's map, the extension shares data with scripts running in that page. This can include personal tile and activity data, badges, display settings, filters, route counts and selected friends' tile coordinates, internal IDs and colors. Scripts on the page can read this information. The extension keeps API codes, share codes and friend names out of the map messages. Turning off the friends layer stops it from providing friends' coordinates to the overlay. Hiding a layer does not revoke data already provided to a page.

## Limited use

The extension has no developer-operated data collection server, advertising or analytics. It does not sell personal data or use it for advertising, credit decisions or unrelated purposes. SH Together's use and transfer of user data is limited to the route-planning features described here and adheres to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/policies), including its [Limited Use requirements](https://developer.chrome.com/docs/webstore/program-policies/limited-use).

## Storage and deletion

The extension uses local browser extension storage for codes, profiles, cached map data, and comparison settings. It uses browser sync storage for display and filter preferences, which may sync between devices through your browser account. API codes and shared profiles are kept in local extension storage.

Use **API Settings → Remove code** to remove your personal code and clear the associated local caches. Use **Remove** on each friend's row to delete that saved profile. **Reset** clears synced preferences and disconnects your personal account. It leaves saved friends in place. Uninstalling the extension clears its local storage. These actions do not delete data held by StatsHunters or the route planner.

## Contact

For privacy questions, [contact the SH Together maintainer on GitHub](https://github.com/poppyseedcake/statshunters-together/issues). Issues are public. Keep API codes, share links and private location details out of your report.
