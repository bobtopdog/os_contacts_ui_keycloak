# Community enhancements

Seven changes from user feedback, all on Communities.

| # | Request | What was built |
|---|---|---|
| 1 | Owner can edit title and description | **Edit** button in the community header, visible to the owner only. Opens `CommunityEditPanel` |
| 2 | Owner can "delete" (hide) a community | **Remove community** inside the edit panel, with a confirm step. Sets `hidden = true`; nothing is deleted |
| 3 | Classification dropdown | Open, Closed 1, Closed 2, Closed 3 on create and edit. Stored as a code; labels live in `communityConfig.ts` |
| 4 | Closed: non-members see the title only | Enforced on the server: the list and detail send the title and nothing else, and every content route returns 403 |
| 5 | Request membership, approved by the owner | `CommunityJoinButton` for non-members; `CommunityJoinRequests` (Approve / Decline) for the owner |
| 6 | Line breaks in the description | `MultilineText`: each return becomes `<br /><br />` |
| 7 | Linked documents and uploads | `CommunityLinks` and `CommunityDocuments`, same rules as the other community sections |

## Install

1. **Copy `src/` and `scripts/` over your project.** See "Check before you replace" first.
2. **Add to `package.json` scripts:**
   ```json
   "db:migrate:community-enhancements": "node scripts/migrate-community-enhancements.js"
   ```
3. **Run the migration** (non-prod first, then prod). It deletes nothing and can be re-run:
   ```
   npm run db:migrate:community-enhancements
   ```
   Existing communities become **Open**, so nothing changes for them.
4. **Build and test** with the checklist at the end.

## Check before you replace

Every file was built from the most recent copy I had. `community-enhancements.diff` shows each change against that copy.

| Files | Built from | Risk |
|---|---|---|
| `src/libs/*`, `src/app/api/*` | Your upload of 2 November, plus the security fix | Low, unless you've edited them since |
| `src/app/communities/page.tsx`, `src/app/communities/[communityId]/page.tsx`, `src/types/communityPages.ts` | My September versions | **Compare first.** If you've changed the pages since, apply the changes below by hand |

### If you need to apply the page changes by hand

**`communities/[communityId]/page.tsx`**
- When `c.restricted` is true, return early with the title, a "closed community" line and `<CommunityJoinButton communityId status={c.myRequestStatus} onRequested={refreshDetail} />`. Render none of the content components.
- Wrap the description: `<MultilineText text={c.description} />`.
- Owner only: an Edit button that toggles `<CommunityEditPanel community={c} onSaved onCancel onHidden />`. `onHidden` should `router.push('/communities')`.
- Owner only: `<CommunityJoinRequests communityId={communityId} onChanged={refreshDetail} />`. It renders nothing when there are no requests.
- Place wherever you like:
  ```tsx
  <CommunityLinks communityId={communityId} username={username} isMember={c.isMember} />
  <CommunityDocuments communityId={communityId} username={username} isMember={c.isMember} />
  ```

**`communities/page.tsx`**
- Create form: a classification `<select>` from `COMMUNITY_CLASSIFICATIONS`, passed to `createCommunity({ …, classification })`.
- Card: when `c.restricted`, show the title and a "Closed community" line only; otherwise wrap the description in `MultilineText`.

## How it behaves

**Classification**
- Codes are `open`, `closed_1`, `closed_2`, `closed_3`. All three closed options behave the same.
- To rename a label, edit `src/libs/communityConfig.ts`. To add or remove a code, also change the CHECK constraint in the migration script and re-run it.
- Only the owner can change it. Changing Closed to Open shows a warning, because the content becomes visible to everyone.

**Closed communities**
- A non-member gets the title, the classification and their own request status. Description, owner, member count, members, PoCs, headlines, tagged contacts, calendar, links, documents and the email group are not sent.
- This is enforced in `src/libs/communityGuard.ts`, which every content route now calls. Hiding things in the page alone would have left them readable in the browser's network tab.
- Document downloads check the document's own community, so a copied download link doesn't work for a non-member.

**Membership requests**
- The requester is always the signed-in user. One pending request per person per community.
- The owner gets an email, and the requester gets an email with the decision. These use the same SMTP settings as the meeting notifications, and are logged to the console when `SMTP_HOST` is unset.
- Approve adds the person as a community member. It does **not** add them to the email group; that stays a separate step, as it is today.
- A declined person can ask again. If the owner adds someone directly, their pending request is closed.
- The button only appears on closed communities. Open communities are unchanged: the owner adds members.

**Remove (hide)**
- Owner only. The community disappears for everyone, including the owner: lists, dropdowns, its page and its API routes (404).
- Nothing is deleted. A database administrator restores it with:
  ```sql
  UPDATE communities SET hidden = false, hidden_at = NULL, hidden_by = NULL
  WHERE community_id = '<id>';
  ```
  To find hidden ones: `SELECT community_id, name, hidden_by, hidden_at FROM communities WHERE hidden;`
- `DELETE /api/communities/:id` now hides instead of deleting. Any older "delete community" button you still have will therefore hide too.

**Links and documents**
- View: anyone for an open community, members only for a closed one. Add: members. Edit or delete: the person who added it.
- Documents use the same limits as contact documents (2MB; PDF, Word, Excel, MSG, EML) and the same category list from `documentConfig.ts`. Files are stored in the database (`community_documents`).
- There is no outcome selector on community links or documents. Outcomes are tied to contact activity for reporting; say if you want them here too.

**Editing**
- Renaming a community also renames its email group, so the two stay in step.

## Known limits

- Tags that already point at a hidden community still show its name on contacts and meetings. No new tags can be added, because it has gone from the dropdowns.
- The email-group routes (`/api/meeting-groups/…`) are unchanged. A closed community's group id is no longer sent to non-members, so they can't look it up, but those routes don't check community membership themselves.
- `communitiesRepository.deleteCommunity` (the old hard delete) is no longer called by any route. Delete it when convenient.

## Testing done

- All new and changed code type-checks (strict).
- The migration and every repository function were run against a real Postgres engine: 53 checks covering restricted views, the request / approve / decline flow, owner-only edit and hide, document and link ownership, and the administrator restore. This caught one real SQL error, now fixed.
- **Not run:** the routes and pages inside your app. Please use the checklist.

## Checklist (two users: an owner and a non-member)

1. Create a community as **Closed 1**. As the non-member, the list card shows the title and a lock badge only.
2. As the non-member, open it: title, "closed community" line and **Request membership**. In dev tools, `/api/communities/<id>/headlines` returns 403.
3. Request membership. The owner sees the request and gets an email (or a console line). Approve it; the non-member now sees the full page.
4. As the owner, click **Edit**: change the title, add a description with line breaks, save. The breaks show as gaps, and the email group has the new name.
5. As a member, add a link and upload a document; download it. A different member can't delete them.
6. Change the classification to **Open**: the non-member view shows everything except the add buttons.
7. **Remove community**: it disappears for both users. Run the restore SQL and it comes back with its content.
