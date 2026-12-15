# Claude Code skills (global)

Installed globally (user-level) so they are available in every project.

## Installed

### Cursor plugins (`cursor/plugins`)
- `deslop` — remove AI-generated code slop / clean up code style
- `thermo-nuclear-code-quality-review` — strict code quality reviewer
- `create-verification-skill` — generate project-local verification skills

### Matt Pocock (`mattpocock/skills`)
- `improve-codebase-architecture`
- `grill-me`
- `setup-matt-pocock-skills`

### UI / design
- `impeccable` (global, Claude Code provider) — design/redesign/critique/polish/audit frontend UI
- `jakubkrehel/skills` (all skills, includes all `better-*`: `better-interface`, `better-ui`, `better-layout`, `better-typography`, `better-colors`, `better-writing`, `better-accessibility`, `better-motion`, plus `afk`, `break`, `build-design`, `explain-interface`, `interface-review`, `state-machine`, `upskill`, `variant`, `viewport-audit`)
- `emilkowalski/skill` (all skills) — animation/design-engineering skills (`animate`, `review-animations`, `improve-animations`, `emil-design-eng`, `choreograph`, etc.)

## How they were installed

```powershell
npx -y skills@latest add https://github.com/cursor/plugins --skill deslop --skill thermo-nuclear-code-quality-review --skill create-verification-skill -g -a claude-code -y
npx -y skills@latest add mattpocock/skills --skill improve-codebase-architecture --skill grill-me --skill setup-matt-pocock-skills -g -a claude-code -y
npx -y skills@latest add jakubkrehel/skills -g -a claude-code --all
npx -y skills@latest add emilkowalski/skill -g -a claude-code --all
npx -y impeccable@latest install --providers=claude-code --scope=global --yes
```

## Notes
- Skills are installed at user scope (`~/.claude/skills` / `~/.agents/skills`) so they apply across projects, not just this repo.
- Re-run the same commands to update/reinstall.
