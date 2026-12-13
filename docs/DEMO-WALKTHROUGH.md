# Local prototype walkthrough

The running prototype uses fictional people, cases, departments and polygons. The map's training boundaries are outside Vijayawada and are not official ward data. Do not use the demonstration routes for municipal work.

![Citizen web app sign-in and backend connection](citizen-preview.png)

![Staff operations sign-in](operations-preview.png)

## Open the apps

1. Start the local stack and apps using [local development](LOCAL-DEVELOPMENT.md). Check `http://127.0.0.1:4100/v1/ready` returns HTTP 200.
2. Open the citizen app at `http://localhost:8081`. Under **Prototype backend**, enter `http://127.0.0.1:4100` and select **Test connection**.
3. Sign in with any fictional number of the form `+990` followed by nine digits. The prototype displays its six-digit code on screen. Enter that code.
4. Choose a category, enter a title, description and fictional landmark, then select a point on the training map or use the training ward. Submit the report and note its `VCC-` ticket number. The app shows the case timeline and notifications.
5. Open the staff workspace at `http://127.0.0.1:3000/operations`. Read `DEV_AUTH_KEY` from the local, untracked `.env` file. Select **manager**, paste the key and open the training workspace. The queue and map show cases within that role's synthetic scope. Open the ticket to inspect its timeline and routing.
6. For the field workflow, sign out and select **officer** with the same key. Open an assigned case, acknowledge it, add inspection and progress notes, then resolve it with a small PNG or JPEG evidence file. Return to the citizen app and verify the completed work. The case closes with its timeline intact.
7. For dataset management, sign out and select **technician**. The dataset tab previews bounded GeoJSON, reports conflicts, displays created ward and department IDs, and supports approval, activation and rollback. Use only clearly labelled synthetic test data until authorized municipal GIS files are available.

## Verified local run

On 13 December 2026, the API health and readiness routes, staff portal, operations route and citizen web entry returned HTTP 200. A live API walkthrough created synthetic ticket `VCC-00000060`; its case reached `assigned`, had two timeline events, and was visible to a manager in the case detail, map and statistics. The complete automated suite passed 20 tests, including officer actions through citizen verification, GIS release rollback, correction history and role restrictions. Native Android rendering and physical phone connectivity require a phone check.
