# Courtline

**Guía en español:** [Publicar en AWS Amplify, crear la cuenta e importar el Torneo del Pavo](docs/despliegue.md).

Courtline follows the first supported device language (Spanish or English) and defaults to Spanish. The organizer and public menus offer a language selector. The browser remembers a manual selection.

Courtline runs tennis, pickleball and padel tournaments from group play through a knockout final. Organizers record scores from a phone. Players open a shareable link to view standings, match scores and the draw.

## Choose a sport

| Sport | Entries | Match format |
| --- | --- | --- |
| Tennis | Singles or fixed doubles | One tiebreak set or best of three sets |
| Pickleball | Singles or fixed doubles | One game or best of three games to 11, 15 or 21 points, win by two |
| Padel | Fixed doubles | One tiebreak set or best of three sets |

Enter one player or team per line. For doubles, use a unique team name such as `Alex / Sam`. Each line counts as one entry for standings, qualification and the draw. Partners stay together throughout the tournament. Each event supports up to 128 entries, subject to a 350 KB tournament record limit.

For pickleball, enter points for each completed game. At a target of 11, a 10–10 tie can finish 12–10 or continue until one side leads by two. Standings use match wins, game differential, then point differential. For tennis and padel, enter games won in each set. Standings use match wins, set differential, then game differential. Roster order breaks exact ties in all sports.

You can change the sport and format while the event is a draft. Review the roster before starting play, especially if switching between singles and doubles. Starting play locks the format and entries. Existing events without a sport remain tennis singles.

## Run the local demo

Use Node.js 22.15 or later and npm. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. With no `amplify_outputs.json`, Courtline opens the Cedar Park Open sample in a local organizer session. Tournament changes persist in this browser's local storage. A deployed backend makes links work across phones and browsers.

```sh
npm test
npm run check:backend
npm run build
npm run preview
```

## Deploy to AWS Amplify Hosting

1. Push this project, including the lockfile and `amplify.yml`, to your Git provider.
2. In the AWS Amplify console, choose **Create new app**, connect your repository, and select a branch. Use the Gen 2 full-stack build with the repository's build specification and an Amazon Linux 2023 build image with Node.js 22 available.
3. Allow Amplify to create its backend deployment service role, or select a role with the `AmplifyBackendDeployFullAccess` managed policy. Deploy the branch. [Amplify IAM requirements](https://docs.amplify.aws/react/reference/iam-policy/)
4. The build deploys Cognito, an API Gateway HTTP API, Lambda, and a DynamoDB table. It generates `amplify_outputs.json`, tests the app, and publishes `dist/`. The hosted build stops if its backend configuration is missing. The generated file is specific to the deployed branch. [Amplify deployment commands](https://docs.amplify.aws/react/deploy-and-host/amplify-hosting/custom-pipelines/)

For local development against an AWS sandbox, configure a permitted AWS profile and run `npx ampx sandbox --profile YOUR_PROFILE`. When it writes `amplify_outputs.json`, restart Vite. The sandbox has its own user pool and tournaments. [Amplify sandbox CLI](https://docs.amplify.aws/javascript/reference/cli-commands/)

## Create the organizer

Self-registration is disabled in Cognito. Create the organizer in the user pool for the specific branch or sandbox.

1. Find the user pool ID in the branch's Amplify authentication resources or in `auth.user_pool_id` in its generated `amplify_outputs.json`. In the same AWS region, open that pool in Amazon Cognito.
2. Under **Users**, create a user with the organizer's email address. Mark the email address verified once you have confirmed ownership. Have Cognito email an invitation and temporary password.
3. Add the user to the existing **Organizers** group. Sign in at the Amplify app's root URL and enter a new password when prompted.
4. Create a tournament, enter the groups and players or teams, then start play. Use **Share scoreboard** to copy the stable player link. Anyone with that link can view the published tournament.

## Verify access and concurrent edits

- Open the deployed site in a private browser window. The app root offers organizer sign-in. A shared link for a started event opens its standings, with score entry unavailable.
- In the organizer window, save a separate draft. Use the event ID in the response to the draft's save request to open `/?t=DRAFT_ID` in the private window. The page should say the scoreboard is unavailable. Its public API request returns HTTP 404. After the organizer starts the event, refresh the same link to see the standings.
- Open the tournament in two organizer tabs. Record a result in one, then try saving from the older tab before refreshing it. The API returns HTTP 409, preserving the newer change. Refresh the tournament and review the latest results before re-entering your correction.

The API permits anonymous reads only at `GET /scoreboards/{id}` and only for started tournaments. Organizer routes require a Cognito access token for the **Organizers** group. DynamoDB checks the expected version during every write.

## Import the Torneo del Pavo draft

Keep the supplied player file at `imports/torneo-del-pavo.json` on the organizer's machine. A fresh clone requires a copy of this file from the original workspace. Running the local development server loads it as an editable demo draft. To create it in a deployed branch, install dependencies locally and use an AWS profile with `dynamodb:PutItem` on the branch's tournament table. The Lambda function's `EVENTS_TABLE` environment variable identifies the table. Substitute your profile, region and table name.

```sh
AWS_PROFILE=your-profile AWS_REGION=your-region node scripts/import-pavo.mjs 'your-table-name'
```

Sign in and open **Tournaments → Torneo del Pavo**. A repeated import preserves saved edits. Review the groups and rules before starting play.
