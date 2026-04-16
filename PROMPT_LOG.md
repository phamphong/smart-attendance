# PROMPT_LOG.md — Smart Attendance

Ghi lại quá trình làm việc với AI (Claude Code) để xây dựng hệ thống Smart Attendance.

## Công cụ AI sử dụng
- **Claude Code** (Anthropic) — AI IDE chính
- **Model:** Claude Opus 4.6
- **Workflow:** Spec → AI generate → Review & refine → Test → Commit

## Tổng kết

| Phase | Tasks | Tests | Lines |
|-------|-------|-------|-------|
| Brainstorming & Design | 25 prompts | - | 470+ lines spec |
| Sprint 1: Foundation | 14 tasks | 18 tests | Monorepo + DB + Auth |
| Sprint 2: Core Business | 10 tasks | 85 tests | Branch + Attendance |
| Sprint 3: Features | 12 tasks | 150 tests | Leave + Gamification + Notifications |
| Sprint 4: Admin Portal | 14 tasks | 198 tests | Full admin UI |
| Sprint 5: Mobile App | 13 tasks | 198 tests | Full mobile app |

## Chi tiết

Xem file `prompt/logs/2026-04-16.md` để xem chi tiết từng prompt và response.

## Kinh nghiệm

1. **Brainstorm trước, code sau** — Dành thời gian design spec đầy đủ trước khi bắt đầu code. Spec 20 sections giúp giảm rework.
2. **Subagent-driven development** — Dispatch subagent per task, review between tasks. Fresh context per task tránh confusion.
3. **TDD mindset** — Viết test trước logic phức tạp (streak calculation có 16 test cases).
4. **Batch tasks thông minh** — Scaffolding tasks batch được, logic tasks cần tách riêng.
5. **Master plan trước sprint plan** — Có cái nhìn tổng thể giúp ưu tiên đúng.
