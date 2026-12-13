# Phase 1 API specification

All paths below use the /v1 prefix. JSON success responses carry data and requestId. Protected calls use a bearer session. Unknown fields, invalid coordinates, unsuitable files and out-of-range strings return 400. An expired session returns 401. Unauthorized records return 404, denied operations 403, invalid transitions and conflicting retries 409. Important writes carry an Idempotency-Key header (UUID). Inputs carry semantic actions; clients cannot assign a lifecycle state directly.

| Route                                            | Contract                                                                            |
| ------------------------------------------------ | ----------------------------------------------------------------------------------- |
| POST /citizens/challenges, /citizens/verify      | Begin and complete a local simulated phone verification                             |
| GET, POST /citizens/profile                      | Read/update preferred language and consent                                          |
| POST /development/session, DELETE /session       | Operator-key staff sign-in and authenticated logout                                 |
| GET /catalog                                     | Available categories and manually selectable wards                                  |
| GET, POST /grievances                            | Scoped queue with optional state or overdue filtering; create a report              |
| GET /grievances/:id                              | Authorized detail, visible timeline, evidence metadata, dates and permitted actions |
| POST /grievances/:id/actions                     | Apply a validated command including reason, optional evidence and assignment inputs |
| GET /media/:id                                   | Authorized evidence content                                                         |
| GET /notifications, POST /notifications/:id/read | Recipient inbox and acknowledgement                                                 |
| GET /management, POST /management/:kind          | Configuration and scoped staff reference data                                       |
| GET /escalations                                 | Authorized overdue/escalated work                                                   |

Intake requires a title, description, category or other description, and a location landmark. Optional coordinates must be paired. JPEG, PNG and MP4 are limited to 3 MiB per attachment. Intake and completion accept one attachment per operation. Paginate queue results by a bounded limit and offset.
