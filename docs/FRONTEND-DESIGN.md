# Frontend design · working prototype

The interface uses a calm civic palette, strong text hierarchy, large touch targets and clear labels for synthetic training data. The resident app keeps Report accessible in a five-part bottom navigation. The staff portal separates the project explanation from role-scoped operations. Neither interface claims municipal endorsement.

## Current screens

| Area                     | Working behavior                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------------------- |
| Citizen Feed             | Shows only approved, public-safe nearby summaries; an honest empty state appears when none exist. |
| Explore                  | Lists reviewed nearby issues with approximate distance and a privacy note.                        |
| Report                   | Category, description, location picker or training ward, optional evidence, review, receipt.      |
| My issues                | Ticket list, detail, timeline, resolution confirmation and reopening.                             |
| Profile                  | Language access, backend address, notifications and sign-out.                                     |
| Staff operations         | Role sign-in, scoped case metrics, queue, action history, map and statistics.                     |
| Technical administration | Dataset preview, validation, generated IDs, activation, rollback and configuration.               |

The current backend requires a citizen session for Feed and Explore. Guest browsing, voice intake, AI assistance and a production public feed remain separate future work under the PRD; the interface does not fabricate those functions. Hindi and Telugu UI copy is present for the new overview and citizen navigation, but should be reviewed by native speakers before field use. Staff operations remains English-first.

## Rendered previews

![Project overview at desktop width](design-overview.png)

![Citizen feed after synthetic sign-in](design-citizen-feed.png)

![Scoped staff case workspace](design-staff-workspace.png)

These are browser captures from the local prototype, not product mockups. A 390-pixel layout review found no horizontal overflow in the citizen sign-in or staff overview.
