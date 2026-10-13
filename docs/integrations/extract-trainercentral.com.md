# trainercentral.com

## Integration surface

The published TrainerCentral surface needed by this portal is:

1. **OAuth 2.0 connection** — obtain an offline refresh token and renew one-hour access tokens server-side.
2. **Create course** — `POST /api/v4/<orgId>/courses.json` creates a new draft course shell and returns its course ID and URL.
3. **Find learner** — `GET /api/v4/<orgId>/fetchuserdetails.json` looks up learner details by email.
4. **Invite learner to course** — `POST /api/v4/<orgId>/addCourseAttendee.json` invites the learner by email, name, and course ID; the portal must not supply a learner password.
5. **Verify course membership** — `GET /api/v4/<orgId>/course/<courseId>/courseMembers.json` confirms whether the learner already belongs to the course.

Operations outside this list exist and were not surveyed. The official [API list](https://help.trainercentral.com/portal/en/kb/articles/api-list) does not publish endpoints for duplicating a course, assigning trainers, publishing a course, or creating TrainerCentral Groups. Therefore creating a portal batch can create only a draft course shell unless WrenchWise separately builds curriculum through chapter and lesson APIs.

## Evidence

> “To create a new course in an academy.” — TrainerCentral [Create course API](https://help.trainercentral.com/portal/en/kb/articles/create-course-api), read 2026-10-12.

> “To invite a learner to your course.” — TrainerCentral [Invite learner to course API](https://help.trainercentral.com/portal/en/kb/articles/invite-learner-to-course-api), read 2026-10-12.

The [Get learner info API](https://help.trainercentral.com/portal/en/kb/articles/get-learner-info) documents email as the lookup input. The [course member API](https://help.trainercentral.com/portal/en/kb/articles/how-do-i-get-coursememberid) exposes course membership for verification. TrainerCentral documents course duplication and Groups as interface workflows, but neither appears in the published API inventory; that absence is the basis for the integration boundary above.

## Cost to integrate

- **Authentication** — a separate TrainerCentral OAuth grant is required even though both systems use Zoho identity. Client credentials and the refresh token stay server-side; the India account endpoint is used for this tenant.
- **Reliability** — create and invite calls are external mutations. The portal needs an idempotency record, retryable status, exponential backoff for transient and `429` responses, and a read-after-write membership check.
- **Normalisation** — the portal's program and batch IDs must map to TrainerCentral course IDs. Student email is the canonical matching key; phone is retained internally but cannot be the LMS identity key.
- **Course readiness** — course creation returns a draft shell. Content, trainer assignment, and publication need a defined follow-up because the public API does not expose a complete clone-and-publish operation.
- **Events** — the published REST surface does not expose raw webhooks for these operations, so initial synchronization must be request-driven and periodically reconciled.
- **Sandbox and limits** — no separate API sandbox or numeric request limit was found in the official documentation reviewed on 2026-10-12.
