# Tournament manager implementation plan

**Goal** Run a singles event courtside and share its standings through a stable link.
**Architecture** React and Vite render the same tournament state for guests and the organizer. Amplify Gen 2 hosts Cognito authentication and a versioned tournament store.
**Spec** docs/superpowers/specs/2026-12-12-tennis-tournament-design.md

- [x] Implement deterministic tournament rules in src/engine.js with node:test coverage for scores, standings, byes and corrections.
- [x] Implement the Amplify backend, persistence client, local preview and deployment guide. Check private draft access and version conflicts.
- [x] Implement organizer setup, login and score entry. Preserve user input through save failures.
- [x] Build the responsive tournament dashboard and scoreboard, with an illustrative playable local event.
- [x] Run domain tests, production build and phone-sized browser checks.

Tournament shape: {id,name,venue,date,started,bestOf,advance,groups:[{name,players:[string]}],results:{},version}. Player names unique across event. Match shape: {id,a,b,group,round,sets,winner}, where a,b,winner are player names or null, group is a zero-based index for group matches and null for knockout, round is a display string, sets is an array of [gamesA,gamesB]. Results keyed by match id contain {a,b,sets,at}. Persistence API in src/store.js exports listEvents(), loadEvent(id), saveEvent(event), getAdmin(), login(email,password), changePassword(password), logout(), isDemo. Save returns canonical event with updated version. Engine exports matches(event), standings(event,index) returning {name,wins,losses,setDiff,gameDiff}, updateScore(event,id,sets) returning {event,cleared:string[]}, validateSetup(event) throwing Error on invalid input.
