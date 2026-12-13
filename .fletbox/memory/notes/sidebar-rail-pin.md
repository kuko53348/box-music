# Sidebar rail and pin

The wide-screen sidebar is a `CollapsibleSideBar` with one `railGroups` pill:
72 rail → 180 medium → 240 expanded, centered, transparent behind the rail.
Ajustes owns `sidebarPinned` and `railPosition` in `prefs.js`.

**Why:** the reference rail (codexrui Dashboard v64) is icon-only, floating and
centered; the app used to hand-build the sidebar and Scaffold wrapped it again.

**How to apply:** build the rail with `CollapsibleSideBar` and pass it to
`Scaffold.leftNavBar` as-is (Scaffold detects `_fbCollapsibleSideBar` and does
not wrap it). Never add a second header or toggle.
