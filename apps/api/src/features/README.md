# Product module boundaries

| Future Nest module | Owns                                                    | Handoff                                                             |
| ------------------ | ------------------------------------------------------- | ------------------------------------------------------------------- |
| Grievances         | Intake, incident links, assignment and case transitions | Ask GIS for jurisdiction, emit lifecycle events after commit        |
| GIS                | Versioned geometry, service-area lookup and ambiguity   | Return candidates to routing or human triage                        |
| Civic feed         | Redacted public stories, approval and revisions         | Consume eligible case events                                        |
| AI                 | Classification, source-grounded answers and evaluation  | Return suggestions to a caller through optional provider interfaces |
| Voice              | Consented dialogue, confirmation and handoff            | Submit validated intake to Grievances                               |
| Notifications      | Channel preferences, retries and delivery receipts      | Consume committed events asynchronously                             |
| Analytics          | Reconciled aggregates and coverage                      | Read authorized facts and expose scoped reports                     |

Phase 0 reserves these boundaries. Only working foundation controllers are registered.
