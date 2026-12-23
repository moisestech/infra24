# OPS-06D institutional access matrix

The smallest secure choice is the staged enum label `coordinator`, with the stored role required to match exactly. A second mapping table would be another source of truth. Mapping `org_admin` to coordinator would give institutional writes to a legacy administrator.

`lib/clerk-server.ts`, `types/user.ts`, and the control plane keep their current legacy roles. Those roles do not gain operations mutations.

| Identity | Read operations | Edit schedule or publish | Review | Own availability and own working hours | Approve or export hours |
| --- | --- | --- | --- | --- | --- |
| Active `coordinator` on the requested organization | Yes | Yes | Yes | Yes | Yes |
| Second active `coordinator` on the same organization | Yes | Yes | Yes | Yes | Yes |
| `reviewer` or `viewer` | Yes | No | Yes | No | No |
| `fellow`, `member`, or `resident` | Published schedule | No | No | Own records only | No |
| `org_admin`, `super_admin`, `moderator`, `guest` | No | No | No | No | No |
| Inactive, unmapped, unknown, or another organization | No | No | No | No | No |

Database policies are tenant scoped. They do not grant a role by themselves. The server sets `ops.org_id` with `SET LOCAL` only after the membership check. A request body cannot set it. Availability rules and exceptions are authorized through their parent submission. Room, venue, assignment, and staff references in another organization are rejected.

Approved working hours are a separate total from accepted, proposed, or published assignment hours. Activities stay `opening`, `shift`, `break`, `technical`, and `coordination`. No QuickBooks integration is included.
