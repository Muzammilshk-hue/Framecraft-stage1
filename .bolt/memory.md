# Project memory

## Product intent & audience

- FrameCraft: video frame editing/crafting app, mobile-first UX with bottom navigation.
- Offers Family Mode and Professional Mode workflows.
- Early access / founder offer model: 5,000-seat limit, ₹30 founder price (India/INR market).
- Modals include Claim, Trial, Know More, Seat Limit info.

## Brand personality & voice

- Practical, product-focused. Minimal scope changes requested by user — favors smallest possible diffs.

## Visual design & UX direction

- Header: top-right contains a button group ending with the Profile avatar (MoreHorizontal three-dot menu was removed from header; avatar remains rightmost).
- Bottom navigation tabs: Home, Resources, AI, Settings. Resources/AI/Settings live here, not in any header menu.
- Family Mode and Professional Mode are not part of navigation — accessed via separate flows/screens.
- Uses lucide-react icons (e.g. `MoreHorizontal`); icon import may be reused across screens (editor project card), so removing one usage doesn't always mean dropping the import.
- Editor screen has its own project card with a separate three-dot control — distinct from the header menu that was removed.

## Decisions, constraints & rationale

- Minimal-change policy: smallest possible code change, no rebuild/refactor, no unrelated file edits, no auto-created commits.
- Work from latest `main`; never revert to older code; preserve all completed features.
- Removed from `src/App.jsx`: header three-dot button + dropdown menu, and the now-unused `isQuickMenuOpen` state.
- Kept: Profile avatar position, bottom nav tabs, 5,000-seat limit, ₹30 founder offer, all modals/workflows/video interfaces/trial functionality, saved projects.
- Build verified passing after change.

## Open questions & assumptions

- Assumption: bottom nav fully covers Resources/AI/Settings access, so header dropdown removal caused no feature loss.
- Authoritative `.bolt/prompt` not provided this turn; global instructions tracked there, not in memory.
- No explicit user-facing `.bolt/prompt` available yet; revisit if added.