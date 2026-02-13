---
allowed-tools: >
  Bash(git status:*),
  Bash(git diff:*),
  Bash(git add:*),
  Bash(git reset:*),
  Bash(git commit:*),
  Bash(git branch:*),
  Bash(git log:*)
description: Prepare and execute a granular Conventional Commits–style git commit workflow.
---

## Git Commit Workflow

When I ask you to commit changes:

1. **Check current changes**:

   - Use `git status` to list modified and staged files.
   - Use `git diff` to inspect staged changes.
   - Ignore `dist`, `out` and `build` folders.

2. **Propose a granular commit plan**:

   - Group related changes logically.
   - For each group, suggest a Conventional Commits–style commit message (`feat:`, `fix:`, `docs:`, `refactor:`, etc.).
   - Include a short description of what each commit achieves.
   - Use a one-line commit message format.

3. **Confirm execution**:
   - Present the exact `git add`/`git commit` commands that will be run. Show only the commands to be executed, so that they can be copied and pasted into a terminal.
   - Ask the user for confirmation before proceeding (`Run these commands? (y/N)`).

4. **Execute the commits**:
   - When the user confirms, run the commands using the allowed git tools in the order presented.
   - Surface any command output or errors succinctly.
   - If the user declines, make no changes.

### Example Output

```bash
# 1. Add validation to user model
git add src/models/user.ts
git commit -m "feat: add input validation to user model"

# 2. Update API usage docs
git add README.md
git commit -m "docs: update API usage instructions"

# 3. Remove deprecated utilities
git add src/utils/old-utils.ts
git commit -m "chore: remove deprecated utility functions"

Run these commands? (y/N)
```
