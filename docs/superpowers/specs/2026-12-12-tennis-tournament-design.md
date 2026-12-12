# Tennis tournament manager

The organizer should be able to run a small singles tournament from a phone between matches. A player opening the tournament link should see the current standings, completed scores and knockout draw without creating an account.

## Approaches

We discussed an organizer-only app and a shared scoreboard with one organizer. The organizer chose the shared scoreboard so players can check progress themselves. Each tournament gets a stable link with a random identifier. The organizer can keep several tournaments and copy a link from each one.

## Courtside workflow

The organizer signs in, names a tournament, adds display names to groups, chooses how many players advance from each group and starts play. Show a preview of group sizes and match counts. Require at least two players per group and two qualifiers overall. Lock the roster and format when play starts. Generate every pairing within each group exactly once.

Offer a single tiebreak set or best of three tiebreak sets. Accept final set scores from the winner's or loser's perspective in fixed player order. A completed set ends at 6–0 through 6–4, 7–5 or 7–6. Stop when a player wins the required number of sets. Save a whole result in one action. Show results in a recent activity list. Group standings sort by match wins, then set differential, then game differential. Use original roster order for an exact tie and show this rule before play begins.

After all group matches finish, fill a single-elimination draw using finishing position first and group order second, with seeded byes to the next power of two. Advance winners after each result. Allow corrections with a preview and confirmation when a change would clear later results. Preserve unaffected scores and recalculate the champion.

## Phone screens

Use a light background, deep court green, clear score numerals and large tap targets. The public page opens on standings with a group selector, with matches and bracket as adjacent views. Stack knockout match cards by round on phones. Indicate qualification and winners with text as well as color. Show the last successful refresh and retry on connection errors.

The admin opens a tournament list, selects an event and sees pending matches first. Tapping a pairing opens score entry with the names fixed beside the fields. A successful save updates the standings, draw and activity. Keep entered scores available on a failed save.

## Hosting and access

Use a React frontend on Amplify Hosting with a Gen 2 backend. Provision a single Cognito organizer account manually and disable self-registration. Enforce writes and tournament listing in the backend for the admin group. Guests may fetch scoreboard data by tournament ID after play starts. Drafts stay private. Store shared tournament state durably and reject stale writes from a second tab. Refresh the open scoreboard periodically and on returning to the tab.

Ship setup and deployment instructions, including how to provision the admin and verify access from a signed-out browser. The organizer deploys into their own AWS account. Styling details, component structure and the refresh interval are implementation decisions.
